"""待办任务路由。"""
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Tag, Task
from ..schemas import StatsResponse, TaskCreate, TaskOut, TaskUpdate
from ..tags_util import collect_tag_stats, get_or_create_tags, tag_ids_for

router = APIRouter(prefix="/tasks", tags=["tasks"], dependencies=[Depends(get_current_user)])

SORT_OPTIONS = {
    "created_desc": (Task.created_at.desc(), Task.id.desc()),
    "created_asc": (Task.created_at.asc(), Task.id.asc()),
    "due_asc": (Task.due_date.is_(None), Task.due_date.asc(), Task.id.desc()),
    "due_desc": (Task.due_date.is_(None), Task.due_date.desc(), Task.id.desc()),
    "priority_desc": (Task.priority.desc(), Task.created_at.desc()),
}


def _get_task(db: Session, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    return task


@router.get("", response_model=List[TaskOut])
def list_tasks(
    db: Session = Depends(get_db),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    filter: str = Query(default="all"),
    priority: Optional[int] = Query(default=None, ge=0, le=2),
    sort: str = Query(default="created_desc"),
    include_archived: bool = Query(default=False, description="是否包含已归档任务"),
    limit: int = Query(default=500, ge=1, le=2000),
):
    stmt = select(Task)
    if not include_archived:
        stmt = stmt.where(Task.archived_at.is_(None))

    today = date.today()
    if filter == "active":
        stmt = stmt.where(Task.done.is_(False))
    elif filter == "done":
        stmt = stmt.where(Task.done.is_(True))
    elif filter == "today":
        stmt = stmt.where(Task.done.is_(False), Task.due_date == today)
    elif filter == "overdue":
        stmt = stmt.where(
            Task.done.is_(False), Task.due_date.is_not(None), Task.due_date < today
        )
    elif filter == "week":
        upper = today + timedelta(days=7)
        stmt = stmt.where(
            Task.done.is_(False),
            Task.due_date.is_not(None),
            Task.due_date >= today,
            Task.due_date <= upper,
        )

    if priority is not None:
        stmt = stmt.where(Task.priority == priority)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Task.title.ilike(like), Task.note.ilike(like)))
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(Task.tags.any(id=ids[0]))

    order = SORT_OPTIONS.get(sort, SORT_OPTIONS["created_desc"])
    stmt = stmt.order_by(*order).limit(limit)
    return db.execute(stmt).scalars().all()


@router.get("/stats", response_model=StatsResponse)
def task_stats(db: Session = Depends(get_db)):
    today = date.today()
    scoped = select(Task).where(Task.archived_at.is_(None))
    rows = db.execute(scoped).scalars().all()

    total = len(rows)
    done = sum(1 for item in rows if item.done)
    active = total - done
    overdue = sum(
        1 for item in rows if (not item.done) and item.due_date and item.due_date < today
    )
    archived_tasks = db.execute(
        select(Task).where(Task.archived_at.is_not(None))
    ).scalars().all()

    from ..models import ClipboardItem, DailyReview, Idea, Memo, Resource  # 局部导入避免循环

    def count(model, include_archived_value: bool = False) -> int:
        stmt = select(model)
        if include_archived_value:
            stmt = stmt.where(model.archived_at.is_not(None))
        else:
            stmt = stmt.where(model.archived_at.is_(None))
        return len(db.execute(stmt).scalars().all())

    archived_total = len(archived_tasks) + count(Memo, True) + count(Idea, True) + count(
        ClipboardItem, True
    ) + count(DailyReview, True) + count(Resource, True)

    return StatsResponse(
        total_tasks=total,
        active_tasks=active,
        done_tasks=done,
        overdue_tasks=overdue,
        memos=count(Memo),
        ideas=count(Idea),
        clips=count(ClipboardItem),
        reviews=count(DailyReview),
        resources=count(Resource),
        archived=archived_total,
    )


@router.get("/tags/overview")
def tags_overview(db: Session = Depends(get_db)):
    return collect_tag_stats(db)


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    task = Task(
        title=payload.title.strip(),
        done=payload.done,
        priority=payload.priority,
        due_date=payload.due_date,
        note=payload.note,
    )
    if payload.done:
        task.completed_at = datetime.utcnow()
    task.tags = get_or_create_tags(db, payload.tags)
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, db: Session = Depends(get_db)):
    return _get_task(db, task_id)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(task_id: int, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = _get_task(db, task_id)
    data = payload.model_dump(exclude_unset=True)

    if "tags" in data:
        task.tags = get_or_create_tags(db, data.pop("tags"))
    if "archived" in data:
        archived = data.pop("archived")
        task.archived_at = datetime.utcnow() if archived else None
    for field in ("title", "priority", "due_date", "note"):
        if field in data:
            value = data[field]
            if field == "title" and value:
                value = value.strip()
            setattr(task, field, value)
    if "done" in data and data["done"] is not None:
        task.done = bool(data["done"])
        task.completed_at = datetime.utcnow() if task.done else None

    task.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(task)
    return task


@router.post("/{task_id}/toggle", response_model=TaskOut)
def toggle_task(task_id: int, db: Session = Depends(get_db)):
    task = _get_task(db, task_id)
    task.done = not task.done
    task.completed_at = datetime.utcnow() if task.done else None
    task.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, db: Session = Depends(get_db)):
    task = _get_task(db, task_id)
    db.delete(task)
    db.commit()
    return None


@router.delete("", status_code=status.HTTP_200_OK)
def clear_done(db: Session = Depends(get_db)):
    """清空已完成任务（归档区里仍有备份的话不受影响，这里仅删 done 且未归档的）。"""
    rows = db.execute(
        select(Task).where(Task.done.is_(True), Task.archived_at.is_(None))
    ).scalars().all()
    for task in rows:
        db.delete(task)
    db.commit()
    return {"deleted": len(rows)}


@router.post("/clear-done", status_code=status.HTTP_200_OK)
def clear_done_alias(db: Session = Depends(get_db)):
    return clear_done(db)

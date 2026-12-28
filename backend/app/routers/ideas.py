"""灵感速记路由（含一键转待办，并自动建立灵感 ↔ 待办的双向链接）。"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..links_util import create_link
from ..models import EntryLink, Idea, Task
from ..schemas import IdeaConvertRequest, IdeaCreate, IdeaOut, IdeaUpdate, TaskOut
from ..tags_util import get_or_create_tags, tag_ids_for

router = APIRouter(prefix="/ideas", tags=["ideas"], dependencies=[Depends(get_current_user)])


def _get_idea(db: Session, idea_id: int) -> Idea:
    idea = db.get(Idea, idea_id)
    if idea is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="灵感记录不存在")
    return idea


@router.get("", response_model=List[IdeaOut])
def list_ideas(
    db: Session = Depends(get_db),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    only_pending: bool = Query(default=False, description="只看未转待办的灵感"),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=500, ge=1, le=2000),
):
    stmt = select(Idea)
    if not include_archived:
        stmt = stmt.where(Idea.archived_at.is_(None))
    if q:
        stmt = stmt.where(Idea.content.ilike(f"%{q.strip()}%"))
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(Idea.tags.any(id=ids[0]))
    if only_pending:
        stmt = stmt.where(Idea.converted_task_id.is_(None))
    stmt = stmt.order_by(Idea.created_at.desc(), Idea.id.desc()).limit(limit)
    return db.execute(stmt).scalars().all()


@router.post("", response_model=IdeaOut, status_code=status.HTTP_201_CREATED)
def create_idea(payload: IdeaCreate, db: Session = Depends(get_db)):
    idea = Idea(content=payload.content.strip())
    idea.tags = get_or_create_tags(db, payload.tags)
    db.add(idea)
    db.commit()
    db.refresh(idea)
    return idea


@router.patch("/{idea_id}", response_model=IdeaOut)
def update_idea(idea_id: int, payload: IdeaUpdate, db: Session = Depends(get_db)):
    idea = _get_idea(db, idea_id)
    data = payload.model_dump(exclude_unset=True)
    if "tags" in data:
        idea.tags = get_or_create_tags(db, data.pop("tags"))
    if "archived" in data:
        archived = data.pop("archived")
        idea.archived_at = datetime.utcnow() if archived else None
    if data.get("content"):
        idea.content = data["content"].strip()
    db.commit()
    db.refresh(idea)
    return idea


@router.delete("/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_idea(idea_id: int, db: Session = Depends(get_db)):
    idea = _get_idea(db, idea_id)
    for link in db.execute(
        select(EntryLink).where(
            ((EntryLink.from_type == "idea") & (EntryLink.from_id == idea_id))
            | ((EntryLink.to_type == "idea") & (EntryLink.to_id == idea_id))
        )
    ).scalars().all():
        db.delete(link)
    db.delete(idea)
    db.commit()
    return None


@router.post("/{idea_id}/convert", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def convert_to_task(idea_id: int, payload: IdeaConvertRequest, db: Session = Depends(get_db)):
    """把一条灵感转成待办任务，并记住来源以便前端标记“已转待办”。"""
    idea = _get_idea(db, idea_id)
    title = (payload.title or idea.content).strip()
    task = Task(
        title=title[:200],
        priority=payload.priority,
        due_date=payload.due_date,
        note=f"来自灵感速记（#{idea.id}）：{idea.content}",
    )
    task.tags = list(idea.tags)
    db.add(task)
    db.flush()
    idea.converted_task_id = task.id
    db.commit()
    db.refresh(task)

    try:
        create_link(db, "idea", idea.id, "task", task.id, note="灵感转待办")
    except Exception:  # 链接失败不影响主流程
        pass
    return task

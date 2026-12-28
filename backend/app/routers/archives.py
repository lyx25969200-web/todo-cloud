"""归档区：完成的待办、过期的灵感、手动收起来的条目，统一存放、随时可还原。

归档只是打标记（archived_at），数据不删除，主页面按 archived_at IS NULL 过滤。
"""
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..entries_util import (
    TYPE_LABELS,
    TYPE_MODELS,
    get_entry,
    normalize_type,
    set_archived,
    to_brief,
)
from ..models import ClipboardItem, DailyReview, Idea, Memo, Resource, Task
from ..schemas import ArchiveItem, ArchiveResponse, AutoArchiveResponse

router = APIRouter(prefix="/archives", tags=["archives"], dependencies=[Depends(get_current_user)])
settings = get_settings()


def _reason_for(entry_type: str, obj) -> str:
    if entry_type == "task" and getattr(obj, "done", False):
        return "done"
    if entry_type == "task" and getattr(obj, "due_date", None):
        if obj.due_date < date.today():
            return "overdue"
    return "manual"


def _collect(db: Session, entry_type: str, keyword: Optional[str]) -> List[ArchiveItem]:
    model = TYPE_MODELS[entry_type]
    stmt = select(model).where(model.archived_at.is_not(None))
    if keyword:
        like = f"%{keyword.strip()}%"
        if entry_type == "task":
            stmt = stmt.where(or_(Task.title.ilike(like), Task.note.ilike(like)))
        elif entry_type == "memo":
            stmt = stmt.where(or_(Memo.title.ilike(like), Memo.content.ilike(like)))
        elif entry_type == "idea":
            stmt = stmt.where(Idea.content.ilike(like))
        elif entry_type == "clip":
            stmt = stmt.where(
                or_(
                    ClipboardItem.title.ilike(like),
                    ClipboardItem.content.ilike(like),
                    ClipboardItem.ocr_text.ilike(like),
                )
            )
        elif entry_type == "review":
            stmt = stmt.where(
                or_(
                    DailyReview.done_summary.ilike(like),
                    DailyReview.blocked_summary.ilike(like),
                    DailyReview.new_thoughts.ilike(like),
                )
            )
        elif entry_type == "resource":
            stmt = stmt.where(or_(Resource.title.ilike(like), Resource.content.ilike(like)))

    stmt = stmt.order_by(model.archived_at.desc())
    items: List[ArchiveItem] = []
    for obj in db.execute(stmt).scalars().all():
        brief = to_brief(entry_type, obj)
        items.append(
            ArchiveItem(
                **brief.model_dump(),
                archive_reason=_reason_for(entry_type, obj),
            )
        )
    return items


@router.get("", response_model=ArchiveResponse)
def list_archives(
    db: Session = Depends(get_db),
    type: str = Query(default="all"),
    q: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=300, ge=1, le=2000),
):
    if type == "all":
        types = list(TYPE_MODELS.keys())
    else:
        types = [normalize_type(type)]

    all_items: List[ArchiveItem] = []
    counts = {}
    for entry_type in types:
        chunk = _collect(db, entry_type, q)
        counts[entry_type] = {"label": TYPE_LABELS[entry_type], "count": len(chunk)}
        all_items.extend(chunk)

    all_items.sort(key=lambda item: item.archived_at or datetime.min, reverse=True)
    return ArchiveResponse(
        total=len(all_items), counts=counts, items=all_items[:limit]
    )


@router.post("/add", response_model=ArchiveItem)
def archive_entry(
    payload: dict,
    db: Session = Depends(get_db),
):
    """把某条记录收进归档区。payload: {type, id}"""
    entry_type = normalize_type(str(payload.get("type", "")))
    entry_id = int(payload.get("id", 0))
    obj = get_entry(db, entry_type, entry_id)
    if obj is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    if obj.archived_at is None:
        obj.archived_at = datetime.utcnow()
        db.commit()
        db.refresh(obj)
    brief = to_brief(entry_type, obj)
    return ArchiveItem(**brief.model_dump(), archive_reason=_reason_for(entry_type, obj))


@router.post("/restore", response_model=ArchiveItem)
def restore_entry(payload: dict, db: Session = Depends(get_db)):
    entry_type = normalize_type(str(payload.get("type", "")))
    entry_id = int(payload.get("id", 0))
    obj = get_entry(db, entry_type, entry_id)
    if obj is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    set_archived(entry_type, obj, False)
    db.commit()
    db.refresh(obj)
    brief = to_brief(entry_type, obj)
    return ArchiveItem(**brief.model_dump(), archive_reason="manual")


@router.post("/auto", response_model=AutoArchiveResponse)
def auto_archive(db: Session = Depends(get_db)):
    """一键清理：已完成的待办 + 过期未用的灵感，统一收进归档区。"""
    detail = {}
    total = 0

    if settings.archive_done_tasks:
        rows = db.execute(
            select(Task).where(
                Task.done.is_(True),
                Task.archived_at.is_(None),
                Task.completed_at.is_not(None),
            )
        ).scalars().all()
        for task in rows:
            task.archived_at = datetime.utcnow()
        detail["task"] = {"label": TYPE_LABELS["task"], "count": len(rows)}
        total += len(rows)

    cutoff = datetime.utcnow() - timedelta(days=max(settings.idea_archive_days, 1))
    stale_ideas = db.execute(
        select(Idea).where(
            Idea.archived_at.is_(None),
            Idea.converted_task_id.is_(None),
            Idea.created_at < cutoff,
        )
    ).scalars().all()
    for idea in stale_ideas:
        idea.archived_at = datetime.utcnow()
    detail["idea"] = {"label": TYPE_LABELS["idea"], "count": len(stale_ideas)}
    total += len(stale_ideas)

    db.commit()
    return AutoArchiveResponse(archived=total, detail=detail)

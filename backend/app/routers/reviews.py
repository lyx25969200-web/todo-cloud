"""每日复盘：每天一小段记录——做完了什么、卡在哪里、冒出了什么新想法。"""
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import DailyReview, Idea, Task
from ..schemas import (
    IdeaOut,
    ReviewCreate,
    ReviewOut,
    ReviewTodayOut,
    ReviewUpdate,
    TaskOut,
)
from ..tags_util import get_or_create_tags, tag_ids_for

router = APIRouter(
    prefix="/reviews", tags=["reviews"], dependencies=[Depends(get_current_user)]
)


def _to_out(review: DailyReview) -> ReviewOut:
    return ReviewOut.model_validate(review)


@router.get("", response_model=List[ReviewOut])
def list_reviews(
    db: Session = Depends(get_db),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    include_archived: bool = Query(default=False),
    limit: int = Query(default=90, ge=1, le=1000),
):
    stmt = select(DailyReview)
    if not include_archived:
        stmt = stmt.where(DailyReview.archived_at.is_(None))
    if date_from:
        stmt = stmt.where(DailyReview.review_date >= date_from)
    if date_to:
        stmt = stmt.where(DailyReview.review_date <= date_to)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                DailyReview.done_summary.ilike(like),
                DailyReview.blocked_summary.ilike(like),
                DailyReview.new_thoughts.ilike(like),
            )
        )
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(DailyReview.tags.any(id=ids[0]))

    stmt = stmt.order_by(DailyReview.review_date.desc()).limit(limit)
    return [_to_out(item) for item in db.execute(stmt).scalars().all()]


@router.get("/today", response_model=ReviewTodayOut)
def today_review(db: Session = Depends(get_db)):
    """今天复盘页：顺便吐出今天完成 / 待办 / 过期 / 新灵感，边看边写。"""
    today = date.today()
    review = db.execute(
        select(DailyReview).where(DailyReview.review_date == today)
    ).scalar_one_or_none()

    day_start = datetime.combine(today, datetime.min.time())
    day_end = day_start + timedelta(days=1)

    done_tasks = db.execute(
        select(Task)
        .where(Task.done.is_(True), Task.completed_at >= day_start, Task.completed_at < day_end)
        .order_by(Task.completed_at.desc())
    ).scalars().all()

    active_tasks = db.execute(
        select(Task)
        .where(Task.done.is_(False), Task.archived_at.is_(None))
        .order_by(Task.priority.desc(), Task.created_at.desc())
        .limit(50)
    ).scalars().all()

    overdue_tasks = db.execute(
        select(Task)
        .where(Task.done.is_(False), Task.due_date.is_not(None), Task.due_date < today)
        .order_by(Task.due_date)
        .limit(50)
    ).scalars().all()

    ideas_today = db.execute(
        select(Idea)
        .where(Idea.created_at >= day_start, Idea.created_at < day_end)
        .order_by(Idea.created_at.desc())
    ).scalars().all()

    return ReviewTodayOut(
        review=_to_out(review) if review else None,
        done_tasks=[TaskOut.model_validate(item) for item in done_tasks],
        active_tasks=[TaskOut.model_validate(item) for item in active_tasks],
        overdue_tasks=[TaskOut.model_validate(item) for item in overdue_tasks],
        ideas_today=[IdeaOut.model_validate(item) for item in ideas_today],
    )


@router.get("/{review_id}", response_model=ReviewOut)
def get_review(review_id: int, db: Session = Depends(get_db)):
    review = db.get(DailyReview, review_id)
    if review is None:
        raise HTTPException(status_code=404, detail="复盘不存在")
    return _to_out(review)


@router.post("", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(payload: ReviewCreate, db: Session = Depends(get_db)):
    target_date = payload.review_date or date.today()
    existing = db.execute(
        select(DailyReview).where(DailyReview.review_date == target_date)
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=409, detail=f"{target_date} 的复盘已存在，请直接编辑"
        )

    review = DailyReview(
        review_date=target_date,
        done_summary=payload.done_summary,
        blocked_summary=payload.blocked_summary,
        new_thoughts=payload.new_thoughts,
        mood=payload.mood,
    )
    review.tags = get_or_create_tags(db, payload.tags)
    db.add(review)
    db.commit()
    db.refresh(review)
    return _to_out(review)


@router.put("/{review_id}", response_model=ReviewOut)
def update_review(review_id: int, payload: ReviewUpdate, db: Session = Depends(get_db)):
    review = db.get(DailyReview, review_id)
    if review is None:
        raise HTTPException(status_code=404, detail="复盘不存在")

    data = payload.model_dump(exclude_unset=True)
    for field in ("done_summary", "blocked_summary", "new_thoughts", "mood"):
        if field in data:
            setattr(review, field, data[field])
    if "tags" in data and isinstance(data.get("tags"), list):
        review.tags = get_or_create_tags(db, data.get("tags"))
    review.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(review)
    return _to_out(review)


@router.post("/upsert", response_model=ReviewOut)
def upsert_today(payload: ReviewCreate, db: Session = Depends(get_db)):
    """写入（或更新）某天的复盘，方便前端一键保存。"""
    target_date = payload.review_date or date.today()
    review = db.execute(
        select(DailyReview).where(DailyReview.review_date == target_date)
    ).scalar_one_or_none()
    if review is None:
        review = DailyReview(review_date=target_date)
        db.add(review)

    if payload.done_summary is not None:
        review.done_summary = payload.done_summary
    if payload.blocked_summary is not None:
        review.blocked_summary = payload.blocked_summary
    if payload.new_thoughts is not None:
        review.new_thoughts = payload.new_thoughts
    if payload.mood is not None:
        review.mood = payload.mood
    if payload.tags:
        review.tags = get_or_create_tags(db, payload.tags)
    review.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(review)
    return _to_out(review)


@router.delete("/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(review_id: int, db: Session = Depends(get_db)):
    review = db.get(DailyReview, review_id)
    if review is None:
        raise HTTPException(status_code=404, detail="复盘不存在")
    db.delete(review)
    db.commit()
    return None

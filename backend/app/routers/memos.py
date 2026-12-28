"""备忘录路由。"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Memo
from ..schemas import MemoCreate, MemoOut, MemoUpdate
from ..tags_util import get_or_create_tags, tag_ids_for

router = APIRouter(prefix="/memos", tags=["memos"], dependencies=[Depends(get_current_user)])


def _get_memo(db: Session, memo_id: int) -> Memo:
    memo = db.get(Memo, memo_id)
    if memo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="备忘录不存在")
    return memo


@router.get("", response_model=List[MemoOut])
def list_memos(
    db: Session = Depends(get_db),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=500, ge=1, le=2000),
):
    stmt = select(Memo)
    if not include_archived:
        stmt = stmt.where(Memo.archived_at.is_(None))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Memo.title.ilike(like), Memo.content.ilike(like)))
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(Memo.tags.any(id=ids[0]))
    stmt = stmt.order_by(Memo.updated_at.desc(), Memo.id.desc()).limit(limit)
    return db.execute(stmt).scalars().all()


@router.post("", response_model=MemoOut, status_code=status.HTTP_201_CREATED)
def create_memo(payload: MemoCreate, db: Session = Depends(get_db)):
    memo = Memo(title=payload.title.strip(), content=payload.content)
    memo.tags = get_or_create_tags(db, payload.tags)
    db.add(memo)
    db.commit()
    db.refresh(memo)
    return memo


@router.get("/{memo_id}", response_model=MemoOut)
def get_memo(memo_id: int, db: Session = Depends(get_db)):
    return _get_memo(db, memo_id)


@router.patch("/{memo_id}", response_model=MemoOut)
def update_memo(memo_id: int, payload: MemoUpdate, db: Session = Depends(get_db)):
    memo = _get_memo(db, memo_id)
    data = payload.model_dump(exclude_unset=True)
    if "tags" in data:
        memo.tags = get_or_create_tags(db, data.pop("tags"))
    if "archived" in data:
        archived = data.pop("archived")
        memo.archived_at = datetime.utcnow() if archived else None
    for field in ("title", "content"):
        if field in data and data[field] is not None:
            setattr(memo, field, data[field].strip() if field == "title" else data[field])
    memo.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(memo)
    return memo


@router.delete("/{memo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memo(memo_id: int, db: Session = Depends(get_db)):
    memo = _get_memo(db, memo_id)
    db.delete(memo)
    db.commit()
    return None

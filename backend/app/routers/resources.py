"""资源库：常用模板与素材（面试自我介绍、调研提纲、家教教案……）。"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Resource
from ..schemas import (
    ResourceCategoryOut,
    ResourceCreate,
    ResourceOut,
    ResourceUpdate,
)
from ..tags_util import get_or_create_tags, tag_ids_for

router = APIRouter(
    prefix="/resources", tags=["resources"], dependencies=[Depends(get_current_user)]
)


def _to_out(item: Resource) -> ResourceOut:
    return ResourceOut.model_validate(item)


@router.get("", response_model=List[ResourceOut])
def list_resources(
    db: Session = Depends(get_db),
    category: Optional[str] = Query(default=None, max_length=50),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=200, ge=1, le=1000),
):
    stmt = select(Resource)
    if not include_archived:
        stmt = stmt.where(Resource.archived_at.is_(None))
    if category:
        stmt = stmt.where(Resource.category == category)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Resource.title.ilike(like), Resource.content.ilike(like), Resource.url.ilike(like))
        )
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(Resource.tags.any(id=ids[0]))

    stmt = stmt.order_by(Resource.category, Resource.updated_at.desc()).limit(limit)
    return [_to_out(item) for item in db.execute(stmt).scalars().all()]


@router.get("/categories", response_model=List[ResourceCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    rows = db.execute(
        select(Resource.category, func.count(Resource.id))
        .where(Resource.archived_at.is_(None))
        .group_by(Resource.category)
        .order_by(Resource.category)
    ).all()
    return [ResourceCategoryOut(category=row[0] or "通用", count=int(row[1])) for row in rows]


@router.get("/{resource_id}", response_model=ResourceOut)
def get_resource(resource_id: int, db: Session = Depends(get_db)):
    item = db.get(Resource, resource_id)
    if item is None:
        raise HTTPException(status_code=404, detail="资源不存在")
    return _to_out(item)


@router.post("", response_model=ResourceOut, status_code=status.HTTP_201_CREATED)
def create_resource(payload: ResourceCreate, db: Session = Depends(get_db)):
    item = Resource(
        title=payload.title.strip(),
        category=(payload.category or "通用").strip() or "通用",
        content=payload.content,
        url=(payload.url or "").strip() or None,
        is_template=payload.is_template,
    )
    item.tags = get_or_create_tags(db, payload.tags)
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.put("/{resource_id}", response_model=ResourceOut)
def update_resource(resource_id: int, payload: ResourceUpdate, db: Session = Depends(get_db)):
    item = db.get(Resource, resource_id)
    if item is None:
        raise HTTPException(status_code=404, detail="资源不存在")

    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"]:
        item.title = data["title"].strip()
    if "category" in data:
        item.category = (data.get("category") or "通用").strip() or "通用"
    if "content" in data:
        item.content = data.get("content")
    if "url" in data:
        item.url = (data.get("url") or "").strip() or None
    if "is_template" in data:
        item.is_template = bool(data.get("is_template"))
    if "archived" in data:
        item.archived_at = datetime.utcnow() if data.get("archived") else None
    if "tags" in data and isinstance(data.get("tags"), list):
        item.tags = get_or_create_tags(db, data.get("tags"))
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.post("/{resource_id}/use", response_model=ResourceOut)
def mark_used(resource_id: int, db: Session = Depends(get_db)):
    """复制模板使用一次，计数 +1，便于识别常用模板。"""
    item = db.get(Resource, resource_id)
    if item is None:
        raise HTTPException(status_code=404, detail="资源不存在")
    item.use_count = (item.use_count or 0) + 1
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.delete("/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource(resource_id: int, db: Session = Depends(get_db)):
    item = db.get(Resource, resource_id)
    if item is None:
        raise HTTPException(status_code=404, detail="资源不存在")
    db.delete(item)
    db.commit()
    return None

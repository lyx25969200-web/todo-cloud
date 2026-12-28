"""标签与全文搜索。

标签是全类型共用的：待办 / 备忘 / 灵感 / 剪贴板 / 复盘 / 资源库。
搜索同样跨全部类型，剪贴板的 OCR 文本也纳入命中范围（可搜到截图里的字）。
"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..entries_util import TYPE_LABELS, TYPE_MODELS, normalize_type, to_brief
from ..models import (
    ClipboardItem,
    DailyReview,
    EntryLink,
    Idea,
    Memo,
    Resource,
    Tag,
    Task,
    clip_tags,
    idea_tags,
    memo_tags,
    resource_tags,
    review_tags,
    task_tags,
)
from ..schemas import (
    ClipOut,
    IdeaOut,
    MemoOut,
    ResourceOut,
    ReviewOut,
    SearchResponse,
    TagCreate,
    TagItemsResponse,
    TagOut,
    TaskOut,
)
from ..tags_util import collect_tag_stats, normalize_tag_names

tags_router = APIRouter(prefix="/tags", tags=["tags"], dependencies=[Depends(get_current_user)])
search_router = APIRouter(tags=["search"], dependencies=[Depends(get_current_user)])


# ---------------- 标签 ----------------
@tags_router.get("", response_model=List[dict])
def list_tags(db: Session = Depends(get_db)):
    """返回全部标签及其在六类内容中的使用次数（total 用于排序）。"""
    return collect_tag_stats(db)


@tags_router.post("", response_model=TagOut, status_code=status.HTTP_201_CREATED)
def create_tag(payload: TagCreate, db: Session = Depends(get_db)):
    names = normalize_tag_names([payload.name])
    if not names:
        raise HTTPException(status_code=400, detail="标签名不能为空")
    name = names[0]
    existing = db.execute(
        select(Tag).where(func.lower(Tag.name) == name.lower())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="标签已存在")
    tag = Tag(name=name, color=payload.color)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag


@tags_router.patch("/{tag_id}", response_model=TagOut)
def update_tag(tag_id: int, payload: TagCreate, db: Session = Depends(get_db)):
    tag = db.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status_code=404, detail="标签不存在")
    names = normalize_tag_names([payload.name])
    if names:
        tag.name = names[0]
    if payload.color is not None:
        tag.color = payload.color
    db.commit()
    db.refresh(tag)
    return tag


@tags_router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: int, db: Session = Depends(get_db)):
    tag = db.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status_code=404, detail="标签不存在")
    for table in (task_tags, memo_tags, idea_tags, clip_tags, review_tags, resource_tags):
        db.execute(table.delete().where(table.c.tag_id == tag_id))
    db.delete(tag)
    db.commit()
    return None


@tags_router.get("/{tag_name}/items", response_model=TagItemsResponse)
def tag_items(
    tag_name: str,
    db: Session = Depends(get_db),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=300, ge=1, le=1000),
):
    """点一个标签，看它在六类内容里分别命中了什么（跨类型检索）。"""
    tag = db.execute(
        select(Tag).where(func.lower(Tag.name) == tag_name.strip().lower())
    ).scalar_one_or_none()
    if tag is None:
        raise HTTPException(status_code=404, detail="标签不存在")

    items = []
    for entry_type, model in TYPE_MODELS.items():
        stmt = select(model).where(model.tags.any(id=tag.id))
        if not include_archived:
            stmt = stmt.where(model.archived_at.is_(None))
        for obj in db.execute(stmt).scalars().all():
            items.append(to_brief(entry_type, obj))

    items.sort(key=lambda item: item.updated_at or datetime.min, reverse=True)
    return TagItemsResponse(tag=TagOut.model_validate(tag), total=len(items), items=items[:limit])


# ---------------- 全文搜索 ----------------
@search_router.get("/search", response_model=SearchResponse)
def search_all(
    db: Session = Depends(get_db),
    q: str = Query(min_length=1, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
):
    keyword = q.strip()
    if not keyword:
        raise HTTPException(status_code=400, detail="请输入搜索关键词")
    like = f"%{keyword}%"

    def scoped(model):
        stmt = select(model)
        if not include_archived:
            stmt = stmt.where(model.archived_at.is_(None))
        if tag:
            tag_row = db.execute(
                select(Tag).where(func.lower(Tag.name) == tag.strip().lower())
            ).scalar_one_or_none()
            if tag_row is None:
                return None
            stmt = stmt.where(model.tags.any(id=tag_row.id))
        return stmt

    results = {}

    task_stmt = scoped(Task)
    results["tasks"] = [] if task_stmt is None else db.execute(
        task_stmt.where(or_(Task.title.ilike(like), Task.note.ilike(like)))
        .order_by(Task.updated_at.desc())
        .limit(limit)
    ).scalars().all()

    memo_stmt = scoped(Memo)
    results["memos"] = [] if memo_stmt is None else db.execute(
        memo_stmt.where(or_(Memo.title.ilike(like), Memo.content.ilike(like)))
        .order_by(Memo.updated_at.desc())
        .limit(limit)
    ).scalars().all()

    idea_stmt = scoped(Idea)
    results["ideas"] = [] if idea_stmt is None else db.execute(
        idea_stmt.where(Idea.content.ilike(like))
        .order_by(Idea.created_at.desc())
        .limit(limit)
    ).scalars().all()

    clip_stmt = scoped(ClipboardItem)
    results["clips"] = [] if clip_stmt is None else db.execute(
        clip_stmt.where(
            or_(
                ClipboardItem.title.ilike(like),
                ClipboardItem.content.ilike(like),
                ClipboardItem.ocr_text.ilike(like),
            )
        )
        .order_by(ClipboardItem.created_at.desc())
        .limit(limit)
    ).scalars().all()

    review_stmt = scoped(DailyReview)
    results["reviews"] = [] if review_stmt is None else db.execute(
        review_stmt.where(
            or_(
                DailyReview.done_summary.ilike(like),
                DailyReview.blocked_summary.ilike(like),
                DailyReview.new_thoughts.ilike(like),
            )
        )
        .order_by(DailyReview.review_date.desc())
        .limit(limit)
    ).scalars().all()

    resource_stmt = scoped(Resource)
    results["resources"] = [] if resource_stmt is None else db.execute(
        resource_stmt.where(
            or_(
                Resource.title.ilike(like),
                Resource.content.ilike(like),
                Resource.url.ilike(like),
            )
        )
        .order_by(Resource.updated_at.desc())
        .limit(limit)
    ).scalars().all()

    counts = {
        "task": len(results["tasks"]),
        "memo": len(results["memos"]),
        "idea": len(results["ideas"]),
        "clip": len(results["clips"]),
        "review": len(results["reviews"]),
        "resource": len(results["resources"]),
    }
    labels = {key: TYPE_LABELS[key] for key in counts}

    return SearchResponse(
        keyword=keyword,
        total=sum(counts.values()),
        counts={"labels": labels, "counts": counts},
        tasks=[TaskOut.model_validate(item) for item in results["tasks"]],
        memos=[MemoOut.model_validate(item) for item in results["memos"]],
        ideas=[IdeaOut.model_validate(item) for item in results["ideas"]],
        clips=[ClipOut.model_validate(item) for item in results["clips"]],
        reviews=[ReviewOut.model_validate(item) for item in results["reviews"]],
        resources=[ResourceOut.model_validate(item) for item in results["resources"]],
    )


@search_router.get("/search/links/{entry_type}/{entry_id}")
def search_links(entry_type: str, entry_id: int, db: Session = Depends(get_db)):
    """快捷查询某条目关联了什么（前端链接面板的轻量入口）。"""
    try:
        key = normalize_type(entry_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    from ..links_util import links_for

    return links_for(db, key, entry_id)


__all__ = ["tags_router", "search_router", "EntryLink"]

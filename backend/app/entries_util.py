"""跨类型条目的统一访问层。

待办 / 备忘 / 灵感 / 剪贴板 / 复盘 / 资源库在标签、搜索、归档、双向链接里
都需要被"同等对待"，这里集中处理类型到模型的映射与摘要生成。
"""
from datetime import datetime
from typing import Optional, Tuple

from sqlalchemy.orm import Session

from .models import (
    ENTRY_TYPES,
    ClipboardItem,
    DailyReview,
    Idea,
    Memo,
    Resource,
    Tag,
    Task,
)
from .schemas import EntryBrief, TagOut

TYPE_MODELS = {
    "task": Task,
    "memo": Memo,
    "idea": Idea,
    "clip": ClipboardItem,
    "review": DailyReview,
    "resource": Resource,
}

TYPE_LABELS = {
    "task": "待办",
    "memo": "备忘",
    "idea": "灵感",
    "clip": "剪贴板",
    "review": "复盘",
    "resource": "资源库",
}


def normalize_type(value: str) -> str:
    key = (value or "").strip().lower()
    if key not in ENTRY_TYPES:
        raise ValueError(f"不支持的内容类型：{value}")
    return key


def get_entry(db: Session, entry_type: str, entry_id: int):
    model = TYPE_MODELS.get(entry_type)
    if model is None:
        return None
    return db.get(model, entry_id)


def entry_title(entry_type: str, obj) -> str:
    if obj is None:
        return ""
    if entry_type == "task":
        return obj.title
    if entry_type == "memo":
        return obj.title
    if entry_type == "idea":
        return obj.content[:60] if obj.content else "灵感"
    if entry_type == "clip":
        if obj.title:
            return obj.title
        if obj.content:
            return obj.content[:60]
        return "截图" if obj.kind == "image" else "剪贴板条目"
    if entry_type == "review":
        return f"{obj.review_date} 复盘" if obj.review_date else "复盘"
    if entry_type == "resource":
        return obj.title
    return ""


def entry_preview(entry_type: str, obj) -> Optional[str]:
    if obj is None:
        return None
    if entry_type == "task":
        return obj.note
    if entry_type == "memo":
        return obj.content
    if entry_type == "idea":
        return obj.content
    if entry_type == "clip":
        return obj.content or obj.ocr_text
    if entry_type == "review":
        parts = [obj.done_summary, obj.blocked_summary, obj.new_thoughts]
        text = "\n".join([item for item in parts if item])
        return text or None
    if entry_type == "resource":
        return obj.content
    return None


def entry_tags(obj) -> list:
    return list(getattr(obj, "tags", []) or [])


def to_brief(entry_type: str, obj) -> EntryBrief:
    return EntryBrief(
        type=entry_type,
        id=obj.id,
        title=entry_title(entry_type, obj),
        preview=(entry_preview(entry_type, obj) or None),
        updated_at=getattr(obj, "updated_at", None) or getattr(obj, "created_at", None),
        created_at=getattr(obj, "created_at", None),
        archived_at=getattr(obj, "archived_at", None),
        done=getattr(obj, "done", None) if entry_type == "task" else None,
        kind=getattr(obj, "kind", None) if entry_type == "clip" else None,
        image_url=getattr(obj, "image_url", None) if entry_type == "clip" else None,
        tags=[TagOut.model_validate(tag) for tag in entry_tags(obj)],
    )


def set_archived(entry_type: str, obj, archived: bool) -> bool:
    """归档 / 恢复。返回是否发生了变化。"""
    if obj is None or not hasattr(obj, "archived_at"):
        return False
    if archived and obj.archived_at is None:
        obj.archived_at = datetime.utcnow()
        return True
    if not archived and obj.archived_at is not None:
        obj.archived_at = None
        return True
    return False


def entry_archive_time(obj) -> Optional[datetime]:
    return getattr(obj, "archived_at", None)


def tag_names(obj) -> Tuple[str, ...]:
    return tuple(tag.name for tag in entry_tags(obj))


__all__ = [
    "TYPE_LABELS",
    "TYPE_MODELS",
    "normalize_type",
    "get_entry",
    "entry_title",
    "entry_preview",
    "entry_tags",
    "to_brief",
    "set_archived",
    "entry_archive_time",
    "tag_names",
    "Tag",
]

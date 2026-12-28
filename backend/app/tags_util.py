"""标签解析 / 复用的公共逻辑。

标签对所有内容类型共用一套：待办、备忘、灵感、剪贴板、复盘、资源库。
"""
from typing import Iterable, List

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    ClipboardItem,
    DailyReview,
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

MAX_TAG_LENGTH = 32


def normalize_tag_names(names: Iterable[str] | None) -> List[str]:
    """去空、去重、截断长度，保持顺序。"""
    if not names:
        return []
    result: List[str] = []
    seen = set()
    for raw in names:
        if raw is None:
            continue
        name = str(raw).strip().lstrip("#")
        if not name:
            continue
        name = name[:MAX_TAG_LENGTH]
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(name)
    return result


def get_or_create_tags(db: Session, names: Iterable[str] | None) -> List[Tag]:
    tags: List[Tag] = []
    for name in normalize_tag_names(names):
        tag = db.execute(select(Tag).where(func.lower(Tag.name) == name.lower())).scalar_one_or_none()
        if tag is None:
            tag = Tag(name=name)
            db.add(tag)
            db.flush()
        tags.append(tag)
    return tags


def tag_ids_for(db: Session, name: str) -> List[int]:
    rows = db.execute(select(Tag.id).where(func.lower(Tag.name) == name.strip().lower())).scalars().all()
    return list(rows)


def collect_tag_stats(db: Session) -> List[dict]:
    tags = db.execute(select(Tag).order_by(Tag.name)).scalars().all()
    counters = {
        "task": dict(db.execute(select(task_tags.c.tag_id, func.count()).group_by(task_tags.c.tag_id)).all()),
        "memo": dict(db.execute(select(memo_tags.c.tag_id, func.count()).group_by(memo_tags.c.tag_id)).all()),
        "idea": dict(db.execute(select(idea_tags.c.tag_id, func.count()).group_by(idea_tags.c.tag_id)).all()),
        "clip": dict(db.execute(select(clip_tags.c.tag_id, func.count()).group_by(clip_tags.c.tag_id)).all()),
        "review": dict(db.execute(select(review_tags.c.tag_id, func.count()).group_by(review_tags.c.tag_id)).all()),
        "resource": dict(db.execute(select(resource_tags.c.tag_id, func.count()).group_by(resource_tags.c.tag_id)).all()),
    }

    stats = []
    for tag in tags:
        counts = {key: int(rows.get(tag.id, 0)) for key, rows in counters.items()}
        stats.append(
            {
                "id": tag.id,
                "name": tag.name,
                "color": tag.color,
                "task_count": counts["task"],
                "memo_count": counts["memo"],
                "idea_count": counts["idea"],
                "clip_count": counts["clip"],
                "review_count": counts["review"],
                "resource_count": counts["resource"],
                "total": sum(counts.values()),
            }
        )
    stats.sort(key=lambda item: (-item["total"], item["name"].lower()))
    return stats


__all__ = [
    "ClipboardItem",
    "DailyReview",
    "Idea",
    "Memo",
    "Resource",
    "Tag",
    "Task",
    "normalize_tag_names",
    "get_or_create_tags",
    "tag_ids_for",
    "collect_tag_stats",
]

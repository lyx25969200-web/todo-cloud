"""双向链接：任意两类条目之间的关联。

数据只存一条有向边（from -> to），查询时双向匹配：
    - 待办 A 关联了备忘 B，则备忘 B 的详情里也会出现待办 A
"""
from typing import List

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .entries_util import get_entry, to_brief
from .models import EntryLink
from .schemas import EntryBrief, LinkBundle, LinkOut


class LinkError(ValueError):
    """链接校验失败（端点不存在、自关联等）。"""


def create_link(
    db: Session,
    from_type: str,
    from_id: int,
    to_type: str,
    to_id: int,
    note: str | None = None,
) -> EntryLink:
    if from_type == to_type and from_id == to_id:
        raise LinkError("不能把条目关联到它自己")
    if get_entry(db, from_type, from_id) is None:
        raise LinkError("来源条目不存在")
    if get_entry(db, to_type, to_id) is None:
        raise LinkError("目标条目不存在")

    existing = db.execute(
        select(EntryLink).where(
            or_(
                (EntryLink.from_type == from_type)
                & (EntryLink.from_id == from_id)
                & (EntryLink.to_type == to_type)
                & (EntryLink.to_id == to_id),
                (EntryLink.from_type == to_type)
                & (EntryLink.from_id == to_id)
                & (EntryLink.to_type == from_type)
                & (EntryLink.to_id == from_id),
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        if note and existing.note != note:
            existing.note = note
        return existing

    link = EntryLink(
        from_type=from_type, from_id=from_id, to_type=to_type, to_id=to_id, note=note
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link


def delete_link(db: Session, link_id: int) -> bool:
    link = db.get(EntryLink, link_id)
    if link is None:
        return False
    db.delete(link)
    db.commit()
    return True


def remove_links_of(db: Session, entry_type: str, entry_id: int) -> int:
    """条目被删除时清理其两端链接。"""
    rows = db.execute(
        select(EntryLink).where(
            or_(
                (EntryLink.from_type == entry_type) & (EntryLink.from_id == entry_id),
                (EntryLink.to_type == entry_type) & (EntryLink.to_id == entry_id),
            )
        )
    ).scalars().all()
    for row in rows:
        db.delete(row)
    if rows:
        db.commit()
    return len(rows)


def links_for(db: Session, entry_type: str, entry_id: int) -> LinkBundle:
    rows = db.execute(
        select(EntryLink).where(
            or_(
                (EntryLink.from_type == entry_type) & (EntryLink.from_id == entry_id),
                (EntryLink.to_type == entry_type) & (EntryLink.to_id == entry_id),
            )
        )
    ).scalars().all()

    result: List[LinkOut] = []
    for row in rows:
        if row.from_type == entry_type and row.from_id == entry_id:
            other_type, other_id, direction = row.to_type, row.to_id, "out"
        else:
            other_type, other_id, direction = row.from_type, row.from_id, "in"
        target = get_entry(db, other_type, other_id)
        if target is None:
            continue
        brief: EntryBrief = to_brief(other_type, target)
        result.append(
            LinkOut(
                id=row.id,
                from_type=row.from_type,
                from_id=row.from_id,
                to_type=row.to_type,
                to_id=row.to_id,
                note=row.note,
                created_at=row.created_at,
                direction=direction,
                target=brief,
            )
        )

    result.sort(key=lambda item: (item.target.type, item.target.title))
    return LinkBundle(type=entry_type, id=entry_id, total=len(result), links=result)


def linked_briefs(db: Session, entry_type: str, entry_id: int) -> List[EntryBrief]:
    return [item.target for item in links_for(db, entry_type, entry_id).links]


__all__ = [
    "LinkError",
    "create_link",
    "delete_link",
    "remove_links_of",
    "links_for",
    "linked_briefs",
]

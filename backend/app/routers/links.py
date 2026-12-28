"""双向链接接口：待办 ↔ 备忘 ↔ 灵感 ↔ 其它类型的互相挂接。"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..entries_util import normalize_type
from ..links_util import LinkError, create_link, delete_link, links_for
from ..models import EntryLink
from ..schemas import LinkBundle, LinkCreate, LinkOut

router = APIRouter(prefix="/links", tags=["links"], dependencies=[Depends(get_current_user)])


@router.post("", response_model=LinkOut, status_code=status.HTTP_201_CREATED)
def add_link(payload: LinkCreate, db: Session = Depends(get_db)):
    try:
        link = create_link(
            db,
            normalize_type(payload.from_type),
            payload.from_id,
            normalize_type(payload.to_type),
            payload.to_id,
            payload.note,
        )
    except LinkError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    bundle = links_for(db, link.from_type, link.from_id)
    for item in bundle.links:
        if item.id == link.id:
            return item
    raise HTTPException(status_code=500, detail="链接已创建但读取失败")


@router.get("/{entry_type}/{entry_id}", response_model=LinkBundle)
def get_links(entry_type: str, entry_id: int, db: Session = Depends(get_db)):
    try:
        key = normalize_type(entry_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return links_for(db, key, entry_id)


@router.delete("/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_link(link_id: int, db: Session = Depends(get_db)):
    if db.get(EntryLink, link_id) is None:
        raise HTTPException(status_code=404, detail="链接不存在")
    delete_link(db, link_id)
    return None

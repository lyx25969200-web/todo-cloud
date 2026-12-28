"""快速临时剪贴板：临时网址、文本片段、手机截图，登录同一账号即可跨设备取用。"""
import os
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..models import ClipboardItem, Idea, Memo, Task
from ..ocr_util import engine_info, recognize_image
from ..schemas import (
    ClipCreate,
    ClipOut,
    ClipToIdeaRequest,
    ClipToMemoRequest,
    ClipToTaskRequest,
    ClipUpdate,
    IdeaOut,
    MemoOut,
    TaskOut,
)
from ..tags_util import get_or_create_tags, tag_ids_for

router = APIRouter(
    prefix="/clipboard", tags=["clipboard"], dependencies=[Depends(get_current_user)]
)

settings = get_settings()

ALLOWED_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
ALLOWED_MIME_PREFIX = "image/"


def _upload_dir() -> str:
    path = os.path.abspath(settings.upload_dir)
    os.makedirs(path, exist_ok=True)
    return path


def _to_out(item: ClipboardItem) -> ClipOut:
    return ClipOut.model_validate(item)


@router.get("", response_model=List[ClipOut])
def list_clips(
    db: Session = Depends(get_db),
    kind: Optional[str] = Query(default=None, pattern="^(text|url|image)$"),
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=32),
    pinned_only: bool = Query(default=False),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=200, ge=1, le=1000),
):
    stmt = select(ClipboardItem)
    if not include_archived:
        stmt = stmt.where(ClipboardItem.archived_at.is_(None))
    if kind:
        stmt = stmt.where(ClipboardItem.kind == kind)
    if pinned_only:
        stmt = stmt.where(ClipboardItem.pinned.is_(True))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                ClipboardItem.title.ilike(like),
                ClipboardItem.content.ilike(like),
                ClipboardItem.ocr_text.ilike(like),
            )
        )
    if tag:
        ids = tag_ids_for(db, tag)
        if not ids:
            return []
        stmt = stmt.where(ClipboardItem.tags.any(id=ids[0]))

    stmt = stmt.order_by(
        ClipboardItem.pinned.desc(), ClipboardItem.created_at.desc()
    ).limit(limit)
    return [_to_out(item) for item in db.execute(stmt).scalars().all()]


@router.get("/ocr/status")
def ocr_status():
    """前端据此提示"图片文字识别是否可用"。"""
    return engine_info()


@router.post("", response_model=ClipOut, status_code=status.HTTP_201_CREATED)
def create_clip(payload: ClipCreate, db: Session = Depends(get_db)):
    content = (payload.content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="内容不能为空")

    kind = payload.kind
    # 自动识别网址
    if kind == "text" and content.startswith(("http://", "https://")):
        kind = "url"

    item = ClipboardItem(
        kind=kind,
        title=(payload.title or "").strip() or None,
        content=content,
        ocr_status="skipped",
    )
    item.tags = get_or_create_tags(db, payload.tags)
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.post("/upload", response_model=ClipOut, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    title: Optional[str] = None,
    tags: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """上传手机截图，落盘 + 可选 OCR，电脑端即可查看与搜索其文字。"""
    filename = file.filename or "screenshot.png"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=400, detail=f"仅支持图片格式：{', '.join(sorted(ALLOWED_EXT))}")
    if file.content_type and not file.content_type.startswith(ALLOWED_MIME_PREFIX):
        raise HTTPException(status_code=400, detail="上传内容不是图片")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="文件为空")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413, detail=f"图片过大，最多 {settings.max_upload_mb} MB"
        )

    stored_name = f"{uuid.uuid4().hex}{ext}"
    abs_path = os.path.join(_upload_dir(), stored_name)
    with open(abs_path, "wb") as fp:
        fp.write(data)

    ocr_text, ocr_state = recognize_image(abs_path)

    item = ClipboardItem(
        kind="image",
        title=(title or "").strip() or filename,
        content=None,
        image_path=stored_name,
        image_url=f"{settings.upload_url_prefix}/{stored_name}",
        mime_type=file.content_type,
        file_size=len(data),
        ocr_text=ocr_text or None,
        ocr_status=ocr_state,
    )
    tag_list = [part for part in (tags or "").replace("，", ",").split(",") if part.strip()]
    item.tags = get_or_create_tags(db, tag_list)
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.post("/{clip_id}/ocr", response_model=ClipOut)
def redo_ocr(clip_id: int, db: Session = Depends(get_db)):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    if item.kind != "image" or not item.image_path:
        raise HTTPException(status_code=400, detail="只有图片条目支持文字识别")

    abs_path = os.path.join(_upload_dir(), item.image_path)
    text, state = recognize_image(abs_path)
    item.ocr_text = text or None
    item.ocr_status = state
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.patch("/{clip_id}", response_model=ClipOut)
def update_clip(
    clip_id: int,
    payload: ClipUpdate,
    db: Session = Depends(get_db),
):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")

    data = payload.model_dump(exclude_unset=True)
    if "title" in data:
        item.title = (data.get("title") or "").strip() or None
    if "content" in data:
        item.content = (data.get("content") or "").strip() or None
    if "pinned" in data:
        item.pinned = bool(data.get("pinned"))
    if "archived" in data:
        item.archived_at = datetime.utcnow() if data.get("archived") else None
    if "tags" in data and isinstance(data.get("tags"), list):
        item.tags = get_or_create_tags(db, data.get("tags"))
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.post("/{clip_id}/pin", response_model=ClipOut)
def toggle_pin(clip_id: int, db: Session = Depends(get_db)):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    item.pinned = not item.pinned
    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.delete("/{clip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_clip(clip_id: int, db: Session = Depends(get_db)):
    """删除条目。截图文件一并移除，避免磁盘堆积。"""
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    if item.image_path:
        abs_path = os.path.join(_upload_dir(), item.image_path)
        try:
            if os.path.exists(abs_path):
                os.remove(abs_path)
        except OSError:
            pass
    db.delete(item)
    db.commit()
    return None


# ---------------- 一键转成其它类型 ----------------
@router.post("/{clip_id}/to-task", response_model=TaskOut)
def clip_to_task(clip_id: int, payload: ClipToTaskRequest, db: Session = Depends(get_db)):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    title = (payload.title or "").strip() or (item.title or item.content or "剪贴板事项")
    task = Task(
        title=title[:200],
        priority=payload.priority,
        due_date=payload.due_date,
        note=payload.note or (item.content if item.kind != "image" else item.ocr_text),
    )
    task.tags = list(item.tags)
    db.add(task)
    db.commit()
    db.refresh(task)
    return TaskOut.model_validate(task)


@router.post("/{clip_id}/to-idea", response_model=IdeaOut)
def clip_to_idea(clip_id: int, payload: ClipToIdeaRequest, db: Session = Depends(get_db)):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    content = (payload.content or "").strip() or item.title or item.content or "剪贴板灵感"
    idea = Idea(content=content[:500])
    idea.tags = list(item.tags)
    db.add(idea)
    db.commit()
    db.refresh(idea)
    return IdeaOut.model_validate(idea)


@router.post("/{clip_id}/to-memo", response_model=MemoOut)
def clip_to_memo(clip_id: int, payload: ClipToMemoRequest, db: Session = Depends(get_db)):
    item = db.get(ClipboardItem, clip_id)
    if item is None:
        raise HTTPException(status_code=404, detail="条目不存在")
    title = (payload.title or "").strip() or item.title or "剪贴板备忘"
    body_parts = [item.content or ""]
    if item.image_url:
        body_parts.append(f"![截图]({item.image_url})")
    if item.ocr_text:
        body_parts.append(f"\n> 图片内文字：\n{item.ocr_text}")
    memo = Memo(title=title[:200], content="\n".join([part for part in body_parts if part]))
    memo.tags = list(item.tags)
    db.add(memo)
    db.commit()
    db.refresh(memo)
    return MemoOut.model_validate(memo)

"""Pydantic 请求 / 响应模型。"""
from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


# ---------------- 通用 ----------------
class ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------- 认证 ----------------
class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    username: str


class UserInfo(BaseModel):
    username: str


# ---------------- 标签 ----------------
class TagOut(ORMBase):
    id: int
    name: str
    color: Optional[str] = None


class TagStat(TagOut):
    task_count: int = 0
    memo_count: int = 0
    idea_count: int = 0
    clip_count: int = 0
    review_count: int = 0
    resource_count: int = 0
    total: int = 0


class TagCreate(BaseModel):
    name: str = Field(min_length=1, max_length=32)
    color: Optional[str] = Field(default=None, max_length=16)


class EntryBrief(BaseModel):
    """跨类型条目的统一摘要，用于标签详情 / 归档区 / 链接面板。"""

    type: str
    id: int
    title: str
    preview: Optional[str] = None
    updated_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    archived_at: Optional[datetime] = None
    done: Optional[bool] = None
    kind: Optional[str] = None
    image_url: Optional[str] = None
    tags: List[TagOut] = Field(default_factory=list)


class TagItemsResponse(BaseModel):
    tag: TagOut
    total: int
    items: List[EntryBrief] = Field(default_factory=list)


# ---------------- 待办 ----------------
class TaskBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    priority: int = Field(default=1, ge=0, le=2)
    due_date: Optional[date] = None
    note: Optional[str] = None
    tags: List[str] = Field(default_factory=list)


class TaskCreate(TaskBase):
    done: bool = False


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    done: Optional[bool] = None
    priority: Optional[int] = Field(default=None, ge=0, le=2)
    due_date: Optional[date] = None
    note: Optional[str] = None
    tags: Optional[List[str]] = None
    archived: Optional[bool] = None


class TaskOut(ORMBase):
    id: int
    title: str
    done: bool
    priority: int
    due_date: Optional[date] = None
    note: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    archived_at: Optional[datetime] = None
    tags: List[TagOut] = Field(default_factory=list)


# ---------------- 备忘录 ----------------
class MemoCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: Optional[str] = None
    tags: List[str] = Field(default_factory=list)


class MemoUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    content: Optional[str] = None
    tags: Optional[List[str]] = None
    archived: Optional[bool] = None


class MemoOut(ORMBase):
    id: int
    title: str
    content: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    archived_at: Optional[datetime] = None
    tags: List[TagOut] = Field(default_factory=list)


# ---------------- 灵感 ----------------
class IdeaCreate(BaseModel):
    content: str = Field(min_length=1, max_length=500)
    tags: List[str] = Field(default_factory=list)


class IdeaUpdate(BaseModel):
    content: Optional[str] = Field(default=None, min_length=1, max_length=500)
    tags: Optional[List[str]] = None
    archived: Optional[bool] = None


class IdeaOut(ORMBase):
    id: int
    content: str
    converted_task_id: Optional[int] = None
    created_at: datetime
    archived_at: Optional[datetime] = None
    tags: List[TagOut] = Field(default_factory=list)


class IdeaConvertRequest(BaseModel):
    title: Optional[str] = None
    priority: int = Field(default=1, ge=0, le=2)
    due_date: Optional[date] = None


# ---------------- 快速剪贴板 ----------------
class ClipCreate(BaseModel):
    """文本 / 网址条目；图片走 /clipboard/upload 上传。"""

    kind: str = Field(default="text", pattern="^(text|url|image)$")
    title: Optional[str] = Field(default=None, max_length=200)
    content: Optional[str] = None
    tags: List[str] = Field(default_factory=list)


class ClipUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    content: Optional[str] = None
    tags: Optional[List[str]] = None
    pinned: Optional[bool] = None
    archived: Optional[bool] = None


class ClipOut(ORMBase):
    id: int
    kind: str
    title: Optional[str] = None
    content: Optional[str] = None
    image_url: Optional[str] = None
    mime_type: Optional[str] = None
    file_size: Optional[int] = None
    ocr_text: Optional[str] = None
    ocr_status: str = "skipped"
    pinned: bool = False
    created_at: datetime
    updated_at: datetime
    archived_at: Optional[datetime] = None
    tags: List[TagOut] = Field(default_factory=list)


class ClipToTaskRequest(BaseModel):
    title: Optional[str] = None
    priority: int = Field(default=1, ge=0, le=2)
    due_date: Optional[date] = None
    note: Optional[str] = None


class ClipToIdeaRequest(BaseModel):
    content: Optional[str] = Field(default=None, max_length=500)


class ClipToMemoRequest(BaseModel):
    title: Optional[str] = None


# ---------------- 每日复盘 ----------------
class ReviewCreate(BaseModel):
    review_date: Optional[date] = None
    done_summary: Optional[str] = None
    blocked_summary: Optional[str] = None
    new_thoughts: Optional[str] = None
    mood: Optional[int] = Field(default=None, ge=1, le=5)
    tags: List[str] = Field(default_factory=list)


class ReviewUpdate(BaseModel):
    done_summary: Optional[str] = None
    blocked_summary: Optional[str] = None
    new_thoughts: Optional[str] = None
    mood: Optional[int] = Field(default=None, ge=1, le=5)
    tags: Optional[List[str]] = None
    archived: Optional[bool] = None


class ReviewOut(ORMBase):
    id: int
    review_date: date
    done_summary: Optional[str] = None
    blocked_summary: Optional[str] = None
    new_thoughts: Optional[str] = None
    mood: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    tags: List[TagOut] = Field(default_factory=list)


class ReviewTodayOut(BaseModel):
    """今天复盘页的聚合：已有复盘 + 当天完成概况，便于"边看边写"。"""

    review: Optional[ReviewOut] = None
    done_tasks: List[TaskOut] = Field(default_factory=list)
    active_tasks: List[TaskOut] = Field(default_factory=list)
    overdue_tasks: List[TaskOut] = Field(default_factory=list)
    ideas_today: List[IdeaOut] = Field(default_factory=list)


# ---------------- 资源库 ----------------
class ResourceCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="通用", max_length=50)
    content: Optional[str] = None
    url: Optional[str] = Field(default=None, max_length=800)
    is_template: bool = True
    tags: List[str] = Field(default_factory=list)


class ResourceUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=50)
    content: Optional[str] = None
    url: Optional[str] = Field(default=None, max_length=800)
    is_template: Optional[bool] = None
    tags: Optional[List[str]] = None
    archived: Optional[bool] = None


class ResourceOut(ORMBase):
    id: int
    title: str
    category: str
    content: Optional[str] = None
    url: Optional[str] = None
    is_template: bool = True
    use_count: int = 0
    created_at: datetime
    updated_at: datetime
    archived_at: Optional[datetime] = None
    tags: List[TagOut] = Field(default_factory=list)


class ResourceCategoryOut(BaseModel):
    category: str
    count: int


# ---------------- 双向链接 ----------------
class LinkCreate(BaseModel):
    from_type: str = Field(pattern="^(task|memo|idea|clip|review|resource)$")
    from_id: int
    to_type: str = Field(pattern="^(task|memo|idea|clip|review|resource)$")
    to_id: int
    note: Optional[str] = Field(default=None, max_length=200)


class LinkOut(BaseModel):
    id: int
    from_type: str
    from_id: int
    to_type: str
    to_id: int
    note: Optional[str] = None
    created_at: datetime
    direction: str = "out"  # out=当前条目指向对方，in=对方指向当前条目
    target: EntryBrief


class LinkBundle(BaseModel):
    type: str
    id: int
    total: int
    links: List[LinkOut] = Field(default_factory=list)


# ---------------- 归档 ----------------
class ArchiveItem(EntryBrief):
    archive_reason: str = "manual"  # manual=手动归档 done=已完成 overdue=过期


class ArchiveResponse(BaseModel):
    total: int
    counts: dict
    items: List[ArchiveItem] = Field(default_factory=list)


class ArchiveMutation(BaseModel):
    type: str = Field(pattern="^(task|memo|idea|clip|review|resource)$")
    id: int


class ArchiveBatchRequest(BaseModel):
    """批量归档 / 恢复；type 为 all 时对全部支持类型生效。"""

    type: str = Field(default="all")
    ids: List[ArchiveMutation] = Field(default_factory=list)


class AutoArchiveResponse(BaseModel):
    archived: int
    detail: dict


# ---------------- 搜索 ----------------
class SearchResponse(BaseModel):
    keyword: str
    total: int
    counts: dict
    tasks: List[TaskOut] = Field(default_factory=list)
    memos: List[MemoOut] = Field(default_factory=list)
    ideas: List[IdeaOut] = Field(default_factory=list)
    clips: List[ClipOut] = Field(default_factory=list)
    reviews: List[ReviewOut] = Field(default_factory=list)
    resources: List[ResourceOut] = Field(default_factory=list)


class StatsResponse(BaseModel):
    total_tasks: int
    active_tasks: int
    done_tasks: int
    overdue_tasks: int
    memos: int
    ideas: int
    clips: int = 0
    reviews: int = 0
    resources: int = 0
    archived: int = 0

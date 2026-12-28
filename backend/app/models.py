"""数据模型。

内容类型（统一标签 / 双向链接 / 全文搜索 / 归档共用）：
    task      待办任务
    memo      备忘录
    idea      灵感速记
    clip      快速临时剪贴板（网址 / 文本 / 截图）
    review    每日复盘
    resource  资源库模板
"""
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base

# 可被标签 / 链接引用的内容类型
ENTRY_TYPES = ("task", "memo", "idea", "clip", "review", "resource")


def _now() -> datetime:
    return datetime.utcnow()


# ---------------- 标签多对多关联表 ----------------
task_tags = Table(
    "task_tags",
    Base.metadata,
    Column("task_id", Integer, ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

memo_tags = Table(
    "memo_tags",
    Base.metadata,
    Column("memo_id", Integer, ForeignKey("memos.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

idea_tags = Table(
    "idea_tags",
    Base.metadata,
    Column("idea_id", Integer, ForeignKey("ideas.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

clip_tags = Table(
    "clip_tags",
    Base.metadata,
    Column("clip_id", Integer, ForeignKey("clipboard_items.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

review_tags = Table(
    "review_tags",
    Base.metadata,
    Column("review_id", Integer, ForeignKey("daily_reviews.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

resource_tags = Table(
    "resource_tags",
    Base.metadata,
    Column("resource_id", Integer, ForeignKey("resources.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Tag(Base):
    __tablename__ = "tags"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(32), unique=True, nullable=False, index=True)
    color = Column(String(16), nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False)


class Task(Base):
    """待办任务。"""

    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    done = Column(Boolean, default=False, nullable=False, index=True)
    priority = Column(Integer, default=1, nullable=False)  # 0=低 1=中 2=高
    due_date = Column(Date, nullable=True)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False, index=True)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=task_tags, lazy="selectin", passive_deletes=True)

    __table_args__ = (Index("ix_tasks_done_due", "done", "due_date"),)


class Memo(Base):
    """备忘录：标题 + 正文。"""

    __tablename__ = "memos"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    content = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False, index=True)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=memo_tags, lazy="selectin", passive_deletes=True)


class Idea(Base):
    """灵感速记：一句话记录，可一键转待办。"""

    __tablename__ = "ideas"

    id = Column(Integer, primary_key=True, index=True)
    content = Column(String(500), nullable=False)
    converted_task_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False, index=True)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=idea_tags, lazy="selectin", passive_deletes=True)


class ClipboardItem(Base):
    """快速临时剪贴板：临时网址、文本片段、手机截图，登录同一账号即可在电脑端取用。"""

    __tablename__ = "clipboard_items"

    id = Column(Integer, primary_key=True, index=True)
    kind = Column(String(16), default="text", nullable=False, index=True)  # text / url / image
    title = Column(String(200), nullable=True)
    content = Column(Text, nullable=True)          # 文本内容或网址
    image_path = Column(String(500), nullable=True)  # 相对 upload_dir 的文件名
    image_url = Column(String(500), nullable=True)   # 可直接访问的 URL
    mime_type = Column(String(100), nullable=True)
    file_size = Column(Integer, nullable=True)
    ocr_text = Column(Text, nullable=True)          # 图片内文字，参与全文搜索
    ocr_status = Column(String(24), default="skipped", nullable=False)  # done/skipped/unavailable/failed
    pinned = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, default=_now, nullable=False, index=True)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=clip_tags, lazy="selectin", passive_deletes=True)


class DailyReview(Base):
    """每日复盘：今天完成了什么、卡在哪里、冒出的新想法。"""

    __tablename__ = "daily_reviews"

    id = Column(Integer, primary_key=True, index=True)
    review_date = Column(Date, default=date.today, nullable=False, unique=True, index=True)
    done_summary = Column(Text, nullable=True)      # 今天完成了什么
    blocked_summary = Column(Text, nullable=True)   # 卡在哪里
    new_thoughts = Column(Text, nullable=True)      # 新想法
    mood = Column(Integer, nullable=True)           # 1-5
    created_at = Column(DateTime, default=_now, nullable=False)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=review_tags, lazy="selectin", passive_deletes=True)


class Resource(Base):
    """资源库：常用模板（面试自我介绍、调研提纲、家教教案…）。"""

    __tablename__ = "resources"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(50), default="通用", nullable=False, index=True)
    content = Column(Text, nullable=True)
    url = Column(String(800), nullable=True)
    is_template = Column(Boolean, default=True, nullable=False)
    use_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=_now, nullable=False, index=True)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
    archived_at = Column(DateTime, nullable=True, index=True)

    tags = relationship("Tag", secondary=resource_tags, lazy="selectin", passive_deletes=True)


class EntryLink(Base):
    """双向链接：任意两类条目之间的关联（如待办 ↔ 备忘录 / 灵感）。

    只存一条有向边，查询时双向匹配，天然具备"双向"语义。
    """

    __tablename__ = "entry_links"

    id = Column(Integer, primary_key=True, index=True)
    from_type = Column(String(16), nullable=False, index=True)
    from_id = Column(Integer, nullable=False, index=True)
    to_type = Column(String(16), nullable=False, index=True)
    to_id = Column(Integer, nullable=False, index=True)
    note = Column(String(200), nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False)

    __table_args__ = (
        UniqueConstraint("from_type", "from_id", "to_type", "to_id", name="uq_entry_links"),
    )

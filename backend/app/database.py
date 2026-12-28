"""数据库连接：同一套代码通过 DATABASE_URL 在 SQLite / PostgreSQL 间切换。

生产部署（Render + Supabase）只用 PostgreSQL；SQLite 仅保留给本地开发与单机试用。

为什么要在这里做 URL 规范化：Supabase 控制台复制出来的连接串是 ``postgresql://...``，
SQLAlchemy 见到这个前缀会默认去加载 **psycopg2** 驱动，而本项目依赖的是 **psycopg 3**
（``psycopg[binary]``）。不改写前缀的话，容器一启动就会报
``ModuleNotFoundError: No module named 'psycopg2'``。这里统一改写为
``postgresql+psycopg://``，用户直接把 Supabase 的连接串贴进环境变量即可。
"""
import logging
import os
import time
from urllib.parse import urlsplit, urlunsplit

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import get_settings

settings = get_settings()
logger = logging.getLogger("todo_cloud.database")


def normalize_database_url(url: str) -> str:
    """把各种写法的连接串统一成本项目可用的形式。

    - 空值 / 未设置            -> 本地 SQLite 文件（仅开发兜底）
    - postgres://              -> postgresql+psycopg://   （部分平台用这个旧前缀）
    - postgresql://            -> postgresql+psycopg://   （Supabase 复制出来的样子）
    - postgresql+psycopg2://   -> postgresql+psycopg://   （镜像里没装 psycopg2）
    """
    raw = (url or "").strip()
    if not raw:
        return "sqlite:///./data/todo.db"
    if raw.startswith("postgres://"):
        raw = "postgresql://" + raw[len("postgres://") :]
    if raw.startswith("postgresql://"):
        raw = "postgresql+psycopg://" + raw[len("postgresql://") :]
    if raw.startswith("postgresql+psycopg2://"):
        raw = "postgresql+psycopg://" + raw[len("postgresql+psycopg2://") :]
    return raw


def mask_database_url(url: str) -> str:
    """日志用：隐藏连接串里的密码，避免明文写进 Render 日志。"""
    try:
        parts = urlsplit(url)
    except ValueError:
        return "<无法解析的 DATABASE_URL>"
    if not parts.password:
        return url
    netloc = parts.netloc.replace(f":{parts.password}@", ":***@", 1)
    return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))


DATABASE_URL = normalize_database_url(settings.database_url)


# psycopg 3 会把连接串里的 query 参数原样交给 libpq，遇到 libpq 不认识的参数会直接报
# ``invalid connection option "xxx"``，容器一启动就挂。不同平台复制出来的连接串常常带
# 自己的私有参数（例如 Supabase 的 ``?pgbouncer=true``、某些托管商的 ``?ssl=true``），
# 所以这里只保留 libpq 真正认识的参数，其余丢弃并打印一条警告。
_LIBPQ_QUERY_PARAMS = {
    "sslmode",
    "sslrootcert",
    "sslcert",
    "sslkey",
    "sslcrl",
    "sslsni",
    "channel_binding",
    "connect_timeout",
    "application_name",
    "fallback_application_name",
    "options",
    "target_session_attrs",
    "keepalives",
    "keepalives_idle",
    "keepalives_interval",
    "keepalives_count",
    "client_encoding",
    "gssencmode",
    "requirepeer",
    "service",
}


def strip_unsupported_pg_params(url: str) -> tuple[str, list[str]]:
    """剔除 libpq 不认识的连接参数，返回 (清理后的连接串, 被剔除的参数名)。

    对 SQLite 或无法解析的连接串原样返回。
    """
    try:
        parsed = make_url(url)
    except Exception:  # noqa: BLE001  连接串写错时交给 create_engine 报原始错误
        return url, []
    if not parsed.get_backend_name().startswith("postgres"):
        return url, []
    query = dict(parsed.query or {})
    dropped = sorted(k for k in query if k.lower() not in _LIBPQ_QUERY_PARAMS)
    if not dropped:
        return url, []
    kept = {k: v for k, v in query.items() if k.lower() in _LIBPQ_QUERY_PARAMS}
    return parsed.set(query=kept).render_as_string(hide_password=False), dropped


DATABASE_URL, DROPPED_PG_PARAMS = strip_unsupported_pg_params(DATABASE_URL)
_USE_PGBOUNCER = "pgbouncer" in DROPPED_PG_PARAMS

IS_SQLITE = DATABASE_URL.startswith("sqlite")
IS_POSTGRES = DATABASE_URL.startswith("postgresql")

if DROPPED_PG_PARAMS:
    logger.warning(
        "DATABASE_URL 中以下参数不是 PostgreSQL/libpq 支持的参数，已忽略：%s",
        ", ".join(DROPPED_PG_PARAMS),
    )

connect_args = {}
engine_kwargs = {"pool_pre_ping": True, "future": True}

if IS_SQLITE:
    # SQLite：确保目录存在 + 允许跨线程访问（check_same_thread 只对 SQLite 有意义，
    # 绝不能传给 PostgreSQL，否则 psycopg 会因未知参数直接连接失败）
    db_path = DATABASE_URL.split("sqlite:///")[-1]
    if db_path and db_path != ":memory:":
        abs_dir = os.path.dirname(os.path.abspath(db_path))
        if abs_dir:
            os.makedirs(abs_dir, exist_ok=True)
    connect_args = {"check_same_thread": False}
else:
    # PostgreSQL（Supabase / 自建）连接参数
    host = (urlsplit(DATABASE_URL).hostname or "").lower()
    connect_args = {"connect_timeout": 10, "application_name": "todo-cloud"}
    if host.endswith("-pooler") or "-pooler." in host or _USE_PGBOUNCER:
        # 连接池端点（PgBouncer transaction 模式）不兼容 prepared statements，
        # 关掉 psycopg3 的自动 prepare，否则会出现 "prepared statement already exists"
        # （连接串里带了 pgbouncer=true 的托管商同理）。
        # 注意：Supabase 的 Session Pooler 主机名形如 "...1.pooler.supabase.com"，不含 "-pooler"，
        # 不会命中这里；本项目首选用 Session Pooler（5432），因此不需要关闭预处理语句。
        connect_args["prepare_threshold"] = None
    engine_kwargs.update(
        {
            # 免费套餐连接数很紧（Session Pooler 端同样有上限），池子开小一点
            "pool_size": 3,
            "max_overflow": 2,
            "pool_timeout": 15,
            # 云库 / Pooler 侧会回收长时间空闲的连接，池子里定期换新，避免复用已断开的连接
            "pool_recycle": 280,
        }
    )

engine = create_engine(DATABASE_URL, connect_args=connect_args, **engine_kwargs)


if IS_SQLITE:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):  # noqa: ANN001
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(
    bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
)
Base = declarative_base()


def get_db():
    """FastAPI 依赖：每个请求一个会话。"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(retries: int = 3, delay_seconds: float = 3.0) -> None:
    """建表（首次启动自动执行，无需手动迁移）。

    Supabase 免费库被暂停（Pause）后恢复、或容器冷启动时，第一条连接可能要等几秒甚至超时，
    所以这里对建表做有限次重试，避免第一次冷启动就部署失败。
    """
    from . import models  # noqa: F401  确保模型已注册

    last_error = None
    for attempt in range(1, max(1, retries) + 1):
        try:
            Base.metadata.create_all(bind=engine)
            return
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            if attempt >= max(1, retries):
                break
            time.sleep(delay_seconds)
    assert last_error is not None
    raise last_error

"""FastAPI 应用入口。

本地：uvicorn app.main:app --reload
容器：Dockerfile 中同样以 uvicorn 启动
"""
import logging
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .database import DATABASE_URL, init_db, mask_database_url
from .routers import api_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("todo-cloud")

settings = get_settings()

app = FastAPI(
    title=f"{settings.app_name} API",
    version="1.0.0",
    description="个人待办 / 备忘录 / 灵感速记，单用户 JWT 认证，支持 SQLite 与 PostgreSQL。",
    docs_url=f"{settings.api_prefix}/docs",
    redoc_url=None,
    openapi_url=f"{settings.api_prefix}/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.api_prefix)

# ---------------- 剪贴板截图等上传文件的静态访问 ----------------
# 必须在 SPA 的 "/" 挂载之前注册，否则会被前端路由吞掉
UPLOAD_DIR = Path(settings.upload_dir).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount(settings.upload_url_prefix, StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


@app.on_event("startup")
def on_startup() -> None:
    # 自动建表：首次在 Render 上启动（或 Supabase 侧连接较慢时）都会走这里，
    # 内部带有限次重试，避免冷启动第一条连接超时直接让部署失败。
    init_db()
    logger.info("数据库已就绪：%s", mask_database_url(DATABASE_URL))
    if settings.secret_key in ("dev-secret-change-me", "please-change-me-in-production", ""):
        logger.warning("SECRET_KEY 仍为默认值，正式部署请通过环境变量更换！")
    if not settings.admin_password and not settings.admin_password_hash:
        logger.warning("未设置 ADMIN_PASSWORD / ADMIN_PASSWORD_HASH，登录接口会返回 503。")


@app.get(f"{settings.api_prefix}/health", tags=["meta"])
def health():
    # Render 的 Health Check Path 就配这个地址；只做存活判断，不查库，
    # 避免数据库连接慢（如 Supabase 暂停后恢复）把健康检查拖到超时。
    return {"status": "ok", "app": settings.app_name, "version": app.version}


# ---------------- 可选的单容器前端托管 ----------------
STATIC_DIR = Path(settings.static_dir).resolve()


class SPAStaticFiles(StaticFiles):
    """静态资源命中不了时回退到 index.html，交给前端路由处理。"""

    async def get_response(self, path: str, scope):  # noqa: ANN001
        try:
            return await super().get_response(path, scope)
        except Exception:
            index = STATIC_DIR / "index.html"
            if index.exists():
                return FileResponse(index)
            raise


if settings.serve_static and STATIC_DIR.is_dir() and (STATIC_DIR / "index.html").exists():
    app.mount("/", SPAStaticFiles(directory=str(STATIC_DIR), html=True), name="static")
    logger.info("已挂载前端静态目录：%s", STATIC_DIR)
else:

    @app.get("/", include_in_schema=False)
    def root():
        return JSONResponse(
            {
                "app": settings.app_name,
                "docs": f"{settings.api_prefix}/docs",
                "message": "前端未打包到后端静态目录，开发模式请访问 Vite 服务（默认 http://localhost:5173）。",
            }
        )

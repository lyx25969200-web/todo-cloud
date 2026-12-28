"""应用配置。

所有敏感信息（账号、密码、密钥）一律通过环境变量注入，代码中不出现明文。
"""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ---------- 基础 ----------
    app_name: str = "Todo Cloud"
    api_prefix: str = "/api"
    debug: bool = False

    # ---------- 认证 ----------
    secret_key: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 天

    # 单用户登录：账号/密码从环境变量读取
    admin_username: str = "admin"
    admin_password: str = ""          # 明文密码（仅存于环境变量）
    admin_password_hash: str = ""     # 可选，优先级高于明文；格式见 scripts/make_password_hash.py

    # ---------- 数据库 ----------
    # 生产（Render + Supabase）必须通过环境变量设成 PostgreSQL 连接串，例如：
    #   postgresql://postgres.<project-ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
    # 直接贴 Supabase 控制台（Connect → Session pooler）的串即可，数据库层会自动改写驱动前缀为 postgresql+psycopg。
    # 注意：不要用 db.<project-ref>.supabase.co 直连地址（仅 IPv6，Render 不可达）。
    # 留空则回退到本地 SQLite 文件（仅供开发/单机试用，Render 免费实例无持久盘，重启即丢）。
    database_url: str = ""

    # ---------- 跨域 ----------
    cors_origins: str = "*"

    # ---------- 静态前端 ----------
    # 若把前端构建产物放在后端同级 static 目录，可单容器部署
    serve_static: bool = True
    static_dir: str = "static"

    # ---------- 剪贴板附件（网址 / 截图） ----------
    # 截图与附件保存在磁盘，数据库只存相对路径，便于容器挂卷持久化
    upload_dir: str = "data/uploads"
    upload_url_prefix: str = "/uploads"
    max_upload_mb: int = 8

    # ---------- 图片文字识别（全文搜索图片内文字） ----------
    # 开启后会用 pytesseract 解析截图文字；未安装 tesseract 时自动降级，不影响其它功能
    ocr_enabled: bool = True
    ocr_lang: str = "chi_sim+eng"
    ocr_max_chars: int = 4000

    # ---------- 归档 ----------
    # 灵感速记超过该天数自动进入归档区（0 表示不自动归档灵感）
    idea_archive_days: int = 30
    # 已完成待办是否在归档区展示（True 表示归档区会聚合已完成待办）
    archive_done_tasks: bool = True

    @property
    def cors_origin_list(self) -> List[str]:
        raw = (self.cors_origins or "*").strip()
        if raw == "*":
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()]

    @property
    def password_hash_enabled(self) -> bool:
        return bool(self.admin_password_hash.strip())

    @property
    def max_upload_bytes(self) -> int:
        return max(1, self.max_upload_mb) * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()

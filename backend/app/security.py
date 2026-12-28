"""密码校验与 JWT 签发。"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt

from .config import get_settings

settings = get_settings()

PBKDF2_ITERATIONS = 260_000


class AuthConfigError(RuntimeError):
    pass


# ---------------- 密码 ----------------
def pbkdf2_hash(password: str, iterations: int = PBKDF2_ITERATIONS, salt: Optional[str] = None) -> str:
    """生成 pbkdf2_sha256$iterations$salt$hash 格式的哈希。"""
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${digest.hex()}"


def pbkdf2_verify(password: str, encoded: str) -> bool:
    try:
        algo, iterations, salt, digest = encoded.split("$")
        if algo != "pbkdf2_sha256":
            return False
        calc = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iterations)
        ).hex()
        return hmac.compare_digest(calc, digest)
    except Exception:
        return False


def verify_credentials(username: str, password: str) -> bool:
    """校验单用户账号密码；两者均来自环境变量。"""
    if not settings.admin_password and not settings.admin_password_hash:
        raise AuthConfigError(
            "未配置登录密码：请设置环境变量 ADMIN_PASSWORD 或 ADMIN_PASSWORD_HASH"
        )
    if not hmac.compare_digest(username.strip(), settings.admin_username):
        return False
    if settings.admin_password_hash:
        return pbkdf2_verify(password, settings.admin_password_hash.strip())
    return hmac.compare_digest(password, settings.admin_password)


# ---------------- JWT ----------------
def create_access_token(subject: str) -> tuple[str, int]:
    """返回 (token, 有效秒数)。"""
    expires_in = int(settings.access_token_expire_minutes) * 60
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_in)).timestamp()),
        "typ": "access",
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)
    return token, expires_in


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])

"""认证路由。"""
import time
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..config import get_settings
from ..deps import get_current_user
from ..schemas import LoginRequest, TokenResponse, UserInfo
from ..security import AuthConfigError, create_access_token, verify_credentials

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

# 简易登录失败限流：同一来源 5 分钟内失败超过 10 次则暂时锁定
_FAIL_WINDOW = 300
_FAIL_LIMIT = 10
_failures: dict[str, list[float]] = defaultdict(list)


def _client_key(request) -> str:  # noqa: ANN001
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _check_rate_limit(key: str) -> None:
    now = time.time()
    records = [ts for ts in _failures[key] if now - ts < _FAIL_WINDOW]
    _failures[key] = records
    if len(records) >= _FAIL_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="登录失败次数过多，请稍后再试",
        )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request):
    key = _client_key(request)
    _check_rate_limit(key)

    try:
        ok = verify_credentials(payload.username, payload.password)
    except AuthConfigError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    if not ok:
        _failures[key].append(time.time())
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="账号或密码错误",
        )

    _failures.pop(key, None)
    token, expires_in = create_access_token(settings.admin_username)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        username=settings.admin_username,
    )


@router.get("/me", response_model=UserInfo)
def me(username: str = Depends(get_current_user)):
    return UserInfo(username=username)

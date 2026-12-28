"""图片文字识别（OCR）工具。

目标：让"全文搜索"能命中截图里的文字。
实现：优先使用 pytesseract + Pillow；未安装 tesseract 引擎时自动降级，
      不影响截图上传与展示，只把 ocr_status 标记为 unavailable。
"""
from __future__ import annotations

import logging
import os
import shutil
from typing import Tuple

from .config import get_settings

logger = logging.getLogger("todo-cloud.ocr")
settings = get_settings()

_engine_ready: bool | None = None
_engine_error: str = ""


def engine_available() -> bool:
    """探测 OCR 引擎是否可用（结果缓存，避免每次都 try-import）。"""
    global _engine_ready, _engine_error
    if _engine_ready is not None:
        return _engine_ready
    if not settings.ocr_enabled:
        _engine_ready = False
        _engine_error = "配置中已关闭 OCR（OCR_ENABLED=false）"
        return False
    try:
        import pytesseract  # noqa: F401
        from PIL import Image  # noqa: F401
    except Exception as exc:  # pragma: no cover - 依赖缺失时才触发
        _engine_ready = False
        _engine_error = f"缺少 Python 依赖：{exc}"
        return False

    # Windows 上通常需要显式指向 tesseract.exe
    cmd = settings_engine_cmd()
    if cmd:
        try:
            import pytesseract

            pytesseract.pytesseract.tesseract_cmd = cmd
        except Exception:  # pragma: no cover
            pass

    if shutil.which("tesseract") is None and not cmd:
        _engine_ready = False
        _engine_error = "未找到 tesseract 可执行文件（可设置 TESSERACT_CMD 环境变量）"
        return False

    _engine_ready = True
    _engine_error = ""
    return True


def settings_engine_cmd() -> str:
    return os.environ.get("TESSERACT_CMD", "").strip()


def engine_info() -> dict:
    ok = engine_available()
    return {
        "enabled": bool(settings.ocr_enabled),
        "available": ok,
        "lang": settings.ocr_lang,
        "reason": "" if ok else _engine_error,
    }


def recognize_image(abs_path: str) -> Tuple[str, str]:
    """识别图片文字。

    返回 (text, status)：
        status = done / skipped / unavailable / failed
    """
    if not abs_path or not os.path.exists(abs_path):
        return "", "failed"
    if not engine_available():
        return "", "unavailable"
    try:
        import pytesseract
        from PIL import Image

        with Image.open(abs_path) as image:
            # 截图通常文字较小，放大 2 倍可显著提升识别率
            if max(image.size) < 1600:
                scale = 2
                image = image.resize((image.width * scale, image.height * scale))
            text = pytesseract.image_to_string(image, lang=settings.ocr_lang)
    except Exception as exc:  # pragma: no cover
        logger.warning("OCR 识别失败：%s", exc)
        return "", "failed"
    cleaned = "\n".join(line.strip() for line in (text or "").splitlines() if line.strip())
    cleaned = cleaned[: settings.ocr_max_chars]
    return cleaned, "done"


__all__ = ["engine_available", "engine_info", "recognize_image"]

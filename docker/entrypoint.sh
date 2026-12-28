#!/bin/sh
# ============================================================
#  Todo Cloud 容器入口
#  职责：把平台注入的 $PORT 交给 uvicorn；提示无持久盘风险。
# ============================================================
set -eu

PORT="${PORT:-8000}"

# 上传目录需要在容器内可写（免费实例无持久盘，容器重建后附件会丢）
if [ -n "${UPLOAD_DIR:-}" ]; then
    mkdir -p "$UPLOAD_DIR" 2>/dev/null || echo "[entrypoint] 警告：UPLOAD_DIR=$UPLOAD_DIR 创建失败，附件上传可能不可用"
fi

case "${DATABASE_URL:-}" in
    sqlite:*)
        echo "[entrypoint] 警告：DATABASE_URL 指向 SQLite。Render 免费实例无持久盘，容器重建/重新部署后数据会全部丢失，生产请改用 Supabase PostgreSQL。"
        ;;
    postgresql*)
        echo "[entrypoint] 数据库：PostgreSQL"
        ;;
    "")
        echo "[entrypoint] 警告：未设置 DATABASE_URL，将回退到容器内 SQLite（数据不持久）。"
        ;;
    *)
        echo "[entrypoint] 警告：DATABASE_URL 前缀无法识别，按原样交给 SQLAlchemy。"
        ;;
esac

echo "[entrypoint] 启动 Todo Cloud，监听端口：$PORT"
exec uvicorn app.main:app \
    --host 0.0.0.0 \
    --port "$PORT" \
    --workers 1 \
    --proxy-headers \
    --forwarded-allow-ips "*" \
    --no-server-header \
    --timeout-keep-alive 65

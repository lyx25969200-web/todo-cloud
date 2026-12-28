# syntax=docker/dockerfile:1
# ============================================================
#  Todo Cloud —— 单容器镜像（前端构建产物 + FastAPI 后端）
#  目标平台：Render Web Service（Docker / Free 实例）+ Supabase PostgreSQL（Free，Session Pooler）
#
#  本地构建与运行：
#    docker build -t todo-cloud .
#    docker run --rm -p 8000:8000 --env-file .env.production todo-cloud
#
#  平台部署：Render 会自动注入 $PORT，容器入口脚本读取该变量监听，
#  不要在这里把端口写死成 8000。
# ============================================================

# ---------- 阶段 1：构建前端静态资源 ----------
FROM node:20-alpine AS frontend-builder
WORKDIR /web
# 依赖清单单独拷贝，改动源码时可复用 npm 层缓存
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- 阶段 2：Python 运行时 ----------
FROM python:3.11-slim AS runtime

# PORT 只是本地默认值，Render 会用自己注入的 PORT 覆盖它
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8000 \
    SERVE_STATIC=true \
    STATIC_DIR=/app/static \
    UPLOAD_DIR=/app/uploads \
    OCR_ENABLED=false \
    TZ=Asia/Shanghai

WORKDIR /app

# 可选：把 Tesseract OCR 引擎打进镜像（默认关闭：镜像更小，免费实例 512MB 内存也吃不下）
#   需要时：docker build --build-arg INSTALL_OCR=true -t todo-cloud .
ARG INSTALL_OCR=false
RUN if [ "$INSTALL_OCR" = "true" ]; then \
        apt-get update && \
        apt-get install -y --no-install-recommends \
            tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-eng && \
        rm -rf /var/lib/apt/lists/*; \
    fi

# Python 依赖先装，利用层缓存
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# 应用代码与入口脚本
COPY backend/app ./app
COPY backend/scripts ./scripts
COPY docker/entrypoint.sh ./entrypoint.sh

# 前端构建产物 -> 由 FastAPI 直接托管（无需 Nginx，单容器即可访问页面）
COPY --from=frontend-builder /web/dist ./static

# 非 root 运行：建运行用户，并把所有需要写入的目录交给他
# （Render 免费实例无持久盘：/app/data、/app/uploads 只存活于当前容器）
RUN groupadd --gid 10001 app \
    && useradd --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app \
    && mkdir -p /app/data /app/uploads \
    && sed -i 's/\r$//' /app/entrypoint.sh \
    && chmod +x /app/entrypoint.sh \
    && chown -R app:app /app

USER app

# Render 以 $PORT 注入实际端口，EXPOSE 仅作本地映射与元数据提示
EXPOSE 8000

# 容器内健康检查（Render 的平台健康检查走 HTTP，不依赖这一条）
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:%s/api/health' % os.environ.get('PORT','8000'), timeout=4).read()"

CMD ["./entrypoint.sh"]

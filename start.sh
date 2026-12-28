#!/usr/bin/env bash
# 待办清单 · 一键启动（Linux / macOS）
# 用法： ./start.sh [端口]     默认 8000
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${1:-8000}"
cd "$ROOT"

step() { printf '\n==> %s\n' "$1"; }

# ---------- 1. 后端 .env ----------
if [ ! -f backend/.env ]; then
  step "生成 backend/.env（随机密钥与密码）"
  SECRET="$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')"
  PASS="$(python3 -c 'import secrets;print(secrets.token_urlsafe(9))')"
  sed -e "s|^SECRET_KEY=.*|SECRET_KEY=${SECRET}|" \
      -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=${PASS}|" \
      backend/.env.example > backend/.env
  echo "    登录账号：admin"
  echo "    登录密码：${PASS}"
  echo "    （已写入 backend/.env，可自行修改）"
fi

# ---------- 2. 虚拟环境与后端依赖 ----------
if [ ! -d .venv ]; then
  step "创建 Python 虚拟环境 .venv"
  python3 -m venv .venv
fi

step "安装后端依赖"
./.venv/bin/python -m pip install --upgrade pip --quiet
./.venv/bin/python -m pip install -r backend/requirements.txt --quiet

# ---------- 3. 前端构建 ----------
if [ "${SKIP_BUILD:-0}" != "1" ]; then
  step "安装前端依赖并构建"
  (
    cd frontend
    [ -d node_modules ] || npm install --no-audit --no-fund
    npm run build
  )
  rm -rf backend/static
  mkdir -p backend/static
  cp -R frontend/dist/. backend/static/
elif [ ! -f backend/static/index.html ]; then
  echo ""
  echo "[提示] SKIP_BUILD=1 但 backend/static 下没有 index.html，浏览器只会看到接口说明。"
  echo "       去掉 SKIP_BUILD 重新运行一次即可生成前端页面。"
fi

# ---------- 4. OCR 引擎检测（可选，仅影响"搜索图片内文字"）----------
step "检测 OCR 引擎（可选）"
if command -v tesseract >/dev/null 2>&1; then
  echo "    检测到 Tesseract：$(tesseract --version 2>&1 | head -n 1)"
else
  echo "    [提示] 未检测到 tesseract：截图上传、网址收藏仍可用，但「搜索图片内文字」不可用。"
  echo "           Debian/Ubuntu： sudo apt install -y tesseract-ocr tesseract-ocr-chi-sim"
  echo "           macOS：         brew install tesseract tesseract-lang"
fi

# ---------- 5. 启动 ----------
step "启动服务：http://localhost:${PORT}"
echo "   手机与电脑在同一局域网时，用 http://<电脑局域网IP>:${PORT} 访问"
echo "   按 Ctrl+C 停止"
cd backend
exec ../.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT}"

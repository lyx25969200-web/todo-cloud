---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d2198a13528c9234b49e3d16f9437b6c_6cd42029025a11f2b8f452540038ca45
    ReservedCode1: yI9EF4xp622MlU3TZJr+6St+1zHFuCcIy/+Dc90ogK/k5M4U+56rJpKlHpsQHlfXmcr4HNo459f3pYugmxw07y94w1rxtNE5WHFvkCg/JJIvtJ3L67ssHZ2VM9r6QTVl4zaqxSI8hB9S9cYqiXwYXtXwbYZpQntr9Qdy3SGqIOupXZpeKErIT8o7ppY=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d2198a13528c9234b49e3d16f9437b6c_6cd42029025a11f2b8f452540038ca45
    ReservedCode2: yI9EF4xp622MlU3TZJr+6St+1zHFuCcIy/+Dc90ogK/k5M4U+56rJpKlHpsQHlfXmcr4HNo459f3pYugmxw07y94w1rxtNE5WHFvkCg/JJIvtJ3L67ssHZ2VM9r6QTVl4zaqxSI8hB9S9cYqiXwYXtXwbYZpQntr9Qdy3SGqIOupXZpeKErIT8o7ppY=
---

# Todo Cloud 上线操作清单（Render + Neon 免费额度）

照着勾，从上到下做完就能拿到一个手机可访问的网址。全程免费，不需要信用卡、不需要服务器、不需要域名。

- 预计耗时：**30–40 分钟**（其中构建等待 3–6 分钟）
- 前置账号：GitHub、Render、Neon（后两个都能用 GitHub 一键登录）
- 本地需要：Git、Python 3.11+（只用到一次）
- 所有命令都在 **`todo-app/` 根目录**执行，除特别标注 `cd backend` 的以外
- 命令按 Git Bash / macOS 写法给出；Windows 下建议右键 **Git Bash Here** 执行，PowerShell 专属差异会单独标出

---

## 第 1 步 · Neon 建库（约 5 分钟）

**点哪里：** https://console.neon.tech → GitHub 登录 → **New Project**

- [ ] Project name 填 `todo-cloud`
- [ ] Region 选 **Singapore (ap-southeast-1)**（和 Render 区域一致，延迟最低）
- [ ] Postgres 版本用默认值，直接 Create
- [ ] 进入项目后点 **Connect**（或 Dashboard 的 Connection string）
- [ ] 把 **Connection pooling** 打开，选 **Pooled connection**（主机名会多出 `-pooler`）
- [ ] 确认 Database = `neondb`、Role = `neondb_owner`
- [ ] 复制整条连接串，存到记事本，命名 `NEON_URL`

**正确形态：**

```
postgresql://neondb_owner:AbCd1234@ep-cool-name-123456-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
```

**拼接四个禁忌：**

| 禁忌 | 原因 |
|---|---|
| 删掉 `?sslmode=require` | Neon 拒绝非 TLS 连接，直接连不上 |
| 把主机名里的 `-pooler` 去掉 | 免费库连接数极少，非池化端点易被占满 |
| 手动改成 `postgresql+psycopg2://` | 项目装的是 psycopg 3，启动会报 `No module named 'psycopg2'` |
| 自己往里加 `pgbouncer=true` 等参数 | 非标准参数会被自动忽略（日志有提示），加了也没用 |

密码里的特殊字符 Neon 已做 URL 编码，**整条粘贴即可，不要自己重拼**。

**完成标志：** 记事本里有一条同时含 `-pooler` 和 `?sslmode=require` 的连接串。

---

## 第 2 步 · 生成密钥（约 3 分钟）

- [ ] 生成 `SECRET_KEY`

```bash
python -c "import secrets;print(secrets.token_urlsafe(48))"
```

- [ ] 生成 `ADMIN_PASSWORD_HASH`（把中文密码换成你自己的登录密码）

```bash
cd backend
python scripts/make_password_hash.py "你的登录密码"
cd ..
```

Windows PowerShell 里密码**用单引号**包裹，否则 `$` 会被当成变量：

```powershell
cd backend
python scripts/make_password_hash.py '你的登录密码'
cd ..
```

输出形如 `ADMIN_PASSWORD_HASH=pbkdf2_sha256$260000$xxxx$yyyy`，**把等号右边整串复制**（含 `$`，不加引号）。

- [ ] 确定 `ADMIN_USERNAME`（默认 `admin`，也可自己定）

**完成标志：** 记事本里三行齐全：`SECRET_KEY=...`、`ADMIN_USERNAME=...`、`ADMIN_PASSWORD_HASH=pbkdf2_sha256$...`（哈希必须是 4 段、以 `pbkdf2_sha256$` 开头）。

> 用第 4 步的方式 A（Blueprint）时，`SECRET_KEY` 会由 Render 自动生成，可以不手填；但记住它，后面要改配置会用到。

---

## 第 3 步 · 推送到 GitHub（约 8 分钟）

### 3.1 提交前自检（关键，先做这一步）

- [ ] 确认 `.gitignore` 已排除密钥与本地数据（项目已内置，核对即可）

```bash
git check-ignore -v .env backend/.env .env.production backend/data/todo.db
```

四条都应打印出规则来源。**任何一条没有输出，就说明它会被提交，先补 `.gitignore` 再继续。**

- [ ] 确认 `.dockerignore` 已排除同类内容（项目已内置）

```bash
grep -E "env|\.db|node_modules|\.venv" .dockerignore
```

- [ ] 若 `.env` 已被误提交过，先移出索引再提交：

```bash
git rm --cached .env backend/.env
git commit -m "chore: stop tracking env files"
```

⚠️ 已经推到公开仓库过的密钥视为泄露：重开 Neon 密码、重生成 `SECRET_KEY`。

### 3.2 建仓并推送

- [ ] GitHub → **New repository** → 名字 `todo-cloud` → 选 **Private** → 不要勾 README / .gitignore / license
- [ ] 本地初始化并推送（仓库默认分支**必须是 `main`**，部署配置里写的就是 main）

```bash
git init
git add .
git commit -m "deploy: render + neon"
git branch -M main
git remote add origin https://github.com/<你的用户名>/todo-cloud.git
git push -u origin main
```

**完成标志：** 仓库网页上能看见 `Dockerfile`、`render.yaml`、`docker/`、`backend/`、`frontend/`，且**搜不到** `.env`、`*.db` 文件。

---

## 第 4 步 · 在 Render 创建服务（约 5 分钟）

**方式 A（推荐，自动读 `render.yaml`）：**

- [ ] https://dashboard.render.com → **New** → **Blueprint**
- [ ] 选刚推的仓库 → **Apply**
- [ ] 页面会要求填 `DATABASE_URL` 和 `ADMIN_PASSWORD_HASH`（跳过也行，第 5 步再填）

**方式 B（手动建 Web Service）：**

- [ ] **New** → **Web Service** → 选仓库
- [ ] Language 选 **Docker**，Branch 选 `main`，Region 选 **Singapore**
- [ ] Instance Type 选 **Free**
- [ ] Dockerfile Path 填 `./Dockerfile`，Health Check Path 填 `/api/health`
- [ ] 其余保持默认，Create

**两条共同铁律：**

- **绝对不要自己设 `PORT`**：平台会注入，容器入口脚本会读它；写死端口会导致 502
- 不要改 Build Command / Start Command（Docker 部署由 Dockerfile 决定）

**完成标志：** 服务详情页出现 Environment（或 Env Vars）标签页。

---

## 第 5 步 · 填写环境变量（约 3 分钟）

在服务的 **Environment** 页逐条添加（Blueprint 已带出大部分，只需确认）：

| 变量 | 必填 | 填什么 | 作用 |
|---|---|---|---|
| `DATABASE_URL` | ✅ | 第 1 步的 `NEON_URL` 整条 | 数据源；缺了会退回容器内 SQLite，**重启数据全丢** |
| `SECRET_KEY` | ✅ | 第 2 步随机串（Blueprint 自动生成） | JWT 签名，改动会让所有人重新登录 |
| `ADMIN_USERNAME` | ✅ | `admin` 或自定 | 登录账号 |
| `ADMIN_PASSWORD_HASH` | ✅ | 第 2 步 `pbkdf2_sha256$...` 整串 | 登录密码，优先级高于明文 |
| `SERVE_STATIC` | ✅ | `true` | 由 FastAPI 直接托管前端页面 |
| `STATIC_DIR` | ✅ | `/app/static` | 镜像内前端产物位置，别改 |
| `UPLOAD_DIR` | ✅ | `/app/uploads` | 附件目录；容器重建即丢 |
| `OCR_ENABLED` | ✅ | `false` | 免费实例 512MB 内存，开 OCR 极易 OOM |
| `CORS_ORIGINS` | ✅ | `*` | 前后端同源，保持默认 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | ✅ | `10080` | 登录有效期 7 天 |
| `MAX_UPLOAD_MB` | 可选 | `8` | 单文件上传上限 |
| `ARCHIVE_DONE_TASKS` | 可选 | `true` | 完成的待办自动归档 |
| `IDEA_ARCHIVE_DAYS` | 可选 | `30` | 灵感保留天数 |

- [ ] 保存（Render 会自动重新部署）
- [ ] 回到 Env Vars 列表核对：4 个关键值都在，**且没有 `PORT`**

**完成标志：** 列表里能看到 `DATABASE_URL`、`SECRET_KEY`、`ADMIN_USERNAME`、`ADMIN_PASSWORD_HASH`。

---

## 第 6 步 · 首次构建与验证（约 10 分钟）

### 6.1 看构建日志（Logs → Build）

- [ ] 三段依次出现：`npm ci` → `npm run build` → `pip install -r requirements.txt`
- [ ] 日志末尾出现 **`Build successful`** 并自动转入 Deploy 阶段，才算构建通过

日志里需要盯的两类报错：

| 日志关键字 | 含义 | 处理 |
|---|---|---|
| `npm ci ... EUSAGE` / `ERESOLVE` / `lock file does not satisfy` | `package-lock.json` 与 `package.json` 不一致 | 本地 `cd frontend && npm install`，提交新的 lock 文件后重推 |
| `Killed` / `signal: killed` / `exit code 137` / `JavaScript heap out of memory` | 构建时内存超 512MB | 重试一次；仍失败则在 Render 设置 `NODE_OPTIONS=--max-old-space-size=384`，或本地构建后提交 `frontend/dist` |

### 6.2 看运行日志（Logs → Deploy / Runtime）

- [ ] 出现 `[entrypoint] 数据库：PostgreSQL`
- [ ] 出现 `Uvicorn running on http://0.0.0.0:<数字>`

若出现 **`[entrypoint] 警告：DATABASE_URL 指向 SQLite`** 或 **`未设置 DATABASE_URL`**，回第 5 步检查变量名与所在环境（Production）。

### 6.3 功能验收（逐项打勾）

- [ ] 打开 `https://<服务名>.onrender.com/api/health` → 返回类似 `{"status":"ok",...}`
- [ ] 打开 `https://<服务名>.onrender.com` → 出现登录页（不是 502、不是 JSON 报错）
- [ ] 用 `ADMIN_USERNAME` + 你的密码登录成功
- [ ] 新建一条待办，刷新页面后仍在
- [ ] 点 **Manual Deploy → Restart service**，等重启完再刷新，**那条待办还在**（证明数据存在 Neon，不在容器里）

**完成标志：** 以上 5 项全过。

---

## 第 7 步 · 手机访问（约 2 分钟）

- [ ] 手机浏览器打开同一个网址，用同一账号登录，能看到刚才建的待办
- [ ] 添加到主屏：iPhone 用 Safari「分享 → 添加到主屏幕」；Android 用 Chrome「⋮ → 添加到主屏幕」
- [ ] 点主屏图标当 App 用

**关于等待：**

- 15 分钟没人访问，Render 会休眠；Neon 库 5 分钟空闲也会挂起
- 隔夜第一次打开**等 30–60 秒**（转圈别关页面），之后连续使用是秒开
- 想要秒开只能升到 Render Starter（$7/月），免费额度下这是必然代价

**完成标志：** 手机主屏图标点开后能正常读写数据。

---

## 排错速查表

| 症状 | 原因 | 处理 |
|---|---|---|
| 打开网址 502 / Application failed to respond | 容器没监听平台注入的端口，或启动即崩溃 | 查日志有无 `Uvicorn running on http://0.0.0.0:`；确认没自己设 `PORT` |
| 日志 `No module named 'psycopg2'` | `DATABASE_URL` 被写成 `+psycopg2` | 改回 `postgresql://`（后端会自动纠正驱动） |
| 日志 `password authentication failed` | Neon 串里密码错 / 库已删 / 用了旧串 | 回 Neon 重新复制 Pooled 串，整条替换 |
| 日志 `connection refused` 或启动超时 | 缺 `?sslmode=require`，或 Region 填错 | 补上 `sslmode=require`；核对主机名 |
| 日志 `prepared statement ... already exists` | 用了非池化端点 | 连接串主机名必须带 `-pooler` |
| 日志 `invalid connection option "xxx"` | 串里带了 libpq 不认识的参数 | 删除该参数；后端也会自动忽略并在日志提示 |
| 登录提示 503 | 没设 `ADMIN_PASSWORD_HASH` 或 `ADMIN_PASSWORD` | 回第 5 步补齐，保存后自动重启 |
| 登录一直 401 | 哈希复制不全（少了 `$` 段）或密码不是生成时那个 | 重新生成哈希，整行复制 |
| 重启后数据全没了 | `DATABASE_URL` 没生效，在用容器内 SQLite | 看启动日志是否提示 SQLite，修变量后重启 |
| 上传的截图过几天打不开 | 免费实例无持久盘，`/app/uploads` 被清空 | 预期行为；重要附件及时下载保存 |
| 构建失败在 `npm ci` | lock 文件与 package.json 不一致 | 本地 `npm install` 后提交新 lock |
| 构建被杀（OOM，exit 137） | 512MB 内存不够前端构建 | 重试；仍失败设 `NODE_OPTIONS=--max-old-space-size=384` |
| 改了代码但网站没变 | 没推到 `main`，或自动部署关着 | 确认 push 到 `main`；或在 Render 点 Manual Deploy |

---

## 上线后的日常提醒

- **额度**：Render 免费 750 实例小时/月（一个月约 730 小时，单服务基本够用）；Neon 免费 1GB 存储
- **只丢什么**：容器重建只影响 `/app/uploads` 里的附件；文字数据都在 Neon
- **改代码**：`git push` 到 `main`，自动重新部署，数据不受影响
- **想回滚**：Render → Deploys → 找上一个成功版本 → Redeploy

> 需要更细的原理解释、架构图、SQLite 历史数据迁移脚本时，再看 [DEPLOY_RENDER_NEON.md](DEPLOY_RENDER_NEON.md)；本文已足够独立完成部署。
*（内容由AI生成，仅供参考）*

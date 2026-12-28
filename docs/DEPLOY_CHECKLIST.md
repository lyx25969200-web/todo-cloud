# Todo Cloud 上线操作清单（Render + Supabase 免费额度）

照着勾，从上到下做完就能拿到一个手机可访问的网址。全程免费，不需要信用卡、不需要服务器、不需要域名。

- 预计耗时：**30–40 分钟**（其中构建等待 3–6 分钟）
- 前置账号：GitHub、Render、Supabase（后两个都能用 GitHub 一键登录）
- 本地需要：Git、Python 3.11+（只用到一次）
- 所有命令都在 **`todo-app/` 根目录**执行，除特别标注 `cd backend` 的以外
- 命令按 Git Bash / macOS 写法给出；Windows 下建议右键 **Git Bash Here** 执行，PowerShell 专属差异会单独标出

---

## 第 1 步 · Supabase 建库（约 5 分钟）

**点哪里：** <https://supabase.com/dashboard/sign-up> → GitHub 登录 → **New project**

- [ ] Organization 用默认（首次会让你建一个）
- [ ] Project name 填 `todo-cloud`
- [ ] **Database Password** 设一个强密码，**立刻存进记事本**（后面拼连接串要用，丢了只能重置）
- [ ] Region 选 **Southeast Asia (Singapore) — `ap-southeast-1`**（和 Render 区域一致，延迟最低）
- [ ] Plan 选 **Free**，点 **Create new project**，等状态从 `Setting up` 变绿（1–2 分钟）

**拿连接串：**

- [ ] 项目页点右上角 **Connect** → **Connection string** → **URI** 标签
- [ ] **Connection Method 选 `Session pooler`**
- [ ] 复制整条 URI，存到记事本备用（备忘名 `SUPABASE_URL`）。注意这只是笔记里的称呼，**不是环境变量名**，真正要填的变量名是 `DATABASE_URL`
- [ ] 确认 Database 是 `postgres`、用户是 `postgres.<project-ref>`

**正确形态（Session Pooler，端口 5432）：**

```
postgresql://postgres.<project-ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
```

> ⚠️ **主机前缀 `aws-0` / `aws-1` 因项目而异**（同一区域不同项目可能落在不同池化节点）。务必以 Supabase 控制台 **Connect 面板原样复制**的字符串为准，**不要手改前缀**，否则会报 **`tenant/user not found`**（这是前缀/主机不对，不是密码错）。
>
> **本项目实测（Region `ap-southeast-1`）：** 落在 **`aws-0-ap-southeast-1.pooler.supabase.com:5432`**；该主机上 **Session pooler（5432）与 Transaction pooler（6543）均可连通**，本项目选用 **5432 Session pooler**；反面验证 `aws-1-...:5432` 会直接报 `tenant/user not found`。
>
> **补充说明：** `database` 固定为 `postgres`，`user` 形如 `postgres.<project-ref>`，这两段都由控制台模板给出；示例里的 `<project-ref>` 只作占位符，**不要**把某个真实值当成通用写法。

**三条铁律：**

| 铁律 | 原因 |
|---|---|
| **不要用 `db.<project-ref>.supabase.co` 直连地址** | 该地址只解析到 **IPv6**，Render 容器网络不可达，日志直接连接失败/超时 |
| **主机名必须是 `xxx.pooler.supabase.com`** | Pooler 负责复用连接；直连端点连接数极少，免费版容易打满 |
| **密码含特殊字符必须 URL 编码** | `@ : / ? # & %` 会被当作 URI 分隔符，导致 `password authentication failed` |

密码 URL 编码（把 `你的密码` 换掉，输出即结果，只对密码那一段编码）：

```bash
python -c "from urllib.parse import quote;print(quote('你的密码', safe=''))"
```

**拼接禁忌：**

| 禁忌 | 原因 |
|---|---|
| 删掉 `?sslmode=require` | Supabase 要求 TLS，缺了会连不上 |
| 把端口从 `5432` 改成 `6543`（Transaction Pooler） | psycopg3 的 prepared statements 在事务模式下会冲突，本项目统一用 Session Pooler（5432） |
| 手动改成 `postgresql+psycopg2://` | 项目装的是 psycopg 3，启动会报 `No module named 'psycopg2'` |
| 自己往里加 `pgbouncer=true` | 那是 Prisma 专用参数，后端会当非法参数剔除（日志有提示），加了没用 |
| 手改主机名里的 `aws-0` / `aws-1` 前缀 | 前缀因项目而异，以控制台 Connect 面板原样复制为准；手改会报 `tenant/user not found`（本项目实测为 `aws-0`） |

**完成标志：** 记事本里有一条同时含 `pooler.supabase.com:5432` 和 `?sslmode=require` 的连接串。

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

输出形如 `ADMIN_PASSWORD_HASH=pbkdf2_sha256$390000$xxxx$yyyy`，**把等号右边整串复制**（含 `$`，不加引号）。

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

⚠️ 已经推到公开仓库过的密钥视为泄露：回 Supabase **Project Settings → Database → Reset database password** 换新密码、重新生成 `SECRET_KEY`。

### 3.2 建仓并推送

- [ ] GitHub → **New repository** → 名字 `todo-cloud` → 选 **Private** → 不要勾 README / .gitignore / license

```bash
git init
git add .
git commit -m "todo cloud: render + supabase deploy ready"
git branch -M main
git remote add origin https://github.com/你的用户名/todo-cloud.git
git push -u origin main
```

- [ ] 确认分支是 `main`（`render.yaml` 里写死 `branch: main`）
- [ ] 刷新 GitHub 页面，确认代码已上去且**没有** `.env` / `*.db`

**完成标志：** GitHub 仓库首页能看到 `Dockerfile`、`render.yaml`、`docs/`，看不到 `.env`。

---

## 第 4 步 · 在 Render 创建服务（约 5 分钟 + 构建等待）

### 方式 A（推荐）：Blueprint

- [ ] Render 控制台 **New** → **Blueprint** → 选中 `todo-cloud` 仓库 → **Connect**
- [ ] 创建页填两个变量：`DATABASE_URL` = 第 1 步的 `SUPABASE_URL` 整条；`ADMIN_PASSWORD_HASH` = 第 2 步哈希
- [ ] 点 **Apply / Create**，等首次构建完成（5–10 分钟）

### 方式 B：手动建 Web Service

- [ ] **New** → **Web Service** → 选仓库
- [ ] Runtime / Language = **Docker**
- [ ] Region = **Singapore**
- [ ] Branch = **main**
- [ ] Dockerfile Path = `./Dockerfile`；Docker Build Context Directory = `.`
- [ ] Instance Type = **Free**；Health Check Path = `/api/health`；Auto-Deploy = **Yes**
- [ ] 点 **Create Web Service**

> **铁律：绝对不要自己设 `PORT`。** Render 会注入，`docker/entrypoint.sh` 读取它，你自己设会直接 502。

**完成标志：** 服务详情页出现 **Environment** 标签页，里面有 `DATABASE_URL`、`SECRET_KEY`、`ADMIN_USERNAME`、`ADMIN_PASSWORD_HASH`。

---

## 第 5 步 · 填环境变量（约 3 分钟）

进 **Environment**（Blueprint 创建的已自带，只需核对或补全）：

| 变量 | 必填 | 填什么 | 作用 |
|---|---|---|---|
| `DATABASE_URL` | ✅ | `SUPABASE_URL` 整条（Session Pooler；主机前缀 `aws-0` / `aws-1` 以 Connect 面板为准，见第 1 步，手改会报 `tenant/user not found`） | 数据源；缺了会退回容器内 SQLite，重启丢数据 |
| `SECRET_KEY` | ✅ | 第 2 步随机串 | JWT 签名 |
| `ADMIN_USERNAME` | ✅ | `admin` 或自定 | 登录账号 |
| `ADMIN_PASSWORD_HASH` | ✅ | `pbkdf2_sha256$...` 整串 | 登录密码，优先级高于明文 |
| `SERVE_STATIC` | ✅ | `true` | FastAPI 托管前端 |
| `STATIC_DIR` | ✅ | `/app/static` | 前端产物位置，别改 |
| `UPLOAD_DIR` | ✅ | `/app/uploads` | 附件目录；重建会丢 |
| `OCR_ENABLED` | ✅ | `false` | 免费实例 512MB，开了容易 OOM |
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
- [ ] 日志里的连接串主机名是 `...pooler.supabase.com:5432`，密码显示为 `***`

若出现 **`[entrypoint] 警告：DATABASE_URL 指向 SQLite`** 或 **`未设置 DATABASE_URL`**，回第 5 步检查变量名与所在环境（Production）。

若出现 `password authentication failed`：密码含特殊字符没做 URL 编码，或用了直连地址，回第 1 步重拿连接串。

### 6.3 功能验收（逐项打勾）

- [ ] 打开 `https://<服务名>.onrender.com/api/health` → 返回类似 `{"status":"ok",...}`
- [ ] 打开 `https://<服务名>.onrender.com` → 出现登录页（不是 502、不是 JSON 报错）
- [ ] 用 `ADMIN_USERNAME` + 你的密码登录成功
- [ ] 新建一条待办，刷新页面后仍在
- [ ] 点 **Manual Deploy → Restart service**，等重启完再刷新，**那条待办还在**（证明数据存在 Supabase，不在容器里）
- [ ] 回 Supabase 控制台 → **Table Editor** → 能看到 `todos` 等表，行数与刚才录入一致

**完成标志：** 以上 6 项全过。

---

## 第 7 步 · 手机访问（约 2 分钟）

- [ ] 手机浏览器打开同一个网址，用同一账号登录，能看到刚才建的待办
- [ ] 添加到主屏：iPhone 用 Safari「分享 → 添加到主屏幕」；Android 用 Chrome「⋮ → 添加到主屏幕」
- [ ] 点主屏图标当 App 用

**关于等待：**

- 15 分钟没人访问，Render 会休眠；第一次打开**等 30–60 秒**（转圈别关页面），之后连续使用是秒开
- 想要秒开只能升到 Render Starter（$7/月），免费额度下这是必然代价

**完成标志：** 手机主屏图标点开后能正常读写数据。

---

## 第 8 步 · 免费版 Pause 保活（重要，约 2 分钟）

**背景：** Supabase 免费项目**连续 1 周（7 天）没有任何流量会被自动暂停（Pause）**。暂停后网站突然全站报错、连不上库，而且**不会自动恢复**，必须回控制台点 **Restore**。数据不会丢，但会中断服务。

- [ ] 记住判断方法：Supabase 项目卡片出现 `Paused`，或日志里从某天起完全没有连接记录
- [ ] 保活方案 1（最简单）：**每周用手机打开一次**网站，随便进一个页面即可重置计时
- [ ] 保活方案 2（推荐，能自动化）：让定时任务每 2–3 天请求一次**会查库**的接口

```
https://<服务名>.onrender.com/api/todos
```

> 注意：`/api/health` **本身不查库**，只能防止 Render 休眠，**不能**阻止 Supabase 暂停。必须打一个查库的接口（`/api/todos` 返回 `401` 未登录也算成功保活）。

- [ ] 若被 Pause 了：Supabase 控制台 → 该项目 → **Restore / Resume project**，等 1–2 分钟 → 再刷新网站

**完成标志：** 你有一个每周会发生的动作（手动打开或定时请求），保证 7 天内至少有一次真实流量。

---

## 排错速查表

| 症状 | 原因 | 处理 |
|---|---|---|
| 打开网址 502 / Application failed to respond | 容器没监听平台注入的端口，或启动即崩溃 | 查日志有无 `Uvicorn running on http://0.0.0.0:`；确认没自己设 `PORT` |
| 日志 `connection refused` / 启动一直超时 | 用了 `db.<project-ref>.supabase.co` 直连地址（仅 IPv6，Render 不可达） | 换成 Session Pooler 主机（本项目实测 `aws-0-ap-southeast-1.pooler.supabase.com:5432`，前缀以控制台为准） |
| 日志 `tenant/user not found` | Pooler 主机前缀被手改成另一个值（`aws-0` / `aws-1` 因项目而异），或串来自别的项目 | 回「Connect」面板原样复制 Session Pooler 串，不要手改前缀；本项目实测落在 `aws-0-ap-southeast-1.pooler.supabase.com:5432` |
| 日志 `password authentication failed` | 密码错 / 特殊字符没 URL 编码 / 密码被重置 / 用了旧串 | 回 Supabase「Connect → Session pooler」重拿，密码先 `quote(..., safe='')` 编码 |
| 日志 `No module named 'psycopg2'` | `DATABASE_URL` 被写成 `+psycopg2` | 改回 `postgresql://`（后端会自动纠正驱动） |
| 日志 `prepared statement ... already exists` | 用了 Transaction Pooler（6543） | 端口改回 `5432`，用 Session Pooler |
| 日志 `invalid connection option "xxx"` | 串里带了 libpq 不认识的参数（如 `pgbouncer=true`） | 删除该参数；后端也会自动忽略并在日志提示 |
| 某天起突然全站 500 / 连不上库，控制台显示 `Paused` | 免费项目 1 周无流量被暂停 | 控制台 **Restore**，然后按第 8 步保活 |
| 登录提示 503 | 没设 `ADMIN_PASSWORD_HASH` 或 `ADMIN_PASSWORD` | 回第 5 步补齐，保存后自动重启 |
| 登录一直 401 | 哈希复制不全（少了 `$` 段）或密码不是生成时那个 | 重新生成哈希，整行复制 |
| 重启后数据全没了 | `DATABASE_URL` 没生效，在用容器内 SQLite | 看启动日志是否提示 SQLite，修变量后重启 |
| 上传的截图过几天打不开 | 免费实例无持久盘，`/app/uploads` 被清空 | 预期行为；重要附件及时下载保存 |
| 构建失败在 `npm ci` | lock 文件与 package.json 不一致 | 本地 `npm install` 后提交新 lock |
| 构建被杀（OOM，exit 137） | 512MB 内存不够前端构建 | 重试；仍失败设 `NODE_OPTIONS=--max-old-space-size=384` |
| 改了代码但网站没变 | 没推到 `main`，或自动部署关着 | 确认 push 到 `main`；或在 Render 点 Manual Deploy |

---

## 上线后的日常提醒

- **额度**：Render 免费 750 实例小时/月（一个月约 730 小时，单服务基本够用）；Supabase 免费版数据库存储量级 500MB（以控制台为准）
- **保活**：Supabase 免费项目 7 天无流量会被暂停 → 每周至少一次真实访问，或定时打 `/api/todos`
- **只丢什么**：容器重建只影响 `/app/uploads` 里的附件；文字数据都在 Supabase
- **改代码**：`git push` 到 `main`，自动重新部署，数据不受影响
- **想回滚**：Render → Deploys → 找上一个成功版本 → Redeploy

> 需要更细的原理解释、架构图、Pooler 选型说明、Pause 保活的完整方案、SQLite 历史数据迁移脚本时，再看 [DEPLOY_RENDER_SUPABASE.md](DEPLOY_RENDER_SUPABASE.md)；本文已足够独立完成部署。
*（内容由AI生成，仅供参考）*

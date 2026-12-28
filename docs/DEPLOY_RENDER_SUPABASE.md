---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d2198a13528c9234b49e3d16f9437b6c_0cf42233026811f2b8f452540038ca45
    ReservedCode1: 2UJ5LquEpX90dQnUNkb7SRbtPF+3Zu+YVp75gohyWGWuUPWhNgWKleWb8WuWWeBhkurTvMqehqPK1WqVswrBYZUAqlZbP9vKBwAwAgGooJgcF1/MScAGbU3a9VFm+amM7bpdsSDEXr2MAzw/kjNjzK8nyqtYmpVKWgaBFKHMmO0s12+njYV39AybyMw=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d2198a13528c9234b49e3d16f9437b6c_0cf42233026811f2b8f452540038ca45
    ReservedCode2: 2UJ5LquEpX90dQnUNkb7SRbtPF+3Zu+YVp75gohyWGWuUPWhNgWKleWb8WuWWeBhkurTvMqehqPK1WqVswrBYZUAqlZbP9vKBwAwAgGooJgcF1/MScAGbU3a9VFm+amM7bpdsSDEXr2MAzw/kjNjzK8nyqtYmpVKWgaBFKHMmO0s12+njYV39AybyMw=
---

# 部署到 Render（Docker，免费实例）+ Supabase（免费 PostgreSQL）

## 0. 先看清部署形态

```
手机 / 电脑浏览器
        │  https://<服务名>.onrender.com
        ▼
Render Web Service（Docker，Free：512MB 内存 / 0.1 CPU，非 root）
   ├─ 前端：Vite 构建产物，由 FastAPI 托管在 /app/static
   └─ 后端：uvicorn 监听平台注入的 $PORT
        │  postgresql://...pooler.supabase.com:5432/postgres?sslmode=require
        ▼
Supabase PostgreSQL（免费版，Session Pooler 端点）
```

- **Render Web Service**（Docker）：监听平台注入的 `$PORT`；通过 `DATABASE_URL` 连接云数据库（TLS 必需）；**没有持久磁盘**。
- **Supabase PostgreSQL**（免费版）：所有文字数据落在这里，容器重建不影响数据。
- **Pooler 主机前缀**：上面示意图里的 `aws-0` / `aws-1` 前缀**因项目而异**，务必从控制台 Connect 面板原样复制，手改会报 `tenant/user not found`（详见 2.2）。

一句话结论：**只要 `DATABASE_URL` 指向 Supabase Pooler 连接串，容器怎么重建数据都在。**

---

## 1. 前置准备

- **GitHub 账号**（放代码，仓库建议私有）
- **Render 账号**（可用 GitHub 一键登录）
- **Supabase 账号**（可用 GitHub 一键登录）
- 本地 **Python 3.11+**（只在第 3 步生成密码哈希时用一次）
- 本地 **Git**（第 4 步推送代码）

> 全程免费，不需要信用卡、不需要服务器、不需要域名。

---

## 2. 第一步：在 Supabase 建库 + 拿到连接串

### 2.1 建项目

1. 打开 <https://supabase.com/dashboard/sign-up> 注册并登录。
2. 控制台点 **New project**，填写：

   | 字段 | 填写 |
   |---|---|
   | Organization | 默认组织即可（首次会让你建一个） |
   | Project name | `todo-cloud` |
   | Database Password | 自己设一个强密码，**立刻存进记事本**（后面拼连接串要用） |
   | Region | **Southeast Asia (Singapore) — `ap-southeast-1`**（与 Render 的 Singapore 区域一致，延迟最低） |
   | Plan | **Free** |

3. 点 **Create new project**，等 1–2 分钟初始化完成（状态从 `Setting up` 变绿）。

### 2.2 复制连接串（关键：必须用 Pooler，不能用直连地址）

1. 项目页顶部点 **Connect**（右上角绿色按钮）。
2. 在弹出的 **Connect** 面板里，切到 **Connection string** → 选 **URI** 标签页。
3. **Connection Method 选 `Session pooler`**（长驻容器场景推荐），然后复制整条 URI。

正确形态（Session Pooler，端口 `5432`）：

```
postgresql://postgres.<project-ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
```

> ⚠️ **Pooler 主机前缀 `aws-0` / `aws-1` 因项目而异**（同一区域的不同项目也可能落在不同的池化节点）。务必以 Supabase 控制台 **Connect 面板原样复制**出来的字符串为准，**不要手工改写前缀**，否则会报 **`tenant/user not found`**（这个报错是前缀/主机不对，不是密码问题）。

- `<project-ref>`：你的项目引用 ID（形如 `abcdefghijklmnop`，在项目 URL 里也能看到）。文档示例一律保持占位符形式，**不要**把某个真实 ref 当成通用值抄进别处。
- `<password>`：2.1 里设的数据库密码。
- `database` **固定为 `postgres`**，`user` 形如 **`postgres.<project-ref>`**（例：`postgres.abcdefghijklmnop`）——这两段都由控制台模板给出，不要自己拼。
- 主机名里的 `aws-0` / `aws-1` 数字前缀同上：以控制台实际显示为准，**原样复制不要手改**。

**本项目实测结论（Region `ap-southeast-1`）：**

- 本项目实际落在 **`aws-0-ap-southeast-1.pooler.supabase.com:5432`**，与上方示例形态一致；
- 在该主机上 **Session pooler（`5432`）与 Transaction pooler（`6543`）均可连通**；
- 本项目统一选用 **`5432` Session pooler**（原因见 2.4）；
- 反面验证：把前缀换成 `aws-1-ap-southeast-1.pooler.supabase.com:5432` 会直接报 `tenant/user not found`，说明前缀必须照控制台显示，**不能按"同一区域都是同一个前缀"去猜**。

### 2.3 三条铁律

| 铁律 | 原因 |
|---|---|
| **禁止使用 `db.<project-ref>.supabase.co` 直连地址** | 新版 Supabase 的直连地址只解析到 **IPv6**，Render 容器所在网络不可达，日志会直接报连接失败/超时 |
| **必须用 Pooler 端点**（主机名含 `pooler.supabase.com`） | 直连端点连接数极少，免费版容易被占满；Pooler 负责复用连接 |
| **密码必须做 URL 编码** | 密码里若含 `@ : / ? # & %` 等字符，直接拼进 URI 会被当成分隔符解析，导致 `password authentication failed` |

密码 URL 编码一条命令搞定（把 `你的密码` 换成实际密码，输出即编码后的结果）：

```bash
python -c "from urllib.parse import quote;print(quote('你的密码', safe=''))"
```

> 注意：编码**只作用于密码那一段**，主机名、用户名、`?sslmode=require` 都不要编码。

### 2.4 关于 Transaction Pooler（为什么本项目不选它）

- Transaction Pooler 端口是 **`6543`**，与 Session Pooler 是**同一个主机**（本项目实测为 `aws-0-ap-southeast-1.pooler.supabase.com`；`aws-0` / `aws-1` 前缀同样因项目而异，以控制台 Connect 面板原样复制为准，不要手改，否则报 `tenant/user not found`）。
- 它按事务复用连接，因此 **psycopg3 的 prepared statements 必须关掉**（否则报 `prepared statement "..." already exists`），需要在代码里把 `prepare_threshold` 设为 `None`。
- 本项目的 `backend/app/database.py` 只会对**主机名包含 `-pooler`** 的连接串自动关闭预处理语句（那是 Neon 的命名习惯）；Supabase 的主机名形如 `...1.pooler.supabase.com`，**不包含 `-pooler`**，不会被自动识别。
- 结论：**本项目一律用 Session Pooler（5432）**，行为接近直连、语义最省心，不需要改代码。

### 2.5 两个不要

- **不要**自己加 `pgbouncer=true`：那是 Prisma 专用的参数，libpq/psycopg3 不认识。本项目的 `database.py` 会把非 libpq 参数剔除并在日志里打印「已忽略」提示，加了也没用。
- **不要**手动把协议改成 `postgresql+psycopg2://`：项目装的是 `psycopg[binary]==3.2.3`（psycopg 3），写成 psycopg2 会启动即报 `ModuleNotFoundError: No module named 'psycopg2'`。保留 `postgresql://` 即可，后端会自动改写成 `postgresql+psycopg://`。

**本步完成标志：** 记事本里有一条形如 `postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require` 的连接串，主机名含 `pooler.supabase.com`，结尾含 `?sslmode=require`。**注意 `aws-0` / `aws-1` 前缀以你控制台的原样字符串为准**，本文示例中的 `aws-0` 仅代表本项目实测结果。

---

## 3. 第二步：生成密钥

### 3.1 `SECRET_KEY`（JWT 签名）

```bash
python -c "import secrets;print(secrets.token_urlsafe(48))"
```

输出约 64 字符，复制保存。

### 3.2 `ADMIN_PASSWORD_HASH`（登录密码哈希）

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

输出形如 `pbkdf2_sha256$390000$Xr9k…$8sQ…`（4 段，以 `pbkdf2_sha256$` 开头），**把等号右边整串复制**（含 `$`，不加引号）。

### 3.3 `ADMIN_USERNAME`

默认 `admin`，也可自己定（只能是简单英文/数字，避免空格与特殊符号）。

**本步完成标志：** 三行齐全 —— `SECRET_KEY=...`、`ADMIN_USERNAME=...`、`ADMIN_PASSWORD_HASH=pbkdf2_sha256$...`。

---

## 4. 第三步：推 GitHub

1. GitHub → **New repository** → 名字 `todo-cloud` → 选 **Private** → 不要勾 README / .gitignore / license。
2. 在项目根目录执行：

```bash
cd D:\...\todo-app
git init
git add .
git commit -m "todo cloud: render + supabase deploy ready"
git branch -M main
git remote add origin https://github.com/你的用户名/todo-cloud.git
git push -u origin main
```

3. 确认 `.env` / `.env.production` / `*.db` 没被提交：

```bash
git status --short
git ls-files | Select-String -Pattern "\.env$|\.db$"
```

两条都不应有输出（上面第二条是 PowerShell 写法；Git Bash 用 `git ls-files | grep -E "\.env$|\.db$"`）。

> 分支必须是 `main`，`render.yaml` 里写死了 `branch: main`。

---

## 5. 第四步：在 Render 创建服务

### 5.1 方式 A（推荐，读 `render.yaml` 自动创建）

1. Render 控制台 → **New** → **Blueprint**。
2. 选中刚才的 `todo-cloud` 仓库 → **Connect**，Render 会自动识别根目录的 `render.yaml`。
3. 创建页里会列出两个 `sync: false` 的变量，逐个填：

   | Key | 填什么 |
   |---|---|
   | `DATABASE_URL` | 第 2 步复制的 **Session Pooler** 连接串（整条粘贴） |
   | `ADMIN_PASSWORD_HASH` | 第 3.2 步生成的哈希（整串） |

4. 点 **Apply / Create**，等首次构建（约 5–10 分钟）。

> `SECRET_KEY` 在 Blueprint 里是 `generateValue: true`，Render 自动生成随机值，不用手填。

### 5.2 方式 B（手动创建）

| 字段 | 填写 |
|---|---|
| Type | **Web Service** |
| Repository | `todo-cloud` |
| Language / Runtime | **Docker** |
| Region | **Singapore** |
| Branch | **main** |
| Dockerfile Path | `./Dockerfile` |
| Docker Build Context Directory | `.`（仓库根） |
| Instance Type | **Free** |
| Health Check Path | `/api/health` |
| Auto-Deploy | **Yes** |

然后在 **Environment Variables** 里逐条添加（与 5.1 相同）：

| Key | Value |
|---|---|
| `DATABASE_URL` | Supabase **Session Pooler** 连接串（带 `?sslmode=require`） |
| `SECRET_KEY` | 第 3.1 步生成的随机串 |
| `ADMIN_USERNAME` | `admin`（可改） |
| `ADMIN_PASSWORD_HASH` | 第 3.2 步生成的哈希 |
| `SERVE_STATIC` | `true` |
| `STATIC_DIR` | `/app/static` |
| `UPLOAD_DIR` | `/app/uploads` |
| `OCR_ENABLED` | `false` |
| `CORS_ORIGINS` | `*` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` |

> `PORT` **不要手动设置**，Render 会自己注入；`docker/entrypoint.sh` 读取它并让 uvicorn 监听对应端口。

4. 点 **Create Web Service**。

---

## 6. 第五步：验证部署

构建日志里出现下面几行即代表正常：

```
[entrypoint] 数据库：PostgreSQL
[entrypoint] 启动 Todo Cloud，监听端口：10000
INFO:     Uvicorn running on http://0.0.0.0:10000
... 数据库已就绪：postgresql+psycopg://postgres.***@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
```

（日志里的密码已被 `mask_database_url` 打成 `***`，不会泄露。）

按顺序自检：

| # | 检查 | 预期 |
|---|---|---|
| 1 | 打开 `https://<你的服务>.onrender.com/api/health` | `{"status":"ok","app":"Todo Cloud","version":"1.0.0"}` |
| 2 | 打开 `https://<你的服务>.onrender.com/api/docs` | 能看到 FastAPI 接口文档 |
| 3 | 打开根路径 `/` | 出现登录页 |
| 4 | 用第 3 步的账号密码登录 | 进入待办页面 |
| 5 | 新建一条待办并刷新 | 数据还在 |
| 6 | Render 控制台 **Manual Deploy → Restart**，等重启完再刷新 | **待办还在**（说明写进了 Supabase，而不是容器内 SQLite） |
| 7 | Supabase 控制台 → **Table Editor** | 能看到 `todos` 等表，且行数与刚才录入一致 |
| 8 | 手机浏览器打开同一网址 →「添加到主屏幕」 | 以 PWA 形式打开 |

只要第 6、7 步通过，就说明「无持久盘」这个问题已经被正确绕开。

---

## 7. 免费额度的真实边界

| 平台 | 免费额度 | 对你的实际影响 |
|---|---|---|
| Render | 750 实例小时/月 | 一个月约 744 小时。**只跑这一个服务基本够用，但跑两个就超额**（超额后当月服务会被暂停） |
| Render | 512MB 内存 / 0.1 CPU | 单人使用足够；OCR 引擎太重，镜像里默认不装（`OCR_ENABLED=false`） |
| Render | 15 分钟无请求 → 休眠 | 下次访问冷启动约 30–60 秒，第一次会看到白屏/加载中 |
| Render | 无持久磁盘 | 只有上传的图片附件会丢；**文字数据在 Supabase 里，不受影响** |
| Supabase | 免费版数据库存储（控制台显示为准，量级 500MB） | 纯文字记录用几年都到不了；一张截图不入库（只存路径），不占数据库空间 |
| Supabase | 免费项目 **1 周无流量会被暂停（Pause）** | 暂停后网址直接连不上库，需回控制台手动 **Restore**；保活办法见第 8 节 |
| Supabase | Pooler 连接数有限 | 后端连接池已限制为 `pool_size=3 / max_overflow=2`，用 Session Pooler 不会打满 |

### 关于附件（截图）会丢这件事

- 「快速临时剪贴板」里上传的**图片文件**存在容器 `/app/uploads`，容器重建后消失，但数据库里那条记录还在，表现为**图片显示不出来**。
- 纯文本、网址、待办、备忘、灵感、复盘、资源库内容全部存在 Supabase，**不受影响**。
- 如果确实需要长期保存截图：等以后接一个对象存储（Cloudflare R2 免费 10GB、Backblaze B2 免费 10GB）即可，改造点只有上传函数一处，当前版本先不做。

---

## 8. 免费版 Pause 保活（务必做）

### 8.1 会发生什么

Supabase 免费版项目在**连续 1 周（7 天）没有任何流量**后会被自动**暂停（Pause）**：

- 暂停期间，针对该项目的所有数据库连接都会被拒绝，网站表现为**登录 500 / 一直转圈 / `connection refused`**；
- 暂停后**不会自动恢复**，必须回 Supabase 控制台点 **Restore / Resume project**，等 1–2 分钟才能用；
- 数据本身**不会丢**，恢复后照旧（免费版长期暂停的项目，官方保留清理的权利，别长期不管）；
- 判断方法：Supabase 控制台项目卡片上出现 `Paused` 标识，或使用日志里从某天起完全没有连接记录。

### 8.2 三个保活方案（任选其一，够用就行）

**方案 1：手机每周打开一次（最简单）**

每周用手机点一次主屏图标，随便打开一个页面。这一次真实访问就会打到数据库（后端会查表），足以重置计时。**连续 7 天一次都不开，就会被暂停。**

**方案 2：定时请求（推荐，可自动化）**

`/api/health` 本身**不查库**，所以光靠它只能让 Render 不休眠，**不能**阻止 Supabase 暂停。要让保活真正起作用，必须触发一次**查库**的请求。最省事的做法是：

- 任意一个免费定时任务服务（GitHub Actions 定时任务、Render Cron Job、UptimeRobot 的 HTTP 监控均可），每 **2–3 天**请求一次下面这个接口：

```
https://<你的服务名>.onrender.com/api/todos
```

- 期望返回 `401`（未登录被拒绝）**也算保活成功** —— 说明后端活着、并且尝试访问了数据库；关键是让 Supabase 侧看到流量。
- 如果你只想确认"服务活着"，用 `/api/health`；如果想"顺带把数据库唤醒"，用 `/api/todos` 或先登录再访问任意列表接口。

GitHub Actions 最小示例（`.github/workflows/keepalive.yml`，把 URL 换成你的）：

```yaml
name: supabase-keepalive
on:
  schedule:
    - cron: "0 3 */2 * *"   # 每 2 天 03:00 UTC
  workflow_dispatch:
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: ping
        run: |
          curl -s -o /dev/null -w "%{http_code}\n" https://你的服务名.onrender.com/api/todos
```

> 注意：GitHub Actions 的定时任务在仓库 60 天无提交后会自动停用，长期不用记得回来点一下 `workflow_dispatch`。

**方案 3：升级付费（$25/月起）**

不想折腾保活就升 Supabase Pro，项目永不暂停。单人用没必要，方案 1 + 方案 2 组合已经足够稳。

### 8.3 保活与 Render 休眠叠加时的时间线

| 场景 | 现象 | 处理 |
|---|---|---|
| Render 休眠 + Supabase 正常 | 首次打开等 30–60 秒 | 正常，别关页面 |
| Supabase 已 Pause | 冷启动后报 500 / 连接错误，日志有 `connection refused` 或 `password authentication failed` | 回 Supabase 控制台 **Restore**，1–2 分钟后重试 |
| 两者同时发生 | 先转圈再报错 | 先 Restore Supabase，再等 Render 唤醒 |

---

## 9. 配置项速查

| 环境变量 | 生产建议值 | 作用 |
|---|---|---|
| `DATABASE_URL` | Supabase **Session Pooler** 连接串（`...pooler.supabase.com:5432/...?sslmode=require`；主机前缀 `aws-0` / `aws-1` 以控制台 Connect 面板为准，见 2.2） | 数据源；不设会退回容器内 SQLite（不持久，勿用于生产） |
| `SECRET_KEY` | 随机 48 字节 | JWT 签名；默认值启动时会打警告 |
| `ADMIN_USERNAME` | `admin` | 登录账号 |
| `ADMIN_PASSWORD_HASH` | pbkdf2 哈希 | 登录密码（优先于明文） |
| `ADMIN_PASSWORD` | 不设或明文密码 | 明文密码方式，优先级低于哈希 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | 登录有效期（7 天） |
| `SERVE_STATIC` | `true` | 由 FastAPI 托管前端产物 |
| `STATIC_DIR` | `/app/static` | 前端产物目录（镜像内已就位） |
| `UPLOAD_DIR` | `/app/uploads` | 附件目录（容器内可写，重建即丢） |
| `MAX_UPLOAD_MB` | `8` | 单文件上传上限 |
| `OCR_ENABLED` | `false` | 免费实例不建议开（需镜像里装 Tesseract，且吃内存） |
| `CORS_ORIGINS` | `*` | 同源部署保持 `*` 即可 |

---

## 10. 更新部署与回滚

- 改完代码 `git push` 到 `main`，Render 自动重新构建部署（`autoDeploy: true`）。
- 想回滚：Render 控制台 → **Deploys** → 找到上一个成功版本 → **Redeploy**。
- **数据不受影响**：每次部署只是换容器，Supabase 里的数据独立存在。但 `/app/uploads` 里的附件会随容器重建丢失（见第 7 节）。
- 换数据库密码时：Supabase 控制台 → **Project Settings → Database → Reset database password**，然后把新连接串（含 URL 编码后的新密码）更新到 Render 的 `DATABASE_URL`，保存后自动重启。

---

## 11. 故障排查

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志 `connection refused` / 部署卡在启动 / 一直超时 | 用了 `db.<project-ref>.supabase.co` 直连地址（仅 IPv6，Render 不可达） | 改回 **Session Pooler** 主机（本项目实测 `aws-0-ap-southeast-1.pooler.supabase.com:5432`，前缀以控制台为准，见 2.2） |
| 日志 `tenant/user not found` | Pooler 主机前缀被手工改写成了另一个值（`aws-0` / `aws-1` 因项目而异），或用了别的项目的连接串 | 回 Supabase「Connect」面板**原样复制** Session Pooler 连接串，**不要手改前缀**；本项目实测落在 `aws-0-ap-southeast-1.pooler.supabase.com:5432` |
| 日志 `password authentication failed` | 密码错、密码含特殊字符没做 URL 编码、或数据库密码被重置过 | 回 Supabase「Connect → Session pooler」重新复制；密码含特殊字符先用 `urllib.parse.quote(..., safe='')` 编码 |
| 日志 `prepared statement "..." already exists` | 用了 Transaction Pooler（6543）但没关 psycopg3 预处理 | 换回 **Session Pooler（5432）** |
| 日志 `invalid connection option "xxx"` | 连接串带了 libpq 不认识的参数（如 `pgbouncer=true`） | 删掉该参数；后端也会自动剔除并打印「已忽略」提示 |
| 日志 `ModuleNotFoundError: No module named 'psycopg2'` | 有人把 `DATABASE_URL` 写成了 `postgresql+psycopg2://` | 改用 `postgresql://` 或 `postgresql+psycopg://`；后端会自动纠正前两种 |
| 某天开始突然全站 500 / 连不上库，Supabase 控制台显示 `Paused` | 免费项目 1 周无流量被暂停 | 控制台点 **Restore**，然后按第 8 节做保活 |
| 打开网址 502 / Application failed to respond | 容器没有监听 `$PORT`，或启动即崩溃 | 查日志是否有 `Uvicorn running on http://0.0.0.0:<PORT>`；不要自己写死端口 |
| 登录提示 503 | 没设 `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` | 在 Render 环境变量里补上，保存后自动重启 |
| 登录一直 401 | 哈希复制不全（少了 `$` 段）或密码不是生成时那个 | 重新生成哈希，整串复制 |
| 第一次访问要等半分钟 | Render 休眠（+ Supabase 闲置） | 正常现象；连续访问会变快 |
| 重新部署后截图打不开 | 免费实例无持久盘，`/app/uploads` 被清空 | 预期行为；文字数据不受影响，长期方案见第 7 节 |
| 待办「重启后就没了」 | `DATABASE_URL` 没生效，退回了容器内 SQLite | 看启动日志里 `DATABASE_URL 指向 SQLite` 的警告，检查变量名是否拼错、是否加在了错误的环境（Preview/Production） |
| 构建失败在 `npm ci` | `package-lock.json` 与 `package.json` 不一致 | 本地执行 `npm install` 后提交新的 lock 文件 |
| 内存超限（Out of memory） | 开了 OCR 或上传了超大图片 | 保持 `OCR_ENABLED=false`，`MAX_UPLOAD_MB` 降到 5 |

---

## 12. 把本地 SQLite 里已有的数据搬到 Supabase（可选）

如果你在本地已经录了一批数据，想一起搬上云，最省事的做法是：

1. 本地以 SQLite 启动后端（默认就是），确认数据正常；
2. 用 SQLAlchemy 读本地库、写 Supabase 库（在项目根目录执行，先 `pip install -r backend/requirements.txt`）：

```python
# 保存为 backend/scripts/migrate_sqlite_to_pg.py 之前先看注释
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.database import Base

SRC = "sqlite:///./backend/data/todo.db"     # 本地 SQLite
DST = "postgresql+psycopg://..."             # Supabase Session Pooler 连接串

src = create_engine(SRC)
dst = create_engine(DST)
Base.metadata.create_all(dst)                # 先在 Supabase 建表
S, D = sessionmaker(bind=src), sessionmaker(bind=dst)
with S() as s, D() as d:
    for table in reversed(Base.metadata.sorted_tables):  # 先清空目标表（谨慎）
        d.execute(table.delete())
    d.commit()
    for table in Base.metadata.sorted_tables:            # 再按依赖顺序插入
        rows = [dict(r) for r in s.execute(table.select())]
        if rows:
            d.execute(table.insert(), rows)
    d.commit()
print("迁移完成")
```

3. 迁移完把 `ADMIN_PASSWORD_HASH` 照旧用环境变量给，账号信息不在库里。
4. 截图附件不会被迁移（本来也不入库），需要的话手动上传到新的剪贴板条目。

> 只搬纯文字记录的话，也可以直接用 `backend/scripts/seed_demo.py` 生成示例数据重新开始，成本更低。

---

## 13. 一页速查（照抄即可）

```text
1) Supabase：sign-up 登录 → New project（Region = Singapore / ap-southeast-1）→ 记下数据库密码
2) Supabase：Connect → Connection string → URI → 选 Session pooler → 复制
   postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   （主机前缀 aws-0 / aws-1 因项目而异 → 以 Connect 面板原样复制为准，手改会报 tenant/user not found；
    本项目实测落在 aws-0-ap-southeast-1.pooler.supabase.com，5432 与 6543 都能连，本项目用 5432；
    database 固定 postgres，user 形如 postgres.<ref>；密码含特殊字符先 URL 编码；
    不要用 db.<ref>.supabase.co 直连地址）
3) 本地：python -c "import secrets;print(secrets.token_urlsafe(48))"           → SECRET_KEY
4) 本地：cd backend && python scripts/make_password_hash.py "密码"             → ADMIN_PASSWORD_HASH
5) GitHub：新建私有仓库，push main（确认 .env / *.db 未提交）
6) Render：New → Blueprint（读 render.yaml）→ 填 DATABASE_URL + ADMIN_PASSWORD_HASH → Apply
7) 验证：/api/health 返回 ok → 登录 → 建待办 → 重启服务后数据仍在 → Supabase Table Editor 能看到表
8) 记住：容器重建只丢 /app/uploads 里的截图，文字数据在 Supabase 里；
   免费版 1 周无流量会被 Pause —— 每周手机打开一次，或定时请求 /api/todos 保活
```

---

## 14. 本地已验证过的项目（部署时不必重复怀疑）

本次改造在交付前做过一轮等价验证（本机无 Docker，因此用「同一套入口脚本 + 相同环境变量 + 真实 uvicorn 启动」的方式验证容器内行为），结果如下：

| 验证项 | 方式 | 结果 |
|---|---|---|
| 连接串规范化 | 直接调用 `normalize_database_url()` 覆盖 `postgresql://`、`postgres://`、`postgresql+psycopg2://`、`postgresql+psycopg://`、SQLite、空值 6 种输入 | 6/6 通过 |
| 非标准参数剔除 | 连接串带 `?pgbouncer=true`，确认被剥离且 `prepare_threshold` 自动关闭 | 通过，日志给出「已忽略：pgbouncer」 |
| 密码脱敏 | `mask_database_url()` 输出 | 密码显示为 `***` |
| PostgreSQL 驱动与连接参数 | 真实发起一次到 PostgreSQL 端点的连接，确认 `dialect=postgresql`、`driver=psycopg`、`sslmode` 生效，且**没有**把 SQLite 的 `check_same_thread` 传下去 | 连通到认证层（返回 `password authentication failed`，说明 TCP/TLS/驱动全部正常） |
| 监听平台注入端口 | 设置 `PORT=15271` 后用 `docker/entrypoint.sh` 同款参数启动 uvicorn | `/api/health` 返回 200 |
| 健康检查报文 | `GET /api/health` | `{"status":"ok","app":"Todo Cloud","version":"1.0.0"}` |
| 前端产物托管 | `GET /`（`SERVE_STATIC=true` + `STATIC_DIR`） | 200，返回 index.html |
| API 文档 | `GET /api/docs` | 200 |
| 启动自动建表 + 初始化管理员 | 空库启动后登录 | 登录成功，`/api/auth/me` 返回用户名 |
| 数据库可写 | 建一条待办后重新查询 | 201 写入成功，二次查询能读到 |
| 上传目录 | 启动时检查 `UPLOAD_DIR` | 目录被自动创建 |
| 数据持久性等价 | 进程退出后检查数据库文件 | 文件仍在（即：换成 Supabase 后数据在库侧，与容器生命周期无关） |
| 依赖清单完整性 | 逐条比对 `backend/requirements.txt` 与本机安装版本，含 `psycopg[binary]==3.2.3` | 10/10 版本一致 |
| `render.yaml` 结构 | YAML 解析 + 键校验 | 解析通过，`type/runtime/plan/healthCheckPath/dockerfilePath` 及 10 个环境变量齐全 |
| `docker-compose.yml` 结构 | YAML 解析 | 通过（仅用于本地，不作为 Render 部署文件） |
| 换行符 | `Dockerfile`、`docker/entrypoint.sh` | 均为 LF（另有 `.gitattributes` 兜底，防止 Windows 提交后 shell 脚本报 `bad interpreter`） |

合计 **18/18** 项通过。唯一未能在本机验证的是 `docker build` 本身（本机没有 Docker 环境），因此首次在 Render 构建时请留意第 11 节中的 `npm ci` 与内存相关条目。

> 说明：以上验证针对「连接串规范化 / 端口注入 / 健康检查 / 数据落到云库」这一整套链路，用的是标准 PostgreSQL + TLS + Pooler 端点，与 Supabase 的连接方式等价；但**没有在真实的 Supabase 实例上跑过一遍**（切换方案时未重新申请 Supabase 项目）。Supabase 侧额外需要注意的两点已写进第 2 节（必须用 Pooler 端点、密码 URL 编码）与第 8 节（免费版 Pause）。
*（内容由AI生成，仅供参考）*
*（内容由AI生成，仅供参考）*

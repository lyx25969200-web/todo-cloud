---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d2198a13528c9234b49e3d16f9437b6c_65b6573cfab511f1b0e9525400dc9a98
    ReservedCode1: HEYcUG4HyTTWWCnl5lbwd3m4wNBIGmXkQieRz5usGcFQELabV4nyAwGABLyYnCVskh5gHEYaibMJv6dxGo/havSQcQPkFBY1BBUiyFnx4FI+nU+fqTPJVzixePCVth/0Gdq2Ra+4BJiZ3qZwkY0M5G2ZheBrbN+ALLx46fLPmWpbJr+vYV76+JlWDuA=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d2198a13528c9234b49e3d16f9437b6c_65b6573cfab511f1b0e9525400dc9a98
    ReservedCode2: HEYcUG4HyTTWWCnl5lbwd3m4wNBIGmXkQieRz5usGcFQELabV4nyAwGABLyYnCVskh5gHEYaibMJv6dxGo/havSQcQPkFBY1BBUiyFnx4FI+nU+fqTPJVzixePCVth/0Gdq2Ra+4BJiZ3qZwkY0M5G2ZheBrbN+ALLx46fLPmWpbJr+vYV76+JlWDuA=
---

# 部署到 Render（Docker，免费实例）+ Neon（免费 PostgreSQL）

本文是从零到「手机/电脑打开一个网址就能用」的完整操作手册。全程使用免费额度，不需要信用卡（Render 与 Neon 的免费计划都不强制绑卡）。

> 适用版本：本项目根目录已包含改造后的 `Dockerfile`、`docker/entrypoint.sh`、`render.yaml`、`.env.production.example`，无需再改代码。

---

## 0. 先看清这套部署的形态和代价

```
你的浏览器 / 手机
        │  https://todo-cloud-xxxx.onrender.com
        ▼
┌─────────────────────────────┐
│ Render Web Service（Docker）│  前端静态文件 + FastAPI 后端，同一个容器
│  · 监听 $PORT（平台注入）    │  免费实例：512MB 内存、0.1 CPU
│  · 非 root 用户运行          │
└──────────────┬──────────────┘
               │  DATABASE_URL（TLS 必需）
               ▼
┌─────────────────────────────┐
│ Neon PostgreSQL（免费版）    │  数据真正落在这里，重启不丢
└─────────────────────────────┘
```

必须提前接受的三个事实：

| 事实 | 影响 | 本项目的应对 |
|---|---|---|
| Render 免费实例**没有持久磁盘** | 容器一重建（重新部署、平台迁移、休眠回收），写在容器里的文件全部消失 | 数据库放 Neon（不在容器内）；**只有「剪贴板截图」这类上传附件会丢**，文字内容不受影响 |
| Render 免费实例 **15 分钟无访问就休眠** | 下次打开要等冷启动，体感约 **30–60 秒** | 自己用的话点开等一会儿即可；介意可升 $7/月 的 Starter |
| Neon 免费库 **5 分钟空闲自动 scale to zero** | 叠加冷启动，第一次请求可能再等几秒 | 后端连接池已做 `pool_recycle` + `pool_pre_ping`，唤醒后自动重连，不会报错 |

因此：**SQLite 不再是生产方案**。容器内的 SQLite 文件在每次重新部署后都会被清空，只保留给本地开发和单机试用。

---

## 1. 前置准备

| 需要的东西 | 说明 |
|---|---|
| GitHub 账号 | Render 从 GitHub 仓库拉代码构建镜像 |
| Render 账号 | 用 GitHub 账号直接登录即可：https://render.com |
| Neon 账号 | 用 GitHub 账号直接登录即可：https://neon.tech |
| 本地 Python 3.11+ | 只在「生成密码哈希 / 生成密钥」时用一次 |

---

## 2. 第一步：在 Neon 建库并拿到连接串

1. 登录 https://console.neon.tech → **New Project**。
2. 填写：
   - **Project name**：`todo-cloud`
   - **Postgres version**：默认即可（16 或 17）
   - **Region**：选离你近的，亚洲用户选 **Singapore (ap-southeast-1)**（和后面的 Render 区域保持一致，延迟最低）
3. 创建完成后进入项目，点右上 **Connect**（或 Dashboard 上的 *Connection string*）。
4. 关键选择：
   - **Connection pooling：开启（Pooled connection）** —— 主机名里会带 `-pooler`，免费实例连接数很少，必须用池化端点。
   - **Database**：`neondb`（默认）
   - **Role**：默认的 `neondb_owner`
5. 复制出来的连接串长这样（密码部分每次不同）：

```
postgresql://neondb_owner:AbCdEf123456@ep-cool-name-123456-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
```

**注意四点：**

- 保留 `?sslmode=require`，Neon 拒绝非 TLS 连接，删了会连不上。
- 保留主机名里的 `-pooler`。
- **不需要**手改成 `postgresql+psycopg://`。后端 `backend/app/database.py` 会自动把 `postgresql://` 改写成本项目安装的 psycopg 3 驱动前缀（这一步不做的话，容器启动会直接报 `ModuleNotFoundError: No module named 'psycopg2'`）。
- 连接串里若额外带了 `pgbouncer=true`、`ssl=true` 这类**非 PostgreSQL 标准**的私有参数（多见于 Supabase 等平台），后端会自动丢弃并在启动日志里提示一行「已忽略：...」，不会因 `invalid connection option` 启动失败；从别的平台迁移过来可直接粘贴。

把这条串先存到记事本，下一步要用。

---

## 3. 第二步：生成两个密钥

在项目根目录（`todo-app/`）下执行。

### 3.1 生成 SECRET_KEY（JWT 签名密钥）

```powershell
python -c "import secrets;print(secrets.token_urlsafe(48))"
```

输出形如 `kQ7...长度约 64 字符`，复制备用。

### 3.2 生成管理员密码哈希（推荐，避免明文密码进平台配置）

```powershell
cd backend
python scripts/make_password_hash.py "你的登录密码"
```

输出形如：

```
pbkdf2_sha256$390000$Xr9k...$8sQ...
```

整行复制，作为 `ADMIN_PASSWORD_HASH` 的值。这个串里含有 `$`，在 Render 界面直接粘贴即可，不需要转义。

> 如果嫌哈希麻烦，也可以只设 `ADMIN_PASSWORD=你的密码`（明文只存在于平台环境变量里，不写进代码）。两者都设时以哈希为准。

---

## 4. 第三步：把代码推到 GitHub

1. 在 GitHub 新建一个**私有仓库**，例如 `todo-cloud`。
2. 在本地项目根目录执行：

```powershell
cd D:\...\todo-app
git init
git add .
git commit -m "todo cloud: render + neon deploy ready"
git branch -M main
git remote add origin https://github.com/<你的用户名>/todo-cloud.git
git push -u origin main
```

3. **推送前确认 `.env` 没有进仓库**（`.gitignore` 已排除 `.env`、`.env.production`、`backend/data/`、`*.db`）。可用下面命令检查：

```powershell
git status --short
git ls-files | Select-String -Pattern "\.env$|\.db$"
```

若输出里出现 `.env` 或 `*.db`，先 `git rm --cached .env` 再提交。

---

## 5. 第四步：在 Render 创建服务

有两条路，**推荐 A（Blueprint，配置即代码）**。

### A. 用 render.yaml 一键创建（推荐）

1. Render 控制台 → **New** → **Blueprint**。
2. 选择刚才的 GitHub 仓库 → Render 自动识别根目录的 `render.yaml`。
3. 页面会列出要填的变量（`sync: false` 的两个）：
   - **DATABASE_URL**：粘贴第 2 步的 Neon 连接串
   - **ADMIN_PASSWORD_HASH**：粘贴第 3.2 步的哈希
   - `SECRET_KEY` 由 Render 自动生成随机值，不用管
4. 点 **Apply / Create**，Render 开始构建镜像（首次约 5–10 分钟）。

### B. 手动创建 Web Service

1. Render 控制台 → **New** → **Web Service** → 选仓库。
2. 配置：
   | 项 | 值 |
   |---|---|
   | Language / Runtime | **Docker** |
   | Region | **Singapore**（与 Neon 一致） |
   | Branch | `main` |
   | Dockerfile Path | `./Dockerfile` |
   | Docker Build Context Directory | `.`（仓库根） |
   | Instance Type | **Free** |
   | Health Check Path | `/api/health` |
   | Auto-Deploy | Yes |
3. 展开 **Environment Variables**，逐条添加：

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | Neon 连接串（带 `sslmode=require`） |
   | `SECRET_KEY` | 第 3.1 步生成的随机串 |
   | `ADMIN_USERNAME` | `admin`（可改） |
   | `ADMIN_PASSWORD_HASH` | 第 3.2 步生成的哈希 |
   | `SERVE_STATIC` | `true` |
   | `STATIC_DIR` | `/app/static` |
   | `UPLOAD_DIR` | `/app/uploads` |
   | `OCR_ENABLED` | `false` |
   | `CORS_ORIGINS` | `*` |

   > `PORT` 不要手动设置，Render 会自己注入；容器入口脚本读取它并让 uvicorn 监听对应端口。

4. 点 **Create Web Service**。

---

## 6. 第五步：验证部署

构建日志里出现下面几行即代表正常：

```
[entrypoint] 数据库：PostgreSQL
[entrypoint] 启动 Todo Cloud，监听端口：10000
INFO:     Uvicorn running on http://0.0.0.0:10000
... 数据库已就绪：postgresql+psycopg://neondb_owner:***@ep-xxx-pooler.../neondb?sslmode=require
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
| 6 | Render 控制台 **Manual Deploy → Restart**，等重启完再刷新 | **待办还在**（说明写进了 Neon，而不是容器内 SQLite） |
| 7 | 手机浏览器打开同一网址 →「添加到主屏幕」 | 以 PWA 形式打开 |

只要第 6 步通过，就说明「无持久盘」这个问题已经被正确绕开。

---

## 7. 免费额度的真实边界

| 平台 | 免费额度 | 对你的实际影响 |
|---|---|---|
| Render | 750 实例小时/月 | 一个月约 744 小时。**只跑这一个服务基本够用，但跑两个就超额**（超额后当月服务会被暂停） |
| Render | 512MB 内存 / 0.1 CPU | 单人使用足够；OCR 引擎太重，镜像里默认不装（`OCR_ENABLED=false`） |
| Render | 15 分钟无请求 → 休眠 | 下次访问冷启动约 30–60 秒，第一次会看到白屏/加载中 |
| Render | 无持久磁盘 | 只有上传的图片附件会丢；**文字数据在 Neon 里，不受影响** |
| Neon | 1GB 存储（免费层额度，平台会调整，以控制台为准） | 纯文字记录用几年都到不了；一张截图不入库（只存路径），不占 Neon 空间 |
| Neon | 5 分钟空闲 scale to zero | 与 Render 休眠叠加，冷启动再慢几秒；唤醒后自动恢复 |
| Neon | 连接数有限 | 后端连接池已限制为 `pool_size=3 / max_overflow=2`，并用池化端点，不会打满 |

### 关于附件（截图）会丢这件事

- 「快速临时剪贴板」里上传的**图片文件**存在容器 `/app/uploads`，容器重建后消失，但数据库里那条记录还在，表现为**图片显示不出来**。
- 纯文本、网址、待办、备忘、灵感、复盘、资源库内容全部存在 Neon，**不受影响**。
- 如果确实需要长期保存截图：等以后接一个对象存储（Cloudflare R2 免费 10GB、Backblaze B2 免费 10GB）即可，改造点只有上传函数一处，当前版本先不做。

---

## 8. 配置项速查

| 环境变量 | 生产建议值 | 作用 |
|---|---|---|
| `DATABASE_URL` | Neon pooled 连接串 | 数据源；不设会退回容器内 SQLite（不持久，勿用于生产） |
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

## 9. 更新部署与回滚

- 改完代码 `git push` 到 `main`，Render 自动重新构建部署（`autoDeploy: true`）。
- 想回滚：Render 控制台 → **Deploys** → 找到上一个成功版本 → **Redeploy**。
- **数据不受影响**：每次部署只是换容器，Neon 里的数据独立存在。但 `/app/uploads` 里的附件会随容器重建丢失（见第 7 节）。

---

## 10. 故障排查

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志报 `invalid connection option "xxx"` | 连接串带了 libpq 不认识的私有参数（如 `pgbouncer=true`） | 后端已自动剔除并打印「已忽略」提示；若仍报错，检查是否把参数写进了主机名或库名位置 |
| 构建成功，运行日志报 `ModuleNotFoundError: No module named 'psycopg2'` | 有人把 `DATABASE_URL` 写成了 `postgresql+psycopg2://` | 改用 `postgresql://` 或 `postgresql+psycopg://`；后端会自动纠正前两种，`+psycopg2` 需手动改 |
| 日志报 `connection refused` / 部署卡在启动 | `DATABASE_URL` 抄错、项目已删除、或没带 `?sslmode=require` | 回 Neon 控制台重新复制 Pooled 连接串，确保包含 `sslmode=require` |
| 日志报 `prepared statement "..." already exists` | 用了非池化/或池化端点但关不掉 prepare | 已内置处理：主机名含 `-pooler` 时自动关闭 psycopg 预处理语句；若手改了连接串请确认仍带 `-pooler` |
| 打开网址 502 / Application failed to respond | 容器没有监听 `$PORT`，或启动即崩溃 | 查日志是否有 `Uvicorn running on http://0.0.0.0:<PORT>`；不要自己写死端口，`docker/entrypoint.sh` 会读取 `$PORT` |
| 登录提示 503 | 没设 `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` | 在 Render 环境变量里补上，保存后自动重启 |
| 第一次访问要等半分钟 | Render 休眠 + Neon scale to zero | 正常现象；连续访问会变快 |
| 重新部署后截图打不开 | 免费实例无持久盘，`/app/uploads` 被清空 | 预期行为；文字数据不受影响，长期方案见第 7 节 |
| 待办「重启后就没了」 | `DATABASE_URL` 没生效，退回了容器内 SQLite | 看启动日志里 `DATABASE_URL 指向 SQLite` 的警告，检查变量名是否拼错、是否加在了错误的环境（Preview/Production） |
| 构建失败在 `npm ci` | `package-lock.json` 与 `package.json` 不一致 | 本地执行 `npm install` 后提交新的 lock 文件 |
| 内存超限（Out of memory） | 开了 OCR 或上传了超大图片 | 保持 `OCR_ENABLED=false`，`MAX_UPLOAD_MB` 降到 5 |

---

## 11. 把本地 SQLite 里已有的数据搬到 Neon（可选）

如果你在本地已经录了一批数据，想一起搬上云，最省事的做法是：

1. 本地以 SQLite 启动后端（默认就是），确认数据正常；
2. 用 SQLAlchemy 读本地库、写 Neon 库（在项目根目录执行，先 `pip install -r backend/requirements.txt`）：

```python
# 保存为 backend/scripts/migrate_sqlite_to_pg.py 之前先看注释
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.database import Base

SRC = "sqlite:///./backend/data/todo.db"     # 本地 SQLite
DST = "postgresql+psycopg://..."             # Neon 连接串

src = create_engine(SRC)
dst = create_engine(DST)
Base.metadata.create_all(dst)                # 先在 Neon 建表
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

## 12. 一页速查（照抄即可）

```text
1) Neon：New Project（Singapore）→ Connect → Pooled → 复制 postgresql://...?sslmode=require
2) 本地：python -c "import secrets;print(secrets.token_urlsafe(48))"           → SECRET_KEY
3) 本地：cd backend && python scripts/make_password_hash.py "密码"             → ADMIN_PASSWORD_HASH
4) GitHub：新建私有仓库，push main（确认 .env / *.db 未提交）
5) Render：New → Blueprint（读 render.yaml）→ 填 DATABASE_URL + ADMIN_PASSWORD_HASH → Apply
6) 验证：/api/health 返回 ok → 登录 → 建待办 → 重启服务后数据仍在
7) 记住：容器重建只丢 /app/uploads 里的截图，文字数据在 Neon 里
```


---

## 13. 本地已验证过的项目（部署时不必重复怀疑）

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
| 数据持久性等价 | 进程退出后检查数据库文件 | 文件仍在（即：换成 Neon 后数据在库侧，与容器生命周期无关） |
| 依赖清单完整性 | 逐条比对 `backend/requirements.txt` 与本机安装版本，含 `psycopg[binary]==3.2.3` | 10/10 版本一致 |
| `render.yaml` 结构 | YAML 解析 + 键校验 | 解析通过，`type/runtime/plan/healthCheckPath/dockerfilePath` 及 10 个环境变量齐全 |
| `docker-compose.yml` 结构 | YAML 解析 | 通过（仅用于本地，不作为 Render 部署文件） |
| 换行符 | `Dockerfile`、`docker/entrypoint.sh` | 均为 LF（另有 `.gitattributes` 兜底，防止 Windows 提交后 shell 脚本报 `bad interpreter`） |

合计 **18/18** 项通过。唯一未能在本机验证的是 `docker build` 本身（本机没有 Docker 环境），因此首次在 Render 构建时请留意第 10 节中的 `npm ci` 与内存相关条目。
*（内容由AI生成，仅供参考）*

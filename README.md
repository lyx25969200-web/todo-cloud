---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d2198a13528c9234b49e3d16f9437b6c_3bf9b885f39411f1ac8b525400ffa3eb
    ReservedCode1: +V6K6bFmdDfqHzJ2JHfMi33y/zzlT74QVjyCnSSxRReTTT6tcfGA5VY98ULgrZ0D0XsI+sWKP69ssMr5WYwOvG+XSgr8uckxDVFc4AmMhIEpD5IlXVh0zAtgB6MMeAaKAxhjhAgDuEhEOmX9ymk3/SZkZh28bLjCnh0gjdO76Z88e61mM9oP8HYt+1Q=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d2198a13528c9234b49e3d16f9437b6c_3bf9b885f39411f1ac8b525400ffa3eb
    ReservedCode2: +V6K6bFmdDfqHzJ2JHfMi33y/zzlT74QVjyCnSSxRReTTT6tcfGA5VY98ULgrZ0D0XsI+sWKP69ssMr5WYwOvG+XSgr8uckxDVFc4AmMhIEpD5IlXVh0zAtgB6MMeAaKAxhjhAgDuEhEOmX9ymk3/SZkZh28bLjCnh0gjdO76Z88e61mM9oP8HYt+1Q=
---

# 待办清单 · 备忘与灵感（Todo Cloud）

一个单人使用的「记录中枢」：待办任务、备忘录、灵感速记、临时剪贴板、每日复盘、资源库模板放在同一个库里，用一套标签和一套全文搜索串起来，完成的、过期的自动归档不删除。

技术上是一个自带前端的 Web 应用：**React + Vite** 打包成 PWA，**FastAPI + SQLAlchemy** 提供接口，默认 **SQLite**（可切 **PostgreSQL**）。部署到云端后，手机浏览器、电脑浏览器打开同一个地址就是同一份数据，手机可以「添加到主屏幕」当 App 用。

---

## 1. 功能一览

| # | 模块 | 能力 | 页面 |
|---|------|------|------|
| 1 | 待办任务 | 标题、完成状态、优先级（高/中/低）、截止日期、备注、标签；按全部/今天/本周/逾期/已完成筛选，按创建时间/截止日期/优先级排序；一键完成、编辑、归档、删除、清空已完成 | 待办 |
| 2 | 备忘录 | 标题 + 长正文，关键词/标签筛选，编辑、归档、删除 | 备忘 |
| 3 | 灵感速记 | 一句话快速记录（≤500 字），可一键转成待办（自动继承标签并建立双向链接），可只筛「未转待办」，支持归档 | 灵感 |
| 4 | 快速临时剪贴板 | 临时存网址 / 文本 / 截图；截图上传后落盘、可置顶、可再转成待办/灵感/备忘；手机复制、电脑粘贴的中间站 | 剪贴板 |
| 5 | 每日复盘 | 每天一段：完成了什么、卡在哪里、新想法、心情（1–5）；同一天只有一条，保存即覆盖；右侧同时展示当天完成 / 进行中 / 逾期待办与当天灵感，「边看边写」 | 复盘 |
| 6 | 资源库 | 存常用模板（面试自我介绍、调研提纲、家教教案、周报…），按分类聚合，支持复制到剪贴板并累计使用次数 | 资源库 |
| 7 | 归档区 | 完成的待办、超期未转待办的灵感统一进归档，可按类型（待办/备忘/灵感/剪贴板/复盘/资源库）筛选、按关键词搜、一键恢复或彻底回到主页 | 归档 |
| 8 | 双向链接 | 任意两类条目之间可以互相挂链接（待办 ↔ 备忘录 / 灵感 / 资源库 / 剪贴板 / 复盘），两侧都能看到对方，并可写一句关联说明 | 各模块编辑弹窗内 |
| 9 | 统一标签 | 六类内容共用一套标签（如 `#实习` `#创业项目` `#四级` `#健身`），标签页按引用数排序，点开可跨类型看全部命中条目 | 标签 |
| 10 | 全文搜索 | 跨六类内容搜索关键词；截图会做 OCR，**图片里的文字也参与搜索**；同时命中标题、正文、网址、模板内容 | 顶部搜索框 |
| 11 | 账号与 PWA | 单用户 JWT 登录（账号密码由环境变量配置，支持 bcrypt 哈希），前端 PWA 可安装、可离线打开外壳、带「新建待办 / 记录灵感」快捷方式 | 全局 |

---

## 2. 技术栈

| 层 | 选型 | 说明 |
|----|------|------|
| 前端 | React 18 + Vite 6 | 单页应用，构建产物由后端直接托管，无需独立 Web 服务器 |
| 前端 PWA | `manifest.webmanifest` + 手写 `sw.js` | 可添加到主屏；`/api` 与 `/uploads` 不缓存，静态外壳缓存优先 |
| 后端 | FastAPI + Uvicorn | 自动生成 `/docs` 交互式接口文档 |
| ORM / 数据库 | SQLAlchemy 2 + SQLite（默认）/ PostgreSQL | 通过 `DATABASE_URL` 切换，无需改代码 |
| 认证 | PyJWT（HS256）+ 可选 bcrypt 哈希 | 单用户，token 默认 7 天 |
| 图片 OCR | pytesseract + Pillow（可选） | 未安装 Tesseract 时自动降级，不影响上传与其它搜索 |

---

## 3. 目录结构

```text
todo-app/
├─ backend/
│  ├─ app/
│  │  ├─ main.py              # FastAPI 入口：注册路由、挂载 /uploads、托管 PWA
│  │  ├─ config.py            # 全部配置项（环境变量 / .env）
│  │  ├─ database.py          # 引擎与会话，SQLite 自动开 WAL、外键
│  │  ├─ models.py            # 模型：6 类内容表 + tags + entry_links + 6 张标签关联表（共 14 张）
│  │  ├─ schemas.py           # 请求 / 响应模型
│  │  ├─ security.py          # 密码校验、JWT 签发解析
│  │  ├─ deps.py              # get_current_user 依赖
│  │  ├─ tags_util.py         # 标签复用、跨类型标签统计
│  │  ├─ entries_util.py      # 六类内容的统一访问层（标签、归档、链接、搜索共用）
│  │  ├─ links_util.py        # 双向链接读写
│  │  ├─ ocr_util.py          # OCR 引擎探测与识别（可降级）
│  │  └─ routers/             # auth / tasks / memos / ideas / clipboard / reviews / resources / links / archives / tags_search
│  ├─ scripts/
│  │  ├─ seed_demo.py         # 写入覆盖全模块的示例数据
│  │  └─ make_password_hash.py# 生成 bcrypt 密码哈希
│  ├─ static/                 # 前端构建产物（构建后自动复制进来）
│  ├─ requirements.txt
│  └─ .env.example
├─ frontend/
│  ├─ src/
│  │  ├─ main.jsx             # 应用入口，生产环境注册 sw.js
│  │  ├─ App.jsx              # 外壳：导航、全局搜索、登录态、PWA 快捷动作
│  │  ├─ api.js               # 所有接口封装（统一带 token）
│  │  ├─ utils.js             # 日期、优先级、相对时间等
│  │  ├─ styles.css           # 全站样式（含手机端适配）
│  │  └─ components/          # TasksView / MemosView / IdeasView / ClipboardView / ReviewsView / ResourcesView / ArchiveView / TagsView / SearchPanel / LinkPanel / Login / ui
│  ├─ public/                 # manifest.webmanifest、sw.js、图标
│  ├─ vite.config.js          # 开发代理 /api -> 127.0.0.1:8000，构建输出 dist
│  └─ package.json
├─ docs/API.md                # 接口清单与 curl 速查
├─ docs/DEPLOY_RENDER_SUPABASE.md # Render + Supabase 免费部署完整操作手册（含 Pooler 选型、Pause 保活、免费额度与限制）
├─ docs/DEPLOY_CHECKLIST.md   # 上线操作清单（可勾选，照做即可）
├─ docker/entrypoint.sh       # 容器入口：读取平台注入的 $PORT，交给 uvicorn
├─ Dockerfile                 # 多阶段构建：Node 构建前端 -> Python 运行后端（非 root、健康检查）
├─ render.yaml                # Render Blueprint（Docker / Free 计划）部署配置
├─ docker-compose.yml         # 本地开发：单容器 + 可选 PostgreSQL（profile: postgres）
├─ start.ps1 / start.sh       # 一键启动（建 venv、装依赖、构建前端、起服务）
├─ .env.example               # 环境变量样例（根目录，供 Docker / compose 使用）
├─ .env.production.example    # 生产环境变量模板（DATABASE_URL 指向 Supabase 等）
└─ README.md
```

---

## 4. 快速开始

### 4.0 前置条件

- Python **3.10+**（3.11 验证通过）
- Node.js **18+**（构建前端用；只在开发或自建镜像时需要，用现成镜像可跳过）
- 可选：Tesseract OCR（只影响「搜索图片里的文字」）

### 4.1 一键启动（推荐）

**Windows（PowerShell）**

```powershell
cd todo-app
.\start.ps1              # 默认 8000 端口
.\start.ps1 -Port 8080   # 换端口
.\start.ps1 -SkipBuild   # 改完后端、前端产物没变时跳过 npm build，启动更快
```

**macOS / Linux**

```bash
cd todo-app
bash start.sh            # 默认 8000 端口
bash start.sh 8080       # 换端口
SKIP_BUILD=1 bash start.sh   # 跳过前端构建
```

脚本会依次做这些事（第一次运行约 2–5 分钟）：

1. 若 `backend/.env` 不存在，自动生成：随机 `SECRET_KEY` + 随机 `ADMIN_PASSWORD`，并**把密码打印在终端**；
2. 创建 `backend/.venv` 并安装 `requirements.txt`；
3. 在 `frontend/` 执行 `npm install`（首次）与 `npm run build`，把 `dist/*` 复制到 `backend/static/`；
4. 检测 Tesseract 是否存在，给出提示（不阻断启动）；
5. 启动 `uvicorn app.main:app --host 0.0.0.0 --port 8000`。

启动后：

- 电脑访问 <http://127.0.0.1:8000>
- 查看并记下终端里的初始密码：`cat backend/.env`（Windows：`type backend\.env`）
- 登录后即可使用；想换成自己记得住的密码，见 4.3

### 4.2 手机访问（同一 Wi-Fi）

```powershell
ipconfig | findstr IPv4        # 记下形如 192.168.1.23 的地址
```

手机浏览器打开 `http://192.168.1.23:8000`，用同一账号密码登录。
首次可能需要允许 Windows 防火墙放行 8000 端口（提示时选「允许专用网络」）。

> 局域网直连用 HTTP 没问题，但 **PWA「添加到主屏幕」在手机上要求 HTTPS**。局域网内想做完整 PWA 体验，用 4.3 里的隧道工具或直接上云端（第 8 章）。

### 4.3 改密码（推荐做法）

密码不要写进代码，只放在环境变量里。两种方式：

**方式 A：明文环境变量（简单）**

编辑 `backend/.env`：

```ini
ADMIN_USERNAME=admin
ADMIN_PASSWORD=你的新密码
```

**方式 B：bcrypt 哈希（推荐，`.env` 里不出现明文）**

```bash
cd backend
python scripts/make_password_hash.py "你的新密码"
# 输出形如 $2b$12$....，把它写进 .env：
```

```ini
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=$2b$12$这里粘贴哈希
# ADMIN_PASSWORD 可以删掉或留空
```

`ADMIN_PASSWORD_HASH` 存在时优先于明文密码。改完重启服务生效，已登录设备无需重新登录（token 未过期）。

### 4.4 写入示例数据（可选）

想先看到各模块有内容的界面：

```bash
cd backend
python scripts/seed_demo.py
```

会写入：待办 5、备忘录 3、灵感 4、剪贴板 3、今日复盘 1、资源库模板 3、双向链接 3，标签覆盖 `工作/实习/四级/学习/家教/面试/生活/创业项目/复盘`。已有待办数据时会跳过，不会重复插入。

### 4.5 可选：让「图片里的文字」可搜索

安装 Tesseract 引擎后，上传截图时会自动 OCR，识别结果参与全文搜索。

- Windows：`winget install UB-Mannheim.TesseractOCR`，然后在 `backend/.env` 指定路径：

  ```ini
  TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
  OCR_LANG=chi_sim+eng
  ```

- Debian / Ubuntu：`sudo apt install tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-eng`
- macOS：`brew install tesseract tesseract-lang`
- Docker：构建时加 `--build-arg INSTALL_OCR=true`（见 8.1）

没装也能用：`GET /api/clipboard/ocr/status` 返回 `available: false`，截图正常保存和展示，只是不参与文字搜索；装好后点剪贴板条目的「重新识别」即可补齐。

### 4.6 手动启动（开发模式，改代码热更新）

```bash
# 终端 1：后端
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env        # Windows；macOS/Linux 用 cp
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# 终端 2：前端（Vite dev server，/api 自动代理到 8000）
cd frontend
npm install
npm run dev                   # http://127.0.0.1:5173
```

接口文档：<http://127.0.0.1:8000/docs>（需先登录拿 token，点右上角 Authorize 填 `Bearer <token>`）。

---

## 5. 配置项

配置文件优先级：环境变量 > `backend/.env` > 代码默认值。项目根目录的 `.env.example` 是给 Docker / compose 用的完整样例。

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `ADMIN_USERNAME` | `admin` | 唯一账号 |
| `ADMIN_PASSWORD` | `admin123` | 明文密码；首次启动脚本会随机生成 |
| `ADMIN_PASSWORD_HASH` | 空 | bcrypt 哈希，填写后优先于明文密码 |
| `SECRET_KEY` | 内置随机串 | JWT 签名密钥，**上线必须换成自己的长随机串** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | token 有效期，默认 7 天 |
| `DATABASE_URL` | `sqlite:///./data/todo.db` | 支持 `postgresql+psycopg://user:pass@host:5432/db` |
| `CORS_ORIGINS` | `*` | 逗号分隔的允许来源；前后端同源部署时保持默认即可 |
| `SERVE_STATIC` | `true` | 是否由后端托管前端静态文件 |
| `STATIC_DIR` | `static` | 静态目录（相对 backend 或绝对路径） |
| `UPLOAD_DIR` | `data/uploads` | 上传截图的落盘目录，**需要持久卷** |
| `UPLOAD_URL_PREFIX` | `/uploads` | 截图访问前缀 |
| `MAX_UPLOAD_MB` | `8` | 单张截图大小上限 |
| `OCR_ENABLED` | `true` | 关掉后上传不再做 OCR |
| `OCR_LANG` | `chi_sim+eng` | Tesseract 语言包 |
| `OCR_MAX_CHARS` | `4000` | 单图 OCR 文本长度上限，防止库被撑大 |
| `TESSERACT_CMD` | 空 | Tesseract 可执行文件路径（不在 PATH 时填） |
| `ARCHIVE_DONE_TASKS` | `true` | 自动归档时是否把已完成待办收进归档 |
| `IDEA_ARCHIVE_DAYS` | `30` | 灵感超过多少天仍未转待办则视为过期，可自动归档 |

生成一个安全的密钥：

```bash
python -c "import secrets;print(secrets.token_urlsafe(48))"
```

---

## 6. 各模块怎么用

### 6.1 待办

- 顶部输入框输入标题 → 回车即建（默认优先级中、无截止日期），之后点条目编辑补充优先级/日期/备注/标签。
- 状态条显示「全部 / 今天 / 逾期 / 已完成」计数，点数字直接筛选。
- 筛选：全部、今天、本周、逾期、已完成；排序：创建时间、截止日期、优先级。
- 截止日期当天显示「今天截止」，过期未完成显示「逾期 N 天」。
- 「归档」把不看的条目移出主列表（不删除）；「删除」彻底删除（会同时清掉相关链接与标签关联）。

### 6.2 备忘录

标题 + 正文，适合放周会要点、书单、面试复盘这类成段内容。列表只显示摘要，点「编辑」看全文。编辑弹窗下方就是**关联条目**区，可挂待办/灵感/资源库。

### 6.3 灵感速记

一句话记录，回车或 `Ctrl + Enter` 保存。

- 「转待办」：可改标题、优先级、截止日期，转换后自动继承标签，并建立「灵感 ↔ 待办」双向链接，灵感上标记「已转待办」。
- 「只看未转待办」过滤掉已处理的灵感，避免主页越堆越多。
- 长期不动（默认 30 天）的灵感可以在归档区一键收进归档。

### 6.4 快速临时剪贴板

三种入参：

- **文本 / 网址**：粘贴内容，可加标题、标签；识别到 `http(s)://` 会自动标成网址并支持点击直达。
- **截图**：点「上传截图」或直接在输入区 `Ctrl + V` 粘贴图片，图片落盘保存，手机上传后电脑端立即可见、可下载。
- 支持置顶（常用网址固定在最上面）、按类型/标签/关键词筛选。
- 每条可「转待办 / 转灵感 / 转备忘」，把临时信息沉淀成正式记录。
- 装了 Tesseract 后自动记录图片文字，展开「识别文本」可看，也会被全文搜索命中；识别失败不影响图片本身。

### 6.5 每日复盘

- 一天一条。三个固定栏目：**完成了什么、卡在哪里、新想法**，加心情 1–5 和标签。
- 打开页面即自动带出今天的复盘（有则读，无则待写），右侧同时列出「今天完成的待办 / 进行中 / 已逾期」和「今天记的灵感」，写复盘时不用来回切页面。
- 点右侧任意条目可跳到对应模块查看详情。
- 历史复盘按时间倒序列出，支持关键词与标签筛选。

### 6.6 资源库

- 存模板：标题、分类（预置面试/调研/家教/写作/工作/生活，可自定义）、正文或链接、标签。
- 「复制」把正文写进剪贴板并给 `use_count` +1，能看出哪个模板最常用。
- 分类 chips 显示每类数量，点开即筛。

### 6.7 归档区

- 列表按类型分组展示：待办、备忘、灵感、剪贴板、复盘、资源库；每条带归档原因（`已完成` / `过期` / `手动`）。
- 「自动归档」：把已完成待办、以及超过 `IDEA_ARCHIVE_DAYS` 天未转待办的灵感一次性收进归档（受 `ARCHIVE_DONE_TASKS` 开关控制）。
- 「恢复」把条目放回原模块，内容与标签、链接都保留；归档**不删除任何数据**。

### 6.8 双向链接

在任意条目的编辑弹窗里点「关联」，选择目标类型 + 搜索目标条目 + 可选一句说明，保存即可。之后：

- 在 A 的编辑弹窗能看到 B，在 B 的编辑弹窗也能看到 A（服务端只存一条有向边，查询时双向匹配）。
- 灵感转待办时会自动建立这条链接。
- 删除任意一端，链接自动清理。

典型用法：待办「准备家教面试自我介绍」↔ 资源库模板 ↔ 备忘录「上次面试被问到的问题」。

### 6.9 统一标签

- 六类内容共用同一张 `tags` 表，同名标签自动复用，不会出现 `实习` 和 `#实习` 两个。
- 标签页按总引用数排序，卡片上分类型显示命中数量（如 待办 3 / 备忘 1 / 灵感 2）。
- 点开标签看跨类型全部条目，可按类型过滤，点条目直接跳转。
- 输入框里打标签时会出现已有标签建议，避免拼写出新标签。

### 6.10 全文搜索

顶部搜索框输入关键词，350ms 后自动出结果，跨六类内容分区展示：

| 搜索范围 | 命中字段 |
|----------|----------|
| 待办 | 标题、备注、标签名 |
| 备忘录 | 标题、正文、标签 |
| 灵感 | 内容、标签 |
| 剪贴板 | 标题、文本内容、**截图 OCR 文本** |
| 每日复盘 | 完成/卡点/新想法、标签 |
| 资源库 | 标题、分类、正文、链接 |

结果按类型分组，点任一条跳转到对应模块并定位/高亮该条目。

### 6.11 PWA 与快捷键

- 手机浏览器打开后「添加到主屏幕」，图标启动即全屏，长按图标有「新建待办」「记录灵感」快捷入口（`?action=new-task` / `?action=new-idea`）。
- 常用快捷键：灵感与剪贴板输入框 `Ctrl + Enter` 保存；列表页 `Esc` 关闭弹窗。

---

## 7. 手机与电脑是怎么同步的

### 7.1 一句话原理

**没有「同步文件」，只有「同一个后端」**：手机和电脑都访问同一台服务器上的同一个 FastAPI，读写同一个数据库，所以任何一端保存后，另一端刷新（或切回前台）就能看到最新数据。

```text
手机浏览器 (PWA)  ─┐
                   ├── HTTPS ──>  Nginx/Caddy  ──>  FastAPI  ──>  SQLite / PostgreSQL
电脑浏览器 (PWA)  ─┘                              │
                                                  └──>  uploads/ 目录（截图文件）
```

### 7.2 关键机制

| 机制 | 做法 | 效果 |
|------|------|------|
| 数据集中 | 所有记录存服务端一张库；浏览器本地不存业务数据 | 换设备登录即看到全部内容，不会出现「这台有那台没有」 |
| 身份 | 单账号 + JWT（默认 7 天），token 存浏览器 `localStorage` | 每台设备各自登录一次，之后免登录；退出登录只影响当前设备 |
| 时间基准 | `created_at` / `updated_at` / `completed_at` 全部由服务端生成 | 手机与电脑时区/时钟不一致也不会出现时间错乱 |
| 截图 | 文件落 `UPLOAD_DIR`，数据库只存相对路径与 URL | 手机上传，电脑端直接通过 `/uploads/xxx.png` 打开或下载 |
| 缓存策略 | `sw.js` 只缓存静态外壳；`/api/*`、`/uploads/*` 一律走网络 | 不会读到缓存的旧数据，截图也不会占满浏览器缓存 |
| 冲突 | 单用户场景「最后写入生效」，无字段级合并 | 同时两端编辑同一条会互相覆盖；建议一次只在一端写 |
| 离线 | 断网时页面外壳可打开，写入会失败 | 页面顶部显示离线提示，恢复网络后重新提交即可 |

### 7.3 实时性说明（重要）

本项目是**请求-响应式同步**，不是实时推送：A 端保存后，B 端不会自动跳变，需要刷新页面或切换模块（各列表在进入或操作后会重新拉取）。

对个人待办场景这通常够用；需要「手机上刚记的灵感，电脑端 1 秒内自动出现」，可在后续加 WebSocket / SSE 广播（见第 12 章）。

---

## 8. 云端部署

目标形态：一台能跑 Docker 的小机器（或免费 PaaS），一个域名 + HTTPS，手机和电脑都访问同一个地址。

### 8.0 想零成本先跑起来：Render（Docker）+ Supabase（PostgreSQL）

不想租服务器、也不想碰域名，可以直接用两家免费额度拼出一套可长期运行的线上地址：

- **Render**：免费 Web Service（Docker），750 实例小时/月，15 分钟无访问休眠、冷启动约 1 分钟；**没有持久磁盘**。
- **Supabase**：免费 PostgreSQL，Region 选 Singapore（`ap-southeast-1`），免费版数据库存储量级 500MB（以控制台为准）。

因为有「无持久盘」这条，**生产环境不再使用 SQLite**，必须把 `DATABASE_URL` 指向 Supabase；容器重建时只有 `/app/uploads` 里的截图附件会丢，文字数据都在 Supabase 里。

连接串必须用 **Session Pooler** 端点（不要用 `db.<project-ref>.supabase.co` 直连地址，该地址仅 IPv6，Render 不可达）：

```text
postgresql://postgres.<project-ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
```

> 密码含 `@ : / ? # & %` 等字符要先做 URL 编码；不要加 `pgbouncer=true`（Prisma 专用，后端会自动剔除非法参数）。

⚠️ **Supabase 免费项目连续 1 周无流量会被暂停（Pause），且不会自动恢复** —— 需要每周至少一次真实访问，或定时请求 `/api/todos` 这类会查库的接口保活（`/api/health` 不查库，只能防 Render 休眠）。详见部署文档第 8 节。

完整操作步骤（Supabase 建库 → 生成密钥 → 推 GitHub → Render 部署 → 验证 → 排错 → Pause 保活）见：

**[docs/DEPLOY_RENDER_SUPABASE.md](docs/DEPLOY_RENDER_SUPABASE.md)**（想照着勾选执行，用 [docs/DEPLOY_CHECKLIST.md](docs/DEPLOY_CHECKLIST.md)）

配套文件：`render.yaml`（Blueprint 配置）、`.env.production.example`（生产变量模板）。下文 8.1 / 8.2 是针对「自有服务器」的部署方式，仍然有效。

改造完成后已在本机做过一轮等价验证（无 Docker 环境下用入口脚本同款参数启动 uvicorn）：端口注入、健康检查、静态页面托管、登录、自动建表、写入读回、PostgreSQL 驱动与连接参数、依赖清单一致性共 **18/18** 项通过，明细见部署文档第 14 节。唯一未验证的是 `docker build` 本身（本机无 Docker），首次在 Render 构建时请留意日志。

### 8.1 方案 A：单容器 + SQLite（最省事）

```bash
# 1) 准备配置
cp .env.example .env
#    编辑 .env：SECRET_KEY 换成随机串、ADMIN_PASSWORD 换成自己的密码

# 2) 构建（需要 OCR 就加 --build-arg INSTALL_OCR=true）
docker build -t todo-cloud .
# 或： docker build --build-arg INSTALL_OCR=true -t todo-cloud:ocr .

# 3) 运行（数据与截图都挂到卷上，容器重建不丢）
docker run -d --name todo \
  -p 8000:8000 \
  --env-file .env \
  -v todo-data:/app/data \
  -v todo-uploads:/app/uploads \
  --restart unless-stopped \
  todo-cloud

# 4) 验证
curl http://127.0.0.1:8000/api/health
```

镜像内已设置 `SERVE_STATIC=true`，前端与接口同一个端口，不需要额外的 Nginx 托管静态文件。

### 8.2 方案 B：compose + PostgreSQL（推荐长期使用）

```bash
cp .env.example .env         # 填 SECRET_KEY / ADMIN_PASSWORD / POSTGRES_PASSWORD

# 仅 SQLite
docker compose up -d

# 带 PostgreSQL（--profile postgres 会额外拉起 db 服务）
docker compose --profile postgres up -d
```

切到 PostgreSQL 只需在 `.env` 里改一行：

```ini
DATABASE_URL=postgresql+psycopg://todo:你的密码@db:5432/todo
```

表结构由应用启动时自动创建，无需手工建表或跑迁移。数据在 `todo-pgdata` 卷里。

### 8.3 免费 / 低配方案怎么选

| 方案 | 免费额度 | 适配度 | 注意事项 |
|------|----------|--------|----------|
| **Oracle Cloud 永久免费 ARM**（4 核 24G） | 长期免费 | ★★★★★ | 注册门槛高；用 Docker 直接跑方案 A/B，有真实磁盘，SQLite 完全够用 |
| **阿里云 / 腾讯云轻量 2C2G** | 学生机/新用户几十元/年 | ★★★★★ | 国内延迟最低；需备案才可用域名 80/443 |
| **Fly.io** | 小额度免费 | ★★★★ | 必须显式挂 volume 到 `/app/data` 与 `/app/uploads`，否则重启数据全丢 |
| **Render** | 免费 Web Service + 免费 Postgres | ★★★ | 免费实例会休眠（首次访问慢几十秒），**免费层没有持久磁盘**，只能用它的 Postgres 存数据；截图需换对象存储 |
| **Railway** | 试用额度 | ★★★ | 部署体验好，按量计费；同样要挂 volume |
| **Supabase（本项目选用）/ Neon** | 免费 Postgres | ★★★★ | 只给数据库，应用仍需部署到别处；把 `DATABASE_URL` 指过来即可（本项目用 Supabase Session Pooler），截图仍需本地卷或对象存储 |
| **Cloudflare Workers / Vercel** | 免费 | ★ | 适合纯 Serverless，但本项目需要常驻进程 + 文件落盘，改造量大，不推荐 |

结论：**个人自用首选「廉价轻量云服务器 + Docker + SQLite + 域名 HTTPS」**，一年成本最低、运维最简单；只有多实例/多人时才有必要上 PostgreSQL。

### 8.4 域名与 HTTPS（PWA 必需）

手机上「添加到主屏幕」并要求全屏运行，必须是 HTTPS（`localhost` 例外）。最省事的是 Caddy，自动申请续期证书：

```caddyfile
# /etc/caddy/Caddyfile
todo.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8000
}
```

Nginx 等价配置：

```nginx
server {
    listen 443 ssl http2;
    server_name todo.example.com;

    ssl_certificate     /etc/letsencrypt/live/todo.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/todo.example.com/privkey.pem;

    client_max_body_size 12m;          # 要大于 MAX_UPLOAD_MB，否则截图上传 413

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

上线检查：

1. `.env` 里 `SECRET_KEY` 已换成随机串，`ADMIN_PASSWORD` 不是默认值；
2. `CORS_ORIGINS` 若前后端同域可留 `*`，或填你的域名；
3. 打开 `https://你的域名/api/health` 返回 `{"status":"ok",...}`；
4. 手机访问后「添加到主屏幕」，断网再点开，能看到界面外壳（数据需联网）。

### 8.5 无服务器临时试用（内网穿透）

只想先在自己手机上试一下、不买服务器时，可以用隧道工具把本机 8000 端口暴露成 HTTPS：

```bash
# 任选其一（需自行注册账号）
cloudflared tunnel --url http://127.0.0.1:8000
ngrok http 8000
```

拿到的 `https://xxx.trycloudflare.com` 之类地址即可在手机上打开并安装 PWA。注意：隧道地址是临时的，电脑关机即失效，只适合体验。

---

## 9. 数据备份与迁移

### 9.1 备份

**SQLite**

```bash
# 停服务后直接复制（最稳）
docker stop todo
docker cp todo:/app/data/todo.db ./todo-backup-$(date +%F).db
docker cp todo:/app/uploads ./uploads-backup
docker start todo
```

或在容器内做一致性拷贝：

```bash
docker exec todo python -c "import sqlite3;s=sqlite3.connect('/app/data/todo.db');d=sqlite3.connect('/app/data/backup.db');s.backup(d);d.close()"
```

**PostgreSQL**

```bash
docker exec -t todo-db pg_dump -U todo todo > todo-$(date +%F).sql
```

截图目录 `uploads` 要和数据库一起备份，否则记录在、图片丢失。

### 9.2 迁移到新机器

1. 新机器部署同一份镜像；
2. 先 `docker stop`，把 `todo.db` 放进 `/app/data/`、`uploads/` 放进 `/app/uploads/`；
3. `docker start`，访问验证。

### 9.3 SQLite → PostgreSQL

应用不内置数据搬迁脚本（避免误操作），推荐做法：

1. 按 `docs/API.md` 用接口把旧数据导出成 JSON（`GET /api/tasks` 等）；
2. 改 `.env` 的 `DATABASE_URL` 指向 PostgreSQL，重启让应用自动建表；
3. 用 `POST` 接口把 JSON 逐条导回（注意先建标签，标签名相同会自动复用）。

数据量不大时十几分钟能完成；个人自用建议**不折腾**，直接把 SQLite 文件放持久卷即可支撑数万条记录。

---

## 10. 已实测验证的内容

本项目在当前环境完成过以下验证（非「应该能跑」的推测）：

**后端端到端联调（真实启动 Uvicorn + 真实 HTTP 请求，38 项全通过）**

| 类别 | 验证项 |
|------|--------|
| 服务 | `/api/health` 正常；根路径返回前端页面；`manifest.webmanifest` 可访问；`sw.js` 可访问（v2）；打包 JS 可访问；SPA 深链 `/some/deep/route` 正确回退到 `index.html` |
| 认证 | 错误密码 401；正确密码返回 token；带 token 访问 200；无 token 401 |
| 记录 | 待办创建（含标签/优先级/截止日期）、标记完成写入 `completed_at`；备忘录创建；灵感创建与一键转待办 |
| 链接 | 待办→备忘录建链；从待办侧读到链；从备忘录侧反向读到同一条链 |
| 剪贴板 | 网址保存；OCR 状态接口（未装引擎时 `available:false` 且不报错）；截图上传成功；截图 URL 可访问；截图转待办 |
| 复盘 | `/reviews/today` 聚合返回；保存当天复盘 |
| 资源库 | 建模板；`use_count` 自增 |
| 归档 | 归档列表与统计；自动归档；条目结构完整 |
| 搜索/标签 | 标签总览覆盖多类型；按标签跨类型检索；中文关键词搜索；搜索命中网址内容；搜索命中灵感文本 |
| 统计 | `/tasks/stats` 含 `clips`/`reviews`/`resources`/`archived` 计数 |

**前端**：`npm run build` 通过（Vite 6，产物约 215 KB JS + 36 KB CSS，无告警错误）。
**PWA 资源**：`manifest.webmanifest`、`sw.js`、5 个图标文件均在 `frontend/public`，构建后随产物进入 `backend/static`。
**示例数据脚本**：`scripts/seed_demo.py` 实跑成功，14 张表写入行数与预期一致。

> 未验证项（受环境限制）：PostgreSQL 实库连接、Docker 镜像构建、在真实 Tesseract 引擎下的 OCR 识别精度、iOS Safari 上的 PWA 安装表现。这些属于部署环境相关，按第 8 章步骤操作即可，若有问题请反馈报错信息。

---

## 11. 安全说明

**这是单人自用应用，不要直接当多租户服务使用。**

- 只有一个账号（`ADMIN_USERNAME`），没有注册、找回密码、权限分级；请勿开放给别人用。
- 密码支持 `ADMIN_PASSWORD_HASH` bcrypt 哈希，`/api/auth/login` 用常量时间比较；`.env` 不进版本库（已列入 `.gitignore`）。
- `SECRET_KEY` 泄露等于 token 可伪造，上线务必换成随机长串，且不要更换（换了所有设备都需要重新登录）。
- 公网部署必须上 HTTPS：JWT 走 Header 明文传输，HTTP 下会被中间人截获。
- 上传限制：仅接受图片 MIME，大小受 `MAX_UPLOAD_MB` 限制，文件名由服务端重命名（不采用用户原名），避免路径穿越。
- 截图目录经 `/uploads` 直接暴露（无鉴权），链接不可猜但**不是加密**；敏感截图不要存放在这里。
- 数据库与 `uploads` 目录务必纳入备份；删除条目不可恢复（无回收站）。
- 建议不要长期把 8000 端口直接暴露在公网 IP 上，用反向代理 + HTTPS + 仅开放 443。

---

## 12. 常见问题（FAQ）

**Q：忘记密码了怎么办？**
改 `backend/.env` 里的 `ADMIN_PASSWORD`（或 `ADMIN_PASSWORD_HASH`），重启服务即可。已登录设备在 token 过期（默认 7 天）后需重新登录。

**Q：手机打不开页面？**
三件事依次排查：① 电脑和手机是否同一 Wi-Fi；② 电脑防火墙是否放行 8000（Windows 第一次启动会弹窗，要选「允许」）；③ 是否用了 `127.0.0.1` —— 手机上必须用电脑的局域网 IP（`ipconfig` 查）。

**Q：手机安装 PWA 提示不支持？**
PWA 安装要求 HTTPS。局域网 HTTP 下可以用浏览器正常使用，但「添加到主屏幕」后可能只是书签。上云端后（第 8 章）再安装即可。

**Q：截图上传失败 / 显示 413？**
反向代理的 `client_max_body_size` 小于 `MAX_UPLOAD_MB`。把 Nginx 改成 `12m` 以上，或调小 `MAX_UPLOAD_MB`。

**Q：搜不到图片里的文字？**
说明 OCR 没生效：看 `GET /api/clipboard/ocr/status`，`available:false` 就是没装 Tesseract。装好后到该条剪贴板点「重新识别」。另外中文识别需要 `chi_sim` 语言包，准确率对清晰截图较好、对拍照手写较差。

**Q：两端同时改了同一条，内容变了怎么办？**
单用户单库采用「最后写入生效」，没有版本冲突提示。避免在两端同时编辑同一条即可；被覆盖只能手工再改回来。

**Q：数据存在哪里？会不会被清理？**
SQLite 文件默认在 `backend/data/todo.db`（Docker 内 `/app/data/todo.db`），截图在 `backend/data/uploads`（Docker 内 `/app/uploads`）。只要这两个目录挂的是持久卷，重建容器不会丢。免费 PaaS 若不挂卷，重启即清空 —— 这是选平台时最容易踩的坑。

**Q：能多人共用吗？**
当前是单账号设计。要改成多人需要：用户表 + 每条记录加 `owner_id` + 所有查询按 `owner_id` 过滤 + 注册/改密流程。属于结构性改造，不在本版本范围。

**Q：能离线写待办吗？**
当前只缓存界面外壳，写入需要联网。离线可看已打开过的页面结构，但看不到最新数据。需要真离线写入的话，要在前端加 IndexedDB 队列 + 后端幂等接口，工作量中等。

**Q：时间为什么都对得上 / 会不会因为时区乱？**
所有时间戳由服务端生成并按时区无关的 UTC 存档，前端按本地时区渲染，因此手机和电脑看到的「今天」「逾期」判断一致。

---

## 13. 接口文档

完整接口清单、参数与 curl 速查见 [`docs/API.md`](docs/API.md)，运行中也可访问 `http://127.0.0.1:8000/docs`。

---

## 14. 后续可扩展方向

1. **实时同步**：加 SSE 或 WebSocket，一端写入广播给其它端，解决 7.3 的「需手动刷新」。
2. **离线写入**：IndexedDB 队列 + 幂等提交，弱网/地铁场景可用。
3. **提醒推送**：截止日期到点用 Web Push（需 VAPID 密钥）推送到手机。
4. **多用户**：用户表 + `owner_id` + 邀请注册，支持家庭/小团队共用一套部署。
5. **截图对象存储**：把 `UPLOAD_DIR` 换成 S3/MinIO，配合无持久磁盘的 PaaS。
6. **粘贴板跨设备自动同步**：轮询或 WebSocket 让手机复制的文本自动出现在电脑端剪贴板区。
7. **数据导出**：一键导出 Markdown / CSV / JSON 备份包。
8. **复盘统计**：按周/月统计完成率、心情趋势，用折线图展示。
*（内容由AI生成，仅供参考）*

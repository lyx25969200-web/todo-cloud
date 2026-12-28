---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d2198a13528c9234b49e3d16f9437b6c_3e378576f39411f1ac8b525400ffa3eb
    ReservedCode1: KjmA89jdIKGCy4NKAvvTtK8FBkx47bfhf17j3k2KEPAzNswVOFa+KDP/iRA2QxJvflWdysaEwn2xdFqAqLevQ2DAe1UfMfnBsK1Y9UrvwFrkqM1T5AdlfxyibJ2+oPz22XOVWkXehpDwV/yX2989YhO6MeLHtGUdvl5QaO69SzzbeII1gPmKI4P6uxk=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d2198a13528c9234b49e3d16f9437b6c_3e378576f39411f1ac8b525400ffa3eb
    ReservedCode2: KjmA89jdIKGCy4NKAvvTtK8FBkx47bfhf17j3k2KEPAzNswVOFa+KDP/iRA2QxJvflWdysaEwn2xdFqAqLevQ2DAe1UfMfnBsK1Y9UrvwFrkqM1T5AdlfxyibJ2+oPz22XOVWkXehpDwV/yX2989YhO6MeLHtGUdvl5QaO69SzzbeII1gPmKI4P6uxk=
---

# API 文档

Base URL：`http://127.0.0.1:8000/api`（Docker/云端部署时把域名替换进去）
交互式文档：`http://127.0.0.1:8000/docs`（Swagger UI，可直接点「Try it out」调接口）

## 1. 通用约定

### 1.1 认证

除 `POST /auth/login`、`GET /health` 外，所有接口都需要在请求头带 JWT：

```
Authorization: Bearer <access_token>
```

- token 由 `POST /auth/login` 获取，默认有效期 7 天（`ACCESS_TOKEN_EXPIRE_MINUTES=10080`）。
- 缺失、过期或伪造的 token 一律返回 `401`，前端收到 401 会清除本地 token 并回到登录页。
- 单账号模型：token 的 `sub` 必须等于配置的 `ADMIN_USERNAME`。

### 1.2 内容类型

- 请求与响应均为 `application/json`，只有 `POST /clipboard/upload` 用 `multipart/form-data`。
- 时间字段为 ISO 8601 字符串（服务端生成，UTC 存档）；日期字段为 `YYYY-MM-DD`。

### 1.3 条目类型标识（entry_type）

双向链接、归档、标签检索、搜索共用这套类型名：

| 值 | 含义 |
|----|------|
| `task` | 待办 |
| `memo` | 备忘录 |
| `idea` | 灵感 |
| `clip` | 剪贴板 |
| `review` | 每日复盘 |
| `resource` | 资源库 |

### 1.4 状态码

| 码 | 含义 | 典型场景 |
|----|------|----------|
| 200 | 成功 | GET / PATCH / POST 动作类接口 |
| 201 | 已创建 | 创建类接口 |
| 204 | 成功但无内容 | DELETE |
| 401 | 未认证 / 凭证错误 | 密码错误、token 过期 |
| 404 | 目标不存在 | 访问已删除的 id |
| 422 | 参数校验失败 | 字段类型/范围不符，`detail` 是数组 |
| 429 | 请求过频 | 登录失败 5 分钟内超过 10 次 |
| 500 | 服务端异常 | 数据库不可用等 |
| 503 | 服务未就绪 | 未配置密码哈希依赖等启动期问题 |

### 1.5 登录限流

同一客户端 IP 5 分钟内登录失败 10 次后，后续登录返回 `429`「登录失败次数过多，请稍后再试」，成功登录会重置计数。（客户端识别优先取 `X-Forwarded-For`，反向代理后需透传该头。）

---

## 2. 认证

### POST /auth/login

```json
{ "username": "admin", "password": "你的密码" }
```

响应 `200`：

```json
{ "access_token": "eyJ...", "token_type": "bearer", "expires_in": 604800, "username": "admin" }
```

失败：`401` 账号或密码错误；`429` 失败次数过多。

### GET /auth/me

响应：`{ "username": "admin" }`，可用于校验 token 是否仍有效。

---

## 3. 待办任务 `/tasks`

### GET /tasks

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `q` | string | — | 关键词，匹配标题与备注 |
| `tag` | string | — | 标签名 |
| `filter` | string | `all` | `all` / `active`（未完成）/ `done` / `today` / `week`（未来 7 天）/ `overdue` |
| `priority` | int | — | `0` 低 / `1` 中 / `2` 高 |
| `sort` | string | `created_desc` | `created_desc` / `created_asc` / `due_asc` / `due_desc` / `priority_desc` |
| `include_archived` | bool | `false` | 是否包含已归档 |
| `limit` | int | `500` | 1–2000 |

> 前端 TasksView 目前是「拉全量后本地筛选」，因此 UI 上的筛选/排序不依赖这些参数；接口参数适合脚本与外部调用。

### POST /tasks

```json
{ "title": "写周报", "priority": 2, "due_date": "2026-12-10", "note": "含本周风险项", "tags": ["工作"] }
```

`title` 必填；`priority` 0–2；`due_date` 可空；`tags` 为标签名数组（不存在会自动创建）。

### GET /tasks/{id} · PATCH /tasks/{id} · DELETE /tasks/{id}

- `PATCH` 可改 `title` / `note` / `priority` / `due_date` / `done` / `tags` / `archived`。
- `done` 切到 `true` 时自动写 `completed_at`，切回 `false` 清空。
- `archived: true` 移入归档区，`false` 恢复。
- `DELETE` 返回 `204`，同时清理该任务的双向链接与标签关联。

### POST /tasks/{id}/toggle

切换完成状态，返回更新后的任务。

### POST /tasks/clear-done · DELETE /tasks

删除全部已完成任务，返回删除数量。两个路径等价（`POST /tasks/clear-done` 兼容旧前端）。

### GET /tasks/stats

```json
{
  "total_tasks": 12, "active_tasks": 7, "done_tasks": 5, "overdue_tasks": 2,
  "memos": 3, "ideas": 4, "clips": 5, "reviews": 1, "resources": 3, "archived": 6
}
```

归档计数不含待办以外类型时会一并累计（`archived` 为六类归档总数）。

### GET /tasks/tags/overview

标签总览（与 `GET /tags` 同源），返回每个标签在六类内容中的引用数：

```json
[{"id":1,"name":"实习","task_count":3,"memo_count":1,"idea_count":2,"clip_count":0,"review_count":0,"resource_count":0,"total":6}]
```

---

## 4. 备忘录 `/memos`

| 方法与路径 | 说明 |
|---|---|
| `GET /memos` | 参数 `q`、`tag`、`include_archived`、`limit`（500–2000，默认 500）；按更新时间倒序 |
| `POST /memos` | `{ "title": "...", "content": "...", "tags": ["工作"] }` |
| `GET /memos/{id}` | 单条详情（含完整正文） |
| `PATCH /memos/{id}` | 可改 `title` / `content` / `tags` / `archived` |
| `DELETE /memos/{id}` | `204` |

---

## 5. 灵感 `/ideas`

| 方法与路径 | 说明 |
|---|---|
| `GET /ideas` | 参数 `q`、`tag`、`only_pending`（只看未转待办）、`include_archived`、`limit`；按创建时间倒序 |
| `POST /ideas` | `{ "content": "一句话灵感", "tags": ["创业项目"] }` |
| `PATCH /ideas/{id}` | 可改 `content` / `tags` / `archived` |
| `DELETE /ideas/{id}` | `204`，同时清理双向链接 |
| `POST /ideas/{id}/convert` | 转为待办，`201` 返回新任务 |

`POST /ideas/{id}/convert` 请求体（都可省略）：

```json
{ "title": "自定义标题", "priority": 1, "due_date": "2026-12-12", "note": "备注" }
```

行为：继承灵感标签 → 创建任务 → 回写 `converted_task_id` → 自动建立 `idea ↔ task` 双向链接。

---

## 6. 快速临时剪贴板 `/clipboard`

| 方法与路径 | 说明 |
|---|---|
| `GET /clipboard` | 参数 `kind`（`text` / `url` / `image`）、`q`、`tag`、`pinned_only`、`include_archived`、`limit`（默认 200）；置顶优先、再按时间倒序 |
| `GET /clipboard/ocr/status` | OCR 引擎状态，见下 |
| `POST /clipboard` | 保存文本或网址 `{ "content": "...", "title": "...", "kind": "url", "tags": [] }`，`kind` 省略时按内容自动判断 |
| `POST /clipboard/upload` | 上传截图，`multipart/form-data`，字段名 `file` |
| `POST /clipboard/{id}/ocr` | 对已上传图片重新识别（换引擎/补语言包后用） |
| `PATCH /clipboard/{id}` | 改 `title` / `content` / `tags` / `archived` |
| `POST /clipboard/{id}/pin` | 切换置顶 |
| `DELETE /clipboard/{id}` | `204`；若为截图会同时删除磁盘文件 |
| `POST /clipboard/{id}/to-task` | 转待办，返回 `TaskOut` |
| `POST /clipboard/{id}/to-idea` | 转灵感，返回 `IdeaOut` |
| `POST /clipboard/{id}/to-memo` | 转备忘录，返回 `MemoOut` |

上传限制：仅接受图片（`.png/.jpg/.jpeg/.webp/.gif/.bmp`，MIME 必须 `image/*`），大小受 `MAX_UPLOAD_MB`（默认 8MB）限制，服务端重命名文件并返回可访问的 `image_url`（形如 `/uploads/20261208_xxxx.png`）。

`GET /clipboard/ocr/status` 响应：

```json
{ "available": false, "lang": "chi_sim+eng", "reason": "未安装 pytesseract 或 Tesseract 引擎" }
```

`available:true` 时，上传图片会写入 `ocr_text`，并参与全文搜索。

---

## 7. 每日复盘 `/reviews`

| 方法与路径 | 说明 |
|---|---|
| `GET /reviews` | 参数 `q`、`tag`、`date_from`、`date_to`（`YYYY-MM-DD`）、`include_archived`、`limit`；按日期倒序 |
| `GET /reviews/today` | 今日聚合：今日复盘（可能为 `null`）+ 当天完成/进行中/过期的待办 + 当天灵感 |
| `POST /reviews` | 创建，`review_date` 省略时取今天 |
| `PUT /reviews/{id}` | 整体更新 |
| `POST /reviews/upsert` | 按 `review_date` 有则更新、无则创建（前端「保存」走这个） |
| `DELETE /reviews/{id}` | `204` |

请求体：

```json
{
  "review_date": "2026-12-08",
  "done_summary": "完成了接口联调",
  "blocked_summary": "截图上传在 Nginx 上报 413",
  "new_thoughts": "可以把 OCR 换成云端接口",
  "mood": 4,
  "tags": ["复盘"]
}
```

`mood` 为 1–5 的整数。`GET /reviews/today` 结构：

```json
{
  "review": { "...": "当天复盘或 null" },
  "done_tasks": [], "active_tasks": [], "overdue_tasks": [], "ideas": []
}
```

---

## 8. 资源库 `/resources`

| 方法与路径 | 说明 |
|---|---|
| `GET /resources` | 参数 `category`、`q`、`tag`、`include_archived`、`limit` |
| `GET /resources/categories` | 各分类条目数 `[{ "category": "面试", "count": 2 }]` |
| `GET /resources/{id}` | 详情 |
| `POST /resources` | `{ "title": "...", "category": "面试", "content": "...", "url": null, "is_template": true, "tags": [] }` |
| `PUT /resources/{id}` | 整体更新 |
| `POST /resources/{id}/use` | `use_count + 1` 并返回（前端「复制」时调用） |
| `DELETE /resources/{id}` | `204` |

---

## 9. 双向链接 `/links`

### POST /links

```json
{ "from_type": "task", "from_id": 3, "to_type": "memo", "to_id": 1, "note": "参考资料" }
```

- 只存一条有向边，查询时双向匹配。
- 自关联（同类型同 id）返回 `400`；端点不存在返回 `404`；重复创建返回已存在的链接。

### GET /links/{entry_type}/{entry_id}

```json
{ "entry_type": "task", "entry_id": 3, "links": [ { "id": 1, "from_type": "task", "from_id": 3, "to_type": "memo", "to_id": 1, "note": "参考资料", "target": { "...": "目标条目摘要" } } ] }
```

`links` 中每条都带 `target` 摘要（类型、标题、预览），前端直接渲染，无需再逐条查询。

### DELETE /links/{link_id}

`204`。删除任意一端条目时，相关链接由服务端自动清理。

---

## 10. 归档区 `/archives`

### GET /archives

| 参数 | 说明 |
|---|---|
| `type` | `all`（默认）或六种 `entry_type` 之一 |
| `q` | 关键词（匹配标题/内容预览） |
| `limit` | 默认 300 |

响应：

```json
{
  "counts": { "task": 2, "memo": 0, "idea": 1, "clip": 0, "review": 0, "resource": 0, "total": 3 },
  "items": [
    { "entry_type": "task", "entry_id": 7, "title": "写周报", "preview": "...",
      "archived_at": "2026-12-08T10:00:00", "archive_reason": "done", "tags": ["工作"] }
  ]
}
```

`archive_reason` 取值：`done`（已完成）、`overdue`（过期未转待办的灵感）、`manual`（手动归档）。

### POST /archives/add · POST /archives/restore

```json
{ "type": "task", "id": 7 }
```

分别用于手动归档与恢复，返回该条目的归档信息/恢复结果。

### POST /archives/auto

一键自动归档：把已完成待办（受 `ARCHIVE_DONE_TASKS` 控制）和超过 `IDEA_ARCHIVE_DAYS` 天仍未转待办的灵感收进归档。

```json
{ "archived_tasks": 3, "archived_ideas": 2, "total": 5 }
```

---

## 11. 标签 `/tags`

| 方法与路径 | 说明 |
|---|---|
| `GET /tags` | 全部标签及分类型引用数（结构同 3.8 的 tag overview） |
| `POST /tags` | `{ "name": "实习" }` 创建标签 |
| `PATCH /tags/{id}` | `{ "name": "新名字" }` 重命名（唯一性冲突返回 `409`） |
| `DELETE /tags/{id}` | `204`，仅删除标签与关联关系，不删除内容 |
| `GET /tags/{tag_name}/items` | 某标签下的跨类型条目，参数 `include_archived`、`limit` |

`GET /tags/{tag_name}/items` 响应：

```json
{
  "tag": { "id": 1, "name": "实习", "color": null },
  "total": 2,
  "items": [
    { "type": "clip", "id": 1, "title": "https://example.com/design-system-notes",
      "preview": "https://example.com/design-system-notes", "updated_at": "2026-12-08T09:17:30" }
  ]
}
```

`items` 是跨类型的扁平列表，`type` 取自 1.3 的类型标识，前端直接按类型过滤并用 `type + id` 跳转对应模块。

> 路径含中文标签名时需 URL 编码。浏览器 `encodeURIComponent` 直接可用；命令行请用 `curl --get --data-urlencode "q=..."` 或先 `urllib.parse.quote` 编码，否则部分终端/客户端会报参数错误。

---

## 12. 全文搜索 `/search`

### GET /search

| 参数 | 默认 | 说明 |
|---|---|---|
| `q` | — | 关键词（必填才有结果） |
| `tag` | — | 限定标签 |
| `include_archived` | `false` | 是否包含归档 |
| `limit` | 20（每类） | 每类返回上限 |

响应按类型分区：

```json
{
  "query": "面试",
  "tasks": [], "memos": [], "ideas": [], "clips": [], "reviews": [], "resources": [],
  "total": 0
}
```

命中字段：待办（标题/备注/标签）、备忘录（标题/正文）、灵感（内容）、剪贴板（标题/文本/**截图 OCR 文本**）、复盘（三栏正文）、资源库（标题/分类/正文/链接）。

### GET /search/links/{entry_type}/{entry_id}

等价于 `GET /links/{entry_type}/{entry_id}`，保留为搜索场景的语义别名。

---

## 13. curl 速查

```bash
BASE=http://127.0.0.1:8000/api

# 1) 登录并取出 token
TOKEN=$(curl -s -X POST $BASE/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"你的密码"}' | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

AUTH="Authorization: Bearer $TOKEN"

# 2) 建一条待办
curl -s -X POST $BASE/tasks -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"title":"准备家教面试","priority":2,"due_date":"2026-12-12","tags":["实习","家教"]}'

# 3) 今日总览
curl -s $BASE/reviews/today -H "$AUTH"

# 4) 所有标签
curl -s $BASE/tags -H "$AUTH"

# 5) 中文标签检索（必须 urlencode）
curl -s -G $BASE/tags/%E5%AE%9E%E4%B9%A0/items -H "$AUTH"
# 或
curl -s -G "$BASE/tags/实习/items" --data-urlencode "" -H "$AUTH"

# 6) 中文关键词全文搜索
curl -s -G $BASE/search --data-urlencode "q=面试" -H "$AUTH"

# 7) 上传截图
curl -s -X POST $BASE/clipboard/upload -H "$AUTH" -F "file=@D:/截图/报表.png"

# 8) 把某条灵感转成待办
curl -s -X POST $BASE/ideas/3/convert -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"priority":1,"due_date":"2026-12-15"}'

# 9) 建立双向链接
curl -s -X POST $BASE/links -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"from_type":"task","from_id":1,"to_type":"resource","to_id":2,"note":"模板"}'

# 10) 自动归档
curl -s -X POST $BASE/archives/auto -H "$AUTH"

# 11) 健康检查（无需 token）
curl -s http://127.0.0.1:8000/api/health
```

PowerShell 下把 `\` 换行改成反引号 `` ` ``，或直接写成一行；`$TOKEN` 用 `$env:TOKEN` 或变量赋值语法。
*（内容由AI生成，仅供参考）*

// 统一后端请求封装：JWT 鉴权、错误提示、离线友好提示
const BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const TOKEN_KEY = 'todo_cloud_token'
const USER_KEY = 'todo_cloud_user'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token, username) {
  try {
    localStorage.setItem(TOKEN_KEY, token || '')
    if (username) localStorage.setItem(USER_KEY, username)
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore */
  }
}

export function getStoredUser() {
  try {
    return localStorage.getItem(USER_KEY) || ''
  } catch {
    return ''
  }
}

function buildUrl(path, params) {
  const url = BASE + (path.startsWith('/') ? path : `/${path}`)
  if (!params) return url
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    qs.append(key, value)
  })
  const query = qs.toString()
  return query ? `${url}?${query}` : url
}

async function request(path, { method = 'GET', body, params, form } = {}) {
  const headers = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let payload
  if (form) {
    payload = form
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(buildUrl(path, params), { method, headers, body: payload })
  } catch {
    throw new Error('网络异常，请检查网络或后端服务是否已启动')
  }

  if (response.status === 401) {
    clearToken()
    window.dispatchEvent(new CustomEvent('auth-expired'))
    throw new Error('登录已过期，请重新登录')
  }
  if (response.status === 204) return null

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { detail: text }
    }
  }

  if (!response.ok) {
    let message = (data && data.detail) || '请求失败'
    if (Array.isArray(message)) message = message.map((item) => item.msg || JSON.stringify(item)).join('；')
    else if (typeof message !== 'string') message = JSON.stringify(message)
    if (response.status === 429) message = '操作过于频繁，请稍后再试'
    else if (response.status >= 500) message = '服务器出错，请稍后重试'
    throw new Error(message)
  }
  return data
}

export const auth = {
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  me: () => request('/auth/me'),
}

export const tasks = {
  list: (params) => request('/tasks', { params }),
  get: (id) => request(`/tasks/${id}`),
  create: (payload) => request('/tasks', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/tasks/${id}`, { method: 'PATCH', body: payload }),
  toggle: (id) => request(`/tasks/${id}/toggle`, { method: 'POST' }),
  remove: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
  clearDone: () => request('/tasks/clear-done', { method: 'POST' }),
  stats: () => request('/tasks/stats'),
  tagOverview: () => request('/tasks/tags/overview'),
}

export const memos = {
  list: (params) => request('/memos', { params }),
  get: (id) => request(`/memos/${id}`),
  create: (payload) => request('/memos', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/memos/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) => request(`/memos/${id}`, { method: 'DELETE' }),
}

export const ideas = {
  list: (params) => request('/ideas', { params }),
  create: (payload) => request('/ideas', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/ideas/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) => request(`/ideas/${id}`, { method: 'DELETE' }),
  convert: (id, payload = {}) => request(`/ideas/${id}/convert`, { method: 'POST', body: payload }),
}

export const clips = {
  list: (params) => request('/clipboard', { params }),
  create: (payload) => request('/clipboard', { method: 'POST', body: payload }),
  upload: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/clipboard/upload', { method: 'POST', form })
  },
  update: (id, payload) => request(`/clipboard/${id}`, { method: 'PATCH', body: payload }),
  pin: (id) => request(`/clipboard/${id}/pin`, { method: 'POST' }),
  redoOcr: (id) => request(`/clipboard/${id}/ocr`, { method: 'POST' }),
  ocrStatus: () => request('/clipboard/ocr/status'),
  remove: (id) => request(`/clipboard/${id}`, { method: 'DELETE' }),
  toTask: (id, payload = {}) => request(`/clipboard/${id}/to-task`, { method: 'POST', body: payload }),
  toIdea: (id, payload = {}) => request(`/clipboard/${id}/to-idea`, { method: 'POST', body: payload }),
  toMemo: (id, payload = {}) => request(`/clipboard/${id}/to-memo`, { method: 'POST', body: payload }),
}

export const reviews = {
  list: (params) => request('/reviews', { params }),
  today: () => request('/reviews/today'),
  create: (payload) => request('/reviews', { method: 'POST', body: payload }),
  upsert: (payload) => request('/reviews/upsert', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/reviews/${id}`, { method: 'PUT', body: payload }),
  remove: (id) => request(`/reviews/${id}`, { method: 'DELETE' }),
}

export const resources = {
  list: (params) => request('/resources', { params }),
  categories: () => request('/resources/categories'),
  create: (payload) => request('/resources', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/resources/${id}`, { method: 'PUT', body: payload }),
  use: (id) => request(`/resources/${id}/use`, { method: 'POST' }),
  remove: (id) => request(`/resources/${id}`, { method: 'DELETE' }),
}

export const links = {
  get: (entryType, entryId) => request(`/links/${entryType}/${entryId}`),
  create: (payload) => request('/links', { method: 'POST', body: payload }),
  remove: (id) => request(`/links/${id}`, { method: 'DELETE' }),
}

export const archives = {
  list: (params) => request('/archives', { params }),
  add: (type, id) => request('/archives/add', { method: 'POST', body: { type, id } }),
  restore: (type, id) => request('/archives/restore', { method: 'POST', body: { type, id } }),
  auto: () => request('/archives/auto', { method: 'POST' }),
}

export const tags = {
  list: () => request('/tags'),
  create: (payload) => request('/tags', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/tags/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) => request(`/tags/${id}`, { method: 'DELETE' }),
  items: (name) => request(`/tags/${encodeURIComponent(name)}/items`),
}

export const searchAll = (q, tag) => request('/search', { params: { q, tag } })

export const ENTRY_LABELS = {
  task: '待办',
  memo: '备忘',
  idea: '灵感',
  clip: '剪贴板',
  review: '复盘',
  resource: '资源库',
}

export const ENTRY_VIEWS = {
  task: 'tasks',
  memo: 'memos',
  idea: 'ideas',
  clip: 'clips',
  review: 'reviews',
  resource: 'resources',
}

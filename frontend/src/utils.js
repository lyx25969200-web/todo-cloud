export const PRIORITIES = [
  { value: 0, label: '低', className: 'p-low' },
  { value: 1, label: '中', className: 'p-mid' },
  { value: 2, label: '高', className: 'p-high' },
]

export function priorityMeta(value) {
  return PRIORITIES.find((item) => item.value === value) || PRIORITIES[1]
}

// 后端返回的是 naive UTC 时间，这里按 UTC 解析成浏览器本地时间
export function parseServerDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value)
  return new Date(hasZone ? value : `${value}Z`)
}

export function formatDateTime(value) {
  const date = parseServerDate(value)
  if (!date || Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

export function relativeTime(value) {
  const date = parseServerDate(value)
  if (!date || Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`
  return formatDateTime(value).slice(0, 10)
}

export function todayISO() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function dueInfo(dueDate, done) {
  if (!dueDate) return null
  const today = todayISO()
  const diffDays = Math.round(
    (new Date(`${dueDate}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000
  )
  if (done) return { text: dueDate.slice(5), tone: 'muted' }
  if (diffDays < 0) return { text: `逾期 ${Math.abs(diffDays)} 天`, tone: 'danger' }
  if (diffDays === 0) return { text: '今天到期', tone: 'warn' }
  if (diffDays === 1) return { text: '明天到期', tone: 'warn' }
  if (diffDays <= 7) return { text: `${diffDays} 天后`, tone: 'normal' }
  return { text: dueDate.slice(5), tone: 'muted' }
}

export function excerpt(text, length = 120) {
  if (!text) return ''
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > length ? `${flat.slice(0, length)}…` : flat
}

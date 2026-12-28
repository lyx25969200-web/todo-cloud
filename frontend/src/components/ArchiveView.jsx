import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import { EmptyState, Spinner } from './ui'
import { relativeTime } from '../utils'

const TYPE_TABS = [
  { key: '', label: '全部' },
  { key: 'task', label: '待办' },
  { key: 'memo', label: '备忘' },
  { key: 'idea', label: '灵感' },
  { key: 'clip', label: '剪贴板' },
  { key: 'review', label: '复盘' },
  { key: 'resource', label: '资源库' },
]

const REASON_LABELS = {
  done: '已完成',
  overdue: '过期未处理',
  manual: '手动归档',
}

function pickTitle(item) {
  return item.title || item.name || item.preview || (item.content ? String(item.content).slice(0, 60) : `#${item.id}`)
}

/** 归档区：完成的待办、过期灵感等统一收进来，不删除、不污染主列表。 */
export default function ArchiveView({ notify, onOpenEntry }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [type, setType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [running, setRunning] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.archives.list()
      setData(res)
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  const items = useMemo(() => {
    const raw = Array.isArray(data) ? data : data?.items || []
    const kw = keyword.trim().toLowerCase()
    return raw
      .filter((item) => (type ? item.type === type : true))
      .filter((item) => {
        if (!kw) return true
        const text = [item.title, item.preview, item.content, item.entry?.title, item.entry?.content]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return text.includes(kw)
      })
  }, [data, type, keyword])

  const stats = (!Array.isArray(data) && data?.counts) || null

  const restore = async (item) => {
    try {
      await api.archives.restore(item.type, item.id)
      await load()
      notify?.('已恢复到主列表')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const runAuto = async () => {
    setRunning(true)
    try {
      const res = await api.archives.auto()
      await load()
      const count = res?.archived ?? res?.count ?? res?.total
      notify?.(count ? `已自动归档 ${count} 条` : '没有需要自动归档的内容')
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="archives" size={20} strokeWidth={2} />
          归档区
        </h2>
          <p className="view-sub">完成的待办与过期的灵感不删除，统一收在这里，方便日后复盘。</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-ghost btn-mini" onClick={runAuto} disabled={running}>
            <Icon name="archives" size={14} />
            {running ? '归档中…' : '一键自动归档'}
          </button>
        </div>
      </div>

      {stats && (
        <div className="stat-strip">
          {Object.entries(stats).map(([key, value]) => (
            <span key={key}>
              {api.ENTRY_LABELS[key] || value?.label || key}
              <strong>{typeof value === 'number' ? value : value?.count ?? 0}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="filter-bar">
        <div className="chips">
          {TYPE_TABS.map((tab) => (
            <button
              type="button"
              key={tab.key || 'all'}
              className={`chip ${type === tab.key ? 'chip-active' : ''}`}
              onClick={() => setType(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="filter-right">
          <input
            className="search-input"
            value={keyword}
            placeholder="搜索归档内容…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <EmptyState icon="archives" title="归档区是空的" desc="点「一键自动归档」可把已完成待办和过期灵感收进来。" />
      ) : (
        <ul className="archive-list">
          {items.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <span className={`link-type type-${item.type}`}>{api.ENTRY_LABELS[item.type] || item.type}</span>
              <div className="archive-main">
                <strong>{pickTitle(item)}</strong>
                {(item.preview || item.content) && <p>{item.preview || item.content}</p>}
                <div className="tag-row">
                  {item.archive_reason && <span className="pill p-low">{REASON_LABELS[item.archive_reason] || item.archive_reason}</span>}
                  {item.archived_at && <span className="link-hint">归档于 {relativeTime(item.archived_at)}</span>}
                  {(item.tags || []).map((t) => (
                    <span className="tag-chip small" key={t.id || t.name}>
                      #{t.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="archive-ops">
                {onOpenEntry && api.ENTRY_VIEWS[item.type] && (
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => onOpenEntry(item.type, item.id)}>
                    <Icon name="search" size={14} />
                    查看
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => restore(item)}>
                  <Icon name="refresh" size={14} />
                  恢复
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

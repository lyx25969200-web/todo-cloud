import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import { EmptyState, Spinner } from './ui'
import { relativeTime } from '../utils'

const TYPE_ORDER = [
  { key: 'task', label: '待办', countKey: 'task_count' },
  { key: 'memo', label: '备忘', countKey: 'memo_count' },
  { key: 'idea', label: '灵感', countKey: 'idea_count' },
  { key: 'clip', label: '剪贴板', countKey: 'clip_count' },
  { key: 'review', label: '复盘', countKey: 'review_count' },
  { key: 'resource', label: '资源库', countKey: 'resource_count' },
]

function totalOf(tag) {
  return TYPE_ORDER.reduce((sum, item) => sum + (tag[item.countKey] || 0), 0) || tag.total || 0
}

/** 标签系统：三类（乃至六类）内容共用一套标签，点标签可跨类型查看。 */
export default function TagsView({ tags, loading, onRefresh, notify, onOpenEntry }) {
  const [active, setActive] = useState('')
  const [items, setItems] = useState([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [typeFilter, setTypeFilter] = useState('')

  const sorted = useMemo(() => {
    const list = Array.isArray(tags) ? tags : []
    return [...list].sort((a, b) => totalOf(b) - totalOf(a))
  }, [tags])

  const loadItems = useCallback(
    async (name) => {
      if (!name) return
      setItemsLoading(true)
      try {
        const res = await api.tags.items(name)
        setItems(Array.isArray(res) ? res : res?.items || [])
      } catch (err) {
        notify?.(err.message, 'error')
        setItems([])
      } finally {
        setItemsLoading(false)
      }
    },
    [notify]
  )

  useEffect(() => {
    if (active) loadItems(active)
  }, [active, loadItems])

  const shown = useMemo(
    () => items.filter((item) => (typeFilter ? item.type === typeFilter : true)),
    [items, typeFilter]
  )

  const availableTypes = useMemo(() => {
    const map = new Map()
    items.forEach((item) => map.set(item.type, (map.get(item.type) || 0) + 1))
    return TYPE_ORDER.filter((t) => map.has(t.key)).map((t) => ({ ...t, count: map.get(t.key) }))
  }, [items])

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="tags" size={20} strokeWidth={2} />
          标签
        </h2>
          <p className="view-sub">所有内容共用一套标签，换个标签就能看到同一主题下的待办、备忘和灵感。</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-ghost btn-mini" onClick={() => onRefresh?.()}>
            <Icon name="refresh" size={14} />
            刷新
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : sorted.length === 0 ? (
        <EmptyState icon="tags" title="还没有标签" desc="在新建待办、备忘或灵感时输入 #标签 即可创建。" />
      ) : (
        <div className="tag-list">
          {sorted.map((tag) => (
            <button
              type="button"
              key={tag.id || tag.name}
              className={`tag-card ${active === tag.name ? 'active' : ''}`}
              onClick={() => {
                setActive(tag.name)
                setTypeFilter('')
              }}
            >
              <strong>#{tag.name}</strong>
              <div className="tag-card-counts">
                {TYPE_ORDER.filter((t) => tag[t.countKey]).map((t) => (
                  <span key={t.key}>
                    {t.label} {tag[t.countKey]}
                  </span>
                ))}
              </div>
              <em>{totalOf(tag)} 条</em>
            </button>
          ))}
        </div>
      )}

      {active && (
        <section className="tag-detail">
          <div className="filter-bar">
            <div className="chips">
              <button
                type="button"
                className={`chip ${typeFilter === '' ? 'chip-active' : ''}`}
                onClick={() => setTypeFilter('')}
              >
                全部 {items.length}
              </button>
              {availableTypes.map((t) => (
                <button
                  type="button"
                  key={t.key}
                  className={`chip ${typeFilter === t.key ? 'chip-active' : ''}`}
                  onClick={() => setTypeFilter(t.key)}
                >
                  {t.label} {t.count}
                </button>
              ))}
            </div>
          </div>

          {itemsLoading ? (
            <Spinner />
          ) : shown.length === 0 ? (
            <EmptyState icon="inbox" title="这个标签下暂时没有内容" />
          ) : (
            <ul className="result-list">
              {shown.map((item) => (
                <li key={`${item.type}-${item.id}`} onClick={() => onOpenEntry?.(item.type, item.id)}>
                  <span className={`link-type type-${item.type}`}>{api.ENTRY_LABELS[item.type] || item.type}</span>
                  <div>
                    <strong>{item.title || item.preview || `#${item.id}`}</strong>
                    <p>{item.preview || (item.done === true ? '已完成' : item.done === false ? '进行中' : '—')}</p>
                  </div>
                  <span className="link-hint">{relativeTime(item.updated_at || item.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

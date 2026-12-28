import { useCallback, useEffect, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import { excerpt } from '../utils'

const TARGET_TYPES = ['task', 'memo', 'idea', 'clip', 'review', 'resource']

const LISTERS = {
  task: (q) => api.tasks.list({ q, limit: 20 }),
  memo: (q) => api.memos.list({ q, limit: 20 }),
  idea: (q) => api.ideas.list({ q, limit: 20 }),
  clip: (q) => api.clips.list({ q, limit: 20 }),
  review: (q) => api.reviews.list({ q, limit: 20 }),
  resource: (q) => api.resources.list({ q, limit: 20 }),
}

function briefTitle(entry) {
  if (!entry) return ''
  if (entry.title) return entry.title
  return excerpt(entry.content || entry.done_summary || '', 40) || `#${entry.id}`
}

/** 双向链接面板：展示某条目的关联内容，并支持新增/删除关联。 */
export default function LinkPanel({ entryType, entryId, onToast, onChanged, compact = false }) {
  const [bundle, setBundle] = useState(null)
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [targetType, setTargetType] = useState('memo')
  const [keyword, setKeyword] = useState('')
  const [candidates, setCandidates] = useState([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!entryType || !entryId) return
    setLoading(true)
    try {
      const data = await api.links.get(entryType, entryId)
      setBundle(data)
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [entryType, entryId, onToast])

  useEffect(() => {
    load()
  }, [load])

  const search = useCallback(
    async (type, q) => {
      try {
        const list = await LISTERS[type](q)
        setCandidates(Array.isArray(list) ? list : [])
      } catch (err) {
        onToast?.(err.message, 'error')
      }
    },
    [onToast],
  )

  useEffect(() => {
    if (!adding) return
    const timer = setTimeout(() => search(targetType, keyword.trim()), 250)
    return () => clearTimeout(timer)
  }, [adding, targetType, keyword, search])

  const addLink = async (target) => {
    if (!target) return
    setBusy(true)
    try {
      await api.links.create({
        from_type: entryType,
        from_id: entryId,
        to_type: targetType,
        to_id: target.id,
        note: '',
      })
      onToast?.('已建立双向链接')
      setKeyword('')
      setAdding(false)
      await load()
      onChanged?.()
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const removeLink = async (linkId) => {
    setBusy(true)
    try {
      await api.links.remove(linkId)
      onToast?.('已取消链接')
      await load()
      onChanged?.()
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const links = bundle?.links || []

  return (
    <div className="link-panel">
      <div className="link-head">
        <strong>关联内容（双向链接）</strong>
        <button type="button" className="btn btn-ghost btn-mini" onClick={() => setAdding((v) => !v)}>
          <Icon name="link" size={14} />
          {adding ? '收起' : '+ 添加关联'}
        </button>
      </div>

      {loading && <p className="link-hint">加载中…</p>}
      {!loading && links.length === 0 && <p className="link-hint">还没有关联，可以把待办和对应的备忘、灵感串起来。</p>}

      {links.length > 0 && (
        <ul className="link-list">
          {links.map((link) => (
            <li key={link.id}>
              <span className={`link-type type-${link.target?.type || link.to_type}`}>
                {api.ENTRY_LABELS[link.target?.type || link.to_type] || link.target?.type}
              </span>
              <span className="link-title">{briefTitle(link.target)}</span>
              {link.note && <em className="link-note">{link.note}</em>}
              <button
                type="button"
                className="icon-btn danger"
                title="取消关联"
                disabled={busy}
                onClick={() => removeLink(link.id)}
              >
                <Icon name="x" size={13} strokeWidth={2.2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <div className="link-add">
          <div className="segmented">
            {TARGET_TYPES.filter((t) => !(t === entryType)).map((type) => (
              <button
                type="button"
                key={type}
                className={targetType === type ? 'active' : ''}
                onClick={() => {
                  setTargetType(type)
                  setCandidates([])
                }}
              >
                {api.ENTRY_LABELS[type]}
              </button>
            ))}
          </div>
          <input
            className="search-input"
            value={keyword}
            placeholder={`搜索${api.ENTRY_LABELS[targetType]}标题或内容…`}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {candidates.length > 0 && (
            <ul className="result-list link-candidates">
              {candidates.slice(0, 8).map((item) => (
                <li key={item.id} onClick={() => addLink(item)}>
                  <strong>{briefTitle(item)}</strong>
                  <span>{excerpt(item.content || item.note || item.done_summary || '', 40)}</span>
                </li>
              ))}
            </ul>
          )}
          {!compact && candidates.length === 0 && <p className="link-hint">输入关键词可搜索可关联内容。</p>}
        </div>
      )}
    </div>
  )
}

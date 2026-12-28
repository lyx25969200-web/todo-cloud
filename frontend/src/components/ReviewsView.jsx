import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { formatDateTime, relativeTime, todayISO } from '../utils'

const MOODS = [
  { value: 1, label: '😖 崩' },
  { value: 2, label: '😕 累' },
  { value: 3, label: '🙂 还行' },
  { value: 4, label: '😃 不错' },
  { value: 5, label: '🤩 高效' },
]

function TaskMini({ item, onClick }) {
  return (
    <li className={`review-task ${item.done ? 'is-done' : ''}`} onClick={() => onClick?.(item)}>
      <span className="review-task-title">{item.title}</span>
      {item.priority >= 2 && <span className="pill p-high">重要</span>}
    </li>
  )
}

/** 每日复盘：完成情况 + 卡点 + 新想法，配当天待办与灵感回顾。 */
export default function ReviewsView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify, onOpenEntry }) {
  const [today, setToday] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ done_summary: '', blocked_summary: '', new_thoughts: '', mood: 3, tags: [] })
  const [saving, setSaving] = useState(false)
  const [tag, setTag] = useState(initialTag)
  const [keyword, setKeyword] = useState('')
  const [linkFor, setLinkFor] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [todayData, list] = await Promise.all([api.reviews.today(), api.reviews.list()])
      setToday(todayData)
      setHistory(Array.isArray(list) ? list : [])
      const current = todayData?.review
      setForm({
        done_summary: current?.done_summary || '',
        blocked_summary: current?.blocked_summary || '',
        new_thoughts: current?.new_thoughts || '',
        mood: current?.mood || 3,
        tags: (current?.tags || []).map((t) => t.name),
      })
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setTag(initialTag)
  }, [initialTag])

  const filteredHistory = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return history
      .filter((item) => (tag ? (item.tags || []).some((t) => t.name === tag) : true))
      .filter((item) => {
        if (!kw) return true
        return [item.done_summary, item.blocked_summary, item.new_thoughts]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(kw)
      })
  }, [history, tag, keyword])

  const save = async () => {
    setSaving(true)
    try {
      await api.reviews.upsert({ ...form, review_date: todayISO() })
      await load()
      refreshTags?.()
      notify?.('今日复盘已保存')
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm('删除这条复盘？')) return
    try {
      await api.reviews.remove(item.id)
      await load()
      notify?.('已删除')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const doneTasks = today?.done_tasks || []
  const activeTasks = today?.active_tasks || []
  const overdueTasks = today?.overdue_tasks || []
  const ideasToday = today?.ideas_today || []

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="reviews" size={20} strokeWidth={2} />
          每日复盘
        </h2>
          <p className="view-sub">每天 3 分钟：完成了什么、卡在哪里、冒出了什么新想法。</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary btn-mini" onClick={save} disabled={saving}>
            <Icon name="check" size={14} />
            {saving ? '保存中…' : '保存今日复盘'}
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <>
          <section className="review-today">
            <div className="review-today-head">
              <h3>{today?.review?.review_date || todayISO()} 复盘</h3>
              <div className="chips">
                {MOODS.map((mood) => (
                  <button
                    type="button"
                    key={mood.value}
                    className={`chip ${form.mood === mood.value ? 'chip-active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, mood: mood.value }))}
                  >
                    {mood.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="review-grid">
              <label className="field">
                <span>今天完成了什么</span>
                <textarea
                  className="memo-textarea"
                  value={form.done_summary}
                  placeholder="例如：把简历改完并投了 3 家"
                  onChange={(e) => setForm((prev) => ({ ...prev, done_summary: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>卡在哪里</span>
                <textarea
                  className="memo-textarea"
                  value={form.blocked_summary}
                  placeholder="例如：项目复盘写不顺，缺少数据"
                  onChange={(e) => setForm((prev) => ({ ...prev, blocked_summary: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>新想法</span>
                <textarea
                  className="memo-textarea"
                  value={form.new_thoughts}
                  placeholder="例如：可以做个自动归档小工具"
                  onChange={(e) => setForm((prev) => ({ ...prev, new_thoughts: e.target.value }))}
                />
              </label>
            </div>

            <div className="field">
              <span>标签</span>
              <TagInput
                value={form.tags}
                onChange={(tags) => setForm((prev) => ({ ...prev, tags }))}
                suggestions={tagSuggestions}
              />
            </div>

            <div className="review-day-summary">
              <div className="review-day-col">
                <h4>今天完成 {doneTasks.length}</h4>
                {doneTasks.length === 0 ? (
                  <p className="link-hint">还没有勾掉的任务。</p>
                ) : (
                  <ul>
                    {doneTasks.map((item) => (
                      <TaskMini key={item.id} item={item} onClick={() => onOpenEntry?.('task', item.id)} />
                    ))}
                  </ul>
                )}
              </div>
              <div className="review-day-col">
                <h4>进行中 {activeTasks.length}</h4>
                {activeTasks.length === 0 ? (
                  <p className="link-hint">没有进行中的任务。</p>
                ) : (
                  <ul>
                    {activeTasks.slice(0, 8).map((item) => (
                      <TaskMini key={item.id} item={item} onClick={() => onOpenEntry?.('task', item.id)} />
                    ))}
                  </ul>
                )}
              </div>
              <div className="review-day-col">
                <h4>今天过期 {overdueTasks.length}</h4>
                {overdueTasks.length === 0 ? (
                  <p className="link-hint">没有过期待办，稳。</p>
                ) : (
                  <ul>
                    {overdueTasks.slice(0, 8).map((item) => (
                      <TaskMini key={item.id} item={item} onClick={() => onOpenEntry?.('task', item.id)} />
                    ))}
                  </ul>
                )}
              </div>
              <div className="review-day-col">
                <h4>今天灵感 {ideasToday.length}</h4>
                {ideasToday.length === 0 ? (
                  <p className="link-hint">今天还没记灵感。</p>
                ) : (
                  <ul>
                    {ideasToday.slice(0, 8).map((item) => (
                      <li key={item.id} className="review-task" onClick={() => onOpenEntry?.('idea', item.id)}>
                        <span className="review-task-title">{item.content}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          <div className="filter-bar">
            <div className="chips">
              {tag && (
                <button
                  type="button"
                  className="tag-chip active"
                  onClick={() => {
                    setTag('')
                    clearInitialTag?.()
                  }}
                >
                  #{tag} <Icon name="x" size={11} strokeWidth={2.6} />
                </button>
              )}
            </div>
            <div className="filter-right">
              <input
                className="search-input"
                value={keyword}
                placeholder="搜索历史复盘…"
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
          </div>

          <h3 className="section-title">历史复盘</h3>
          {filteredHistory.length === 0 ? (
            <EmptyState icon="calendar" title="还没有复盘记录" desc="今天先写一段，明天回看会很有用。" />
          ) : (
            <ul className="review-history">
              {filteredHistory.map((item) => (
                <li key={item.id}>
                  <header>
                    <strong>{item.review_date}</strong>
                    {item.mood && <span className="pill p-low">{MOODS.find((m) => m.value === item.mood)?.label || `心情 ${item.mood}`}</span>}
                    <time>{relativeTime(item.updated_at)}</time>
                    <span className="review-history-ops">
                      <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(item)}>
                        <Icon name="link" size={14} />
                        关联
                      </button>
                      <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(item)}>
                        <Icon name="x" size={13} strokeWidth={2.2} />
                      </button>
                    </span>
                  </header>
                  {item.done_summary && <p><em>完成</em>{item.done_summary}</p>}
                  {item.blocked_summary && <p><em>卡点</em>{item.blocked_summary}</p>}
                  {item.new_thoughts && <p><em>想法</em>{item.new_thoughts}</p>}
                  <div className="tag-row">
                    {(item.tags || []).map((t) => (
                      <span className="tag-chip small" key={t.id}>
                        #{t.name}
                      </span>
                    ))}
                    <span className="link-hint">{formatDateTime(item.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {linkFor && (
        <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && setLinkFor(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <header className="modal-head">
              <h3>关联内容 · {linkFor.review_date}</h3>
              <button type="button" className="icon-btn" onClick={() => setLinkFor(null)} aria-label="关闭">
                <Icon name="x" size={13} strokeWidth={2.2} />
              </button>
            </header>
            <div className="modal-body">
              <LinkPanel entryType="review" entryId={linkFor.id} onToast={notify} onChanged={load} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

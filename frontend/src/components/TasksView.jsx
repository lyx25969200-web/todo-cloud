import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import Modal, { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { PRIORITIES, priorityMeta, todayISO } from '../utils'

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'today', label: '今天' },
  { key: 'week', label: '本周' },
  { key: 'overdue', label: '已过期' },
  { key: 'done', label: '已完成' },
]

const SORTS = [
  { key: 'created', label: '按创建' },
  { key: 'due', label: '按截止' },
  { key: 'priority', label: '按优先级' },
]

function startOfWeekISO() {
  const now = new Date()
  const day = (now.getDay() + 6) % 7
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day)
  const pad = (n) => String(n).padStart(2, '0')
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`
}

function dueInfoOf(dueDate, done) {
  if (!dueDate) return null
  const today = todayISO()
  if (done) return { text: dueDate, state: 'done' }
  if (dueDate < today) return { text: `已过期 · ${dueDate}`, state: 'overdue' }
  if (dueDate === today) return { text: '今天到期', state: 'today' }
  return { text: dueDate, state: 'future' }
}

export default function TasksView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify, onOpenEntry, focusId = null, onFocusConsumed }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('created')
  const [tag, setTag] = useState(initialTag)
  const [keyword, setKeyword] = useState('')
  const [quickTitle, setQuickTitle] = useState('')
  const [quickPriority, setQuickPriority] = useState(1)
  const [quickDue, setQuickDue] = useState('')
  const [editing, setEditing] = useState(null)
  const [linkFor, setLinkFor] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.tasks.list({ limit: 500 })
      setTasks(Array.isArray(list) ? list : [])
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

  // 从搜索结果 / 标签 / 链接面板跳转过来时，直接打开对应条目
  useEffect(() => {
    if (!focusId) return
    const found = tasks.find((item) => item.id === focusId)
    if (found) setEditing(found)
    onFocusConsumed?.()
  }, [focusId, tasks])

  const visible = useMemo(() => {
    const today = todayISO()
    const weekEnd = (() => {
      const start = new Date(startOfWeekISO())
      const end = new Date(start.getTime() + 6 * 86400000)
      const pad = (n) => String(n).padStart(2, '0')
      return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`
    })()
    const kw = keyword.trim().toLowerCase()

    const rows = tasks
      .filter((task) => (tag ? (task.tags || []).some((t) => t.name === tag) : true))
      .filter((task) => {
        if (!kw) return true
        return [task.title, task.note].filter(Boolean).join(' ').toLowerCase().includes(kw)
      })
      .filter((task) => {
        if (filter === 'all') return !task.done
        if (filter === 'done') return task.done
        if (!task.due_date) return false
        if (filter === 'today') return task.due_date === today
        if (filter === 'week') return task.due_date >= today && task.due_date <= weekEnd
        if (filter === 'overdue') return task.due_date < today && !task.done
        return true
      })

    return rows.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (sort === 'priority') {
        if (b.priority !== a.priority) return b.priority - a.priority
        return (a.due_date || '9999').localeCompare(b.due_date || '9999')
      }
      if (sort === 'due') return (a.due_date || '9999').localeCompare(b.due_date || '9999')
      return (b.created_at || '').localeCompare(a.created_at || '')
    })
  }, [tasks, tag, keyword, filter, sort])

  const counts = useMemo(() => {
    const today = todayISO()
    return {
      all: tasks.filter((t) => !t.done).length,
      done: tasks.filter((t) => t.done).length,
      overdue: tasks.filter((t) => !t.done && t.due_date && t.due_date < today).length,
    }
  }, [tasks])

  const quickAdd = async () => {
    const title = quickTitle.trim()
    if (!title) return
    setBusy(true)
    try {
      await api.tasks.create({
        title,
        priority: quickPriority,
        due_date: quickDue || null,
        tags: tag ? [tag] : [],
        note: '',
      })
      setQuickTitle('')
      setQuickDue('')
      await load()
      refreshTags?.()
      notify?.('已添加待办')
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (task) => {
    try {
      await api.tasks.toggle(task.id)
      await load()
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const archive = async (task) => {
    try {
      await api.archives.add('task', task.id)
      await load()
      notify?.('已归档到归档区')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const remove = async (task) => {
    if (!window.confirm(`删除待办「${task.title}」？此操作会从主列表移除。`)) return
    try {
      await api.tasks.remove(task.id)
      await load()
      notify?.('已删除')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const save = async (payload) => {
    try {
      if (editing?.id) await api.tasks.update(editing.id, payload)
      else await api.tasks.create(payload)
      setEditing(null)
      await load()
      refreshTags?.()
      notify?.('已保存')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="tasks" size={20} strokeWidth={2} />
          待办任务
        </h2>
          <p className="view-sub">
            未完成 {counts.all} 条 · 已完成 {counts.done} 条
            {counts.overdue > 0 ? ` · 已过期 ${counts.overdue} 条` : ''}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary btn-mini" onClick={() => setEditing({})}>
            <Icon name="plus" size={14} />
            + 新建待办
          </button>
        </div>
      </div>

      <div className="quick-add">
        <input
          value={quickTitle}
          placeholder="记一条待办，回车即添加…"
          onChange={(e) => setQuickTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') quickAdd()
          }}
        />
        <select value={quickPriority} onChange={(e) => setQuickPriority(Number(e.target.value))}>
          {PRIORITIES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <input type="date" value={quickDue} onChange={(e) => setQuickDue(e.target.value)} />
        <button type="button" className="btn btn-primary btn-mini" onClick={quickAdd} disabled={busy || !quickTitle.trim()}>
          <Icon name="plus" size={14} />
          添加
        </button>
      </div>

      <div className="filter-bar">
        <div className="chips">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.key}
              className={`chip ${filter === item.key ? 'chip-active' : ''}`}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
            </button>
          ))}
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
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            className="search-input"
            value={keyword}
            placeholder="搜索标题或备注…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : visible.length === 0 ? (
        <EmptyState icon="check" title="这里空空的" desc="在上方输入框敲一条待办，回车就记下了。" />
      ) : (
        <ul className="task-list">
          {visible.map((task) => {
            const due = dueInfoOf(task.due_date, task.done)
            const prio = priorityMeta(task.priority)
            return (
              <li key={task.id} className={`task-row ${task.done ? 'is-done' : ''}`}>
                <button
                  type="button"
                  className={`task-check ${task.done ? 'checked' : ''}`}
                  aria-label={task.done ? '标记未完成' : '标记完成'}
                  onClick={() => toggle(task)}
                >
                  {task.done ? <Icon name="check" size={12} strokeWidth={3} /> : null}
                </button>
                <div className="task-body">
                  <p className="task-title">{task.title}</p>
                  <div className="task-meta">
                    <span className={`pill ${prio.className}`}>{prio.label}</span>
                    {due && <span className={`task-due due-${due.state}`}>{due.text}</span>}
                    {(task.tags || []).map((t) => (
                      <span className="tag-chip small" key={t.id}>
                        #{t.name}
                      </span>
                    ))}
                    {task.note && <span className="task-note">{task.note.slice(0, 30)}</span>}
                  </div>
                </div>
                <div className="task-ops">
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setEditing(task)}>
                    <Icon name="edit" size={14} />
                    编辑
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(task)}>
                    <Icon name="link" size={14} />
                    关联
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => archive(task)}>
                    <Icon name="archives" size={14} />
                    归档
                  </button>
                  <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(task)}>
                    <Icon name="x" size={13} strokeWidth={2.2} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <TaskEditor
          task={editing}
          tagSuggestions={tagSuggestions}
          onClose={() => setEditing(null)}
          onSave={save}
          notify={notify}
        />
      )}

      {linkFor && (
        <Modal title={`关联内容 · ${linkFor.title}`} onClose={() => setLinkFor(null)}>
          <LinkPanel entryType="task" entryId={linkFor.id} onToast={notify} onChanged={load} />
        </Modal>
      )}
    </div>
  )
}

function TaskEditor({ task, tagSuggestions, onClose, onSave, notify }) {
  const [title, setTitle] = useState(task.title || '')
  const [done, setDone] = useState(Boolean(task.done))
  const [priority, setPriority] = useState(task.priority ?? 1)
  const [dueDate, setDueDate] = useState(task.due_date || '')
  const [note, setNote] = useState(task.note || '')
  const [tags, setTags] = useState((task.tags || []).map((t) => t.name))

  const submit = () => {
    if (!title.trim()) return
    onSave({
      title: title.trim(),
      done,
      priority,
      due_date: dueDate || null,
      note,
      tags,
    })
  }

  return (
    <Modal
      title={task.id ? '编辑待办' : '新建待办'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={!title.trim()}>
            <Icon name="check" size={14} />
            保存
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span>标题</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="要做什么？" />
        </label>
        <div className="field-row">
          <label className="field">
            <span>优先级</span>
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
              {PRIORITIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>截止日期</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label className="field field-inline">
            <span>已完成</span>
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
          </label>
        </div>
        <label className="field">
          <span>备注</span>
          <textarea className="memo-textarea" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="field">
          <span>标签</span>
          <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
        </div>
        {task.id && (
          <div className="field">
            <LinkPanel entryType="task" entryId={task.id} onToast={notify} compact />
          </div>
        )}
      </div>
    </Modal>
  )
}

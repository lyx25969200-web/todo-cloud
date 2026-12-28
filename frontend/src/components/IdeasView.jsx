import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import Modal, { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { relativeTime } from '../utils'

export default function IdeasView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify, onOpenEntry, initialAction, onActionConsumed, focusId = null, onFocusConsumed }) {
  const [ideas, setIdeas] = useState([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [draftTags, setDraftTags] = useState([])
  const [keyword, setKeyword] = useState('')
  const [tag, setTag] = useState(initialTag)
  const [onlyPending, setOnlyPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [converting, setConverting] = useState(null)
  const [linkFor, setLinkFor] = useState(null)
  const [highlight, setHighlight] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.ideas.list()
      setIdeas(Array.isArray(list) ? list : [])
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

  // 跳转定位：滚动并高亮目标灵感
  useEffect(() => {
    if (!focusId) return
    setHighlight(focusId)
    const el = document.getElementById(`idea-${focusId}`)
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const timer = setTimeout(() => setHighlight(null), 2400)
    onFocusConsumed?.()
    return () => clearTimeout(timer)
  }, [focusId, ideas])

  useEffect(() => {
    if (initialAction === 'new-idea') {
      onActionConsumed?.()
    }
  }, [initialAction, onActionConsumed])

  const visible = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return ideas
      .filter((idea) => (onlyPending ? !idea.converted_task_id : true))
      .filter((idea) => (tag ? (idea.tags || []).some((t) => t.name === tag) : true))
      .filter((idea) => (kw ? (idea.content || '').toLowerCase().includes(kw) : true))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  }, [ideas, tag, keyword, onlyPending])

  const capture = async () => {
    const content = draft.trim()
    if (!content) return
    setBusy(true)
    try {
      await api.ideas.create({ content, tags: draftTags })
      setDraft('')
      setDraftTags([])
      await load()
      refreshTags?.()
      notify?.('灵感已记下')
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const convert = async (idea, payload) => {
    try {
      await api.ideas.convert(idea.id, payload)
      setConverting(null)
      await load()
      refreshTags?.()
      notify?.('已转为待办，并自动建立关联')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const archive = async (idea) => {
    try {
      await api.archives.add('idea', idea.id)
      await load()
      notify?.('已归档到归档区')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const remove = async (idea) => {
    if (!window.confirm('删除这条灵感？')) return
    try {
      await api.ideas.remove(idea.id)
      await load()
      notify?.('已删除')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="ideas" size={20} strokeWidth={2} />
          灵感速记
        </h2>
          <p className="view-sub">一句话记下来，值得做的再一键转成待办。</p>
        </div>
      </div>

      <div className="idea-capture">
        <textarea
          value={draft}
          placeholder="现在脑子里闪过什么？写一句就行… Ctrl+Enter 保存"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') capture()
          }}
        />
        <div className="idea-capture-foot">
          <TagInput value={draftTags} onChange={setDraftTags} suggestions={tagSuggestions} />
          <button type="button" className="btn btn-primary btn-mini" onClick={capture} disabled={busy || !draft.trim()}>
            <Icon name="sparkle" size={14} />
            {busy ? '记录中…' : '记下'}
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <div className="chips">
          <button
            type="button"
            className={`chip ${onlyPending ? 'chip-active' : ''}`}
            onClick={() => setOnlyPending((v) => !v)}
          >
            <Icon name="tasks" size={14} />
            只看未转待办
          </button>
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
            placeholder="搜索灵感…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : visible.length === 0 ? (
        <EmptyState icon="💡" title="还没有灵感" desc="上面输入一句话，回车即保存。" />
      ) : (
        <ul className="idea-list">
          {visible.map((idea) => (
            <li
              key={idea.id}
              id={`idea-${idea.id}`}
              className={`${idea.converted_task_id ? 'is-converted' : ''} ${highlight === idea.id ? 'is-highlight' : ''}`}
            >
              <div className="idea-main">
                <p>{idea.content}</p>
                <div className="tag-row">
                  <time>{relativeTime(idea.created_at)}</time>
                  {idea.converted_task_id && <span className="pill p-low">已转待办</span>}
                  {(idea.tags || []).map((t) => (
                    <span className="tag-chip small" key={t.id}>
                      #{t.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="idea-ops">
                {!idea.converted_task_id && (
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setConverting(idea)}>
                    <Icon name="tasks" size={14} />
                    转待办
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(idea)}>
                  <Icon name="link" size={14} />
                  关联
                </button>
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => archive(idea)}>
                  <Icon name="archives" size={14} />
                  归档
                </button>
                <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(idea)}>
                  <Icon name="x" size={13} strokeWidth={2.2} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {converting && (
        <ConvertDialog idea={converting} onClose={() => setConverting(null)} onConfirm={(payload) => convert(converting, payload)} />
      )}

      {linkFor && (
        <Modal title="关联内容" onClose={() => setLinkFor(null)}>
          <LinkPanel entryType="idea" entryId={linkFor.id} onToast={notify} onChanged={load} />
        </Modal>
      )}
    </div>
  )
}

function ConvertDialog({ idea, onClose, onConfirm }) {
  const [title, setTitle] = useState(idea.content.slice(0, 60))
  const [priority, setPriority] = useState(1)
  const [dueDate, setDueDate] = useState('')

  return (
    <Modal
      title="灵感转待办"
      subtitle="转换后会保留标签，并与原灵感自动建立双向链接"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onConfirm({ title: title.trim() || undefined, priority, due_date: dueDate || null })}
          >
            转为待办
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span>待办标题</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="field-row">
          <label className="field">
            <span>优先级</span>
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
              <option value={0}>低</option>
              <option value={1}>中</option>
              <option value={2}>高</option>
            </select>
          </label>
          <label className="field">
            <span>截止日期</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        </div>
      </div>
    </Modal>
  )
}

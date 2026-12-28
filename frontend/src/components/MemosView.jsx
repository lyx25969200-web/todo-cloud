import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import Modal, { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { excerpt, formatDateTime, relativeTime } from '../utils'

export default function MemosView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify, onOpenEntry, focusId = null, onFocusConsumed }) {
  const [memos, setMemos] = useState([])
  const [loading, setLoading] = useState(true)
  const [keyword, setKeyword] = useState('')
  const [tag, setTag] = useState(initialTag)
  const [editing, setEditing] = useState(null)
  const [linkFor, setLinkFor] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.memos.list()
      setMemos(Array.isArray(list) ? list : [])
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

  // 从搜索结果 / 标签 / 链接面板跳转过来时，直接打开对应备忘
  useEffect(() => {
    if (!focusId) return
    const found = memos.find((item) => item.id === focusId)
    if (found) setEditing(found)
    onFocusConsumed?.()
  }, [focusId, memos])

  const visible = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return memos
      .filter((memo) => (tag ? (memo.tags || []).some((t) => t.name === tag) : true))
      .filter((memo) => {
        if (!kw) return true
        return [memo.title, memo.content].filter(Boolean).join(' ').toLowerCase().includes(kw)
      })
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
  }, [memos, tag, keyword])

  const save = async (payload) => {
    try {
      if (editing?.id) await api.memos.update(editing.id, payload)
      else await api.memos.create(payload)
      setEditing(null)
      await load()
      refreshTags?.()
      notify?.('已保存备忘录')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const archive = async (memo) => {
    try {
      await api.archives.add('memo', memo.id)
      await load()
      notify?.('已归档到归档区')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const remove = async (memo) => {
    if (!window.confirm(`删除备忘录「${memo.title}」？`)) return
    try {
      await api.memos.remove(memo.id)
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
          <Icon name="memos" size={20} strokeWidth={2} />
          备忘录
        </h2>
          <p className="view-sub">共 {memos.length} 篇 · 标题 + 正文，适合写长一点的内容。</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary btn-mini" onClick={() => setEditing({})}>
            <Icon name="plus" size={14} />
            + 新建备忘
          </button>
        </div>
      </div>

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
            placeholder="搜索标题或正文…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : visible.length === 0 ? (
        <EmptyState icon="📒" title="还没有备忘录" desc="会议记录、读书笔记、想法草稿都可以放这里。" />
      ) : (
        <div className="memo-grid">
          {visible.map((memo) => (
            <article className="memo-card" key={memo.id} onClick={() => setEditing(memo)}>
              <header>
                <time>{relativeTime(memo.updated_at)}</time>
              </header>
              <h3>{memo.title}</h3>
              <p className="memo-excerpt">{excerpt(memo.content || '', 140)}</p>
              <div className="tag-row">
                {(memo.tags || []).map((t) => (
                  <span className="tag-chip small" key={t.id}>
                    #{t.name}
                  </span>
                ))}
              </div>
              <footer className="memo-foot" onClick={(e) => e.stopPropagation()}>
                <span className="link-hint">{formatDateTime(memo.created_at)}</span>
                <div className="memo-ops">
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(memo)}>
                    <Icon name="link" size={14} />
                    关联
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => archive(memo)}>
                    <Icon name="archives" size={14} />
                    归档
                  </button>
                  <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(memo)}>
                    <Icon name="x" size={13} strokeWidth={2.2} />
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <MemoEditor
          memo={editing}
          tagSuggestions={tagSuggestions}
          notify={notify}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {linkFor && (
        <Modal title={`关联内容 · ${linkFor.title}`} onClose={() => setLinkFor(null)}>
          <LinkPanel entryType="memo" entryId={linkFor.id} onToast={notify} onChanged={load} />
        </Modal>
      )}
    </div>
  )
}

function MemoEditor({ memo, tagSuggestions, notify, onClose, onSave }) {
  const [title, setTitle] = useState(memo.title || '')
  const [content, setContent] = useState(memo.content || '')
  const [tags, setTags] = useState((memo.tags || []).map((t) => t.name))

  return (
    <Modal
      title={memo.id ? '编辑备忘录' : '新建备忘录'}
      subtitle={memo.id ? `创建于 ${formatDateTime(memo.created_at)}` : undefined}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!title.trim()}
            onClick={() => onSave({ title: title.trim(), content, tags })}
          >
            <Icon name="check" size={14} />
            保存
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span>标题</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="这篇备忘叫什么？" />
        </label>
        <label className="field">
          <span>正文</span>
          <textarea className="memo-textarea tall" value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <div className="field">
          <span>标签</span>
          <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
        </div>
        {memo.id && (
          <div className="field">
            <LinkPanel entryType="memo" entryId={memo.id} onToast={notify} compact />
          </div>
        )}
      </div>
    </Modal>
  )
}

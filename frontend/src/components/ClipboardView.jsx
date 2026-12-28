import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { relativeTime } from '../utils'

const KIND_TABS = [
  { key: 'all', label: '全部' },
  { key: 'url', label: '网址' },
  { key: 'text', label: '文本' },
  { key: 'image', label: '截图' },
]

const OCR_LABELS = {
  done: '已识别文字',
  skipped: '未识别',
  unavailable: '识别引擎未安装',
  failed: '识别失败',
  pending: '识别中',
}

function detectKind(text) {
  return /^https?:\/\//i.test(text.trim()) ? 'url' : 'text'
}

export default function ClipboardView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [kind, setKind] = useState('all')
  const [tag, setTag] = useState(initialTag)
  const [keyword, setKeyword] = useState('')
  const [draft, setDraft] = useState('')
  const [draftTags, setDraftTags] = useState([])
  const [saving, setSaving] = useState(false)
  const [ocrInfo, setOcrInfo] = useState(null)
  const [editing, setEditing] = useState(null)
  const [linkFor, setLinkFor] = useState(null)
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.clips.list()
      setItems(Array.isArray(list) ? list : [])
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
    api.clips
      .ocrStatus()
      .then(setOcrInfo)
      .catch(() => setOcrInfo(null))
  }, [])

  useEffect(() => {
    setTag(initialTag)
  }, [initialTag])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items
      .filter((item) => (kind === 'all' ? true : item.kind === kind))
      .filter((item) => (tag ? (item.tags || []).some((t) => t.name === tag) : true))
      .filter((item) => {
        if (!kw) return true
        const haystack = [item.title, item.content, item.ocr_text].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(kw)
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return (b.created_at || '').localeCompare(a.created_at || '')
      })
  }, [items, kind, tag, keyword])

  const saveText = async () => {
    const text = draft.trim()
    if (!text) return
    setSaving(true)
    try {
      const kindValue = detectKind(text)
      await api.clips.create({
        kind: kindValue,
        title: kindValue === 'url' ? text.replace(/^https?:\/\//i, '').slice(0, 60) : '',
        content: text,
        tags: draftTags,
      })
      setDraft('')
      setDraftTags([])
      await load()
      refreshTags?.()
      notify?.('已保存到剪贴板')
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const uploadFile = async (file) => {
    if (!file) return
    setSaving(true)
    try {
      await api.clips.upload(file)
      await load()
      notify?.('截图已保存' + (ocrInfo?.available ? '，正在提取文字' : ''))
    } catch (err) {
      notify?.(err.message, 'error')
    } finally {
      setSaving(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onPaste = (event) => {
    const items = event.clipboardData?.items || []
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          event.preventDefault()
          uploadFile(file)
          return
        }
      }
    }
  }

  const togglePin = async (item) => {
    try {
      await api.clips.pin(item.id)
      await load()
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const remove = async (item) => {
    if (!window.confirm('删除这条剪贴板记录？')) return
    try {
      await api.clips.remove(item.id)
      await load()
      notify?.('已删除')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const convert = async (item, target) => {
    try {
      if (target === 'task') await api.clips.toTask(item.id, {})
      if (target === 'idea') await api.clips.toIdea(item.id, {})
      if (target === 'memo') await api.clips.toMemo(item.id, {})
      await load()
      refreshTags?.()
      notify?.(`已转为${target === 'task' ? '待办' : target === 'idea' ? '灵感' : '备忘录'}`)
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const saveEdit = async (payload) => {
    try {
      await api.clips.update(editing.id, payload)
      setEditing(null)
      await load()
      refreshTags?.()
      notify?.('已更新')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const redoOcr = async (item) => {
    try {
      await api.clips.redoOcr(item.id)
      await load()
      notify?.('已重新识别')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="clips" size={20} strokeWidth={2} />
          快速剪贴板
        </h2>
          <p className="view-sub">网址、临时文本、截图随手扔进来，手机记的电脑上马上能看到。</p>
        </div>
      </div>

      {ocrInfo && !ocrInfo.available && (
        <div className="notice">
          图片文字识别当前不可用（{ocrInfo.reason || '未安装识别引擎'}）。安装 tesseract 后即可自动提取截图文字并参与全文搜索。
        </div>
      )}

      <div className="clip-capture">
        <textarea
          value={draft}
          placeholder="粘贴网址或随手记一句话，Ctrl+Enter 保存；也可以直接把截图粘贴进来"
          onChange={(e) => setDraft(e.target.value)}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveText()
          }}
        />
        <div className="clip-capture-foot">
          <TagInput value={draftTags} onChange={setDraftTags} suggestions={tagSuggestions} />
          <div className="clip-capture-ops">
            <button type="button" className="btn btn-ghost btn-mini" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={14} />
              上传截图
            </button>
            <button type="button" className="btn btn-primary btn-mini" onClick={saveText} disabled={saving || !draft.trim()}>
              <Icon name="check" size={14} />
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => uploadFile(e.target.files?.[0])}
        />
      </div>

      <div className="filter-bar">
        <div className="chips">
          {KIND_TABS.map((tab) => (
            <button
              type="button"
              key={tab.key}
              className={`chip ${kind === tab.key ? 'chip-active' : ''}`}
              onClick={() => setKind(tab.key)}
            >
              {tab.label}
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
          <input
            className="search-input"
            value={keyword}
            placeholder="搜索内容或识别出的文字…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <EmptyState icon="clips" title="剪贴板还是空的" desc="把网址、灵感或截图粘进来，多设备自动同步。" />
      ) : (
        <ul className="clip-list">
          {filtered.map((item) => (
            <li key={item.id} className={`clip-item ${item.pinned ? 'is-pinned' : ''}`}>
              <div className="clip-main">
                <div className="clip-meta">
                  <span className={`pill kind-${item.kind}`}>
                    {item.kind === 'url' ? '网址' : item.kind === 'image' ? '截图' : '文本'}
                  </span>
                  {item.pinned && <span className="pill p-mid">置顶</span>}
                  <time>{relativeTime(item.created_at)}</time>
                </div>
                {item.title && <h4>{item.title}</h4>}
                {item.kind === 'image' && item.image_url ? (
                  <a href={item.image_url} target="_blank" rel="noreferrer">
                    <img className="clip-thumb" src={item.image_url} alt={item.title || '截图'} loading="lazy" />
                  </a>
                ) : (
                  <p className="clip-text">
                    {item.kind === 'url' ? (
                      <a href={item.content} target="_blank" rel="noreferrer">
                        {item.content}
                      </a>
                    ) : (
                      item.content
                    )}
                  </p>
                )}
                {item.ocr_text && (
                  <details className="clip-ocr">
                    <summary>识别出的文字</summary>
                    <pre>{item.ocr_text}</pre>
                  </details>
                )}
                {item.ocr_status && item.kind === 'image' && (
                  <span className={`ocr-flag ocr-${item.ocr_status}`}>{OCR_LABELS[item.ocr_status] || item.ocr_status}</span>
                )}
                <div className="tag-row">
                  {(item.tags || []).map((t) => (
                    <span className="tag-chip small" key={t.id}>
                      #{t.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="clip-ops">
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => convert(item, 'task')}>
                  <Icon name="tasks" size={14} />
                  转待办
                </button>
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => convert(item, 'idea')}>
                  <Icon name="ideas" size={14} />
                  转灵感
                </button>
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => convert(item, 'memo')}>
                  <Icon name="memos" size={14} />
                  转备忘
                </button>
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => setEditing(item)}>
                  <Icon name="edit" size={14} />
                  编辑
                </button>
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(item)}>
                  <Icon name="link" size={14} />
                  关联
                </button>
                {item.kind === 'image' && (
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => redoOcr(item)}>
                    <Icon name="refresh" size={14} />
                    重新识别
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-mini" onClick={() => togglePin(item)}>
                  {item.pinned ? '取消置顶' : '置顶'}
                </button>
                <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(item)}>
                  <Icon name="x" size={13} strokeWidth={2.2} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ClipEditor item={editing} tagSuggestions={tagSuggestions} onClose={() => setEditing(null)} onSave={saveEdit} />
      )}

      {linkFor && (
        <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && setLinkFor(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <header className="modal-head">
              <h3>关联内容</h3>
              <button type="button" className="icon-btn" onClick={() => setLinkFor(null)} aria-label="关闭">
                <Icon name="x" size={13} strokeWidth={2.2} />
              </button>
            </header>
            <div className="modal-body">
              <LinkPanel entryType="clip" entryId={linkFor.id} onToast={notify} onChanged={load} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ClipEditor({ item, tagSuggestions, onClose, onSave }) {
  const [title, setTitle] = useState(item.title || '')
  const [content, setContent] = useState(item.content || '')
  const [tags, setTags] = useState((item.tags || []).map((t) => t.name))

  return (
    <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        <header className="modal-head">
          <h3>编辑剪贴板</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="x" size={13} strokeWidth={2.2} />
          </button>
        </header>
        <div className="modal-body">
          <div className="form">
            <label className="field">
              <span>标题</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="可选" />
            </label>
            <label className="field">
              <span>内容</span>
              <textarea className="memo-textarea" value={content} onChange={(e) => setContent(e.target.value)} />
            </label>
            <div className="field">
              <span>标签</span>
              <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
            </div>
          </div>
        </div>
        <footer className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSave({ title, content, tags })}
          >
            <Icon name="check" size={14} />
            保存
          </button>
        </footer>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import * as api from '../api'
import Modal, { EmptyState, Spinner, TagInput } from './ui'
import LinkPanel from './LinkPanel'
import { excerpt, relativeTime } from '../utils'

const PRESET_CATEGORIES = ['面试', '调研', '家教', '写作', '工作', '生活']

export default function ResourcesView({ tagSuggestions = [], refreshTags, initialTag = '', clearInitialTag, notify }) {
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('')
  const [tag, setTag] = useState(initialTag)
  const [keyword, setKeyword] = useState('')
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [linkFor, setLinkFor] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [list, cats] = await Promise.all([api.resources.list(), api.resources.categories()])
      setItems(Array.isArray(list) ? list : [])
      setCategories(Array.isArray(cats) ? cats : [])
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

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items
      .filter((item) => (category ? item.category === category : true))
      .filter((item) => (tag ? (item.tags || []).some((t) => t.name === tag) : true))
      .filter((item) => {
        if (!kw) return true
        return [item.title, item.content, item.category].filter(Boolean).join(' ').toLowerCase().includes(kw)
      })
  }, [items, category, tag, keyword])

  const copyTemplate = async (item) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(item.content || '')
      await api.resources.use(item.id)
      await load()
      notify?.('模板已复制到剪贴板')
    } catch (err) {
      notify?.(err.message || '复制失败', 'error')
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`删除模板「${item.title}」？`)) return
    try {
      await api.resources.remove(item.id)
      await load()
      notify?.('已删除')
    } catch (err) {
      notify?.(err.message, 'error')
    }
  }

  const save = async (payload) => {
    try {
      if (editing?.id) await api.resources.update(editing.id, payload)
      else await api.resources.create(payload)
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
          <Icon name="resources" size={20} strokeWidth={2} />
          资源库
        </h2>
          <p className="view-sub">常用模板集中放好：面试自我介绍、调研提纲、家教教案…一搜就能用。</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary btn-mini" onClick={() => setEditing({})}>
            <Icon name="plus" size={14} />
            + 新建模板
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <div className="chips">
          <button
            type="button"
            className={`chip ${category === '' ? 'chip-active' : ''}`}
            onClick={() => setCategory('')}
          >
            全部
          </button>
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.category || cat.name}
              className={`chip ${category === (cat.category || cat.name) ? 'chip-active' : ''}`}
              onClick={() => setCategory(cat.category || cat.name)}
            >
              {cat.category || cat.name}
              <span className="chip-count">{cat.count ?? cat.total ?? ''}</span>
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
            placeholder="搜索模板标题或内容…"
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="📚"
          title="还没有模板"
          desc="把常用的自我介绍、提纲、教案存进来，以后直接复制改改就能用。"
          action={
            <button type="button" className="btn btn-primary btn-mini" onClick={() => setEditing({})}>
              <Icon name="plus" size={14} />
              新建模板
            </button>
          }
        />
      ) : (
        <div className="memo-grid">
          {filtered.map((item) => (
            <article className="memo-card" key={item.id}>
              <header>
                {item.category && <span className="pill p-low">{item.category}</span>}
                <time>{relativeTime(item.updated_at)}</time>
              </header>
              <h3>{item.title}</h3>
              <p className="memo-excerpt">{excerpt(item.content || '', 120)}</p>
              <div className="tag-row">
                {(item.tags || []).map((t) => (
                  <span className="tag-chip small" key={t.id}>
                    #{t.name}
                  </span>
                ))}
              </div>
              <footer className="memo-foot">
                <span className="link-hint">已用 {item.use_count ?? 0} 次</span>
                <div className="memo-ops">
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setViewing(item)}>
                    <Icon name="search" size={14} />
                    查看
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => copyTemplate(item)}>
                    <Icon name="copy" size={14} />
                    复制
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setEditing(item)}>
                    <Icon name="edit" size={14} />
                    编辑
                  </button>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={() => setLinkFor(item)}>
                    <Icon name="link" size={14} />
                    关联
                  </button>
                  <button type="button" className="icon-btn danger" title="删除" onClick={() => remove(item)}>
                    <Icon name="x" size={13} strokeWidth={2.2} />
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <ResourceEditor
          item={editing}
          categories={categories.map((c) => c.category || c.name).filter(Boolean)}
          tagSuggestions={tagSuggestions}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {viewing && (
        <Modal title={viewing.title} subtitle={viewing.category || '模板'} onClose={() => setViewing(null)} wide
          footer={
            <button type="button" className="btn btn-primary" onClick={() => copyTemplate(viewing)}>
              <Icon name="copy" size={14} />
              复制内容
            </button>
          }
        >
          <pre className="template-body">{viewing.content}</pre>
        </Modal>
      )}

      {linkFor && (
        <Modal title={`关联内容 · ${linkFor.title}`} onClose={() => setLinkFor(null)}>
          <LinkPanel entryType="resource" entryId={linkFor.id} onToast={notify} onChanged={load} />
        </Modal>
      )}
    </div>
  )
}

function ResourceEditor({ item, categories, tagSuggestions, onClose, onSave }) {
  const [title, setTitle] = useState(item.title || '')
  const [category, setCategory] = useState(item.category || '')
  const [content, setContent] = useState(item.content || '')
  const [tags, setTags] = useState((item.tags || []).map((t) => t.name))

  const submit = () => {
    if (!title.trim()) return
    onSave({ title: title.trim(), category: category.trim(), content, tags })
  }

  return (
    <Modal
      title={item.id ? '编辑模板' : '新建模板'}
      onClose={onClose}
      wide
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
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：面试自我介绍（1 分钟）" />
        </label>
        <label className="field">
          <span>分类</span>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="例如：面试 / 调研 / 家教"
            list="resource-categories"
          />
          <datalist id="resource-categories">
            {[...new Set([...PRESET_CATEGORIES, ...categories])].map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>内容</span>
          <textarea className="memo-textarea tall" value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <div className="field">
          <span>标签</span>
          <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
        </div>
      </div>
    </Modal>
  )
}

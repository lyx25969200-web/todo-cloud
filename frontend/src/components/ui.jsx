import { useEffect, useMemo, useState } from 'react'
import Icon from './Icon'

export default function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true">
        <header className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="x" size={16} strokeWidth={2.2} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  )
}

export function TagInput({ value, onChange, suggestions = [], placeholder = '输入标签后回车' }) {
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)

  const available = useMemo(() => {
    const lower = value.map((tag) => tag.toLowerCase())
    const keyword = draft.trim().toLowerCase()
    return suggestions
      .filter((item) => !lower.includes(item.name.toLowerCase()))
      .filter((item) => (keyword ? item.name.toLowerCase().includes(keyword) : true))
      .slice(0, 8)
  }, [suggestions, value, draft])

  const addTag = (name) => {
    const cleaned = name.trim().slice(0, 32)
    if (!cleaned) return
    if (value.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('')
      return
    }
    onChange([...value, cleaned])
    setDraft('')
  }

  const removeTag = (name) => onChange(value.filter((item) => item !== name))

  return (
    <div className="tag-input">
      <div className="tag-input-box">
        {value.map((tag) => (
          <span className="tag-chip" key={tag}>
            #{tag}
            <button type="button" onClick={() => removeTag(tag)} aria-label={`移除 ${tag}`}>
              <Icon name="x" size={11} strokeWidth={2.8} />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              addTag(draft)
            } else if (e.key === 'Backspace' && !draft && value.length) {
              removeTag(value[value.length - 1])
            }
          }}
          placeholder={placeholder}
        />
      </div>
      {focused && available.length > 0 && (
        <div className="tag-suggest">
          {available.map((item) => (
            <button type="button" key={item.id} onMouseDown={(e) => e.preventDefault()} onClick={() => addTag(item.name)}>
              #{item.name}
              <span className="tag-suggest-count">{item.total ?? 0}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function EmptyState({ icon = 'memos', title, desc, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <p className="empty-title">{title}</p>
      {desc && <p className="empty-desc">{desc}</p>}
      {action}
    </div>
  )
}

export function Spinner({ label = '加载中…' }) {
  return (
    <div className="spinner-wrap">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  )
}

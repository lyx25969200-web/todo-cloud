import { excerpt, relativeTime } from '../utils'
import Icon from './Icon'
import * as api from '../api'
import { Spinner } from './ui'

function Section({ title, count, children }) {
  if (!count) return null
  return (
    <section className="result-section">
      <h4>
        {title} <span className="result-count">{count}</span>
      </h4>
      {children}
    </section>
  )
}

/** 全局搜索面板：一次搜完六类内容，点击任意结果跳转到对应模块。 */
export default function SearchPanel({ keyword, results, searching, onOpenEntry }) {
  const kw = (keyword || '').trim()

  if (!kw) {
    return (
      <div className="view">
        <div className="empty">
          <div className="empty-icon">🔍</div>
          <p className="empty-title">输入关键词开始搜索</p>
          <p className="empty-desc">标题、正文、备注、标签、截图里的文字（OCR）都能搜到。</p>
        </div>
      </div>
    )
  }

  if (searching && !results) return <Spinner label="搜索中…" />

  const data = results || {}
  const total = data.total || 0

  if (!total) {
    return (
      <div className="view">
        <div className="empty">
          <div className="empty-icon">🫥</div>
          <p className="empty-title">没有找到「{kw}」</p>
          <p className="empty-desc">换个关键词，或先给内容打上标签。</p>
        </div>
      </div>
    )
  }

  const open = (type, id) => onOpenEntry?.(type, id)

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2 className="view-title">
          <Icon name="search" size={20} strokeWidth={2} />
          搜索结果
        </h2>
          <p className="view-sub">
            「{kw}」共命中 {total} 条
          </p>
        </div>
      </div>

      <Section title="待办" count={(data.tasks || []).length}>
        <ul className="result-list">
          {(data.tasks || []).map((item) => (
            <li key={item.id} onClick={() => open('task', item.id)}>
              <span className="link-type type-task">{api.ENTRY_LABELS.task}</span>
              <div>
                <strong>{item.title}</strong>
                <p>{[item.note, item.due_date && `截止 ${item.due_date}`].filter(Boolean).join(' · ') || '—'}</p>
              </div>
              <span className={`pill ${item.done ? 'p-low' : 'p-mid'}`}>{item.done ? '已完成' : '进行中'}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="备忘录" count={(data.memos || []).length}>
        <ul className="result-list">
          {(data.memos || []).map((item) => (
            <li key={item.id} onClick={() => open('memo', item.id)}>
              <span className="link-type type-memo">{api.ENTRY_LABELS.memo}</span>
              <div>
                <strong>{item.title}</strong>
                <p>{excerpt(item.content || '', 90)}</p>
              </div>
              <span className="link-hint">{relativeTime(item.updated_at)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="灵感" count={(data.ideas || []).length}>
        <ul className="result-list">
          {(data.ideas || []).map((item) => (
            <li key={item.id} onClick={() => open('idea', item.id)}>
              <span className="link-type type-idea">{api.ENTRY_LABELS.idea}</span>
              <div>
                <strong>{excerpt(item.content || '', 90)}</strong>
                <p>{item.converted_task_id ? '已转待办' : '未处理'}</p>
              </div>
              <span className="link-hint">{relativeTime(item.created_at)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="剪贴板" count={(data.clips || []).length}>
        <ul className="result-list">
          {(data.clips || []).map((item) => (
            <li key={item.id} onClick={() => open('clip', item.id)}>
              <span className="link-type type-clip">{api.ENTRY_LABELS.clip}</span>
              <div>
                <strong>{item.title || item.content || '截图'}</strong>
                <p>{excerpt(item.ocr_text || item.content || '', 90)}</p>
              </div>
              <span className="link-hint">{relativeTime(item.created_at)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="每日复盘" count={(data.reviews || []).length}>
        <ul className="result-list">
          {(data.reviews || []).map((item) => (
            <li key={item.id} onClick={() => open('review', item.id)}>
              <span className="link-type type-review">{api.ENTRY_LABELS.review}</span>
              <div>
                <strong>{item.review_date}</strong>
                <p>{excerpt([item.done_summary, item.blocked_summary, item.new_thoughts].filter(Boolean).join(' / '), 90)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="资源库" count={(data.resources || []).length}>
        <ul className="result-list">
          {(data.resources || []).map((item) => (
            <li key={item.id} onClick={() => open('resource', item.id)}>
              <span className="link-type type-resource">{api.ENTRY_LABELS.resource}</span>
              <div>
                <strong>{item.title}</strong>
                <p>{excerpt(item.content || '', 90)}</p>
              </div>
              <span className="link-hint">{item.category || '未分类'}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}

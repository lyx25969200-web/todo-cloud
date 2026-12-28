import { useCallback, useEffect, useMemo, useState } from 'react'
import * as api from './api'
import Login from './components/Login'
import TasksView from './components/TasksView'
import MemosView from './components/MemosView'
import IdeasView from './components/IdeasView'
import ClipboardView from './components/ClipboardView'
import ReviewsView from './components/ReviewsView'
import ResourcesView from './components/ResourcesView'
import ArchiveView from './components/ArchiveView'
import TagsView from './components/TagsView'
import SearchPanel from './components/SearchPanel'
import Icon from './components/Icon'

const NAV = [
  { key: 'tasks', label: '待办', icon: 'tasks' },
  { key: 'ideas', label: '灵感', icon: 'ideas' },
  { key: 'memos', label: '备忘', icon: 'memos' },
  { key: 'clips', label: '剪贴板', icon: 'clips' },
  { key: 'reviews', label: '复盘', icon: 'reviews' },
  { key: 'resources', label: '资源库', icon: 'resources' },
  { key: 'archives', label: '归档', icon: 'archives' },
  { key: 'tags', label: '标签', icon: 'tags' },
]

export default function App() {
  const [token, setToken] = useState(() => api.getToken())
  const [username, setUsername] = useState(() => api.getStoredUser())
  const [booting, setBooting] = useState(() => Boolean(api.getToken()))
  const [view, setView] = useState('tasks')
  const [tags, setTags] = useState([])
  const [tagsLoading, setTagsLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const [toast, setToast] = useState(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [tagFilter, setTagFilter] = useState('')
  const [focus, setFocus] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const notify = useCallback((message, type = 'success') => {
    if (!message) return
    setToast({ message, type, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(timer)
  }, [toast])

  const refreshTags = useCallback(async () => {
    setTagsLoading(true)
    try {
      const list = await api.tags.list()
      setTags(Array.isArray(list) ? list : [])
    } catch {
      /* 标签加载失败不阻塞主流程 */
    } finally {
      setTagsLoading(false)
    }
  }, [])

  // 启动时校验 token 是否仍然有效
  useEffect(() => {
    if (!token) {
      setBooting(false)
      return undefined
    }
    let cancelled = false
    api.auth
      .me()
      .then((data) => {
        if (cancelled) return
        const name = (data && (data.username || data.user)) || api.getStoredUser()
        setUsername(name || '')
      })
      .catch(() => {
        if (cancelled) return
        api.clearToken()
        setToken('')
      })
      .finally(() => {
        if (!cancelled) setBooting(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  useEffect(() => {
    if (token) refreshTags()
  }, [token, refreshTags])

  useEffect(() => {
    const onExpired = () => {
      api.clearToken()
      setToken('')
      notify('登录已过期，请重新登录', 'error')
    }
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('auth-expired', onExpired)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('auth-expired', onExpired)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [notify])

  // PWA 快捷方式：?action=new-task / new-idea
  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get('action')
    if (!action) return
    if (action === 'new-task') {
      setView('tasks')
      notify('已进入待办，顶部输入框可直接记录')
    } else if (action === 'new-idea') {
      setView('ideas')
      notify('已进入灵感速记，写一句就能存')
    }
    window.history.replaceState({}, '', window.location.pathname)
  }, [notify])

  // 全局搜索（防抖 350ms）
  useEffect(() => {
    const kw = keyword.trim()
    if (!kw) {
      setResults(null)
      setSearching(false)
      return undefined
    }
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const res = await api.searchAll(kw, tagFilter || undefined)
        setResults(res)
      } catch (err) {
        notify(err.message, 'error')
        setResults(null)
      } finally {
        setSearching(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [keyword, tagFilter, notify])

  const goView = useCallback((next) => {
    setView(next)
    setMenuOpen(false)
    setFocus(null)
  }, [])

  const onOpenEntry = useCallback(
    (type, id) => {
      const target = api.ENTRY_VIEWS[type]
      if (!target) return
      setKeyword('')
      setResults(null)
      setTagFilter('')
      setView(target)
      setFocus({ type, id })
    },
    []
  )

  const clearInitialTag = useCallback(() => setTagFilter(''), [])

  const tagSuggestions = useMemo(() => (Array.isArray(tags) ? tags : []), [tags])

  const handleLogin = (name) => {
    setUsername(name || '')
    setToken(api.getToken())
    notify('登录成功')
  }

  const logout = () => {
    api.clearToken()
    setToken('')
    setUsername('')
    setView('tasks')
    setTags([])
    setKeyword('')
    setResults(null)
  }

  if (!token && !booting) {
    return <Login onSuccess={handleLogin} />
  }

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="boot-logo">
          <Icon name="check" size={26} strokeWidth={2.4} />
        </div>
        <p>正在连接云端数据…</p>
      </div>
    )
  }

  const commonProps = {
    notify,
    refreshTags,
    tagSuggestions,
    onOpenEntry,
    initialTag: tagFilter,
    clearInitialTag,
  }

  const viewProps = (type, id) => ({
    focusId: focus && focus.type === type ? focus.id : null,
    onFocusConsumed: () => setFocus(null),
  })

  let content = null
  if (view === 'search') {
    content = (
      <SearchPanel keyword={keyword} results={results} searching={searching} onOpenEntry={onOpenEntry} />
    )
  } else if (view === 'tasks') {
    content = <TasksView {...commonProps} {...viewProps('task')} />
  } else if (view === 'memos') {
    content = <MemosView {...commonProps} {...viewProps('memo')} />
  } else if (view === 'ideas') {
    content = <IdeasView {...commonProps} {...viewProps('idea')} />
  } else if (view === 'clips') {
    content = <ClipboardView {...commonProps} {...viewProps('clip')} />
  } else if (view === 'reviews') {
    content = <ReviewsView {...commonProps} {...viewProps('review')} />
  } else if (view === 'resources') {
    content = <ResourcesView {...commonProps} {...viewProps('resource')} />
  } else if (view === 'archives') {
    content = <ArchiveView notify={notify} onOpenEntry={onOpenEntry} />
  } else if (view === 'tags') {
    content = (
      <TagsView
        tags={tags}
        loading={tagsLoading}
        onRefresh={refreshTags}
        notify={notify}
        onOpenEntry={onOpenEntry}
      />
    )
  }

  const activeNav = view === 'search' ? 'tasks' : view

  return (
    <div className="app">
      {!online && <div className="offline-bar">当前处于离线状态，数据可能不是最新的</div>}

      <header className="app-bar">
        <button type="button" className="menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="菜单">
          <Icon name="menu" size={20} strokeWidth={2} />
        </button>
        <div className="app-brand">
          <span className="app-logo">
            <Icon name="check" size={15} strokeWidth={3} />
          </span>
          <strong>我的记录本</strong>
        </div>
        <div className="app-search">
          <Icon name="search" size={16} className="app-search-icon" />
          <input
            value={keyword}
            placeholder="搜索待办、备忘、灵感、截图文字…"
            onChange={(e) => {
              setKeyword(e.target.value)
              if (e.target.value.trim()) setView('search')
            }}
            onFocus={() => {
              if (keyword.trim()) setView('search')
            }}
          />
          {keyword && (
            <button
              type="button"
              className="clear-btn"
              onClick={() => {
                setKeyword('')
                setResults(null)
                setView('tasks')
              }}
            >
              <Icon name="x" size={14} strokeWidth={2.2} />
            </button>
          )}
        </div>
        <div className="app-user">
          <span title={username}>{username || '我'}</span>
          <button type="button" className="btn btn-ghost btn-mini" onClick={logout}>
            <Icon name="logout" size={14} />
            退出
          </button>
        </div>
      </header>

      <div className="app-body">
        <nav className={`side-nav ${menuOpen ? 'open' : ''}`}>
          {NAV.map((item) => (
            <button
              type="button"
              key={item.key}
              className={`nav-item ${activeNav === item.key ? 'active' : ''}`}
              onClick={() => goView(item.key)}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={18} />
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <main className="app-main">{content}</main>
      </div>

      <nav className="tab-bar">
        {NAV.map((item) => (
          <button
            type="button"
            key={item.key}
            className={`tab-item ${activeNav === item.key ? 'active' : ''}`}
            onClick={() => goView(item.key)}
          >
            <span className="tab-icon">
              <Icon name={item.icon} size={20} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {toast && (
        <div className={`toast toast-${toast.type}`} key={toast.id}>
          {toast.message}
        </div>
      )}
    </div>
  )
}

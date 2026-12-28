import { useState } from 'react'
import Icon from './Icon'
import * as api from '../api'

export default function Login({ onSuccess }) {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('请输入账号和密码')
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await api.auth.login(username.trim(), password)
      api.setToken(data.access_token, data.username)
      onSuccess(data.username)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <span className="login-logo">
            <Icon name="check" size={26} strokeWidth={2.6} />
          </span>
          <div>
            <h1>待办清单</h1>
            <p>待办 · 备忘 · 灵感，一处记录，多端同步</p>
          </div>
        </div>

        <form onSubmit={submit} className="login-form">
          <label>
            <span>账号</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="请输入账号"
            />
          </label>
          <label>
            <span>密码</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="请输入密码"
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            <Icon name="logout" size={15} />
            {loading ? '登录中…' : '登录'}
          </button>
        </form>

        <p className="login-hint">
          账号密码由服务器环境变量 <code>ADMIN_USERNAME</code> / <code>ADMIN_PASSWORD</code> 配置，
          首次部署请参考文档完成设置。
        </p>
      </div>
    </div>
  )
}

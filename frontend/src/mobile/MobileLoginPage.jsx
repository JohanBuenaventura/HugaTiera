import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Leaf } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

const RECENT_EMAILS_KEY = 'hugatiera.recentEmails'

function loadRecentEmails() {
  try {
    const raw = localStorage.getItem(RECENT_EMAILS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === 'string' && item.includes('@')).slice(0, 5)
      : []
  } catch {
    return []
  }
}

function rememberEmail(email) {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return
  try {
    const next = [normalized, ...loadRecentEmails().filter((item) => item.toLowerCase() !== normalized)].slice(0, 5)
    localStorage.setItem(RECENT_EMAILS_KEY, JSON.stringify(next))
  } catch {
    // Private browsing may block storage; sign-in still works.
  }
}

export default function MobileLoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [recentEmails, setRecentEmails] = useState(loadRecentEmails)
  const [form, setForm] = useState(() => ({ email: recentEmails[0] || '', password: '' }))
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(form)
      rememberEmail(form.email)
      setRecentEmails(loadRecentEmails())
      navigate('/dashboard')
    } catch (submitError) {
      setError(submitError.message || 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mobile-auth">
      <header className="mobile-auth-topbar">
        <Link className="mobile-auth-brand" to="/" aria-label="HugaTiera home">
          <span className="mobile-auth-mark"><Leaf size={17} aria-hidden="true" /></span>
          <span>Huga<span>Tiera</span></span>
        </Link>
        <span className="mobile-auth-mode">Mobile</span>
      </header>

      <section className="mobile-auth-card">
        <div className="mobile-auth-intro">
          <p className="eyebrow">Welcome back</p>
          <h1>Sign in to your garden.</h1>
          <p>Requests, offers, and bookings in one place.</p>
        </div>

        <form className="mobile-auth-form" onSubmit={handleSubmit} autoComplete="on">
          {error && <div className="form-error" role="alert">{error}</div>}

          <label className="mobile-auth-field">
            <span>Email address</span>
            <input
              name="email"
              type="email"
              list="mobile-recent-emails"
              required
              autoComplete="username"
              placeholder="you@example.com"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            />
            <datalist id="mobile-recent-emails">
              {recentEmails.map((email) => <option value={email} key={email} />)}
            </datalist>
          </label>

          {recentEmails.length > 0 && (
            <div className="mobile-auth-recents" aria-label="Recently used emails">
              {recentEmails.map((email) => (
                <button
                  type="button"
                  key={email}
                  onClick={() => setForm((current) => ({ ...current, email }))}
                >
                  {email}
                </button>
              ))}
            </div>
          )}

          <label className="mobile-auth-field">
            <span>Password</span>
            <span className="mobile-auth-password">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </span>
          </label>

          <button className="mobile-primary-button mobile-auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>

      <footer className="mobile-auth-footer">
        New to HugaTiera? <Link to="/register">Create an account</Link>
      </footer>
    </main>
  )
}

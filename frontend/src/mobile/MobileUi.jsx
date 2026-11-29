import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export function MobileScreen({ title, subtitle, action, children, backTo, backLabel = 'Back' }) {
  return (
    <section className="mobile-screen">
      <header className="mobile-screen-header">
        {backTo && (
          <Link className="mobile-back" to={backTo} aria-label={backLabel}>
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
        )}
        <div className="mobile-screen-heading">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action && <div className="mobile-screen-action">{action}</div>}
      </header>
      <div className="mobile-screen-body">{children}</div>
    </section>
  )
}

export function MobileNotice({ error, message }) {
  if (!error && !message) return null
  return (
    <div className={error ? 'mobile-notice is-error' : 'mobile-notice is-success'} role={error ? 'alert' : 'status'}>
      {error || message}
    </div>
  )
}

export function MobileLoading({ label = 'Loading your workspace...' }) {
  return (
    <div className="mobile-loading" role="status" aria-live="polite">
      <span className="mobile-loading-dot" aria-hidden="true" />
      <span className="mobile-loading-dot" aria-hidden="true" />
      <span className="mobile-loading-dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function MobileEmpty({ title, text, actionLabel, actionTo, onAction }) {
  return (
    <div className="mobile-empty">
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {actionTo && (
        <Link className="mobile-primary-button" to={actionTo}>
          {actionLabel || 'Open'} <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
      {!actionTo && onAction && (
        <button className="mobile-primary-button" type="button" onClick={onAction}>
          {actionLabel || 'Add'} <ArrowRight size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function MobileCard({ title, meta, status, children, to, footer, className }) {
  const classes = ['mobile-card', className].filter(Boolean).join(' ')
  const inner = (
    <>
      {(title || status) && (
        <div className="mobile-card-top">
          {title && <strong>{title}</strong>}
          {status && <span className="mobile-status-chip">{status}</span>}
        </div>
      )}
      {meta && <p className="mobile-card-meta">{meta}</p>}
      {children}
      {footer && <div className="mobile-card-footer">{footer}</div>}
    </>
  )

  if (to) {
    return (
      <Link className={`${classes} is-link`} to={to}>
        {inner}
        <ArrowRight className="mobile-card-arrow" size={16} aria-hidden="true" />
      </Link>
    )
  }
  return <article className={classes}>{inner}</article>
}

export function MobileField({ label, children, hint }) {
  return (
    <label className="mobile-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function MobileSheet({ open, title, onClose, children }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="mobile-sheet-backdrop" onMouseDown={onClose}>
      <section
        className="mobile-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="mobile-sheet-header">
          <strong>{title}</strong>
          <button type="button" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="mobile-sheet-body">{children}</div>
      </section>
    </div>
  )
}

export function MobileTabs({ tabs, active, onChange }) {
  return (
    <div className="mobile-tabs" role="tablist" aria-label="Screen filters">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className={active === tab.id ? 'mobile-tab is-active' : 'mobile-tab'}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

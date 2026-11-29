import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Images,
  Leaf,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { communicationApi } from '../services/communication'
import { getDashboardNavLinks } from '../services/profiles'
import AiAssistantWidget from './AiAssistantWidget'
import { LogoutBotanicalScene } from './BotanicalIllustrations'
import Modal from './Modal'

export default function AppSidebar() {
  const { user, logout, switchRole } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [unreadCounts, setUnreadCounts] = useState({})
  const [switchingRole, setSwitchingRole] = useState(false)
  const [switchingTargetRole, setSwitchingTargetRole] = useState('')
  const [roleSwitchError, setRoleSwitchError] = useState('')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hugatiera.sidebar.collapsed') === 'true')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState(() => {
    try {
      const raw = localStorage.getItem('hugatiera.sidebar.collapsedGroups')
      const parsed = raw ? JSON.parse(raw) : {}
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  })

  const toggleGroup = (groupKey) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupKey]: !prev[groupKey] }
      try {
        localStorage.setItem('hugatiera.sidebar.collapsedGroups', JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const refreshUnreadCounts = useCallback(() => {
    if (!user || !['client', 'gardener', 'clerk', 'administrator'].includes(user.role)) return
    communicationApi.notifications().then((result) => {
      const unread = result.notifications.filter((notification) => !notification.read_at)
      const count = (type) => new Set(
        unread
          .filter((notification) => notification.related_entity_type === type && notification.related_entity_id)
          .map((notification) => notification.related_entity_id),
      ).size
      const general = unread.filter(
        (notification) => !['inquiry', 'booking', 'conversation'].includes(notification.related_entity_type),
      ).length
      setUnreadCounts({
        inquiries: count('inquiry'),
        bookings: count('booking'),
        messages: count('conversation'),
        notifications: unread.length,
        general,
      })
    }).catch(() => {})
  }, [user])

  useEffect(() => {
    refreshUnreadCounts()
  }, [refreshUnreadCounts, location.pathname, location.search, user?.id, user?.role])

  useEffect(() => {
    const handleSync = () => refreshUnreadCounts()
    const handleRoleReset = () => {
      setCollapsedGroups({})
      setUnreadCounts({})
      setLogoutConfirmOpen(false)
      setRoleSwitchError('')
    }
    window.addEventListener('hugatiera:notifications-updated', handleSync)
    window.addEventListener('hugatiera:role-switched', handleRoleReset)
    return () => {
      window.removeEventListener('hugatiera:notifications-updated', handleSync)
      window.removeEventListener('hugatiera:role-switched', handleRoleReset)
    }
  }, [refreshUnreadCounts])

  if (!user) return null

  const links = getDashboardNavLinks(user.role, unreadCounts)
  const isActive = (item) => {
    if (item.type === 'anchor') {
      return location.pathname === '/dashboard' && location.hash === item.href
    }
    if (item.to === '/dashboard') {
      return location.pathname === '/dashboard' && !location.search && !location.hash
    }
    if (item.to.includes('tab=')) {
      const tabValue = item.to.split('tab=')[1]
      return (location.pathname === '/dashboard' && location.search.includes(`tab=${tabValue}`))
        || (tabValue === 'profile' && location.pathname === '/profile')
    }
    const base = item.to.split('?')[0]
    return location.pathname === base || location.pathname.startsWith(`${base}/`)
  }
  const badge = (count) => count > 0 && <b className="notification-badge">{count > 99 ? '99+' : count}</b>
  const iconFor = (label) => ({
    Overview: BarChart3,
    Analytics: PieChart,
    Inquiries: ClipboardList,
    Messages: MessageCircle,
    Notifications: Bell,
    Bookings: CalendarCheck,
    Calendar: CalendarDays,
    Schedule: CalendarDays,
    Schedules: CalendarDays,
    Payments: CreditCard,
    Services: Briefcase,
    'My services': Briefcase,
    Portfolio: Images,
    'My Clerks': Users,
    'My Staff': Users,
    'AI Assistant': Sparkles,
    Profile: UserCog,
    Approvals: ShieldCheck,
    Pricing: Tag,
    Activity: BarChart3,
    Reports: ClipboardList,
    Accounts: Users,
    Marketplace: Store,
  }[label] || Settings)

  async function handleRoleSwitch() {
    if (!user?.isDualRole || switchingRole) return
    const nextRole = user.role === 'client' ? 'gardener' : 'client'
    setSwitchingRole(true)
    setSwitchingTargetRole(nextRole)
    setRoleSwitchError('')
    try {
      await Promise.all([
        switchRole(nextRole),
        new Promise((resolve) => setTimeout(resolve, 480)),
      ])
      setCollapsedGroups({})
      setUnreadCounts({})
      closeMobile()
      window.dispatchEvent(new Event('hugatiera:notifications-updated'))
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setRoleSwitchError(error?.message || 'Unable to switch role right now.')
    } finally {
      setSwitchingRole(false)
      setSwitchingTargetRole('')
    }
  }

  async function handleConfirmLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await new Promise((resolve) => setTimeout(resolve, 520))
      setLogoutConfirmOpen(false)
      closeMobile()
      await logout()
    } finally {
      setLoggingOut(false)
    }
  }

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      localStorage.setItem('hugatiera.sidebar.collapsed', String(next))
      return next
    })
  }

  const closeMobile = () => setMobileOpen(false)

  const renderLink = (item) => {
    const Icon = iconFor(item.label)
    const active = isActive(item)
    const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
    return (
      <Link
        key={item.label}
        to={destination}
        onClick={closeMobile}
        className={`${active ? 'is-active ' : ''}app-sidebar-link`}
        aria-current={active ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
      >
        <span className="app-sidebar-link-icon"><Icon size={17} strokeWidth={1.9} /></span>
        <span className="app-sidebar-link-label">{item.label}</span>
        {badge(item.badge)}
      </Link>
    )
  }

  const skipToMainContent = (event) => {
    const target = document.getElementById('main-content') || document.querySelector('main h1, main')
    if (!target) return
    event.preventDefault()
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus()
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const mobileNavLinks = [...links.slice(0, 4), ...links.filter((item) => item.label === 'Messages')].slice(0, 5)

  return (
    <>
      <a className="skip-link visually-hidden" href="#main-content" onClick={skipToMainContent}>
        Skip to main content
      </a>
      <aside className={`app-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`} data-user-role={user.role}>
        <div className="app-sidebar-topline">
          <Link
            className="brand app-sidebar-brand"
            to="/dashboard"
            onClick={closeMobile}
            aria-label="HugaTiera dashboard"
            title={collapsed ? 'HugaTiera dashboard' : undefined}
          >
            <span className="brand-mark" aria-hidden="true"><Leaf size={18} /></span>
            <span className="app-sidebar-brand-label">Huga<span>Tiera</span></span>
          </Link>
          <Link
            className="app-sidebar-mobile-notifications"
            to="/notifications"
            onClick={closeMobile}
            aria-label={`Notifications${unreadCounts.notifications > 0 ? `, ${unreadCounts.notifications} unread` : ''}`}
            title="Notifications"
          >
            <Bell size={20} />
            {unreadCounts.notifications > 0 && (
              <b className="notification-badge">{unreadCounts.notifications > 99 ? '99+' : unreadCounts.notifications}</b>
            )}
          </Link>
          <button
            className="app-sidebar-toggle"
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            className="app-sidebar-mobile-toggle"
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <div className="app-sidebar-drawer">
          <nav className="app-sidebar-nav" aria-label="Application navigation">
            {(() => {
              const hasGroups = links.some((entry) => Boolean(entry.group))
              const grouped = []
              for (const item of links) {
                const label = hasGroups ? (item.group || 'Navigation') : 'Navigation'
                const last = grouped[grouped.length - 1]
                if (last && last.label === label) {
                  last.items.push(item)
                } else {
                  grouped.push({ label, items: [item] })
                }
              }
              return grouped.map((section, sectionIdx) => {
                const groupKey = `${user.role}:${section.label}`
                const isGroupCollapsed = !collapsed && Boolean(collapsedGroups[groupKey])
                const groupUnread = section.items.reduce((sum, entry) => sum + Number(entry.badge || 0), 0)
                return (
                  <div key={groupKey} data-group={section.label} className={`app-sidebar-group${isGroupCollapsed ? ' is-group-collapsed' : ''}`}>
                    <button
                      type="button"
                      className={`app-sidebar-section-btn${sectionIdx > 0 ? ' is-secondary' : ''}`}
                      onClick={() => toggleGroup(groupKey)}
                      aria-expanded={!isGroupCollapsed}
                    >
                      <span className="app-sidebar-section-label-text">{section.label}</span>
                      <span className="app-sidebar-section-meta">
                        {isGroupCollapsed && groupUnread > 0 && (
                          <b className="notification-badge">{groupUnread > 99 ? '99+' : groupUnread}</b>
                        )}
                        <span className="app-sidebar-section-chevron-wrap" aria-hidden="true">
                          <ChevronDown size={15} className="app-sidebar-section-chevron" />
                        </span>
                      </span>
                    </button>
                    <div
                      className="app-sidebar-group-collapse"
                      aria-hidden={isGroupCollapsed}
                      inert={isGroupCollapsed ? '' : undefined}
                    >
                      <div className="app-sidebar-group-items">
                        {section.items.map(renderLink)}
                      </div>
                    </div>
                  </div>
                )
              })
            })()}
          </nav>
          <div className="app-sidebar-role">
            <span className="app-sidebar-avatar" aria-hidden="true">{user.firstName?.slice(0, 1) || 'H'}</span>
            <span className="app-sidebar-role-copy">
              <strong>{user.firstName || 'Account'}</strong>
              <small>{user.role}{user.isDualRole ? ' · Dual role' : ''}</small>
            </span>
          </div>
          {user.isDualRole && (
            <>
              <button
                className="app-sidebar-switch-role"
                type="button"
                disabled={switchingRole}
                onClick={handleRoleSwitch}
                title={collapsed ? `Switch to ${user.role === 'client' ? 'Gardener' : 'Client'} mode` : undefined}
              >
                <ArrowLeftRight size={15} />
                <span className="app-sidebar-link-label">
                  {switchingRole
                    ? 'Switching...'
                    : `Switch to ${user.role === 'client' ? 'Gardener' : 'Client'}`}
                </span>
              </button>
              {roleSwitchError && (
                <small className="form-error" role="alert" style={{ padding: '6px 8px', margin: '4px 0 0' }}>
                  {roleSwitchError}
                </small>
              )}
            </>
          )}
          <button
            className="app-sidebar-logout"
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            title={collapsed ? 'Log out' : undefined}
          >
            <LogOut size={16} />
            <span className="app-sidebar-link-label">Log out</span>
          </button>
        </div>
      </aside>
      <Modal
        open={logoutConfirmOpen}
        onClose={() => { if (!loggingOut) setLogoutConfirmOpen(false) }}
        eyebrow={loggingOut ? 'Securing session' : 'Leaving your garden?'}
        title={loggingOut ? 'Logging you out...' : 'Do you want to log out?'}
        className="botanical-logout-modal"
      >
        {loggingOut ? (
          <div className="auth-login-transition" role="status" aria-live="polite">
            <div className="auth-login-badge" aria-hidden="true">
              <Loader2 size={24} className="auth-spin" />
            </div>
            <h2>See you soon!</h2>
            <p className="muted">Closing your HugaTiera session...</p>
            <div className="auth-login-progress" aria-hidden="true">
              <span />
            </div>
          </div>
        ) : (
        <div className="botanical-logout-body">
          <div className="botanical-logout-scene">
            <LogoutBotanicalScene />
          </div>
          <p className="field-note" style={{ margin: '0 0 18px', textAlign: 'center' }}>
            Your inquiries, offers, and bookings will be waiting right here when you return.
          </p>
          <div className="botanical-logout-actions">
            <button
              className="button button-outline"
              type="button"
              onClick={() => setLogoutConfirmOpen(false)}
            >
              Stay signed in
            </button>
            <button
              className="button"
              type="button"
              onClick={handleConfirmLogout}
            >
              <LogOut size={15} /> Yes, log out
            </button>
          </div>
        </div>
        )}
      </Modal>
      {switchingRole && (
        <div className="workspace-switch-overlay" role="status" aria-live="polite">
          <div className="workspace-switch-card">
            <div className="auth-login-badge" aria-hidden="true">
              <ArrowLeftRight size={24} />
            </div>
            <h2>
              Switching to {switchingTargetRole === 'gardener' ? 'Gardener' : 'Client'} Mode
            </h2>
            <p className="muted">Updating your HugaTiera workspace...</p>
            <div className="auth-login-progress" aria-hidden="true">
              <span />
            </div>
          </div>
        </div>
      )}
      <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
        {mobileNavLinks.map((item) => {
          const Icon = iconFor(item.label)
          const active = isActive(item)
          const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
          return (
            <Link
              key={`mobile-${item.label}`}
              to={destination}
              className={active ? 'is-active' : undefined}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={2} />
              <span>{item.label}</span>
              {item.badge > 0 && <b className="mobile-nav-badge">{item.badge > 9 ? '9+' : item.badge}</b>}
            </Link>
          )
        })}
      </nav>
      {!['administrator', 'clerk'].includes(user.role) && location.pathname !== '/assistant' && <AiAssistantWidget />}
    </>
  )
}

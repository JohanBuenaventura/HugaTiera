import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Images,
  LayoutGrid,
  Leaf,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  PieChart,
  Search,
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
  const { user, logout } = useAuth()
  const location = useLocation()
  const [unreadCounts, setUnreadCounts] = useState({})
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hugatiera.sidebar.collapsed') === 'true')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [navQuery, setNavQuery] = useState('')
  const [openFlyoutKey, setOpenFlyoutKey] = useState(null)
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

  const closeMobile = () => {
    setMobileOpen(false)
    setOpenFlyoutKey(null)
  }

  const groupIconFor = (label) => ({
    Work: LayoutGrid,
    'My Garden': LayoutGrid,
    Desk: LayoutGrid,
    Navigation: LayoutGrid,
    'My Business': Briefcase,
    Account: MessageCircle,
  }[label] || LayoutGrid)

  const trimmedQuery = navQuery.trim().toLowerCase()
  const visibleLinks = trimmedQuery
    ? links.filter((item) => item.label.toLowerCase().includes(trimmedQuery))
    : links

  const groupedLinks = (() => {
    const hasGroups = visibleLinks.some((entry) => Boolean(entry.group))
    const grouped = []
    for (const item of visibleLinks) {
      const label = hasGroups ? (item.group || 'Main') : 'Main'
      const last = grouped[grouped.length - 1]
      if (last && last.label === label) {
        last.items.push(item)
      } else {
        grouped.push({ label, items: [item] })
      }
    }
    return grouped
  })()

  const renderLink = (item, extraClass = '') => {
    const Icon = iconFor(item.label)
    const active = isActive(item)
    const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
    return (
      <Link
        key={item.label}
        to={destination}
        onClick={closeMobile}
        className={`${active ? 'is-active ' : ''}app-sidebar-link${extraClass ? ` ${extraClass}` : ''}`}
        aria-current={active ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
      >
        <span className="app-sidebar-link-icon"><Icon size={17} strokeWidth={1.75} /></span>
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

  const mobileNavLinks = (() => {
    const base = links.slice(0, 4)
    if (user.role === 'client' || user.role === 'gardener') {
      const messagesLink = links.find((item) => item.label === 'Messages')
      if (messagesLink && !base.some((item) => item.label === 'Messages')) {
        return [...base, messagesLink]
      }
    }
    if (user.role === 'clerk') {
      const notificationsLink = links.find((item) => item.label === 'Notifications')
      if (notificationsLink && !base.some((item) => item.label === 'Notifications')) {
        return [...base, notificationsLink]
      }
    }
    return base
  })()

  return (
    <>
      <a className="skip-link visually-hidden" href="#main-content" onClick={skipToMainContent}>
        Skip to main content
      </a>
      <aside
        className={`app-sidebar float-rail-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
        data-user-role={user.role}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpenFlyoutKey(null)
        }}
      >
        <button
          className="float-rail-edge-toggle"
          type="button"
          onClick={() => {
            setOpenFlyoutKey(null)
            toggleCollapsed()
          }}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <span key={collapsed ? 'expand' : 'collapse'} className="icon-swap">
            {collapsed ? <ChevronRight size={13} strokeWidth={2} /> : <ChevronLeft size={13} strokeWidth={2} />}
          </span>
        </button>

        <div className="app-sidebar-topline">
          <Link
            className="brand app-sidebar-brand"
            to={user?.role === 'client' ? '/services' : '/dashboard'}
            onClick={closeMobile}
            aria-label={user?.role === 'client' ? 'HugaTiera marketplace' : 'HugaTiera dashboard'}
            title={collapsed ? 'HugaTiera' : undefined}
          >
            <span className="brand-mark" aria-hidden="true"><Leaf size={18} strokeWidth={1.75} /></span>
            <span className="app-sidebar-brand-label">Huga<span>Tiera</span></span>
          </Link>
          <button
            className="app-sidebar-mobile-toggle"
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            <span key={mobileOpen ? 'close' : 'menu'} className="icon-swap">
              {mobileOpen ? <X size={20} strokeWidth={1.75} /> : <Menu size={20} strokeWidth={1.75} />}
            </span>
          </button>
        </div>

        <div className="app-sidebar-drawer">
          <div className="float-rail-search-wrap">
            {collapsed ? (
              <Link
                to="/services"
                className="float-rail-search-btn"
                aria-label="Search marketplace services"
                title="Search services"
              >
                <Search size={17} strokeWidth={1.75} />
              </Link>
            ) : (
              <label className="float-rail-search-input" aria-label="Filter navigation">
                <Search size={15} strokeWidth={1.75} aria-hidden="true" />
                <input
                  type="search"
                  value={navQuery}
                  onChange={(e) => setNavQuery(e.target.value)}
                  placeholder="Search..."
                />
                {navQuery && (
                  <button
                    type="button"
                    className="float-rail-search-clear"
                    aria-label="Clear search"
                    onClick={() => setNavQuery('')}
                  >
                    <X size={12} strokeWidth={2} />
                  </button>
                )}
              </label>
            )}
          </div>

          <nav className="app-sidebar-nav" aria-label="Application navigation">
            {groupedLinks.length === 0 ? (
              <p className="float-rail-empty">No matching links.</p>
            ) : (
              groupedLinks.map((section, sectionIdx) => {
                const groupKey = `${user.role}:${section.label}`
                const isGroupCollapsed = !collapsed && !trimmedQuery && Boolean(collapsedGroups[groupKey])
                const groupUnread = section.items.reduce((sum, entry) => sum + Number(entry.badge || 0), 0)
                const groupHasActive = section.items.some((entry) => isActive(entry))
                const GroupIcon = groupIconFor(section.label)
                const flyoutOpen = collapsed && openFlyoutKey === groupKey

                if (collapsed) {
                  return (
                    <div
                      key={groupKey}
                      className={`float-rail-group${sectionIdx > 0 ? ' has-divider' : ''}`}
                      onMouseEnter={() => setOpenFlyoutKey(groupKey)}
                      onMouseLeave={() => setOpenFlyoutKey((prev) => (prev === groupKey ? null : prev))}
                    >
                      <span className="float-rail-section-label">{section.label}</span>
                      <button
                        type="button"
                        className={`float-rail-group-tile${groupHasActive ? ' is-active' : ''}`}
                        aria-expanded={flyoutOpen}
                        aria-label={section.label}
                        onClick={() => setOpenFlyoutKey((prev) => (prev === groupKey ? null : groupKey))}
                      >
                        <GroupIcon size={19} strokeWidth={1.75} />
                        {groupUnread > 0 && <span className="float-rail-dot" aria-hidden="true" />}
                      </button>

                      <div className={`float-rail-flyout${flyoutOpen ? ' is-open' : ''}`} role="menu" aria-label={section.label}>
                        <div className="float-rail-flyout-card">
                          <span className="float-rail-flyout-title">{section.label}</span>
                          {section.items.map((item) => {
                            const active = isActive(item)
                            const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
                            return (
                              <Link
                                key={item.label}
                                to={destination}
                                role="menuitem"
                                onClick={closeMobile}
                                className={`float-rail-flyout-item${active ? ' is-active' : ''}`}
                              >
                                <span>{item.label}</span>
                                {badge(item.badge)}
                              </Link>
                            )
                          })}
                        </div>
                      </div>

                      <div className="float-rail-icon-stack">
                        {section.items.map((item) => {
                          const Icon = iconFor(item.label)
                          const active = isActive(item)
                          const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
                          return (
                            <Link
                              key={item.label}
                              to={destination}
                              onClick={closeMobile}
                              className={`float-rail-mini-link${active ? ' is-active' : ''}`}
                              aria-label={item.label}
                              title={item.label}
                            >
                              <Icon size={17} strokeWidth={1.75} />
                              {item.badge > 0 && <span className="float-rail-dot" aria-hidden="true" />}
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  )
                }

                return (
                  <div
                    key={groupKey}
                    className={`app-sidebar-group float-rail-exp-group${sectionIdx > 0 ? ' has-divider' : ''}${isGroupCollapsed ? ' is-group-collapsed' : ''}`}
                  >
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
                          <ChevronDown size={14} className="app-sidebar-section-chevron" />
                        </span>
                      </span>
                    </button>
                    <div
                      className="app-sidebar-group-collapse"
                      aria-hidden={isGroupCollapsed}
                      inert={isGroupCollapsed ? '' : undefined}
                    >
                      <div className="app-sidebar-group-items float-rail-tree">
                        {section.items.map((item) => renderLink(item, 'float-rail-tree-link'))}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </nav>

          <div className="app-sidebar-footer">
            <div className="app-sidebar-role">
              <span className="app-sidebar-avatar" aria-hidden="true">{user.firstName?.slice(0, 1) || 'H'}</span>
              <span className="app-sidebar-role-copy">
                <strong>{user.firstName || 'Account'}</strong>
                <small>{user.role}</small>
              </span>
            </div>
            <button
              className="app-sidebar-logout"
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title={collapsed ? 'Log out' : undefined}
            >
              <LogOut size={16} strokeWidth={1.75} />
              <span className="app-sidebar-link-label">Log out</span>
            </button>
          </div>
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
              <Icon size={18} strokeWidth={1.75} />
              <span>{item.label}</span>
              {item.badge > 0 && <b className="mobile-nav-badge">{item.badge > 9 ? '9+' : item.badge}</b>}
            </Link>
          )
        })}
      </nav>
      {!['administrator', 'clerk'].includes(user.role) &&
        !location.pathname.startsWith('/assistant') &&
        !location.pathname.startsWith('/bookings') &&
        !location.pathname.startsWith('/inquiries') && <AiAssistantWidget />}
    </>
  )
}

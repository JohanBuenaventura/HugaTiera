import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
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
  Plus,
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
import { useScrollDirection } from '../hooks/useScrollDirection'
import { useIsCompactWatch, useTouchDevice } from '../hooks/useTouchDevice'
import { communicationApi } from '../services/communication'
import { getDashboardNavLinks } from '../services/profiles'
import AiAssistantWidget from './AiAssistantWidget'
import { LogoutBotanicalScene } from './BotanicalIllustrations'
import Modal from './Modal'

const LONG_PRESS_MS = 450
const LONG_PRESS_MOVE_LIMIT = 10
const SWIPE_TAB_MIN_X = 72
const SWIPE_BACK_MIN_X = 96

function hasScrollableHorizontalAncestor(el) {
  let node = el
  while (node && node !== document.body) {
    if (node instanceof HTMLElement) {
      if (node.matches(
        '.calm-list-tabs, .detail-hub-tabs, .notif-filter-tabs, .user-table-wrap, table, .portfolio-gallery, .assistant-gemini-scroll, .mobile-bottom-nav, .app-sidebar-drawer, .touch-search-sheet, .touch-longpress-popover, .ai-chat-window, dialog, [role="dialog"], input, textarea, select, button[type="range"]',
      )) {
        return true
      }
      const style = window.getComputedStyle(node)
      const ox = style.overflowX
      if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 2) {
        return true
      }
    }
    node = node.parentElement
  }
  return false
}

function getFallbackParentRoute(pathname, role) {
  if (pathname.startsWith('/services/')) return '/services'
  if (pathname.startsWith('/gardeners/')) return '/services'
  if (pathname.startsWith('/inquiries/')) return '/inquiries'
  if (pathname.startsWith('/bookings/')) return '/bookings'
  if (pathname.startsWith('/messages/')) return '/messages'
  if (role === 'client') return '/services'
  return '/dashboard'
}

function getShortcutsForItem(item, role) {
  const shortcuts = []
  switch (item.label) {
    case 'Marketplace':
    case 'Services':
      shortcuts.push({ label: 'Search services', action: 'search', icon: Search })
      shortcuts.push({ label: 'Browse marketplace', to: '/services', icon: Store })
      break
    case 'My services':
      shortcuts.push({ label: 'Manage my services', to: '/dashboard?tab=services', icon: Briefcase })
      shortcuts.push({ label: 'Public marketplace', to: '/services', icon: Store })
      break
    case 'Inquiries':
      if (role === 'client') {
        shortcuts.push({ label: 'New open request', to: '/inquiries/new', icon: Plus })
      }
      shortcuts.push({ label: 'View all inquiries', to: '/inquiries', icon: ClipboardList })
      break
    case 'Bookings':
      if (role === 'gardener') {
        shortcuts.push({ label: 'Upcoming schedule', to: '/dashboard?tab=calendar', icon: CalendarDays })
      }
      shortcuts.push({ label: 'View all bookings', to: '/bookings', icon: CalendarCheck })
      break
    case 'Messages':
      shortcuts.push({ label: 'Open messages', to: '/messages', icon: MessageCircle })
      shortcuts.push({ label: 'Notifications', to: '/notifications', icon: Bell })
      break
    case 'Notifications':
      shortcuts.push({ label: 'View unread alerts', to: '/notifications', icon: Bell })
      if (role === 'clerk') {
        shortcuts.push({ label: 'Schedules desk', to: '/dashboard?tab=schedules', icon: CalendarDays })
      }
      break
    case 'AI Assistant':
      shortcuts.push({ label: 'Open AI planner', to: '/assistant', icon: Sparkles })
      shortcuts.push({ label: 'New open request', to: '/inquiries/new', icon: Plus })
      break
    case 'Overview':
      shortcuts.push({
        label: 'Account profile',
        to: role === 'clerk' ? '/profile' : '/dashboard?tab=profile',
        icon: UserCog,
      })
      shortcuts.push({ label: 'Notifications', to: '/notifications', icon: Bell })
      break
    default:
      shortcuts.push({ label: `Open ${item.label}`, to: item.to, icon: LayoutGrid })
      shortcuts.push({ label: 'Go to overview', to: '/dashboard', icon: BarChart3 })
      break
  }
  return shortcuts
}

export default function AppSidebar() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const isTouchDevice = useTouchDevice()
  const isWatch = useIsCompactWatch()
  const routeKey = `${location.pathname}${location.search}`
  const { shrunk, showCollapsingTitle, pageTitle, keyboardOpen } = useScrollDirection(isTouchDevice, routeKey)

  const [unreadCounts, setUnreadCounts] = useState({})
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hugatiera.sidebar.collapsed') === 'true')
  const [mobileOpenRoute, setMobileOpenRoute] = useState(null)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [navQuery, setNavQuery] = useState('')
  const [openFlyoutKey, setOpenFlyoutKey] = useState(null)
  const [searchSheetRoute, setSearchSheetRoute] = useState(null)
  const [thumbQuery, setThumbQuery] = useState('')
  const [longPressState, setLongPressState] = useState(null)
  const mobileOpen = mobileOpenRoute === routeKey
  const searchSheetOpen = searchSheetRoute === routeKey
  const longPressMenu = longPressState?.routeKey === routeKey ? longPressState : null
  const setMobileOpen = useCallback((next) => {
    setMobileOpenRoute((prev) => {
      const currentOpen = prev === routeKey
      const resolved = typeof next === 'function' ? next(currentOpen) : next
      return resolved ? routeKey : null
    })
  }, [routeKey])
  const setSearchSheetOpen = useCallback((next) => {
    setSearchSheetRoute((prev) => {
      const currentOpen = prev === routeKey
      const resolved = typeof next === 'function' ? next(currentOpen) : next
      return resolved ? routeKey : null
    })
  }, [routeKey])
  const setLongPressMenu = useCallback((next) => {
    setLongPressState(next ? { ...next, routeKey } : null)
  }, [routeKey])
  const [collapsedGroups, setCollapsedGroups] = useState(() => {
    try {
      const raw = localStorage.getItem('hugatiera.sidebar.collapsedGroups')
      const parsed = raw ? JSON.parse(raw) : {}
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  })

  const drawerRef = useRef(null)
  const mobileToggleRef = useRef(null)
  const thumbSearchInputRef = useRef(null)
  const swipeIndicatorRef = useRef(null)
  const longPressTimerRef = useRef(null)
  const longPressStartRef = useRef(null)
  const suppressNextClickRef = useRef(false)
  const touchGestureRef = useRef(null)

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
      setSearchSheetOpen(false)
      setLongPressMenu(null)
    }
    window.addEventListener('hugatiera:notifications-updated', handleSync)
    window.addEventListener('hugatiera:role-switched', handleRoleReset)
    return () => {
      window.removeEventListener('hugatiera:notifications-updated', handleSync)
      window.removeEventListener('hugatiera:role-switched', handleRoleReset)
    }
  }, [refreshUnreadCounts, setLongPressMenu, setSearchSheetOpen])

  // Slide-over drawer: body scroll lock, Escape dismiss, and focus trap (non-PC only)
  useEffect(() => {
    if (!isTouchDevice || !mobileOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const drawer = drawerRef.current
    const focusTimer = window.setTimeout(() => {
      const firstFocusable = drawer?.querySelector(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      firstFocusable?.focus()
    }, 60)

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        mobileToggleRef.current?.focus()
        return
      }
      if (event.key !== 'Tab' || !drawer) return
      const focusables = Array.from(drawer.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((el) => el.offsetParent !== null)
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isTouchDevice, mobileOpen, setMobileOpen])

  // Auto-focus thumb search sheet & Escape close
  useEffect(() => {
    if (!isTouchDevice || !searchSheetOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => {
      thumbSearchInputRef.current?.focus()
    }, 60)
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSearchSheetOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isTouchDevice, searchSheetOpen, setSearchSheetOpen])

  // Close long-press menu on Escape or outside tap
  useEffect(() => {
    if (!longPressMenu) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setLongPressMenu(null)
    }
    const onPointerDown = (event) => {
      if (event.target.closest?.('.touch-longpress-popover')) return
      setLongPressMenu(null)
    }
    const onScroll = () => setLongPressMenu(null)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onScroll)
    }
  }, [longPressMenu, setLongPressMenu])

  // Clean up pending long-press timer on unmount
  useEffect(() => () => {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current)
  }, [])

  const links = useMemo(
    () => (user ? getDashboardNavLinks(user.role, unreadCounts) : []),
    [user, unreadCounts],
  )

  const mobileNavLinks = useMemo(() => {
    if (!user) return []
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
  }, [user, links])

  const pillLinks = useMemo(
    () => (isTouchDevice && isWatch ? mobileNavLinks.slice(0, 3) : mobileNavLinks),
    [isTouchDevice, isWatch, mobileNavLinks],
  )

  const isActive = useCallback((item) => {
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
  }, [location.pathname, location.search, location.hash])

  const isExactTabRoot = useCallback((item) => {
    if (!item || item.type === 'anchor') return false
    if (item.to === '/dashboard') {
      return location.pathname === '/dashboard' && !location.search && !location.hash
    }
    if (item.to.includes('tab=')) {
      const tabValue = item.to.split('tab=')[1]
      return location.pathname === '/dashboard' && location.search.includes(`tab=${tabValue}`)
    }
    return location.pathname === item.to.split('?')[0]
  }, [location.pathname, location.search, location.hash])

  const activePillIdx = pillLinks.findIndex((item) => isActive(item))
  const exactTabRootIdx = mobileNavLinks.findIndex((item) => isExactTabRoot(item))

  // Swipe to switch tab (primary roots) & Swipe back anywhere (nested/detail routes) — non-PC only
  useEffect(() => {
    if (!isTouchDevice || !user || mobileOpen || searchSheetOpen || logoutConfirmOpen) {
      return undefined
    }

    const resetIndicator = () => {
      const el = swipeIndicatorRef.current
      if (!el) return
      el.style.opacity = '0'
      el.style.transform = 'translate(-56px, -50%) scale(0.85)'
      el.classList.remove('is-ready')
    }

    const onTouchStart = (event) => {
      if (event.touches.length !== 1) {
        touchGestureRef.current = null
        return
      }
      const touch = event.touches[0]
      if (hasScrollableHorizontalAncestor(event.target)) {
        touchGestureRef.current = null
        return
      }
      if (location.pathname.startsWith('/assistant') && event.target.closest?.('.assistant-gemini-workspace')) {
        // Still allow swipe-back away from OS edge? Spec says avoid hijacking /assistant chat scroll.
        touchGestureRef.current = null
        return
      }
      const isDetailRoute = exactTabRootIdx === -1
      // Leave strict OS left edge (< 20px) untouched so native browser edge-back works naturally
      if (isDetailRoute && touch.clientX < 20) {
        touchGestureRef.current = null
        return
      }
      touchGestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        isDetailRoute,
        lockedAxis: null,
      }
    }

    const onTouchMove = (event) => {
      const g = touchGestureRef.current
      if (!g || event.touches.length !== 1) return
      const touch = event.touches[0]
      const dx = touch.clientX - g.startX
      const dy = touch.clientY - g.startY
      g.lastX = touch.clientX
      g.lastY = touch.clientY

      if (!g.lockedAxis && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
        g.lockedAxis = Math.abs(dx) > Math.abs(dy) * 1.45 ? 'x' : 'y'
      }
      if (g.lockedAxis !== 'x') return

      if (g.isDetailRoute && dx > 12) {
        const el = swipeIndicatorRef.current
        if (!el) return
        const progress = Math.min(dx / SWIPE_BACK_MIN_X, 1)
        const tx = Math.min(dx * 0.42, 48) - 42
        el.style.opacity = String(Math.min(0.25 + progress * 0.75, 1))
        el.style.transform = `translate(${tx}px, -50%) scale(${0.86 + progress * 0.14})`
        if (dx >= SWIPE_BACK_MIN_X) el.classList.add('is-ready')
        else el.classList.remove('is-ready')
      }
    }

    const onTouchEnd = () => {
      const g = touchGestureRef.current
      touchGestureRef.current = null
      resetIndicator()
      if (!g || g.lockedAxis !== 'x') return
      const dx = g.lastX - g.startX
      const dy = g.lastY - g.startY

      if (g.isDetailRoute) {
        if (dx >= SWIPE_BACK_MIN_X && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (window.history.state && typeof window.history.state.idx === 'number' && window.history.state.idx > 0) {
            navigate(-1)
          } else {
            navigate(getFallbackParentRoute(location.pathname, user.role))
          }
        }
        return
      }

      if (Math.abs(dx) >= SWIPE_TAB_MIN_X && Math.abs(dx) > Math.abs(dy) * 1.8) {
        const targetIdx = dx < 0 ? exactTabRootIdx + 1 : exactTabRootIdx - 1
        const nextItem = mobileNavLinks[targetIdx]
        if (!nextItem) return
        const destination = nextItem.type === 'anchor' ? `/dashboard${nextItem.href}` : nextItem.to
        navigate(destination)
      }
    }

    const onTouchCancel = () => {
      touchGestureRef.current = null
      resetIndicator()
    }

    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: true })
    document.addEventListener('touchend', onTouchEnd, { passive: true })
    document.addEventListener('touchcancel', onTouchCancel, { passive: true })

    return () => {
      resetIndicator()
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('touchcancel', onTouchCancel)
    }
  }, [
    isTouchDevice,
    user,
    mobileOpen,
    searchSheetOpen,
    logoutConfirmOpen,
    exactTabRootIdx,
    mobileNavLinks,
    location.pathname,
    navigate,
  ])

  if (!user) return null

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

  const thumbTrimmed = thumbQuery.trim().toLowerCase()
  const thumbFilteredLinks = thumbTrimmed
    ? links.filter((item) => item.label.toLowerCase().includes(thumbTrimmed))
    : links.slice(0, 6)

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressStartRef.current = null
  }

  const handlePillTouchStart = (event, item) => {
    if (!isTouchDevice) return
    clearLongPressTimer()
    const touch = event.touches?.[0]
    if (!touch) return
    const rect = event.currentTarget.getBoundingClientRect()
    longPressStartRef.current = { x: touch.clientX, y: touch.clientY }
    suppressNextClickRef.current = false
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null
      suppressNextClickRef.current = true
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12)
        } catch {
          // Ignore vibration errors
        }
      }
      const centerX = rect.left + rect.width / 2
      const clampedX = Math.max(108, Math.min(window.innerWidth - 108, centerX))
      setLongPressMenu({
        label: item.label,
        left: clampedX,
        shortcuts: getShortcutsForItem(item, user.role),
      })
    }, LONG_PRESS_MS)
  }

  const handlePillTouchMove = (event) => {
    const start = longPressStartRef.current
    const touch = event.touches?.[0]
    if (!start || !touch) return
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > LONG_PRESS_MOVE_LIMIT) {
      clearLongPressTimer()
    }
  }

  const handlePillClick = (event) => {
    if (suppressNextClickRef.current) {
      event.preventDefault()
      suppressNextClickRef.current = false
    }
  }

  const handleThumbSearchSubmit = (event) => {
    event.preventDefault()
    const q = thumbQuery.trim()
    setSearchSheetOpen(false)
    setThumbQuery('')
    navigate(q ? `/services?q=${encodeURIComponent(q)}` : '/services')
  }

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

  return (
    <>
      <a className="skip-link visually-hidden" href="#main-content" onClick={skipToMainContent}>
        Skip to main content
      </a>

      <aside
        className={`app-sidebar float-rail-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}${isTouchDevice && showCollapsingTitle && pageTitle ? ' has-collapsing-title' : ''}`}
        data-user-role={user.role}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpenFlyoutKey(null)
            if (mobileOpen) closeMobile()
          }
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

          {isTouchDevice && pageTitle && (
            <span
              className={`touch-collapsing-title${showCollapsingTitle ? ' is-visible' : ''}`}
              aria-hidden={!showCollapsingTitle}
            >
              {pageTitle}
            </span>
          )}

          <button
            ref={mobileToggleRef}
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

        {isTouchDevice && mobileOpen && (
          <div
            className="touch-drawer-backdrop"
            aria-hidden="true"
            onClick={closeMobile}
          />
        )}

        <div className="app-sidebar-drawer" ref={drawerRef}>
          {isTouchDevice && (
            <div className="touch-drawer-head">
              <Link
                className="brand app-sidebar-brand"
                to={user?.role === 'client' ? '/services' : '/dashboard'}
                onClick={closeMobile}
                aria-label="HugaTiera home"
              >
                <span className="brand-mark" aria-hidden="true"><Leaf size={18} strokeWidth={1.75} /></span>
                <span className="app-sidebar-brand-label">Huga<span>Tiera</span></span>
              </Link>
              <button
                type="button"
                className="touch-drawer-close"
                aria-label="Close navigation menu"
                onClick={closeMobile}
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>
          )}
          <div className="float-rail-search-wrap">
            {collapsed && !isTouchDevice ? (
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
                const isGroupCollapsed = !collapsed && !isTouchDevice && !trimmedQuery && Boolean(collapsedGroups[groupKey])
                const groupUnread = section.items.reduce((sum, entry) => sum + Number(entry.badge || 0), 0)
                const groupHasActive = section.items.some((entry) => isActive(entry))
                const GroupIcon = groupIconFor(section.label)
                const flyoutOpen = collapsed && !isTouchDevice && openFlyoutKey === groupKey

                if (collapsed && !isTouchDevice) {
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
                          <ChevronDown size={14} strokeWidth={2} className="app-sidebar-section-chevron" />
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
              title={collapsed && !isTouchDevice ? 'Log out' : undefined}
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
              <LogOut size={15} strokeWidth={1.75} /> Yes, log out
            </button>
          </div>
        </div>
        )}
      </Modal>

      {isTouchDevice && (
        <div
          ref={swipeIndicatorRef}
          className="touch-swipe-back-indicator"
          aria-hidden="true"
        >
          <ArrowLeft size={18} strokeWidth={2} />
        </div>
      )}

      {isTouchDevice && longPressMenu && (
        <div
          className="touch-longpress-popover"
          role="menu"
          aria-label={`${longPressMenu.label} shortcuts`}
          style={{ left: `${longPressMenu.left}px` }}
        >
          <span className="touch-longpress-title">{longPressMenu.label}</span>
          {longPressMenu.shortcuts.map((shortcut) => {
            const ShortcutIcon = shortcut.icon
            if (shortcut.action === 'search') {
              return (
                <button
                  key={shortcut.label}
                  type="button"
                  role="menuitem"
                  className="touch-longpress-item"
                  onClick={() => {
                    setLongPressMenu(null)
                    setSearchSheetOpen(true)
                  }}
                >
                  <ShortcutIcon size={15} strokeWidth={1.75} />
                  <span>{shortcut.label}</span>
                </button>
              )
            }
            return (
              <Link
                key={shortcut.label}
                to={shortcut.to}
                role="menuitem"
                className="touch-longpress-item"
                onClick={() => setLongPressMenu(null)}
              >
                <ShortcutIcon size={15} strokeWidth={1.75} />
                <span>{shortcut.label}</span>
              </Link>
            )
          })}
        </div>
      )}

      {isTouchDevice && searchSheetOpen && (
        <div
          className="touch-search-backdrop"
          onClick={() => setSearchSheetOpen(false)}
        >
          <section
            className="touch-search-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="touch-search-handle" aria-hidden="true" />
            <form className="touch-search-form" onSubmit={handleThumbSearchSubmit}>
              <label className="touch-search-field">
                <Search size={17} strokeWidth={1.75} aria-hidden="true" />
                <input
                  ref={thumbSearchInputRef}
                  type="search"
                  value={thumbQuery}
                  onChange={(e) => setThumbQuery(e.target.value)}
                  placeholder="Search services or jump to a page..."
                  aria-label="Search services or navigation"
                />
                {thumbQuery && (
                  <button
                    type="button"
                    className="touch-search-clear icon-swap"
                    aria-label="Clear search"
                    onClick={() => setThumbQuery('')}
                  >
                    <X size={14} strokeWidth={2} />
                  </button>
                )}
              </label>
              <button
                type="button"
                className="touch-search-cancel"
                onClick={() => setSearchSheetOpen(false)}
              >
                Cancel
              </button>
            </form>

            {thumbQuery.trim() && (
              <button
                type="button"
                className="touch-search-market-action"
                onClick={handleThumbSearchSubmit}
              >
                <Store size={16} strokeWidth={1.75} />
                <span>Search marketplace for &ldquo;{thumbQuery.trim()}&rdquo;</span>
                <ChevronRight size={15} strokeWidth={1.75} />
              </button>
            )}

            <div className="touch-search-results">
              <span className="touch-search-section-label">
                {thumbTrimmed ? 'Matching pages' : 'Quick jump'}
              </span>
              {thumbFilteredLinks.length === 0 ? (
                <p className="touch-search-empty">No matching navigation links.</p>
              ) : (
                thumbFilteredLinks.map((item) => {
                  const Icon = iconFor(item.label)
                  const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
                  return (
                    <Link
                      key={`thumb-${item.label}`}
                      to={destination}
                      className="touch-search-result-row"
                      onClick={() => {
                        setSearchSheetOpen(false)
                        setThumbQuery('')
                      }}
                    >
                      <span className="touch-search-result-icon"><Icon size={16} strokeWidth={1.75} /></span>
                      <span>{item.label}</span>
                      {badge(item.badge)}
                    </Link>
                  )
                })
              )}
            </div>
          </section>
        </div>
      )}

      <nav
        className={`mobile-bottom-nav touch-floating-pill${shrunk && !isWatch ? ' is-shrunk' : ''}${isWatch ? ' is-watch' : ''}${keyboardOpen ? ' is-keyboard-open' : ''}`}
        aria-label="Mobile quick navigation"
      >
        <div
          className="touch-pill-track"
          style={{
            '--pill-count': String(pillLinks.length),
            '--active-idx': String(activePillIdx >= 0 ? activePillIdx : 0),
          }}
        >
          {activePillIdx >= 0 && (
            <span className="touch-pill-indicator" aria-hidden="true" />
          )}
          {pillLinks.map((item) => {
            const Icon = iconFor(item.label)
            const active = isActive(item)
            const destination = item.type === 'anchor' ? `/dashboard${item.href}` : item.to
            return (
              <Link
                key={`mobile-${item.label}`}
                to={destination}
                className={`touch-pill-tab${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                onTouchStart={(e) => handlePillTouchStart(e, item)}
                onTouchMove={handlePillTouchMove}
                onTouchEnd={clearLongPressTimer}
                onTouchCancel={clearLongPressTimer}
                onContextMenu={(e) => {
                  if (isTouchDevice) e.preventDefault()
                }}
                onClick={handlePillClick}
              >
                <span className="touch-pill-icon">
                  <Icon size={isWatch ? 16 : 18} strokeWidth={active ? 2 : 1.75} />
                  {item.badge > 0 && (
                    <b
                      key={`${item.label}-${item.badge}`}
                      className="mobile-nav-badge touch-badge-pulse"
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </b>
                  )}
                </span>
                <span className="touch-pill-label">{item.label}</span>
              </Link>
            )
          })}
        </div>

        <button
          type="button"
          className={`touch-pill-action${searchSheetOpen ? ' is-active' : ''}`}
          aria-label="Search services and navigation"
          aria-expanded={searchSheetOpen}
          onClick={() => {
            setLongPressMenu(null)
            setSearchSheetOpen((open) => !open)
          }}
        >
          <Search size={isWatch ? 16 : 18} strokeWidth={1.75} />
        </button>

        {isWatch && (
          <button
            type="button"
            className={`touch-pill-action${mobileOpen ? ' is-active' : ''}`}
            aria-label={mobileOpen ? 'Close menu' : 'More navigation'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
          >
            <Menu size={16} strokeWidth={1.75} />
          </button>
        )}
      </nav>

      {!['administrator', 'clerk'].includes(user.role) &&
        !location.pathname.startsWith('/assistant') &&
        !location.pathname.startsWith('/bookings') &&
        !location.pathname.startsWith('/inquiries') && <AiAssistantWidget />}
    </>
  )
}

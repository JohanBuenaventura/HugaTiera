import { useEffect, useRef, useState } from 'react'

function getPageHeadingText() {
  const heading = document.querySelector(
    'main h1, .marketplace-photo-hero h1, .dashboard-content h1, .container h1, .inq-hub-hero h1',
  )
  const raw = heading?.textContent?.trim()
  if (raw) return raw
  const title = document.title || ''
  return title.split('|')[0].split('—')[0].trim()
}

export function useScrollDirection(enabled, routeKey) {
  const [scrollState, setScrollState] = useState({
    routeKey,
    shrunk: false,
    showCollapsingTitle: false,
    pageTitle: '',
  })
  const [keyboardState, setKeyboardState] = useState({ routeKey, open: false })
  const lastYRef = useRef(0)
  const rafRef = useRef(0)

  useEffect(() => {
    if (!enabled) return undefined

    lastYRef.current = window.scrollY || 0
    const titleTimer = window.setTimeout(() => {
      const nextTitle = getPageHeadingText()
      setScrollState((prev) => ({
        routeKey,
        shrunk: prev.routeKey === routeKey ? prev.shrunk : false,
        showCollapsingTitle: prev.routeKey === routeKey ? prev.showCollapsingTitle : false,
        pageTitle: nextTitle,
      }))
    }, 60)

    const measure = () => {
      rafRef.current = 0
      const y = window.scrollY || 0
      const delta = y - lastYRef.current
      const docHeight = document.documentElement.scrollHeight
      const viewHeight = window.innerHeight
      const nearBottom = y + viewHeight >= docHeight - 64

      let nextShrunk
      if (y <= 48 || nearBottom) {
        nextShrunk = false
        lastYRef.current = y
      } else if (Math.abs(delta) >= 14) {
        nextShrunk = delta > 0
        lastYRef.current = y
      }

      const heading = document.querySelector(
        'main h1, .marketplace-photo-hero h1, .dashboard-content h1, .container h1, .inq-hub-hero h1',
      )
      let nextTitle = ''
      let nextShowTitle = y > 96
      if (heading) {
        const rect = heading.getBoundingClientRect()
        nextTitle = heading.textContent?.trim() || ''
        nextShowTitle = rect.bottom <= 52 && y > 36
      }

      setScrollState((prev) => {
        const baseShrunk = prev.routeKey === routeKey ? prev.shrunk : false
        const finalShrunk = nextShrunk !== undefined ? nextShrunk : baseShrunk
        const finalTitle = nextTitle || (prev.routeKey === routeKey ? prev.pageTitle : '')
        if (
          prev.routeKey === routeKey
          && prev.shrunk === finalShrunk
          && prev.showCollapsingTitle === nextShowTitle
          && prev.pageTitle === finalTitle
        ) {
          return prev
        }
        return {
          routeKey,
          shrunk: finalShrunk,
          showCollapsingTitle: nextShowTitle,
          pageTitle: finalTitle,
        }
      })
    }

    const onScroll = () => {
      if (rafRef.current) return
      rafRef.current = window.requestAnimationFrame(measure)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    return () => {
      window.clearTimeout(titleTimer)
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [enabled, routeKey])

  useEffect(() => {
    if (!enabled) return undefined

    let focusedEditable = false
    const isEditable = (el) => {
      if (!el || !(el instanceof HTMLElement)) return false
      const tag = el.tagName
      if (tag === 'TEXTAREA') return true
      if (tag === 'INPUT') {
        const type = (el.getAttribute('type') || 'text').toLowerCase()
        return !['button', 'submit', 'checkbox', 'radio', 'file', 'range', 'reset'].includes(type)
      }
      return el.isContentEditable
    }

    const syncKeyboard = () => {
      const vv = window.visualViewport
      const viewportShrunk = vv ? vv.height < window.innerHeight * 0.78 : false
      const open = viewportShrunk || (focusedEditable && (routeKey.startsWith('/assistant') || viewportShrunk))
      setKeyboardState((prev) => (prev.routeKey === routeKey && prev.open === open ? prev : { routeKey, open }))
    }

    const onFocusIn = (event) => {
      if (isEditable(event.target) && !event.target.closest('.touch-search-sheet')) {
        focusedEditable = true
        syncKeyboard()
      }
    }
    const onFocusOut = () => {
      focusedEditable = false
      window.setTimeout(syncKeyboard, 120)
    }

    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)
    window.visualViewport?.addEventListener('resize', syncKeyboard)

    return () => {
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
      window.visualViewport?.removeEventListener('resize', syncKeyboard)
    }
  }, [enabled, routeKey])

  const isCurrentRoute = enabled && scrollState.routeKey === routeKey
  return {
    shrunk: isCurrentRoute ? scrollState.shrunk : false,
    showCollapsingTitle: isCurrentRoute ? scrollState.showCollapsingTitle : false,
    pageTitle: isCurrentRoute ? scrollState.pageTitle : '',
    keyboardOpen: enabled && keyboardState.routeKey === routeKey ? keyboardState.open : false,
  }
}

import { useSyncExternalStore } from 'react'

export const NON_PC_MEDIA_QUERY = '(max-width: 1024px), (hover: none) and (pointer: coarse)'
export const WATCH_MEDIA_QUERY = '(max-width: 340px)'

function createMediaQueryStore(query) {
  const subscribe = (onChange) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return () => {}
    }
    const mql = window.matchMedia(query)
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    }
    mql.addListener(onChange)
    return () => mql.removeListener(onChange)
  }

  const getSnapshot = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(query).matches
  }

  const getServerSnapshot = () => false

  return { subscribe, getSnapshot, getServerSnapshot }
}

const nonPcStore = createMediaQueryStore(NON_PC_MEDIA_QUERY)
const watchStore = createMediaQueryStore(WATCH_MEDIA_QUERY)

export function useTouchDevice() {
  return useSyncExternalStore(
    nonPcStore.subscribe,
    nonPcStore.getSnapshot,
    nonPcStore.getServerSnapshot,
  )
}

export function useIsCompactWatch() {
  return useSyncExternalStore(
    watchStore.subscribe,
    watchStore.getSnapshot,
    watchStore.getServerSnapshot,
  )
}

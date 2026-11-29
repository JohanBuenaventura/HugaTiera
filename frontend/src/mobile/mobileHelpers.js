import { useCallback, useEffect, useRef, useState } from 'react'

export function peso(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '₱0'
  return `₱${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}

export function shortDate(value) {
  if (!value) return 'TBD'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return String(value)
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function shortDateTime(value) {
  if (!value) return 'TBD'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return String(value)
  return parsed.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

export function useMobileResource(loader) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })
  const generationRef = useRef(0)

  const reload = useCallback(async () => {
    const generation = ++generationRef.current
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const result = await loader()
      if (generation === generationRef.current) {
        setState({ data: result, loading: false, error: '' })
      }
      return result
    } catch (loadError) {
      if (generation === generationRef.current) {
        setState({ data: null, loading: false, error: loadError.message || 'Unable to load this screen.' })
      }
      return null
    }
  }, [loader])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) reload()
    })
    return () => {
      active = false
    }
  }, [reload])

  return { ...state, reload }
}

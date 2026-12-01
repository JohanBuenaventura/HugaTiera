import { useCallback, useEffect, useMemo, useState } from 'react'
import { authApi } from '../services/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [justLoggedOut, setJustLoggedOut] = useState(false)

  const clearJustLoggedOut = useCallback(() => setJustLoggedOut(false), [])

  const loadCurrentUser = useCallback(() => authApi.currentUser()
    .then(({ user: currentUser }) => {
      setUser(currentUser)
      setAuthError('')
    })
    .catch((error) => {
      if (error.status === 401) {
        setUser(null)
        setAuthError('')
      } else {
        setAuthError(error.message || 'The backend service is temporarily unavailable.')
      }
    })
    .finally(() => setLoading(false)), [])

  useEffect(() => {
    loadCurrentUser()
  }, [loadCurrentUser])

  const retryAuth = useCallback(() => {
    setLoading(true)
    setAuthError('')
    return loadCurrentUser()
  }, [loadCurrentUser])

  const value = useMemo(() => ({
    user,
    loading,
    authError,
    justLoggedOut,
    clearJustLoggedOut,
    retryAuth,
    updateUser: (partialUser) => {
      if (!partialUser) return
      setUser((current) => (current ? { ...current, ...partialUser } : current))
    },
    login: async (credentials) => {
      const result = await authApi.login(credentials)
      setJustLoggedOut(false)
      setUser(result.user)
      setAuthError('')
      return result.user
    },
    logout: async () => {
      await authApi.logout()
      try {
        localStorage.removeItem('hugatiera.sidebar.collapsedGroups')
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event('hugatiera:role-switched'))
      setJustLoggedOut(true)
      setUser(null)
      setAuthError('')
    },
    register: async (details) => {
      const result = await authApi.register(details)
      setJustLoggedOut(false)
      setUser(result.user)
      setAuthError('')
      return result.user
    },
    switchRole: async (targetRole) => {
      const result = await authApi.switchRole(targetRole)
      try {
        localStorage.removeItem('hugatiera.sidebar.collapsedGroups')
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event('hugatiera:role-switched'))
      setUser(result.user)
      setAuthError('')
      return result.user
    },
    enableDualRole: async (details = {}) => {
      const result = await authApi.enableDualRole(details)
      setUser(result.user)
      setAuthError('')
      return result.user
    },
  }), [authError, clearJustLoggedOut, justLoggedOut, loading, retryAuth, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

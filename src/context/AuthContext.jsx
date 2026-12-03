import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authService, licenseService } from '../services/api'
import useIdleLock, { markActivity } from '../hooks/useIdleLock'
import { hideSplash } from '../native'

const AuthContext = createContext(null)

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

const LOCK_KEY = 'locked'
const TENANT_KEY = 'tenantEmail'
const NOTICE_KEY = 'authNotice'

const clearSession = () => {
  ;['token', 'user', LOCK_KEY, TENANT_KEY, 'lastActivity'].forEach((k) => localStorage.removeItem(k))
}

/** Mensaje para el login (sesión vencida); se lee una sola vez. */
export const consumeAuthNotice = () => {
  try {
    const text = sessionStorage.getItem(NOTICE_KEY) || ''
    sessionStorage.removeItem(NOTICE_KEY)
    return text
  } catch {
    return ''
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [license, setLicense] = useState(null)
  const [loading, setLoading] = useState(true)
  const [locked, setLocked] = useState(() => localStorage.getItem(LOCK_KEY) === '1')

  const loadLicense = useCallback(async () => {
    try {
      const { data } = await licenseService.getState()
      setLicense(data)
    } catch {
      // Sin estado no se muestra aviso: el 402 de cualquier pedido igual lo trae.
    }
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
    setLicense(null)
    setLocked(false)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    if (token && savedUser) {
      setUser(JSON.parse(savedUser))
      authService.getProfile()
        .then(() => loadLicense())
        .catch((err) => {
          // Sin conexión se sigue con la sesión guardada; solo un 401 la descarta.
          if (err?.response?.status === 401) logout()
        })
        .finally(() => { setLoading(false); hideSplash() })
    } else {
      setLoading(false)
      hideSplash()
    }
  }, [loadLicense, logout])

  // Un 402 en cualquier pantalla trae el estado de la licencia bloqueada.
  useEffect(() => {
    const onBlocked = (event) => { if (event.detail) setLicense(event.detail) }
    // Token vencido o revocado: se vuelve al login sin recargar la app.
    const onExpired = () => {
      try { sessionStorage.setItem(NOTICE_KEY, 'Tu sesión expiró. Volvé a ingresar.') } catch { /* sin aviso */ }
      logout()
    }
    window.addEventListener('license:blocked', onBlocked)
    window.addEventListener('auth:expired', onExpired)
    return () => {
      window.removeEventListener('license:blocked', onBlocked)
      window.removeEventListener('auth:expired', onExpired)
    }
  }, [logout])

  const startSession = async (token, userData) => {
    markActivity()
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(userData))
    localStorage.removeItem(LOCK_KEY)
    setUser(userData)
    setLocked(false)
    await loadLicense()
  }

  const login = async (username, password, tenantEmail) => {
    const response = await authService.login(username, password, tenantEmail)
    const { token, user: userData } = response.data
    if (userData.role === 'SuperAdmin') {
      const err = new Error('La app es para los equipos de cada empresa. Entrá al panel desde la consola web.')
      err.response = { data: { error: err.message } }
      throw err
    }
    if (tenantEmail) localStorage.setItem(TENANT_KEY, tenantEmail)
    else localStorage.removeItem(TENANT_KEY)
    await startSession(token, userData)
    return userData
  }

  /** Desbloqueo: misma cuenta, solo la contraseña. Renueva el token. */
  const unlock = async (password) => {
    const response = await authService.login(user.username, password, localStorage.getItem(TENANT_KEY) || undefined)
    await startSession(response.data.token, response.data.user)
  }

  const lock = useCallback(() => {
    localStorage.setItem(LOCK_KEY, '1')
    setLocked(true)
  }, [])

  useIdleLock(Boolean(user) && !locked, lock)

  const isAdmin = () => user?.role === 'Admin'

  return (
    <AuthContext.Provider value={{ user, license, loading, locked, login, unlock, logout, isAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

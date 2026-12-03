import { useState } from 'react'
import { IonIcon, IonSpinner } from '@ionic/react'
import { eyeOffOutline, eyeOutline, lockClosedOutline } from 'ionicons/icons'
import { useAuth } from '../context/AuthContext'
import { apiError } from '../services/api'
import { IDLE_MINUTES } from '../hooks/useIdleLock'
import UserAvatar from './UserAvatar'

/**
 * Bloqueo por inactividad: tapa la pantalla sin desmontarla, así al
 * desbloquear se sigue exactamente donde estaba (mesa, cuenta, puerta).
 */
export default function LockScreen() {
  const { user, unlock, logout } = useAuth()
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!password) return
    setBusy(true)
    setError('')
    try {
      await unlock(password)
    } catch (err) {
      setError(apiError(err, 'Contraseña incorrecta'))
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  const name = user?.fullName || user?.username

  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <div className="login-container">
        <div className="login-brand">
          <div className="login-brand__icon"><IonIcon icon={lockClosedOutline} /></div>
          <h1 id="lock-title" className="login-brand__name">App bloqueada</h1>
          <p className="login-brand__tagline">
            Pasaron {IDLE_MINUTES} minutos sin actividad. Ingresá tu contraseña para seguir donde estabas.
          </p>
        </div>

        <form onSubmit={submit} className="login-card">
          <div className="lock-screen__user">
            <UserAvatar imageUrl={user?.imageUrl} size={36} />
            <div>
              <strong>{name}</strong>
              {user?.fullName ? <span>{user.username}</span> : null}
            </div>
          </div>
          <div className="login-field">
            <label className="login-field__label" htmlFor="lock-password">Contraseña</label>
            <div className="login-field__input-wrap">
              <IonIcon icon={lockClosedOutline} className="login-field__icon" />
              <input
                id="lock-password"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="login-field__input"
                autoComplete="current-password"
                autoFocus
              />
              <button type="button" className="login-field__eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                <IonIcon icon={show ? eyeOffOutline : eyeOutline} />
              </button>
            </div>
          </div>
          {error ? <div className="login-error" role="alert">{error}</div> : null}
          <button type="submit" className="btn btn--primary" disabled={busy || !password}>
            {busy ? <IonSpinner name="crescent" /> : 'Desbloquear'}
          </button>
        </form>

        <button type="button" className="login-forgot" onClick={logout}>
          No soy {user?.fullName?.split(' ')[0] || user?.username} · usar otra cuenta
        </button>
      </div>
    </div>
  )
}

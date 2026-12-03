import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonSpinner, useIonAlert } from '@ionic/react'
import { businessOutline, logOutOutline, mailOutline, lockClosedOutline, personCircleOutline, shieldCheckmarkOutline } from 'ionicons/icons'
import { apiError, authService } from '../services/api'
import { useAuth } from '../context/AuthContext'
import PageHeader from '../components/PageHeader'
import UserAvatar from '../components/UserAvatar'
import { haptic } from '../native'

const ROLE_LABELS = { Admin: 'Administrador', Operator: 'Operador', EventStaff: 'Staff de evento' }

export default function ProfilePage() {
  const navigate = useNavigate()
  const { user, license, logout } = useAuth()
  const [presentAlert] = useIonAlert()
  const [profile, setProfile] = useState(user)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => {
    let mounted = true
    authService.getProfile()
      .then((response) => {
        if (mounted) setProfile(response.data)
      })
      .catch(() => {
        if (mounted) setProfile(user)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [user])

  const handleChangePassword = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Completá la contraseña actual y la nueva.')
      return
    }

    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('La confirmación no coincide.')
      return
    }

    setSaving(true)
    try {
      await authService.changePassword(currentPassword, newPassword)
      haptic.success()
      setSuccess('Contraseña actualizada correctamente.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      haptic.error()
      setError(apiError(err, 'No se pudo cambiar la contraseña.'))
    } finally {
      setSaving(false)
    }
  }

  const confirmLogout = () => {
    presentAlert({
      header: '¿Cerrar sesión?',
      message: 'Vas a tener que ingresar usuario y contraseña de nuevo.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Cerrar sesión', role: 'destructive', handler: () => { logout(); navigate('/login', { replace: true }) } }
      ]
    })
  }

  return (
    <IonPage>
      <PageHeader title="Perfil" />
      <IonContent className="ion-padding app-shell app-shell--tab">

        {loading ? (
          <div className="center-fill">
            <IonSpinner name="crescent" />
          </div>
        ) : (
          <>
            <div className="event-hero">
              <div className="event-hero__content">
                <h1 className="user-name-row"><UserAvatar imageUrl={profile?.imageUrl || user?.imageUrl} size={44} />{profile?.fullName || profile?.username || 'Usuario'}</h1>
                <div className="event-meta">
                  <span><IonIcon icon={personCircleOutline} /> {ROLE_LABELS[profile?.role] || profile?.role || 'Sin rol'}</span>
                  {profile?.email ? <span><IonIcon icon={mailOutline} /> {profile.email}</span> : null}
                  {(license?.tenantName || user?.tenantName) ? <span><IonIcon icon={businessOutline} /> {license?.tenantName || user?.tenantName}</span> : null}
                </div>
              </div>
            </div>

            <div className="profile-grid">
              <section className="form-card">
                <div className="profile-card__header">
                  <IonIcon icon={shieldCheckmarkOutline} />
                  <div>
                    <strong>Datos de cuenta</strong>
                    <p>Para cambiarlos, pedíselo a un administrador.</p>
                  </div>
                </div>

                <div className="profile-details">
                  <div>
                    <span>Usuario</span>
                    <strong>{profile?.username || '-'}</strong>
                  </div>
                  <div>
                    <span>Nombre completo</span>
                    <strong>{profile?.fullName || '-'}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{profile?.email || '-'}</strong>
                  </div>
                </div>
              </section>

              <section className="form-card">
                <div className="profile-card__header">
                  <IonIcon icon={lockClosedOutline} />
                  <div>
                    <strong>Cambiar contraseña</strong>
                    <p>Ingresá tu contraseña actual y elegí una nueva.</p>
                  </div>
                </div>

                <form className="profile-form" onSubmit={handleChangePassword}>
                  {[
                    ['current', 'Contraseña actual', currentPassword, setCurrentPassword, 'current-password'],
                    ['new', 'Nueva contraseña', newPassword, setNewPassword, 'new-password'],
                    ['confirm', 'Confirmar nueva contraseña', confirmPassword, setConfirmPassword, 'new-password'],
                  ].map(([id, label, value, setValue, autoComplete]) => (
                    <div className="field" key={id}>
                      <label className="field__label" htmlFor={`pwd-${id}`}>{label}</label>
                      <div className="field__wrap">
                        <IonIcon icon={lockClosedOutline} className="field__icon" aria-hidden="true" />
                        <input
                          id={`pwd-${id}`}
                          type="password"
                          className="field__input"
                          value={value}
                          autoComplete={autoComplete}
                          onChange={(e) => setValue(e.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                  <p className="field__hint">Mínimo 8 caracteres.</p>

                  {error ? <div className="error-banner" role="alert">{error}</div> : null}
                  {success ? <div className="success-banner" role="status">{success}</div> : null}

                  <button type="submit" className="btn btn--primary" disabled={saving}>
                    {saving ? <IonSpinner name="crescent" /> : 'Actualizar contraseña'}
                  </button>
                </form>
              </section>
            </div>

            <div className="profile-actions">
              <button type="button" className="btn btn--danger-soft" onClick={confirmLogout}>
                <span className="btn-with-icon"><IonIcon icon={logOutOutline} />Cerrar sesión</span>
              </button>
            </div>

          </>
        )}
      </IonContent>
    </IonPage>
  )
}

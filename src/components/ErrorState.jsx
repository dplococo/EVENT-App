import { useState } from 'react'
import { IonIcon, IonSpinner } from '@ionic/react'
import { cloudOfflineOutline, refreshOutline } from 'ionicons/icons'

/** Error de carga con reintento. Nunca se muestra un estado vacío falso. */
export default function ErrorState({ title = 'No se pudo cargar', message, onRetry }) {
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    setRetrying(true)
    try { await onRetry() } finally { setRetrying(false) }
  }

  return (
    <div className="error-state" role="alert">
      <IonIcon icon={cloudOfflineOutline} className="error-state__icon" />
      <strong>{title}</strong>
      {message ? <p>{message}</p> : null}
      {onRetry ? (
        <button type="button" className="btn btn--secondary btn--small" onClick={retry} disabled={retrying}>
          {retrying ? <IonSpinner name="crescent" /> : <><IonIcon icon={refreshOutline} /> Reintentar</>}
        </button>
      ) : null}
    </div>
  )
}

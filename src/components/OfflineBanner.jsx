import { IonIcon } from '@ionic/react'
import { cloudOfflineOutline } from 'ionicons/icons'
import useOnline from '../hooks/useOnline'

/** Aviso fijo arriba mientras no haya conexión. */
export default function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <IonIcon icon={cloudOfflineOutline} />
      Sin conexión · los datos pueden estar desactualizados
    </div>
  )
}

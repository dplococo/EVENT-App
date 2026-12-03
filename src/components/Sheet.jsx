import { IonIcon, IonModal } from '@ionic/react'
import { closeOutline } from 'ionicons/icons'

/**
 * Hoja inferior nativa de Ionic: se cierra arrastrando hacia abajo, tocando
 * afuera o con el botón atrás de Android; retiene el foco mientras está abierta.
 * Altura automática según el contenido.
 */
export default function Sheet({ isOpen, title, onClose, children }) {
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      handle
      className="sheet-modal"
      aria-label={title}
    >
      <div className="sheet">
        <div className="sheet__header">
          <h2>{title}</h2>
          <button type="button" className="icon-button icon-button--ghost" onClick={onClose} aria-label="Cerrar">
            <IonIcon icon={closeOutline} />
          </button>
        </div>
        {children}
      </div>
    </IonModal>
  )
}

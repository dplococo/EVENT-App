import { IonHeader, IonIcon, IonToolbar } from '@ionic/react'
import { chevronBackOutline } from 'ionicons/icons'
import { useNavigate } from 'react-router-dom'

/**
 * Barra superior. Las pestañas principales (Inicio, Eventos, Perfil) no llevan
 * "Volver": son raíces. Las pantallas internas sí.
 */
export default function PageHeader({ title, back = false, fallback = '/home', end = null }) {
  const navigate = useNavigate()
  const goBack = () => {
    // Si se entró directo (sin historial), "volver" lleva a la pantalla padre.
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }

  return (
    <IonHeader className="mobile-sticky-header" translucent={false}>
      <IonToolbar className="mobile-sticky-header__toolbar">
        {back ? (
          <button className="icon-button icon-button--ghost" type="button" onClick={goBack} aria-label="Volver">
            <IonIcon icon={chevronBackOutline} />
          </button>
        ) : <span className="icon-button-spacer" aria-hidden="true" />}
        <h1 className="mobile-sticky-header__title">{title}</h1>
        <div className="mobile-sticky-header__end">{end}</div>
      </IonToolbar>
    </IonHeader>
  )
}

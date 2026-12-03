import { IonIcon } from '@ionic/react'
import { calendar, calendarOutline, home, homeOutline, person, personOutline } from 'ionicons/icons'
import { useLocation, useNavigate } from 'react-router-dom'
import { haptic } from '../native'

export const TAB_ROOTS = ['/home', '/events', '/profile']

const items = [
  { label: 'Inicio', icon: homeOutline, iconActive: home, path: '/home' },
  { label: 'Eventos', icon: calendarOutline, iconActive: calendar, path: '/events' },
  { label: 'Perfil', icon: personOutline, iconActive: person, path: '/profile' }
]

// Cada pestaña recuerda su última URL (filtros incluidos) para volver igual.
const lastUrl = {}

/** Barra de pestañas: una sola, montada en App, visible solo en las raíces. */
export default function BottomNav() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  if (!TAB_ROOTS.includes(pathname)) return null
  lastUrl[pathname] = pathname + search

  const go = (path) => {
    if (path === pathname) {
      // Tocar la pestaña activa sube al principio, como en iOS/Android.
      document.querySelector('ion-app > .ion-page ion-content')?.scrollToTop?.(300)
      return
    }
    haptic.light()
    navigate(lastUrl[path] || path, { replace: true })
  }

  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {items.map((item) => {
        const active = pathname === item.path
        return (
          <button
            key={item.path}
            type="button"
            className={`bottom-nav__item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => go(item.path)}
          >
            <IonIcon icon={active ? item.iconActive : item.icon} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

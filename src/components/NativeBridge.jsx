import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { createGesture } from '@ionic/react'
import { isNative, platform } from '../native'
import { TAB_ROOTS } from './BottomNav'

// Pantalla padre de cada ruta interna, por si se llegó sin historial.
const parentOf = (pathname) => {
  const m = pathname.match(/^\/events\/([^/]+)/)
  if (m && pathname !== `/events/${m[1]}`) return `/events/${m[1]}`
  if (m) return '/events'
  if (pathname === '/forgot-password') return '/login'
  return '/home'
}

// Tras deslizar para volver la pantalla ya salió con el dedo: sin animación extra.
let skipNextAnimation = false

const isRoot = (pathname) => TAB_ROOTS.includes(pathname) || pathname === '/login'

/**
 * Comportamiento nativo sobre el router de la app:
 * - Transición de pantallas según la dirección (avanzar / volver / cambiar pestaña).
 * - Botón atrás de Android: cierra primero hojas y alertas (Ionic, prioridad 100),
 *   después vuelve de pantalla y en una pestaña raíz sale de la app.
 * - iOS: deslizar desde el borde izquierdo para volver.
 */
export default function NativeBridge() {
  const navigate = useNavigate()
  const location = useLocation()
  const navType = useNavigationType()
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  // Antes de pintar la nueva pantalla se marca la dirección para la animación.
  // Solo al cambiar de ruta: un cambio de filtros (misma pantalla) no anima.
  useLayoutEffect(() => {
    if (skipNextAnimation) {
      skipNextAnimation = false
      document.documentElement.dataset.nav = 'none'
      return
    }
    document.documentElement.dataset.nav = navType === 'POP' ? 'pop' : navType === 'PUSH' ? 'push' : 'replace'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate(parentOf(pathRef.current), { replace: true })
  }
  const goBackRef = useRef(goBack)
  goBackRef.current = goBack

  // Botón atrás de Android
  useEffect(() => {
    if (!isNative || platform !== 'android') return undefined
    // Con un listener registrado, Capacitor deja de manejarlo solo y emite el
    // evento que Ionic reparte por prioridad (los modales cierran primero).
    const sub = CapApp.addListener('backButton', () => {})
    const onIonBack = (ev) => {
      ev.detail.register(10, () => {
        if (document.querySelector('.lock-screen')) { CapApp.minimizeApp(); return }
        if (isRoot(pathRef.current)) CapApp.exitApp()
        else goBackRef.current()
      })
    }
    document.addEventListener('ionBackButton', onIonBack)
    return () => {
      sub.then((h) => h.remove())
      document.removeEventListener('ionBackButton', onIonBack)
    }
  }, [])

  // Deslizar desde el borde para volver (iOS)
  useEffect(() => {
    if (platform !== 'ios') return undefined
    let page = null
    const gesture = createGesture({
      el: document.body,
      gestureName: 'app-swipe-back',
      gesturePriority: 40,
      threshold: 10,
      direction: 'x',
      canStart: (ev) =>
        ev.startX < 24 &&
        !isRoot(pathRef.current) &&
        !document.querySelector('ion-modal.show-modal, ion-alert, .lock-screen, .scan-result'),
      onStart: () => {
        page = document.querySelector('ion-app > .ion-page')
        if (page) page.style.transition = 'none'
      },
      onMove: (ev) => {
        if (page) page.style.transform = `translateX(${Math.max(0, ev.deltaX)}px)`
      },
      onEnd: (ev) => {
        if (!page) return
        const width = window.innerWidth
        const shouldGo = ev.deltaX > width * 0.35 || (ev.velocityX > 0.3 && ev.deltaX > 40)
        const current = page
        page = null
        current.style.transition = 'transform 0.2s ease-out'
        current.style.transform = shouldGo ? `translateX(${width}px)` : 'translateX(0)'
        setTimeout(() => {
          if (shouldGo) {
            skipNextAnimation = true
            goBackRef.current()
          }
          current.style.transition = ''
          current.style.transform = ''
        }, 200)
      }
    })
    gesture.enable(true)
    return () => gesture.destroy()
  }, [])

  return null
}

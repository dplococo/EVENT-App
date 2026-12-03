import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Keyboard } from '@capacitor/keyboard'
import { SplashScreen } from '@capacitor/splash-screen'

export const isNative = Capacitor.isNativePlatform()
export const platform = Capacitor.getPlatform() // 'ios' | 'android' | 'web'

const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)')

/** Barra de estado del color de la app, siguiendo el modo claro/oscuro. */
const syncStatusBar = async () => {
  if (!isNative) return
  const dark = Boolean(darkQuery?.matches)
  try {
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    if (platform === 'android') {
      await StatusBar.setOverlaysWebView({ overlay: false })
      await StatusBar.setBackgroundColor({ color: dark ? '#080c18' : '#f4f5fc' })
    }
  } catch { /* sin barra de estado configurable */ }
}

/** Marca el body mientras el teclado está abierto: se ocultan la barra inferior y los botones fijos. */
const watchKeyboard = () => {
  if (!isNative) return
  const open = () => document.body.classList.add('keyboard-open')
  const close = () => document.body.classList.remove('keyboard-open')
  Keyboard.addListener('keyboardWillShow', open)
  Keyboard.addListener('keyboardWillHide', close)
}

export const initNative = () => {
  syncStatusBar()
  darkQuery?.addEventListener?.('change', syncStatusBar)
  watchKeyboard()
  // Red de seguridad: si algo falla al arrancar, que no quede la pantalla de inicio.
  setTimeout(hideSplash, 4000)
}

let splashHidden = false
export const hideSplash = () => {
  if (!isNative || splashHidden) return
  splashHidden = true
  SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {})
}

/* ---------- Respuesta táctil ---------- */

const vibrate = (pattern) => { try { navigator.vibrate?.(pattern) } catch { /* sin vibración */ } }

export const haptic = {
  /** Toque leve: selección, cambio de pestaña. */
  light: () => (isNative ? Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}) : vibrate(10)),
  success: () => (isNative ? Haptics.notification({ type: NotificationType.Success }).catch(() => {}) : vibrate(80)),
  warning: () => (isNative ? Haptics.notification({ type: NotificationType.Warning }).catch(() => {}) : vibrate([60, 60, 60])),
  error: () => (isNative ? Haptics.notification({ type: NotificationType.Error }).catch(() => {}) : vibrate([120, 80, 120]))
}

/* ---------- Sonidos del lector (sin archivos: se sintetizan) ---------- */

let audioCtx = null
const ctx = () => {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    audioCtx = new AC()
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
  return audioCtx
}

/** Hay que llamarlo dentro de un toque del usuario para que iOS habilite el audio. */
export const unlockAudio = () => { ctx() }

const tone = (freq, start, duration, type = 'sine', volume = 0.25) => {
  const ac = ctx()
  if (!ac) return
  const t0 = ac.currentTime + start
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(gain).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

export const sound = {
  // Dos notas ascendentes: válido.
  ok: () => { tone(880, 0, 0.12); tone(1320, 0.11, 0.18) },
  // Nota media repetida: atención (ya ingresó, pago pendiente).
  warn: () => { tone(660, 0, 0.14, 'triangle'); tone(660, 0.2, 0.14, 'triangle') },
  // Grave y áspero: rechazado.
  bad: () => { tone(220, 0, 0.35, 'square', 0.18) }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonSpinner } from '@ionic/react'
import {
  alertCircleOutline, checkmarkCircleOutline, closeCircleOutline, flashlightOutline,
  qrCodeOutline, searchOutline, timeOutline, volumeHighOutline, volumeMuteOutline,
} from 'ionicons/icons'
import jsQR from 'jsqr'
import { apiError, eventService, ticketService } from '../services/api'
import { usePolling } from '../hooks/usePolling'
import PageHeader from '../components/PageHeader'
import { formatTime } from '../utils/format'
import { haptic, sound, unlockAudio } from '../native'

// Lo que muestra la pantalla según la respuesta del check-in.
const RESULTS = {
  ok: { tone: 'ok', icon: checkmarkCircleOutline, title: 'Adelante' },
  used: { tone: 'warn', icon: timeOutline, title: 'Ya ingresó' },
  cancelled: { tone: 'bad', icon: closeCircleOutline, title: 'Entrada anulada' },
  wrong_event: { tone: 'bad', icon: alertCircleOutline, title: 'Es de otro evento' },
  unpaid: { tone: 'warn', icon: alertCircleOutline, title: 'Pago pendiente' },
  not_found: { tone: 'bad', icon: closeCircleOutline, title: 'Entrada no válida' },
}

const time = formatTime

// Respuesta física y sonora: en una puerta con música no se mira la pantalla en cada lectura.
const FEEDBACK = {
  ok: () => { haptic.success(); return sound.ok },
  warn: () => { haptic.warning(); return sound.warn },
  bad: () => { haptic.error(); return sound.bad }
}

const SOUND_KEY = 'scanSound'

/**
 * Lee QR con la cámara. Usa el lector nativo del navegador cuando existe
 * (Android) y si no decodifica cuadros con jsQR (iOS). La cámara se apaga
 * cuando no se usa (pestaña Buscar o app en segundo plano) para no gastar batería.
 */
function useQrScanner(videoRef, onCode, enabled, paused) {
  const [cameraError, setCameraError] = useState('')
  const [torch, setTorch] = useState({ available: false, on: false })
  const [visible, setVisible] = useState(document.visibilityState !== 'hidden')
  const trackRef = useRef(null)
  const pausedRef = useRef(paused)
  const onCodeRef = useRef(onCode)
  pausedRef.current = paused
  onCodeRef.current = onCode

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const active = enabled && visible

  useEffect(() => {
    if (!active) return undefined
    let stream
    let stopped = false
    let timer
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null

    const tick = async () => {
      if (stopped) return
      const video = videoRef.current
      if (!pausedRef.current && video && video.readyState >= 2) {
        try {
          let value = null
          if (detector) {
            const codes = await detector.detect(video)
            value = codes[0]?.rawValue || null
          } else {
            const w = video.videoWidth
            const h = video.videoHeight
            // Se reduce el cuadro: alcanza para un QR y es mucho más rápido.
            const scale = Math.min(1, 640 / Math.max(w, h))
            canvas.width = Math.round(w * scale)
            canvas.height = Math.round(h * scale)
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
            value = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data || null
          }
          if (value) onCodeRef.current(value)
        } catch { /* cuadro ilegible: se sigue con el próximo */ }
      }
      timer = setTimeout(tick, 180)
    }

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este dispositivo no da acceso a la cámara desde la app. Usá la búsqueda por nombre o CI.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return }
        setCameraError('')
        const track = stream.getVideoTracks()[0]
        trackRef.current = track
        // La linterna solo existe en algunos teléfonos (Android); si no, no se ofrece.
        const caps = track?.getCapabilities?.() || {}
        setTorch({ available: Boolean(caps.torch), on: false })
        const video = videoRef.current
        video.srcObject = stream
        await video.play().catch(() => {})
        tick()
      } catch (err) {
        setCameraError(err?.name === 'NotAllowedError'
          ? 'No hay permiso para usar la cámara. Habilitalo en los ajustes del teléfono.'
          : 'No se pudo abrir la cámara. Usá la búsqueda por nombre o CI.')
      }
    }

    start()
    return () => {
      stopped = true
      clearTimeout(timer)
      trackRef.current = null
      stream?.getTracks().forEach((t) => t.stop())
      setTorch({ available: false, on: false })
    }
  }, [active, videoRef])

  const toggleTorch = useCallback(async () => {
    const track = trackRef.current
    if (!track) return
    const next = !torch.on
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] })
      setTorch((t) => ({ ...t, on: next }))
      haptic.light()
    } catch {
      setTorch({ available: false, on: false })
    }
  }, [torch.on])

  return { cameraError, torch, toggleTorch }
}

export default function ScanPage() {
  const { id } = useParams()
  const videoRef = useRef(null)
  const lastRef = useRef({ code: '', at: 0 })
  const [event, setEvent] = useState(null)
  const [summary, setSummary] = useState(null)
  const [result, setResult] = useState(null)
  const [checking, setChecking] = useState(false)
  const [tab, setTab] = useState('scan')
  const [search, setSearch] = useState('')
  const [found, setFound] = useState(null)
  const [searchError, setSearchError] = useState('')
  const [busyCode, setBusyCode] = useState('')
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem(SOUND_KEY) !== '0')
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn

  useEffect(() => {
    eventService.getById(id).then((res) => setEvent(res.data)).catch(() => {})
  }, [id])

  // Personas: entradas generales más los lugares de las reservas de mesa.
  const loadSummary = () => ticketService.getSummary(id).then((res) => {
    const { totals, reservations } = res.data
    setSummary({ used: totals.used + reservations.checkedInSeats, sold: totals.sold + reservations.seats })
  }).catch(() => {})
  usePolling(loadSummary, 10000, [id])

  const checkIn = useCallback(async (code) => {
    setChecking(true)
    try {
      const res = await ticketService.checkIn(id, code)
      setResult(res.data)
      const tone = (RESULTS[res.data.result] || { tone: 'bad' }).tone
      const play = FEEDBACK[tone]()
      if (soundRef.current) play()
      if (res.data.result === 'ok') loadSummary()
      return res.data
    } catch (err) {
      setResult({ result: 'error', message: apiError(err, 'No se pudo validar la entrada') })
      const play = FEEDBACK.bad()
      if (soundRef.current) play()
      return null
    } finally {
      setChecking(false)
    }
  }, [id])

  // El mismo QR queda frente a la cámara varios cuadros: se lee una vez.
  const onCode = useCallback((code) => {
    const now = Date.now()
    if (code === lastRef.current.code && now - lastRef.current.at < 4000) return
    lastRef.current = { code, at: now }
    checkIn(code)
  }, [checkIn])

  const { cameraError, torch, toggleTorch } = useQrScanner(videoRef, onCode, tab === 'scan', checking || !!result)

  // Botón atrás de Android con un resultado en pantalla: lo cierra y sigue escaneando.
  useEffect(() => {
    if (!result) return undefined
    const onBack = (ev) => ev.detail.register(50, () => setResult(null))
    document.addEventListener('ionBackButton', onBack)
    return () => document.removeEventListener('ionBackButton', onBack)
  }, [result])

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    localStorage.setItem(SOUND_KEY, next ? '1' : '0')
    if (next) { unlockAudio(); sound.ok() }
  }

  // Tras un ingreso válido se vuelve sola a escanear; un rechazo espera el toque.
  useEffect(() => {
    if (result?.result !== 'ok') return
    const t = setTimeout(() => setResult(null), 2200)
    return () => clearTimeout(t)
  }, [result])

  useEffect(() => {
    if (tab !== 'search') return
    const q = search.trim()
    if (q.length < 2) { setFound(null); return }
    const t = setTimeout(() => {
      ticketService.doorSearch(id, q)
        .then((res) => { setFound(res.data); setSearchError('') })
        .catch((err) => setSearchError(apiError(err, 'No se pudo buscar')))
    }, 300)
    return () => clearTimeout(t)
  }, [id, search, tab])

  const admitFromList = async (order, ticket) => {
    setBusyCode(ticket.code)
    const data = await checkIn(ticket.code)
    setBusyCode('')
    if (data?.result === 'ok') {
      setFound((f) => f && {
        ...f,
        orders: f.orders.map((o) => o.id !== order.id ? o : {
          ...o,
          usedCount: o.usedCount + 1,
          tickets: o.tickets.map((t) => t.code === ticket.code ? { ...t, status: 'Used', checkedInAt: new Date().toISOString() } : t),
        }),
      })
    }
  }

  const admitReservation = async (reservation) => {
    setBusyCode(reservation.code)
    const data = await checkIn(reservation.code)
    setBusyCode('')
    if (data?.result === 'ok') {
      setFound((f) => f && {
        ...f,
        reservations: f.reservations.map((r) => r.id === reservation.id ? { ...r, checkedInAt: new Date().toISOString() } : r),
      })
    }
  }

  const orders = found?.orders
  const reservations = found?.reservations || []

  const meta = result && (RESULTS[result.result] || { tone: 'bad', icon: alertCircleOutline, title: 'Error' })
  const info = result?.ticket

  return (
    <IonPage>
      <PageHeader
        title="Control de acceso"
        back
        fallback={`/events/${id}`}
        end={(
          <button type="button" className="icon-button icon-button--ghost" onClick={toggleSound}
            aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'} aria-pressed={soundOn}>
            <IonIcon icon={soundOn ? volumeHighOutline : volumeMuteOutline} />
          </button>
        )}
      />
      <IonContent className="ion-padding app-shell">
        <div className="scan-page" onPointerDown={unlockAudio}>
          <div className="scan-counter">
            <div>
              <span>{event?.name || 'Evento'}</span>
              <strong>{summary ? `${summary.used} / ${summary.sold}` : '—'}</strong>
              <span>ingresaron</span>
            </div>
            <IonIcon icon={qrCodeOutline} />
          </div>

          <div className="segmented" role="tablist" aria-label="Modo">
            <button type="button" role="tab" aria-selected={tab === 'scan'} className={tab === 'scan' ? 'is-active' : ''} onClick={() => setTab('scan')}>Escanear QR</button>
            <button type="button" role="tab" aria-selected={tab === 'search'} className={tab === 'search' ? 'is-active' : ''} onClick={() => setTab('search')}>Buscar</button>
          </div>

          {tab === 'scan' && cameraError && (
            <div className="notice notice--warning"><div><strong>Cámara no disponible</strong><p>{cameraError}</p></div></div>
          )}
          <div className="scan-camera" hidden={tab !== 'scan' || !!cameraError}>
            <video ref={videoRef} playsInline muted autoPlay />
            <div className="scan-camera__frame" aria-hidden="true" />
            <p className="scan-camera__hint">{checking ? 'Validando…' : 'Apuntá al QR de la entrada'}</p>
            {torch.available && (
              <button type="button" className={`scan-camera__torch ${torch.on ? 'is-on' : ''}`} onClick={toggleTorch}
                aria-label={torch.on ? 'Apagar linterna' : 'Encender linterna'} aria-pressed={torch.on}>
                <IonIcon icon={flashlightOutline} />
              </button>
            )}
          </div>

          {tab === 'search' && (
            <div className="scan-search">
              <label className="search-bar__field">
                <IonIcon icon={searchOutline} aria-hidden="true" />
                <input type="search" className="search-bar__input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre, CI, teléfono, mesa o código" aria-label="Buscar comprador" enterKeyHint="search" autoFocus />
              </label>
              {searchError && <div className="error-banner">{searchError}</div>}
              {found && orders.length === 0 && reservations.length === 0 && (
                <div className="empty-state"><strong>Sin resultados</strong><p>Probá con otro dato del comprador.</p></div>
              )}
              {reservations.map((r) => {
                const confirmed = r.status === 'Confirmed' || r.status === 'Paid'
                return (
                  <div key={`r${r.id}`} className={`scan-order ${r.status === 'Cancelled' ? 'is-cancelled' : ''}`}>
                    <div className="scan-order__head">
                      <div>
                        <strong>{r.customerName}</strong>
                        <span>Mesa {r.tableLabel}{r.zoneName ? ` · ${r.zoneName}` : ''} · {r.seatCount} persona{r.seatCount === 1 ? '' : 's'}</span>
                      </div>
                      <span className="scan-order__count">{r.status === 'Cancelled' ? 'Cancelada' : r.checkedInAt ? 'Ingresó' : confirmed ? 'Mesa' : 'Sin pago'}</span>
                    </div>
                    {r.status !== 'Cancelled' && (
                      <div className="scan-order__tickets">
                        <button
                          type="button"
                          className={`scan-ticket ${r.checkedInAt ? 'is-used' : ''}`}
                          disabled={!!r.checkedInAt || !confirmed || !!busyCode}
                          onClick={() => admitReservation(r)}
                        >
                          {busyCode === r.code ? <IonSpinner name="crescent" /> : r.checkedInAt ? `✓ ${time(r.checkedInAt)}` : confirmed ? `Marcar ingreso (${r.seatCount})` : 'Pago pendiente'}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
              {orders?.map((o) => (
                <div key={o.id} className={`scan-order ${o.status === 'Cancelled' ? 'is-cancelled' : ''}`}>
                  <div className="scan-order__head">
                    <div>
                      <strong>{o.customerName}</strong>
                      <span>{o.customerDocument ? `CI ${o.customerDocument} · ` : ''}{o.zoneName}</span>
                    </div>
                    <span className="scan-order__count">{o.status === 'Cancelled' ? 'Anulada' : `${o.usedCount}/${o.quantity}`}</span>
                  </div>
                  {o.status !== 'Cancelled' && (
                    <div className="scan-order__tickets">
                      {o.tickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`scan-ticket ${t.status === 'Used' ? 'is-used' : ''}`}
                          disabled={t.status !== 'Valid' || !!busyCode}
                          onClick={() => admitFromList(o, t)}
                        >
                          {busyCode === t.code ? <IonSpinner name="crescent" /> : t.status === 'Used' ? `#${t.number} ✓ ${time(t.checkedInAt)}` : `#${t.number} Marcar ingreso`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {result && (
          <button type="button" className={`scan-result scan-result--${meta.tone}`} onClick={() => setResult(null)}>
            <IonIcon icon={meta.icon} />
            <strong>{meta.title}</strong>
            {result.result === 'error' && <p>{result.message}</p>}
            {result.result === 'wrong_event' && <p>Esta entrada es para «{result.eventName}».</p>}
            {info && (
              <div className="scan-result__info">
                {info.zoneName && <span className="scan-result__zone"><i style={{ backgroundColor: info.zoneColor }} />{info.zoneName}</span>}
                <p>{info.customerName}{info.customerDocument ? ` · CI ${info.customerDocument}` : ''}</p>
                {result.result === 'unpaid' && <p>La reserva todavía no tiene el pago confirmado.</p>}
                <p>{info.kind === 'reservation'
                  ? `Mesa ${info.tableLabel} · ${info.seatCount} persona${info.seatCount === 1 ? '' : 's'}`
                  : `Entrada ${info.number} de ${info.quantity}`}</p>
                {result.result === 'used' && <p>Ingresó a las {time(info.checkedInAt)}{info.checkedInByName ? ` (${info.checkedInByName})` : ''}</p>}
              </div>
            )}
            <span className="scan-result__next">{result.result === 'ok' ? '' : 'Tocá para seguir'}</span>
          </button>
        )}
      </IonContent>
    </IonPage>
  )
}

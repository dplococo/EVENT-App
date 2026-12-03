import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonRefresher, IonRefresherContent } from '@ionic/react'
import {
  addOutline, calendarOutline, chevronForwardOutline, gridOutline, listOutline,
  locationOutline, qrCodeOutline, removeOutline, syncOutline
} from 'ionicons/icons'
import { apiError, eventService, tableService, tabService, ticketService } from '../services/api'
import PageHeader from '../components/PageHeader'
import ErrorState from '../components/ErrorState'
import { resolveAssetUrl } from '../utils/assetUrl'
import { usePolling } from '../hooks/usePolling'
import { eventWindowLabel, money } from '../utils/money'
import { formatDayShort, formatTime, plural, timeAgo } from '../utils/format'
import { haptic } from '../native'

const VIRTUAL_WIDTH = 900
const VIRTUAL_HEIGHT = 700
const ZOOMS = [1, 1.6, 2.4]

const RESERVATION_STATES = {
  free: { label: 'Disponible' },
  partial: { label: 'Parcial' },
  full: { label: 'Completa' }
}

const freeSeats = (table) => Math.max(0, Number(table.availableSeats ?? (Number(table.capacity || 0) - Number(table.reservedSeats || 0))))

const reservationState = (table) =>
  table.computedStatus === 'full' ? 'full' : table.computedStatus === 'partial' ? 'partial' : 'free'

const useNow = (ms = 10000) => {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export default function EventDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [event, setEvent] = useState(null)
  const [stats, setStats] = useState(null)
  const [tables, setTables] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [syncError, setSyncError] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [mapAspectRatio, setMapAspectRatio] = useState(null)
  const [zoomIndex, setZoomIndex] = useState(0)
  const [openTabs, setOpenTabs] = useState([])
  const [live, setLive] = useState(null)
  const [tickets, setTickets] = useState(null)
  const now = useNow()
  // Modo y vista van en la URL para que al volver de una mesa sigan igual.
  const [searchParams, setSearchParams] = useSearchParams()
  const mode = searchParams.get('modo') === 'consumos' ? 'consumos' : 'reservas'
  const view = searchParams.get('ver') === 'lista' ? 'list' : 'map'
  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
    haptic.light()
  }

  const loadAll = useCallback(async () => {
    try {
      const [eventRes, statsRes, tablesRes] = await Promise.all([
        eventService.getById(id), eventService.getStats(id), tableService.getByEventId(id)
      ])
      setEvent(eventRes.data)
      setStats(statsRes.data)
      setTables(tablesRes.data || [])
      setUpdatedAt(Date.now())
      setLoadError('')
    } catch (err) {
      setLoadError(apiError(err, 'No se pudo cargar el evento'))
    } finally {
      setLoading(false)
    }
    // Con entradas generales o reservas de mesa, se ofrece el control de acceso.
    ticketService.getSummary(id)
      .then((res) => {
        const { sectors, totals, reservations } = res.data
        setTickets(sectors.length > 0 || reservations.count > 0
          ? { used: totals.used + reservations.checkedInSeats, sold: totals.sold + reservations.seats }
          : null)
      })
      .catch(() => setTickets(null))
  }, [id])

  useEffect(() => { loadAll() }, [loadAll])

  // Refresca la disponibilidad de mesas mientras el usuario navega el mapa,
  // para reflejar reservas hechas desde el desktop u otros dispositivos.
  usePolling(() => {
    if (!event) return
    Promise.all([eventService.getStats(id), tableService.getByEventId(id)])
      .then(([statsRes, tablesRes]) => {
        setStats(statsRes.data)
        setTables(tablesRes.data || [])
        setUpdatedAt(Date.now())
        setSyncError(false)
      })
      .catch(() => setSyncError(true))
  }, 15000, [id, Boolean(event)])

  // En modo Consumos se siguen las cuentas abiertas que cargan los demás mozos.
  usePolling(() => {
    if (mode !== 'consumos') return
    Promise.all([tabService.getByEvent(id, 'Open'), tabService.getLive(id)])
      .then(([tabsRes, liveRes]) => {
        setOpenTabs(tabsRes.data || [])
        setLive(liveRes.data)
        setUpdatedAt(Date.now())
        setSyncError(false)
      })
      .catch(() => setSyncError(true))
  }, 10000, [id, mode])

  // Cuentas abiertas y lo consumido hasta ahora, por mesa.
  const tabsByTable = useMemo(() => {
    const map = new Map()
    for (const tab of openTabs) {
      const entry = map.get(tab.tableId) || { count: 0, amount: 0 }
      entry.count += 1
      entry.amount += tab.runningSubtotal
      map.set(tab.tableId, entry)
    }
    return map
  }, [openTabs])
  const openAmount = openTabs.reduce((sum, tab) => sum + tab.runningSubtotal, 0)

  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => String(a.label).localeCompare(String(b.label), 'es', { numeric: true })),
    [tables]
  )

  const handleTableTap = (table) => {
    haptic.light()
    navigate(mode === 'consumos' ? `/events/${id}/tables/${table.id}/consumos` : `/events/${id}/reserve/${table.id}`)
  }

  const tableInfo = (table) => {
    if (mode === 'consumos') {
      const tab = tabsByTable.get(table.id)
      return {
        state: tab ? 'tab' : 'idle',
        short: tab ? money(tab.amount) : 'Sin cuenta',
        spoken: tab ? `cuenta abierta, ${money(tab.amount)}` : 'sin cuenta abierta'
      }
    }
    const state = reservationState(table)
    const free = freeSeats(table)
    return {
      state,
      short: state === 'full' ? 'Completa' : `${free} libre${free === 1 ? '' : 's'}`,
      spoken: `${RESERVATION_STATES[state].label.toLowerCase()}, ${free} de ${table.capacity} lugares libres`
    }
  }

  const projectTablePosition = (table) => {
    // posX/posY son la esquina superior izquierda (como en el diseñador): se ubica el centro.
    const rawX = Number(table.posX || 0) + Number(table.width || 0) / 2
    const rawY = Number(table.posY || 0) + Number(table.height || 0) / 2
    return {
      left: `${Math.max(3, Math.min(97, (rawX / VIRTUAL_WIDTH) * 100))}%`,
      top: `${Math.max(3, Math.min(97, (rawY / VIRTUAL_HEIGHT) * 100))}%`
    }
  }

  const zoom = ZOOMS[zoomIndex]
  const frameStyle = mapAspectRatio ? { aspectRatio: mapAspectRatio } : undefined

  if (!loading && !event) {
    return (
      <IonPage>
        <PageHeader title="Evento" back fallback="/events" />
        <IonContent className="ion-padding app-shell">
          <ErrorState message={loadError || 'El evento no existe o no tenés acceso.'} onRetry={loadAll} />
        </IonContent>
      </IonPage>
    )
  }

  return (
    <IonPage>
      <PageHeader title={event?.name || 'Evento'} back fallback="/events" />
      <IonContent className="ion-padding app-shell">
        <IonRefresher slot="fixed" onIonRefresh={(e) => loadAll().then(() => e.detail.complete())}>
          <IonRefresherContent pullingText="Deslizá para actualizar" refreshingText="Actualizando…" />
        </IonRefresher>

        {loading ? (
          <div className="stack" aria-busy="true">
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--stat" />
            <div className="skeleton skeleton--map" />
          </div>
        ) : (
          <div className="stack">
            <div className="detail-meta">
              <span><IonIcon icon={calendarOutline} aria-hidden="true" /> {formatDayShort(event.date)} · {formatTime(event.date)}</span>
              {event.location ? <span><IonIcon icon={locationOutline} aria-hidden="true" /> {event.location}</span> : null}
            </div>

            {tickets && (
              <button type="button" className="list-row list-row--accent" onClick={() => navigate(`/events/${id}/puerta`)}>
                <IonIcon icon={qrCodeOutline} className="list-row__icon" aria-hidden="true" />
                <div className="list-row__body">
                  <strong>Control de acceso</strong>
                  <span>Escanear QR · {tickets.used} de {tickets.sold} personas ingresaron</span>
                </div>
                <IonIcon icon={chevronForwardOutline} className="list-row__chevron" aria-hidden="true" />
              </button>
            )}

            <div className="segmented" role="tablist" aria-label="Modo">
              <button type="button" role="tab" aria-selected={mode === 'reservas'} className={mode === 'reservas' ? 'is-active' : ''} onClick={() => setParam('modo', '')}>Reservas</button>
              <button type="button" role="tab" aria-selected={mode === 'consumos'} className={mode === 'consumos' ? 'is-active' : ''} onClick={() => setParam('modo', 'consumos')}>Consumos</button>
            </div>

            {mode === 'consumos' && live && !live.isLive && (
              <div className="notice notice--warning">
                <div>
                  <strong>{live.reason}</strong>
                  <p>Los consumos se cargan solo durante el evento ({eventWindowLabel(live)}). Las cuentas abiertas se pueden cobrar igual.</p>
                </div>
              </div>
            )}

            {/* Franja compacta: el mapa queda a la vista sin desplazar */}
            {mode === 'consumos' ? (
              <div className="stat-strip">
                <div><strong className="tone-primary">{openTabs.length}</strong><span>Cuentas abiertas</span></div>
                <div><strong>{money(openAmount)}</strong><span>Por cobrar</span></div>
              </div>
            ) : stats ? (
              <div className="stat-strip">
                <div><strong>{stats.totalTables}</strong><span>Mesas</span></div>
                <div><strong className="tone-success">{stats.availableSeats}</strong><span>Lugares libres</span></div>
                <div><strong className="tone-warning">{stats.pendingReservations}</strong><span>Pendientes</span></div>
                <div><strong className="tone-primary">{stats.confirmedReservations}</strong><span>Confirmadas</span></div>
              </div>
            ) : null}

            <div className="section-bar">
              <div>
                <h2>Mesas</h2>
                <p className={`sync-status ${syncError ? 'is-stale' : ''}`}>
                  <IonIcon icon={syncOutline} aria-hidden="true" />
                  {syncError ? `Sin conexión · datos de ${timeAgo(updatedAt, now)}` : `Actualizado ${timeAgo(updatedAt, now)}`}
                </p>
              </div>
              <div className="segmented segmented--icons" role="tablist" aria-label="Vista">
                <button type="button" role="tab" aria-selected={view === 'map'} aria-label="Ver mapa" className={view === 'map' ? 'is-active' : ''} onClick={() => setParam('ver', '')}>
                  <IonIcon icon={gridOutline} />
                </button>
                <button type="button" role="tab" aria-selected={view === 'list'} aria-label="Ver lista" className={view === 'list' ? 'is-active' : ''} onClick={() => setParam('ver', 'lista')}>
                  <IonIcon icon={listOutline} />
                </button>
              </div>
            </div>

            {tables.length === 0 ? (
              <div className="empty-state">
                <strong>No hay mesas cargadas</strong>
                <p>Se diseñan desde el panel web, en el plano del evento.</p>
              </div>
            ) : view === 'map' ? (
              <div className="map-card">
                <div className="map-scroll">
                  <div className="map-stage" style={{ width: `${zoom * 100}%` }}>
                    <div className="map-stage__frame" style={frameStyle}>
                      {event?.backgroundCanvasUrl ? (
                        <img
                          className="map-bg"
                          src={resolveAssetUrl(event.backgroundCanvasUrl)}
                          alt={`Plano de ${event.name}`}
                          onLoad={(e) => {
                            const { naturalWidth, naturalHeight } = e.currentTarget
                            if (naturalWidth && naturalHeight) setMapAspectRatio(`${naturalWidth} / ${naturalHeight}`)
                          }}
                        />
                      ) : (
                        <div className="map-fallback">Plano sin imagen de fondo</div>
                      )}
                    </div>

                    <div className="map-overlay" style={frameStyle}>
                      {tables.map((table) => {
                        const info = tableInfo(table)
                        return (
                          <button
                            key={table.id}
                            type="button"
                            className={`map-dot state-${info.state}`}
                            style={projectTablePosition(table)}
                            onClick={() => handleTableTap(table)}
                            aria-label={`Mesa ${table.label}, ${info.spoken}`}
                          >
                            <span className="map-dot__mark" aria-hidden="true" />
                            <span className="map-dot__label" aria-hidden="true">{table.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div className="map-zoom" role="group" aria-label="Zoom del plano">
                  <button type="button" onClick={() => setZoomIndex((z) => Math.max(0, z - 1))} disabled={zoomIndex === 0} aria-label="Alejar">
                    <IonIcon icon={removeOutline} />
                  </button>
                  <button type="button" onClick={() => setZoomIndex((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIndex === ZOOMS.length - 1} aria-label="Acercar">
                    <IonIcon icon={addOutline} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="table-grid">
                {sortedTables.map((table) => {
                  const info = tableInfo(table)
                  return (
                    <button
                      key={table.id}
                      type="button"
                      className={`table-tile state-${info.state}`}
                      onClick={() => handleTableTap(table)}
                      aria-label={`Mesa ${table.label}, ${info.spoken}`}
                    >
                      <span className="table-tile__mark" aria-hidden="true" />
                      <strong>{table.label}</strong>
                      <span>{info.short}</span>
                    </button>
                  )
                })}
              </div>
            )}

            <div className="legend" aria-hidden="true">
              {mode === 'consumos' ? (
                <>
                  <span><i className="legend-mark state-tab" />Con cuenta abierta</span>
                  <span><i className="legend-mark state-idle" />Sin cuenta</span>
                </>
              ) : (
                <>
                  <span><i className="legend-mark state-free" />Disponible</span>
                  <span><i className="legend-mark state-partial" />Parcial</span>
                  <span><i className="legend-mark state-full" />Completa</span>
                </>
              )}
            </div>
            {mode === 'reservas' && (
              <p className="hint">Tocá una mesa para reservar. {plural(tables.length, 'mesa')} en el plano.</p>
            )}
            {mode === 'consumos' && (
              <p className="hint">Tocá una mesa para abrir o seguir su cuenta.</p>
            )}
          </div>
        )}
      </IonContent>
    </IonPage>
  )
}

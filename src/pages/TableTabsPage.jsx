import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonSpinner } from '@ionic/react'
import { chevronForwardOutline, peopleOutline, receiptOutline } from 'ionicons/icons'
import { apiError, tabService, tableService } from '../services/api'
import PageHeader from '../components/PageHeader'
import ErrorState from '../components/ErrorState'
import SectionHeader from '../components/SectionHeader'
import { eventWindowLabel, money } from '../utils/money'
import { plural } from '../utils/format'
import { haptic } from '../native'

const TabRow = ({ icon, title, subtitle, tab, onOpen, onGo, busy, canOpen = true }) => (
  <button type="button" className="list-row" onClick={tab ? () => onGo(tab) : onOpen} disabled={busy || (!tab && !canOpen)}>
    <IonIcon icon={icon} className="list-row__icon" aria-hidden="true" />
    <div className="list-row__body">
      <strong>{title}</strong>
      <span>{subtitle}</span>
    </div>
    {busy ? (
      <IonSpinner name="crescent" />
    ) : tab ? (
      <div className="list-row__amount">
        <strong>{money(tab.runningSubtotal)}</strong>
        <span>{plural(tab.itemCount, 'ítem')}</span>
      </div>
    ) : canOpen ? (
      <span className="list-row__cta">Abrir cuenta</span>
    ) : (
      <span className="list-row__cta list-row__cta--off">Sin cuenta</span>
    )}
    <IonIcon icon={chevronForwardOutline} className="list-row__chevron" aria-hidden="true" />
  </button>
)

/**
 * Cuentas de una mesa: la de la mesa entera y una por reserva, para cuando
 * cada grupo paga lo suyo. Se usa la que corresponda; pueden convivir.
 */
export default function TableTabsPage() {
  const { id, tableId } = useParams()
  const navigate = useNavigate()
  const [table, setTable] = useState(null)
  const [tabs, setTabs] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [opening, setOpening] = useState(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState(null)

  const load = useCallback(() =>
    Promise.all([tableService.getWithReservations(tableId), tabService.getByEvent(id, 'Open'), tabService.getLive(id)])
      .then(([tableRes, tabsRes, liveRes]) => {
        setTable(tableRes.data)
        setLive(liveRes.data)
        setTabs((tabsRes.data || []).filter((t) => String(t.tableId) === String(tableId)))
        setLoadError('')
      })
      .catch((err) => setLoadError(apiError(err, 'No se pudo cargar la mesa')))
      .finally(() => setLoading(false)), [id, tableId])

  useEffect(() => { load() }, [load])

  const reservations = (table?.reservations || []).filter((r) => r.status !== 'Cancelled')
  const tableTab = tabs.find((t) => !t.reservationId)
  const tabForReservation = (reservationId) => tabs.find((t) => t.reservationId === reservationId)

  const goToTab = (tab) => navigate(`/events/${id}/tabs/${tab.id}`)

  // Abre la cuenta (o recupera la que ya abrió otro mozo) y entra.
  const openTab = async (reservationId = null) => {
    setError('')
    setOpening(reservationId ?? 'table')
    try {
      const res = await tabService.open(id, Number(tableId), reservationId)
      haptic.success()
      goToTab(res.data)
    } catch (err) {
      haptic.error()
      setError(apiError(err, 'No se pudo abrir la cuenta'))
    } finally {
      setOpening(null)
    }
  }

  return (
    <IonPage>
      <PageHeader title={`Mesa ${table?.label || ''}`} back fallback={`/events/${id}?modo=consumos`} />
      <IonContent className="ion-padding app-shell">
        {loading ? (
          <div className="stack" aria-busy="true">
            <div className="skeleton skeleton--card" />
            <div className="skeleton skeleton--card" />
          </div>
        ) : loadError && !table ? (
          <ErrorState message={loadError} onRetry={load} />
        ) : (
          <div className="stack">
            {error ? <div className="error-banner" role="alert">{error}</div> : null}
            {live && !live.isLive && (
              <div className="notice notice--warning">
                <div>
                  <strong>{live.reason}</strong>
                  <p>No se abren cuentas nuevas fuera del horario del evento ({eventWindowLabel(live)}).</p>
                </div>
              </div>
            )}

            <SectionHeader title="Cuenta de la mesa" subtitle="Todo lo que se consume en la mesa va a una sola cuenta." />
            <TabRow
              icon={receiptOutline}
              title={`Mesa ${table?.label}`}
              subtitle={tableTab ? `Abierta por ${tableTab.openedBy || '—'}` : 'Sin cuenta abierta'}
              tab={tableTab}
              onOpen={() => openTab(null)}
              onGo={goToTab}
              canOpen={live?.isLive}
              busy={opening === 'table'}
            />

            <SectionHeader title="Por reserva" subtitle="Cuando cada grupo de la mesa paga lo suyo." />
            {reservations.length === 0 ? (
              <div className="empty-state">
                <strong>Sin reservas</strong>
                <p>Esta mesa no tiene reservas: usá la cuenta de la mesa.</p>
              </div>
            ) : (
              <div className="stack stack--tight">
                {reservations.map((r) => (
                  <TabRow
                    key={r.id}
                    icon={peopleOutline}
                    title={r.customerName}
                    subtitle={plural(r.seatCount, 'lugar', 'lugares')}
                    tab={tabForReservation(r.id)}
                    onOpen={() => openTab(r.id)}
                    onGo={goToTab}
                    canOpen={live?.isLive}
                    busy={opening === r.id}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </IonContent>
    </IonPage>
  )
}

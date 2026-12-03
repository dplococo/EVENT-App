import { useCallback, useEffect, useState } from 'react'
import { IonContent, IonIcon, IonPage, IonRefresher, IonRefresherContent } from '@ionic/react'
import { chevronForwardOutline, gridOutline, locationOutline, qrCodeOutline, receiptOutline, timeOutline } from 'ionicons/icons'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { apiError, eventService } from '../services/api'
import LicenseNotice from '../components/LicenseNotice'
import UserAvatar from '../components/UserAvatar'
import ErrorState from '../components/ErrorState'
import { formatDayShort, formatMonthShort, formatTime, isSameDay, plural } from '../utils/format'

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

// Un evento "es de hoy" si es hoy o empezó anoche (fiestas que pasan la medianoche).
const isTonight = (event, now = new Date()) => {
  const d = new Date(event.date)
  if (isSameDay(d, now)) return true
  const hoursSince = (now - d) / 36e5
  return hoursSince > 0 && hoursSince < 12
}

const EventRow = ({ event, muted, onOpen }) => (
  <button type="button" className={`event-row ${muted ? 'event-row--muted' : ''}`} onClick={onOpen}>
    <span className="date-tile" aria-hidden="true">
      <span className="date-tile__month">{formatMonthShort(event.date)}</span>
      <span className="date-tile__day">{new Date(event.date).getDate()}</span>
    </span>
    <span className="event-row__body">
      <span className="event-row__title">{event.name}</span>
      <span className="event-row__meta">
        <IonIcon icon={timeOutline} aria-hidden="true" />
        {formatDayShort(event.date)} · {formatTime(event.date)}
        {event.location && <><span aria-hidden="true">·</span><IonIcon icon={locationOutline} aria-hidden="true" />{event.location}</>}
      </span>
    </span>
    <IonIcon icon={chevronForwardOutline} aria-hidden="true" />
  </button>
)

/** Accesos directos al trabajo del día: puerta, consumos y mapa. */
const TodayCard = ({ event, navigate }) => (
  <article className="today-card">
    <div className="today-card__head">
      <span className="today-card__live">Hoy · {formatTime(event.date)}</span>
      <h3>{event.name}</h3>
      {event.location ? <p><IonIcon icon={locationOutline} aria-hidden="true" /> {event.location}</p> : null}
    </div>
    <div className="today-card__actions">
      <button type="button" onClick={() => navigate(`/events/${event.id}/puerta`)}>
        <IonIcon icon={qrCodeOutline} aria-hidden="true" /> Puerta
      </button>
      <button type="button" onClick={() => navigate(`/events/${event.id}?modo=consumos`)}>
        <IonIcon icon={receiptOutline} aria-hidden="true" /> Consumos
      </button>
      <button type="button" onClick={() => navigate(`/events/${event.id}`)}>
        <IonIcon icon={gridOutline} aria-hidden="true" /> Mapa
      </button>
    </div>
  </article>
)

export default function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(() =>
    eventService.getAll()
      .then((res) => { setEvents(res.data || []); setError('') })
      // Un 402 (licencia bloqueada) ya lo resuelve la pantalla de bloqueo.
      .catch((err) => setError(apiError(err, 'No se pudieron cargar los eventos')))
      .finally(() => setLoading(false)), [])

  useEffect(() => { load() }, [load])

  const now = new Date()
  const activeEvents = events.filter((e) => e.status === 'Active')
  const todayEvents = activeEvents.filter((e) => isTonight(e, now))
  const upcomingEvents = activeEvents
    .filter((e) => new Date(e.date) > now && !todayEvents.includes(e))
    .sort((a, b) => new Date(a.date) - new Date(b.date))
  const pastEvents = events.filter((e) => e.status === 'Completed')

  const firstName = (user?.fullName || user?.username || 'Usuario').split(' ')[0]
  const isStaff = user?.role === 'EventStaff'

  return (
    <IonPage>
      <IonContent className="ion-padding app-shell app-shell--tab">
        <IonRefresher slot="fixed" onIonRefresh={(e) => load().then(() => e.detail.complete())}>
          <IonRefresherContent pullingText="Deslizá para actualizar" refreshingText="Actualizando…" />
        </IonRefresher>

        <header className="home-greeting">
          <p className="eyebrow">{greeting()}</p>
          <h1 className="user-name-row"><UserAvatar imageUrl={user?.imageUrl} />Hola, {firstName}</h1>
        </header>

        <LicenseNotice />

        {loading ? (
          <>
            <div className="skeleton skeleton--hero" />
            <div className="stat-row" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton skeleton--stat" />)}
            </div>
          </>
        ) : error && events.length === 0 ? (
          <ErrorState message={error} onRetry={load} />
        ) : (
          <>
            {todayEvents.length > 0 && (
              <section className="home-section home-section--first" aria-label="Eventos de hoy">
                {todayEvents.map((event) => <TodayCard key={event.id} event={event} navigate={navigate} />)}
              </section>
            )}

            {!isStaff && (
              <div className="stat-row">
                <button type="button" className="stat-chip" onClick={() => navigate('/events')}>
                  <span className="stat-chip__value">{events.length}</span>
                  <span className="stat-chip__label"><span className="stat-chip__dot" />Total</span>
                </button>
                <button type="button" className="stat-chip stat-chip--success" onClick={() => navigate('/events?vista=activos')}>
                  <span className="stat-chip__value">{activeEvents.length}</span>
                  <span className="stat-chip__label"><span className="stat-chip__dot" />Activos</span>
                </button>
                <button type="button" className="stat-chip stat-chip--primary" onClick={() => navigate('/events?vista=proximos')}>
                  <span className="stat-chip__value">{upcomingEvents.length}</span>
                  <span className="stat-chip__label"><span className="stat-chip__dot" />Próximos</span>
                </button>
              </div>
            )}

            <section className="home-section">
              <div className="section-header section-header--compact">
                <div>
                  <h2>{isStaff ? 'Tus próximos eventos' : 'Próximos eventos'}</h2>
                  <p>{upcomingEvents.length ? `${plural(upcomingEvents.length, 'evento')} por delante` : 'No hay eventos próximos'}</p>
                </div>
                {upcomingEvents.length > 3 && (
                  <button type="button" className="link-button" onClick={() => navigate('/events?vista=proximos')}>Ver todos</button>
                )}
              </div>

              {upcomingEvents.length > 0 ? (
                <div className="stack">
                  {upcomingEvents.slice(0, 3).map((event) => (
                    <EventRow key={event.id} event={event} onOpen={() => navigate(`/events/${event.id}`)} />
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <strong>Sin eventos por delante</strong>
                  <p>{isStaff ? 'Cuando te asignen a un evento aparece acá.' : 'Cuando se cree un evento con fecha futura aparece acá.'}</p>
                </div>
              )}
            </section>

            {pastEvents.length > 0 && (
              <section className="home-section">
                <div className="section-header section-header--compact">
                  <div>
                    <h2>Eventos pasados</h2>
                    <p>{plural(pastEvents.length, 'evento finalizado', 'eventos finalizados')}</p>
                  </div>
                </div>
                <div className="stack">
                  {pastEvents.slice(0, 2).map((event) => (
                    <EventRow key={event.id} event={event} muted onOpen={() => navigate(`/events/${event.id}`)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </IonContent>
    </IonPage>
  )
}

import { useEffect, useMemo, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonRefresher, IonRefresherContent } from '@ionic/react'
import { chevronForwardOutline, searchOutline, closeOutline, swapVerticalOutline } from 'ionicons/icons'
import { apiError, eventService, categoryService } from '../services/api'
import PageHeader from '../components/PageHeader'
import ErrorState from '../components/ErrorState'
import { eventStatus, formatDayShort, formatTime, plural } from '../utils/format'

const QUICK = [['', 'Todos'], ['activos', 'Activos'], ['proximos', 'Próximos']]

export default function EventsPage() {
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // Todos los filtros viven en la URL: al volver de un evento o cambiar de pestaña siguen igual.
  const [searchParams, setSearchParams] = useSearchParams()
  const quickFilter = searchParams.get('vista') || ''
  const categoryFilter = searchParams.get('cat') || ''
  const sortMode = searchParams.get('orden') === 'desc' ? 'date-desc' : 'date-asc'
  const [query, setQuery] = useState(() => searchParams.get('q') || '')
  const navigate = useNavigate()

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  // La búsqueda se guarda en la URL con una pequeña pausa para no reescribirla por tecla.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((searchParams.get('q') || '') !== query.trim()) setParam('q', query.trim())
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const loadData = useCallback(async () => {
    try {
      const [eventsRes, catsRes] = await Promise.all([
        eventService.getAll(),
        categoryService.getAll().catch(() => ({ data: [] }))
      ])
      setEvents(eventsRes.data || [])
      setCategories(catsRes.data || [])
      setError('')
    } catch (err) {
      setError(apiError(err, 'No se pudieron cargar los eventos'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  const visibleEvents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const now = new Date()

    const filtered = events.filter((event) => {
      const matchesQuery = !normalizedQuery || [
        event.name, event.location, event.address
      ].some(v => v && String(v).toLowerCase().includes(normalizedQuery))

      const matchesCategory = !categoryFilter || String(event.categoryId) === categoryFilter
      const matchesQuick = quickFilter === 'activos'
        ? event.status === 'Active'
        : quickFilter === 'proximos'
          ? event.status === 'Active' && new Date(event.date) > now
          : true

      return matchesQuery && matchesCategory && matchesQuick
    })

    return [...filtered].sort((a, b) => {
      const dateA = new Date(a.date).getTime()
      const dateB = new Date(b.date).getTime()
      return sortMode === 'date-desc' ? dateB - dateA : dateA - dateB
    })
  }, [events, query, sortMode, categoryFilter, quickFilter])

  const hasFilters = Boolean(query || categoryFilter || quickFilter)

  return (
    <IonPage>
      <PageHeader title="Eventos" />
      <IonContent className="app-shell app-shell--tab app-shell--flush">
        <IonRefresher slot="fixed" onIonRefresh={(e) => loadData().then(() => e.detail.complete())}>
          <IonRefresherContent pullingText="Deslizá para actualizar" refreshingText="Actualizando…" />
        </IonRefresher>

        <div className="events-page">
          <div className="events-page__header">
            <div className="search-bar">
              <label className="search-bar__field">
                <IonIcon icon={searchOutline} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por nombre o lugar"
                  className="search-bar__input"
                  aria-label="Buscar evento"
                  enterKeyHint="search"
                />
                {query ? (
                  <button type="button" className="search-bar__clear" onClick={() => setQuery('')} aria-label="Limpiar búsqueda">
                    <IonIcon icon={closeOutline} />
                  </button>
                ) : null}
              </label>
              <button
                className={`icon-button ${sortMode === 'date-desc' ? 'is-active' : ''}`}
                type="button"
                aria-label={sortMode === 'date-asc' ? 'Orden: más próximos primero. Tocá para invertir' : 'Orden: más lejanos primero. Tocá para invertir'}
                onClick={() => setParam('orden', sortMode === 'date-asc' ? 'desc' : '')}
              >
                <IonIcon icon={swapVerticalOutline} />
              </button>
            </div>

            <div className="chip-row" role="group" aria-label="Filtro rápido">
              {QUICK.map(([value, label]) => (
                <button key={label} type="button" aria-pressed={quickFilter === value}
                  className={`chip ${quickFilter === value ? 'chip--active' : ''}`}
                  onClick={() => setParam('vista', value)}>
                  {label}
                </button>
              ))}
              {categories.length > 0 && <span className="chip-row__divider" aria-hidden="true" />}
              {categories.map((cat) => {
                const active = categoryFilter === String(cat.id)
                return (
                  <button key={cat.id} type="button" aria-pressed={active}
                    className={`chip ${active ? 'chip--active' : ''}`}
                    onClick={() => setParam('cat', active ? '' : String(cat.id))}>
                    <span className="chip__dot" style={{ background: cat.color }} aria-hidden="true" />
                    {cat.name}
                  </button>
                )
              })}
            </div>

            <div className="search-meta">
              <span>{sortMode === 'date-asc' ? 'Más próximos primero' : 'Más lejanos primero'}</span>
              <span>{plural(visibleEvents.length, 'resultado')}</span>
            </div>
          </div>

          {loading ? (
            <div className="stack" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton skeleton--card" />)}
            </div>
          ) : error && events.length === 0 ? (
            <ErrorState message={error} onRetry={loadData} />
          ) : (
            <div className="stack">
              {visibleEvents.map((event) => {
                const cat = categoryById.get(event.categoryId)
                const status = eventStatus(event.status)
                return (
                  <button key={event.id} className="event-card" type="button" onClick={() => navigate(`/events/${event.id}`)}>
                    {cat && <div className="event-card__accent" style={{ background: cat.color }} aria-hidden="true" />}
                    <div className="event-card__body">
                      <div className="event-card__top">
                        <div>
                          <h2>{event.name}</h2>
                          <p className="event-card__meta">
                            {formatDayShort(event.date)} · {formatTime(event.date)}{event.location ? ` · ${event.location}` : ''}
                          </p>
                        </div>
                        <span className={`badge badge--${status.tone}`}>{status.label}</span>
                      </div>
                      {cat && (
                        <span className="event-card__category">
                          <span className="chip__dot" style={{ background: cat.color }} aria-hidden="true" />
                          {cat.name}
                        </span>
                      )}
                      <div className="event-card__footer">
                        <span className="event-card__cta">Ver mapa y reservar</span>
                        <IonIcon icon={chevronForwardOutline} aria-hidden="true" />
                      </div>
                    </div>
                  </button>
                )
              })}
              {visibleEvents.length === 0 ? (
                <div className="empty-state">
                  <strong>{hasFilters ? 'No hay eventos con ese criterio' : 'Todavía no hay eventos'}</strong>
                  <p>{hasFilters ? 'Probá con otro nombre, lugar o filtro.' : 'Se crean desde el panel web.'}</p>
                  {hasFilters ? (
                    <button type="button" className="link-button" onClick={() => { setQuery(''); setSearchParams({}, { replace: true }) }}>
                      Quitar filtros
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  )
}

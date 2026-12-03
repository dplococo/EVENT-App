import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IonContent, IonIcon, IonPage, IonSpinner, useIonToast } from '@ionic/react'
import { callOutline, cameraOutline, checkmarkCircleOutline, closeCircleOutline, mailOutline, personOutline } from 'ionicons/icons'
import { apiError, eventService, reservationService, tableService } from '../services/api'
import PageHeader from '../components/PageHeader'
import ErrorState from '../components/ErrorState'
import Stepper from '../components/Stepper'
import { money } from '../utils/money'
import { haptic } from '../native'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const validate = (form) => {
  const errors = {}
  if (!form.customerName.trim()) errors.customerName = 'Ingresá el nombre del cliente.'
  const digits = form.customerPhone.replace(/\D/g, '')
  if (!digits) errors.customerPhone = 'Ingresá un teléfono de contacto.'
  else if (digits.length < 7) errors.customerPhone = 'El teléfono parece incompleto.'
  if (form.customerEmail.trim() && !EMAIL_RE.test(form.customerEmail.trim())) errors.customerEmail = 'Revisá el email.'
  return errors
}

export default function ReservationPage() {
  const { id, tableId } = useParams()
  const navigate = useNavigate()
  const [presentToast] = useIonToast()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState({})
  const [event, setEvent] = useState(null)
  const [table, setTable] = useState(null)
  const [receiptFile, setReceiptFile] = useState(null)
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    seatCount: 1,
    notes: ''
  })

  const load = useCallback(() =>
    Promise.all([eventService.getById(id), tableService.getByEventId(id)])
      .then(([eventRes, tablesRes]) => {
        setEvent(eventRes.data)
        setTable((tablesRes.data || []).find((t) => String(t.id) === String(tableId)) || null)
        setLoadError('')
      })
      .catch((err) => setLoadError(apiError(err, 'No se pudo cargar la mesa')))
      .finally(() => setLoading(false)), [id, tableId])

  useEffect(() => { load() }, [load])

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))
  const blur = (key) => () => setTouched((t) => ({ ...t, [key]: true }))

  const unitPrice = Number(table?.price || event?.ticketPrice || 0)
  const availableSeats = Math.max(0, Number(table?.availableSeats || 0))
  const seatCount = Math.min(Math.max(1, form.seatCount), Math.max(1, availableSeats))
  const totalAmount = unitPrice * seatCount
  const isFull = availableSeats <= 0
  const errors = validate(form)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setTouched({ customerName: true, customerPhone: true, customerEmail: true })
    if (!table || isFull || Object.keys(errors).length) {
      haptic.error()
      return
    }

    const payload = new FormData()
    payload.append('tableId', table.id)
    payload.append('eventId', id)
    payload.append('customerName', form.customerName.trim())
    payload.append('customerPhone', form.customerPhone.trim())
    payload.append('customerEmail', form.customerEmail.trim())
    payload.append('seatCount', String(seatCount))
    payload.append('notes', form.notes.trim())
    payload.append('unitPrice', String(unitPrice))
    payload.append('totalAmount', String(totalAmount))
    payload.append('status', 'Reserved')
    if (receiptFile) payload.append('receipt', receiptFile)

    try {
      setSubmitting(true)
      await reservationService.create(payload)
      haptic.success()
      presentToast({
        message: `Reserva creada: ${form.customerName.trim()} · Mesa ${table.label} · ${seatCount} ${seatCount === 1 ? 'lugar' : 'lugares'}`,
        duration: 3000,
        position: 'top',
        color: 'success',
        icon: checkmarkCircleOutline
      })
      navigate(`/events/${id}`, { replace: true })
    } catch (err) {
      haptic.error()
      setError(apiError(err, 'No se pudo crear la reserva'))
    } finally {
      setSubmitting(false)
    }
  }

  const fieldError = (key) => (touched[key] && errors[key] ? errors[key] : '')

  return (
    <IonPage>
      <PageHeader title={table ? `Reservar mesa ${table.label}` : 'Nueva reserva'} back fallback={`/events/${id}`} />
      <IonContent className="ion-padding app-shell">
        <div className="narrow">
          {loading ? (
            <div className="stack" aria-busy="true">
              <div className="skeleton skeleton--stat" />
              <div className="skeleton skeleton--form" />
            </div>
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={load} />
          ) : !table ? (
            <ErrorState title="Mesa no encontrada" message="Puede que la hayan quitado del plano." />
          ) : (
            <div className="stack">
              <div className="summary-card">
                <div className="summary-card__chip" aria-hidden="true">{table.label}</div>
                <div className="summary-card__body">
                  <span>{event?.name}</span>
                  <strong>{availableSeats} de {table.capacity} lugares libres</strong>
                </div>
              </div>

              {isFull ? (
                <div className="empty-state">
                  <strong>Esta mesa está completa</strong>
                  <p>Volvé al plano y elegí otra mesa disponible.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="form-card" noValidate>
                  <div className={`field ${fieldError('customerName') ? 'has-error' : ''}`}>
                    <label className="field__label" htmlFor="res-name">Nombre</label>
                    <div className="field__wrap">
                      <IonIcon icon={personOutline} className="field__icon" aria-hidden="true" />
                      <input id="res-name" type="text" value={form.customerName} onChange={set('customerName')} onBlur={blur('customerName')}
                        placeholder="Nombre y apellido" className="field__input" autoComplete="name" autoCapitalize="words" enterKeyHint="next"
                        aria-invalid={Boolean(fieldError('customerName'))} aria-describedby="res-name-err" />
                    </div>
                    <p id="res-name-err" className="field__error">{fieldError('customerName')}</p>
                  </div>

                  <div className={`field ${fieldError('customerPhone') ? 'has-error' : ''}`}>
                    <label className="field__label" htmlFor="res-phone">Teléfono</label>
                    <div className="field__wrap">
                      <IonIcon icon={callOutline} className="field__icon" aria-hidden="true" />
                      <input id="res-phone" type="tel" inputMode="tel" value={form.customerPhone} onChange={set('customerPhone')} onBlur={blur('customerPhone')}
                        placeholder="70000000" className="field__input" autoComplete="tel" enterKeyHint="next"
                        aria-invalid={Boolean(fieldError('customerPhone'))} aria-describedby="res-phone-err" />
                    </div>
                    <p id="res-phone-err" className="field__error">{fieldError('customerPhone')}</p>
                  </div>

                  <div className={`field ${fieldError('customerEmail') ? 'has-error' : ''}`}>
                    <label className="field__label" htmlFor="res-email">Email <span className="field__optional">opcional</span></label>
                    <div className="field__wrap">
                      <IonIcon icon={mailOutline} className="field__icon" aria-hidden="true" />
                      <input id="res-email" type="email" inputMode="email" value={form.customerEmail} onChange={set('customerEmail')} onBlur={blur('customerEmail')}
                        placeholder="cliente@email.com" className="field__input" autoCapitalize="none" autoComplete="email"
                        aria-invalid={Boolean(fieldError('customerEmail'))} aria-describedby="res-email-err" />
                    </div>
                    <p id="res-email-err" className="field__error">{fieldError('customerEmail')}</p>
                  </div>

                  <div className="field">
                    <span className="field__label" id="res-seats">Lugares</span>
                    <div className="seat-row">
                      <Stepper value={seatCount} max={availableSeats} label="Cantidad de lugares" compact
                        onChange={(v) => setForm((prev) => ({ ...prev, seatCount: v }))} />
                      <div className="seat-row__price">
                        <span>{money(unitPrice)} c/u</span>
                        <strong>{money(totalAmount)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="res-notes">Notas <span className="field__optional">opcional</span></label>
                    <textarea id="res-notes" value={form.notes} onChange={set('notes')} placeholder="Cumpleaños, ubicación preferida…" className="field__textarea" rows={2} />
                  </div>

                  <div className="field">
                    <span className="field__label">Comprobante de pago <span className="field__optional">opcional</span></span>
                    {receiptFile ? (
                      <div className="file-chip">
                        <span>{receiptFile.name}</span>
                        <button type="button" onClick={() => setReceiptFile(null)} aria-label="Quitar comprobante">
                          <IonIcon icon={closeCircleOutline} />
                        </button>
                      </div>
                    ) : (
                      <label className="file-button">
                        <IonIcon icon={cameraOutline} aria-hidden="true" />
                        Sacar foto o elegir imagen
                        <input type="file" accept="image/*" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} />
                      </label>
                    )}
                  </div>

                  {error ? <div className="error-banner" role="alert">{error}</div> : null}

                  <button type="submit" className="btn btn--primary" disabled={submitting}>
                    {submitting ? <IonSpinner name="crescent" /> : `Confirmar reserva · ${money(totalAmount)}`}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  )
}

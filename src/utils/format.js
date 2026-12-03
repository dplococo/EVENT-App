// Formatos de la app: un solo idioma regional (el mismo que la moneda).
export const LOCALE = 'es-BO'

const toDate = (value) => (value instanceof Date ? value : new Date(value))
const isValid = (d) => !Number.isNaN(d.getTime())

/** "3/10/2026"; vacío si la fecha no es válida (nunca "Invalid Date"). */
export const formatDate = (value) => {
  if (!value) return ''
  const d = toDate(value)
  return isValid(d) ? d.toLocaleDateString(LOCALE) : ''
}

/** "sáb 3 oct" */
export const formatDayShort = (value) => {
  if (!value) return ''
  const d = toDate(value)
  return isValid(d) ? d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') : ''
}

/** "21:30" */
export const formatTime = (value) => {
  if (!value) return ''
  const d = toDate(value)
  return isValid(d) ? d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : ''
}

/** "oct" */
export const formatMonthShort = (value) => {
  const d = toDate(value)
  return isValid(d) ? d.toLocaleDateString(LOCALE, { month: 'short' }).replace('.', '') : ''
}

export const isSameDay = (a, b) => toDate(a).toDateString() === toDate(b).toDateString()

const EVENT_STATUS = {
  Active: { label: 'Activo', tone: 'success' },
  Completed: { label: 'Finalizado', tone: 'muted' },
  Cancelled: { label: 'Cancelado', tone: 'danger' },
  Draft: { label: 'Borrador', tone: 'muted' },
  Inactive: { label: 'Inactivo', tone: 'muted' }
}

export const eventStatus = (status) => EVENT_STATUS[status] || { label: status || '—', tone: 'muted' }

/**
 * Convierte lo que escribe el usuario en un importe: acepta coma o punto
 * decimal (los teclados en español suelen dar coma). Vacío → 0; inválido → NaN.
 */
export const parseAmount = (text) => {
  const clean = String(text ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (!clean) return 0
  if (!/^\d*\.?\d*$/.test(clean)) return NaN
  return Number(clean)
}

/** Deja solo dígitos y un separador decimal mientras se escribe. */
export const sanitizeAmountInput = (text) => {
  const only = String(text).replace(/[^\d.,]/g, '')
  const idx = only.search(/[.,]/)
  if (idx === -1) return only
  return only.slice(0, idx + 1) + only.slice(idx + 1).replace(/[.,]/g, '').slice(0, 2)
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "hace 5 s", "hace 2 min" */
export const timeAgo = (date, now = Date.now()) => {
  if (!date) return ''
  const s = Math.max(0, Math.round((now - date) / 1000))
  if (s < 60) return `hace ${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `hace ${m} min`
  return `a las ${formatTime(date)}`
}

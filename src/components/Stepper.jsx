import { IonIcon } from '@ionic/react'
import { addOutline, removeOutline } from 'ionicons/icons'
import { haptic } from '../native'

/** Cantidad con botones grandes: más seguro que escribir un número con una mano. */
export default function Stepper({ value, onChange, min = 1, max = 999, label = 'Cantidad', compact = false }) {
  const set = (next) => {
    const clamped = Math.min(max, Math.max(min, next))
    if (clamped !== value) { haptic.light(); onChange(clamped) }
  }
  return (
    <div className={`stepper ${compact ? 'stepper--compact' : ''}`} role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label="Menos">
        <IonIcon icon={removeOutline} />
      </button>
      <strong aria-live="polite">{value}</strong>
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Más">
        <IonIcon icon={addOutline} />
      </button>
    </div>
  )
}

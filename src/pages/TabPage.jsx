import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  IonContent, IonIcon, IonItem, IonItemOption, IonItemOptions, IonItemSliding, IonPage, IonSpinner,
  useIonAlert, useIonToast
} from '@ionic/react'
import { addOutline, checkmarkCircleOutline, searchOutline, trashOutline } from 'ionicons/icons'
import { apiError, productService, tabService } from '../services/api'
import PageHeader from '../components/PageHeader'
import ErrorState from '../components/ErrorState'
import SectionHeader from '../components/SectionHeader'
import Sheet from '../components/Sheet'
import Stepper from '../components/Stepper'
import { usePolling } from '../hooks/usePolling'
import { eventWindowLabel, money, PAYMENT_METHODS, paymentLabel } from '../utils/money'
import { formatTime, parseAmount, sanitizeAmountInput } from '../utils/format'
import { haptic } from '../native'

/** Carga de productos: buscador, filtro por categoría y cantidad. */
function AddItemContent({ onDone, onAdd }) {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState(null)
  const [quantity, setQuantity] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadProducts = useCallback(() =>
    productService.getActive()
      .then((res) => { setProducts(res.data || []); setError('') })
      .catch((err) => setError(apiError(err, 'No se pudo cargar la carta')))
      .finally(() => setLoading(false)), [])

  useEffect(() => { loadProducts() }, [loadProducts])

  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))], [products])
  const q = query.trim().toLowerCase()
  const visible = products.filter((p) => (!category || p.category === category) && (!q || p.name.toLowerCase().includes(q)))
  const outOfStock = (p) => p.trackStock && p.stock <= 0

  const submit = async () => {
    setSaving(true)
    setError('')
    try {
      await onAdd(selected, quantity)
      onDone()
    } catch (err) {
      haptic.error()
      setError(apiError(err, 'No se pudo cargar el consumo'))
    } finally {
      setSaving(false)
    }
  }

  if (selected) {
    return (
      <div className="sheet__body">
        <div className="sheet__product">
          <strong>{selected.name}</strong>
          <span>{money(selected.price)} c/u{selected.trackStock ? ` · quedan ${selected.stock}` : ''}</span>
        </div>
        <Stepper value={quantity} onChange={setQuantity} max={selected.trackStock ? selected.stock : 99} />
        {error ? <div className="error-banner" role="alert">{error}</div> : null}
        <button type="button" className="btn btn--primary" onClick={submit} disabled={saving}>
          {saving ? <IonSpinner name="crescent" /> : `Agregar ${quantity} · ${money(selected.price * quantity)}`}
        </button>
        <button type="button" className="link-button link-button--center" onClick={() => { setSelected(null); setQuantity(1); setError('') }}>
          Elegir otro producto
        </button>
      </div>
    )
  }

  return (
    <div className="sheet__body">
      <label className="search-bar__field">
        <IonIcon icon={searchOutline} aria-hidden="true" />
        <input
          type="search"
          className="search-bar__input"
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
        />
      </label>
      {categories.length > 0 && (
        <div className="chip-row" role="group" aria-label="Categoría">
          <button type="button" aria-pressed={!category} className={`chip ${!category ? 'chip--active' : ''}`} onClick={() => setCategory('')}>Todo</button>
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} className={`chip ${category === c ? 'chip--active' : ''}`} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
      )}
      {loading ? (
        <div className="sheet__loading"><IonSpinner name="crescent" /></div>
      ) : error && products.length === 0 ? (
        <ErrorState message={error} onRetry={loadProducts} />
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <strong>{products.length === 0 ? 'La carta está vacía' : 'Sin resultados'}</strong>
          <p>{products.length === 0 ? 'Cargá productos desde el panel web, en Productos e inventario.' : 'Probá con otro nombre.'}</p>
        </div>
      ) : (
        <div className="product-list">
          {visible.map((p) => (
            <button key={p.id} type="button" className="product-row" disabled={outOfStock(p)} onClick={() => { haptic.light(); setSelected(p) }}>
              <div>
                <strong>{p.name}</strong>
                <span className={p.lowStock ? 'is-low' : ''}>
                  {p.trackStock ? (outOfStock(p) ? 'Sin stock' : `Stock ${p.stock}`) : p.category || ''}
                </span>
              </div>
              <strong>{money(p.price)}</strong>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const AmountField = ({ id, label, value, onChange, error }) => (
  <div className={`field ${error ? 'has-error' : ''}`}>
    <label className="field__label" htmlFor={id}>{label}</label>
    <div className="field__wrap">
      <span className="field__prefix" aria-hidden="true">Bs</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className="field__input"
        value={value}
        onChange={(e) => onChange(sanitizeAmountInput(e.target.value))}
        placeholder="0"
        aria-invalid={Boolean(error)}
      />
    </div>
    {error ? <p className="field__error">{error}</p> : null}
  </div>
)

/** Cierre: forma de pago, descuento y propina. Solo se registra, no se cobra acá. */
function CloseContent({ tab, onDone, onConfirm }) {
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [discount, setDiscount] = useState('')
  const [tip, setTip] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const subtotal = Number(tab.runningSubtotal || 0)
  const discountValue = parseAmount(discount)
  const tipValue = parseAmount(tip)
  const discountError = Number.isNaN(discountValue)
    ? 'Importe inválido'
    : discountValue > subtotal ? `No puede superar el consumo (${money(subtotal)})` : ''
  const tipError = Number.isNaN(tipValue) ? 'Importe inválido' : ''
  const valid = !discountError && !tipError
  const total = valid ? Math.round((subtotal - discountValue + tipValue) * 100) / 100 : subtotal

  const submit = async () => {
    if (!valid) { haptic.error(); return }
    setSaving(true)
    setError('')
    try {
      await onConfirm({ paymentMethod, discount: discountValue, tip: tipValue, notes: notes.trim() })
      onDone()
    } catch (err) {
      haptic.error()
      setError(apiError(err, 'No se pudo cerrar la cuenta'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="sheet__body">
      <div className="field">
        <span className="field__label">Forma de pago</span>
        <div className="choice-grid" role="radiogroup" aria-label="Forma de pago">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={paymentMethod === m.value}
              className={`choice ${paymentMethod === m.value ? 'choice--active' : ''}`}
              onClick={() => { haptic.light(); setPaymentMethod(m.value) }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="two-col">
        <AmountField id="close-discount" label="Descuento" value={discount} onChange={setDiscount} error={discountError} />
        <AmountField id="close-tip" label="Propina" value={tip} onChange={setTip} error={tipError} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor="close-notes">Notas <span className="field__optional">opcional</span></label>
        <textarea id="close-notes" className="field__textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="totals">
        <div><span>Consumo</span><span>{money(subtotal)}</span></div>
        {valid && discountValue > 0 && <div><span>Descuento</span><span>−{money(discountValue)}</span></div>}
        {valid && tipValue > 0 && <div><span>Propina</span><span>{money(tipValue)}</span></div>}
        <div className="totals__grand"><span>Total</span><span>{money(total)}</span></div>
      </div>
      {error ? <div className="error-banner" role="alert">{error}</div> : null}
      <button type="button" className="btn btn--primary" onClick={submit} disabled={saving || !valid}>
        {saving ? <IonSpinner name="crescent" /> : `Registrar cobro · ${money(total)}`}
      </button>
    </div>
  )
}

export default function TabPage() {
  const { id, tabId } = useParams()
  const [presentAlert] = useIonAlert()
  const [presentToast] = useIonToast()
  const [tab, setTab] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sheet, setSheet] = useState(null) // 'add' | 'close'
  const [live, setLive] = useState(null)

  const toast = (message, color = 'success') =>
    presentToast({ message, duration: 2200, position: 'top', color, icon: checkmarkCircleOutline })

  const load = () =>
    Promise.all([tabService.getById(id, tabId), tabService.getLive(id)])
      .then(([res, liveRes]) => {
        setTab(res.data)
        setLive(liveRes.data)
        setError('')
      })
      .catch((err) => setError(apiError(err, 'No se pudo cargar la cuenta')))
      .finally(() => setLoading(false))

  // Otro mozo puede estar cargando en la misma cuenta.
  usePolling(() => { if (!sheet) load() }, 15000, [id, tabId, sheet])

  const isOpen = tab?.status === 'Open'
  const activeItems = tab?.items.filter((i) => !i.voided) || []
  const voidedItems = tab?.items.filter((i) => i.voided) || []

  const addItem = async (product, quantity) => {
    const res = await tabService.addItem(id, tabId, product.id, quantity)
    setTab(res.data)
    haptic.success()
    toast(`${quantity} × ${product.name} agregado`)
  }

  const closeTab = async (data) => {
    const res = await tabService.close(id, tabId, data)
    setTab(res.data)
    haptic.success()
    toast(`Cobro registrado · ${money(res.data.total)}`)
  }

  const askVoid = (item, slidingEl) => {
    slidingEl?.close()
    haptic.warning()
    presentAlert({
      header: 'Anular consumo',
      message: `${item.quantity} × ${item.productName} (${money(item.amount)}). El stock vuelve al inventario.`,
      inputs: [{ name: 'reason', type: 'text', placeholder: 'Motivo (opcional)' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Anular',
          role: 'destructive',
          cssClass: 'alert-button-danger',
          handler: ({ reason }) => {
            tabService.voidItem(id, tabId, item.id, reason)
              .then((res) => { setTab(res.data); toast(`${item.productName} anulado`, 'medium') })
              .catch((err) => setError(apiError(err, 'No se pudo anular')))
          }
        }
      ]
    })
  }

  const title = tab ? `Mesa ${tab.tableLabel}${tab.customerName ? ` · ${tab.customerName}` : ''}` : 'Cuenta'
  const canAdd = isOpen && live?.isLive

  return (
    <IonPage>
      <PageHeader title={title} back fallback={`/events/${id}?modo=consumos`} />
      <IonContent className={`ion-padding app-shell ${isOpen ? 'app-shell--actions' : ''}`}>
        {loading ? (
          <div className="stack" aria-busy="true">
            <div className="skeleton skeleton--stat" />
            <div className="skeleton skeleton--card" />
          </div>
        ) : !tab ? (
          <ErrorState message={error || 'Cuenta no encontrada'} onRetry={load} />
        ) : (
          <div className="stack">
            <div className="tab-summary">
              <div>
                <span>{isOpen ? 'Consumido' : 'Cobrado'}</span>
                <strong>{money(isOpen ? tab.runningSubtotal : tab.total)}</strong>
              </div>
              <span className={`badge badge--${isOpen ? 'warning' : 'success'}`}>{isOpen ? 'Abierta' : 'Cerrada'}</span>
            </div>

            {error ? <div className="error-banner" role="alert">{error}</div> : null}
            {isOpen && live && !live.isLive && (
              <div className="notice notice--warning">
                <div>
                  <strong>{live.reason}</strong>
                  <p>Fuera del horario del evento ({eventWindowLabel(live)}) no se cargan consumos: solo se puede anular y cobrar.</p>
                </div>
              </div>
            )}

            <SectionHeader title="Consumos" subtitle={isOpen && activeItems.length ? 'Deslizá un consumo hacia la izquierda para anularlo.' : undefined} />
            {activeItems.length === 0 ? (
              <div className="empty-state">
                <strong>Sin consumos todavía</strong>
                <p>{isOpen ? 'Agregá lo que pidió la mesa con el botón de abajo.' : 'La cuenta se cerró sin consumos.'}</p>
              </div>
            ) : (
              <div className="tab-items">
                {activeItems.map((item) => {
                  const row = (
                    <IonItem lines="none" className="tab-item" detail={false}>
                      <span className="tab-item__qty" slot="start">{item.quantity}×</span>
                      <div className="tab-item__body">
                        <strong>{item.productName}</strong>
                        <span>{item.createdBy || '—'} · {formatTime(item.createdAt)}</span>
                      </div>
                      <strong slot="end" className="tab-item__amount">{money(item.amount)}</strong>
                    </IonItem>
                  )
                  if (!isOpen) return <div key={item.id} className="tab-item-wrap">{row}</div>
                  return (
                    <IonItemSliding key={item.id} className="tab-item-wrap">
                      {row}
                      <IonItemOptions side="end" onIonSwipe={(e) => askVoid(item, e.target.closest('ion-item-sliding'))}>
                        <IonItemOption color="danger" expandable onClick={(e) => askVoid(item, e.target.closest('ion-item-sliding'))}>
                          <IonIcon slot="top" icon={trashOutline} />
                          Anular
                        </IonItemOption>
                      </IonItemOptions>
                    </IonItemSliding>
                  )
                })}
              </div>
            )}

            {voidedItems.length > 0 && (
              <>
                <SectionHeader title="Anulados" />
                <div className="tab-items tab-items--voided">
                  {voidedItems.map((item) => (
                    <div key={item.id} className="voided-row">
                      <span className="tab-item__qty">{item.quantity}×</span>
                      <div className="tab-item__body">
                        <strong>{item.productName}</strong>
                        <span>Anulado{item.voidReason ? `: ${item.voidReason}` : ''}</span>
                      </div>
                      <strong>{money(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              </>
            )}

            {!isOpen && (
              <div className="totals">
                <div><span>Consumo</span><span>{money(tab.subtotal)}</span></div>
                {tab.discount > 0 && <div><span>Descuento</span><span>−{money(tab.discount)}</span></div>}
                {tab.tip > 0 && <div><span>Propina</span><span>{money(tab.tip)}</span></div>}
                <div className="totals__grand"><span>Total</span><span>{money(tab.total)}</span></div>
                <div><span>Forma de pago</span><span>{paymentLabel(tab.paymentMethod)}</span></div>
                <div><span>Cerró</span><span>{tab.closedBy || '—'}</span></div>
              </div>
            )}
          </div>
        )}

        {isOpen && (
          <div className={`action-bar ${canAdd ? '' : 'action-bar--single'}`}>
            <button type="button" className={`btn ${canAdd ? 'btn--secondary' : 'btn--primary'}`} onClick={() => setSheet('close')} disabled={!tab}>
              Cobrar
            </button>
            {canAdd && (
              <button type="button" className="btn btn--primary" onClick={() => setSheet('add')}>
                <span className="btn-with-icon"><IonIcon icon={addOutline} aria-hidden="true" />Agregar</span>
              </button>
            )}
          </div>
        )}

        <Sheet isOpen={sheet === 'add'} title="Agregar consumo" onClose={() => setSheet(null)}>
          {/* IonModal monta el contenido al abrir y lo desmonta al terminar de cerrarse. */}
          <AddItemContent onDone={() => setSheet(null)} onAdd={addItem} />
        </Sheet>
        <Sheet isOpen={sheet === 'close'} title="Cobrar y cerrar" onClose={() => setSheet(null)}>
          {tab && <CloseContent tab={tab} onDone={() => setSheet(null)} onConfirm={closeTab} />}
        </Sheet>
      </IonContent>
    </IonPage>
  )
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent, ReactNode } from 'react'
import { environmentalRanks } from '@liquiverde/shared/src/environment'
import { Confirmation, Review } from './Checkout'
import type {
  OrderReceipt,
  OrderRequest,
  OptimizationRequest,
  OptimizationResult,
} from '@liquiverde/shared'
import {
  ArrowRight,
  ChevronDown,
  Leaf,
  Minus,
  PiggyBank,
  Plus,
  ShoppingBag,
  Sliders,
  X,
} from '../icons'
import type { Item, Store } from '../store'
import { fetchApi } from '../api'
import Select from '../components/Select'
import Hint from './Hint'
import { groupSelections } from './groupSelections'
import { Carbon, Indicators, ScoreValue, CarbonValue, carbonRange } from './Impact'
import './basket.css'

interface BasketPanelProps {
  store: Store
  panel: Item | 'cart' | 'optimize'
  close: () => void
  preferences: Preferences
  savePreferences: (value: Preferences) => void
}

const maxQuantity = 20
const maxDistinctProducts = 20
const maxBudget = 10_000_000
type Priority = NonNullable<OptimizationRequest['priority']>
const options: Record<Priority, string> = {
  savings: 'Menor precio',
  balanced: 'Equilibrar precio y sostenibilidad',
  sustainability: 'Mayor puntaje de sostenibilidad',
}

function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
  const bounds = event.currentTarget.getBoundingClientRect()
  return (
    event.target === event.currentTarget &&
    (event.clientX < bounds.left ||
      event.clientX >= bounds.right ||
      event.clientY < bounds.top ||
      event.clientY >= bounds.bottom)
  )
}

function ProductDetails({ store, product }: { store: Store; product: Item }) {
  const [selected, select] = useState(product)
  const choices = store.catalog
    .filter((item) => item.groupId === product.groupId)
    .sort((first, second) => first.price - second.price || second.score - first.score)
  const ranks = environmentalRanks(choices)
  const quantity = store.cart.find((line) => line.productId === selected.id)?.quantity ?? 0
  const limit =
    quantity >= maxQuantity
      ? 'Puedes agregar hasta 20 unidades de este producto.'
      : quantity === 0 && store.cart.length >= maxDistinctProducts
        ? 'Tu lista admite hasta 20 productos distintos.'
        : ''

  return (
    <>
      <div className="basket-product-summary">
        <img src={store.photo(selected)} alt="" width="144" height="144" />
        <div>
          <span className="basket-muted">{selected.brand}</span>
          <h3>{selected.name}</h3>
          <span className="basket-muted">{selected.size}</span>
          <strong className="basket-product-price">{store.money(selected.price)}</strong>
          <Indicators item={selected} catalog={choices} />
        </div>
      </div>

      {choices.length > 1 && (
        <fieldset className="basket-alternatives">
          <legend>Marcas disponibles</legend>
          {choices.map((item) => (
            <label key={item.id} className="basket-option">
              <input
                type="radio"
                name="basket-alternative"
                checked={item.id === selected.id}
                onChange={() => select(item)}
              />
              <span>
                <strong>{item.brand}</strong>
                <Indicators item={item} catalog={choices} />
              </span>
              <span className="choice-tags">
                {item.price === choices[0].price && (
                  <span>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      stroke="#096338"
                      strokeWidth="1.8"
                      fill="#baf0cc"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9.5" />
                      <path d="M15 8.5h-4a1.8 1.8 0 0 0 0 3.6h2a1.8 1.8 0 0 1 0 3.6H9M12 6.5v11" />
                    </svg>
                    Mayor ahorro
                  </span>
                )}
                {ranks.get(item.id) === 0 && (
                  <span>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      stroke="#096338"
                      strokeWidth="1.8"
                      fill="#baf0cc"
                      aria-hidden="true"
                    >
                      <path d="M12 2a5.6 5.6 0 0 0-5.6 5.6A5.1 5.1 0 1 0 12 16a5.1 5.1 0 1 0 5.6-8.4A5.6 5.6 0 0 0 12 2Z" />
                      <path d="M12 22V10m0 5 3-3m-3 2-3-3" />
                    </svg>
                    Mayor cuidado ambiental
                  </span>
                )}
              </span>
              <span className="basket-amount">
                <strong>{store.money(item.price)}</strong>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="product-actions">
        {limit && <p className="basket-hint">{limit}</p>}
        <button
          className="basket-primary"
          type="button"
          disabled={Boolean(limit)}
          onClick={() => store.add(selected)}
        >
          Agregar a mi lista <ShoppingBag size={19} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}

interface PurchaseTotals {
  totalCost: number
  savings: number
  totalCo2Grams: number
  score: number
  min: number
  max: number
}

function BasketResult({
  result,
  store,
  edit,
  settings,
  budget,
}: {
  settings: ReactNode
  result: OptimizationResult
  store: Store
  edit: () => void
  budget: number
}) {
  const [kept, setKept] = useState<string[]>([])
  const catalog = new Map(store.catalog.map((product) => [product.id, product]))
  if (
    result.originalCost !== store.total ||
    result.items.some((line) => !catalog.has(line.originalId) || !catalog.has(line.productId)) ||
    result.items.reduce(
      (sum, line) => sum + catalog.get(line.productId)!.price * line.quantity,
      0,
    ) !== result.totalCost
  ) {
    return (
      <>
        <p className="basket-warning" role="alert">
          El catálogo cambió. Revisa los productos de tu lista.
        </p>
        <button className="basket-primary" type="button" onClick={edit}>
          Ver mi lista
        </button>
      </>
    )
  }

  // Keep one choice per original line, even when two brands share a suggestion.
  const totals: PurchaseTotals = {
    totalCost: 0,
    savings: 0,
    totalCo2Grams: 0,
    score: 0,
    min: 0,
    max: 0,
  }
  const lines = result.items.map(({ originalId, productId, quantity }) => {
    const original = catalog.get(originalId)!
    const keep = kept.includes(originalId)
    const product = keep ? original : catalog.get(productId)!
    const range = carbonRange(product, store.catalog)
    totals.totalCost += product.price * quantity
    totals.totalCo2Grams += product.co2Grams * quantity
    totals.score += product.score * quantity
    totals.min += range.min * quantity
    totals.max += range.max * quantity
    return { original, product, quantity, keep, canChoose: originalId !== productId }
  })
  totals.score = Math.round(totals.score / store.count)
  totals.savings = store.total - totals.totalCost
  const warning = !result.feasible
    ? 'Tu presupuesto no alcanza para todos los productos de la lista.'
    : totals.totalCost > budget
      ? 'Las marcas elegidas superan el límite de ' +
        store.money(budget) +
        '. Revisa las marcas o edita tu lista.'
      : ''

  const selected = groupSelections(
    lines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
  )
  const issue =
    warning ||
    (selected.some((line) => line.quantity > maxQuantity)
      ? 'Puedes llevar hasta 20 unidades por marca. Conserva alguna de las marcas que elegiste.'
      : '')
  const changed = lines.some((line) => line.original.id !== line.product.id)
  return (
    <>
      <Summary result={totals} store={store} />
      {settings}
      <h3 className="purchase-list-title">Propuesta de compra</h3>
      <ul aria-label="Lista de compras" className="basket-lines">
        {lines.map(({ original, product, quantity, keep, canChoose }) => (
          <li className="basket-line basket-result-line" key={original.id}>
            <img src={store.photo(product)} alt="" width="52" height="52" />
            <div>
              <strong>
                {quantity} × {product.name}
              </strong>
              <small>
                {product.brand}, {product.size}
              </small>
              {canChoose && !keep && <span className="order-suggestion">Marca sugerida</span>}
            </div>
            <strong className="basket-amount">{store.money(product.price * quantity)}</strong>
            {canChoose && (
              <label className="order-brand">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={() =>
                    setKept((ids) =>
                      keep ? ids.filter((id) => id !== original.id) : [...ids, original.id],
                    )
                  }
                  aria-label={'Mantener ' + original.brand + ' para ' + original.name}
                />
                Mantener {original.brand}
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="order-actions">
        {issue && (
          <p className="basket-warning" role="alert">
            {issue}
          </p>
        )}
        <button
          type="button"
          disabled={Boolean(issue)}
          className="basket-primary"
          onClick={() => (changed ? store.applyProposal(selected) : store.openCart())}
        >
          {changed ? 'Aplicar a mi lista' : 'Ver mi lista'} <ArrowRight size={19} />
        </button>
      </div>
    </>
  )
}

function Summary({ result, store }: { result: PurchaseTotals; store: Store }) {
  const { score, min, max } = result
  return (
    <>
      <dl className="purchase-cost" aria-live="polite">
        <div className="purchase-saving">
          <dt>
            <PiggyBank size={25} />{' '}
            {result.savings < 0 ? 'Costo extra' : result.savings > 0 ? 'Ahorras' : 'Ahorro'}
          </dt>
          <dd>{store.money(Math.abs(result.savings))}</dd>
        </div>
        <div className="purchase-total">
          <dt>Total de la compra</dt>
          <dd>{store.money(result.totalCost)}</dd>
        </div>
      </dl>
      <dl className="purchase-impact">
        <div>
          <dt>
            <Leaf className="green-leaf" size={21} /> Sostenibilidad
          </dt>
          <dd>
            <ScoreValue score={score} />
          </dd>
        </div>
        <div>
          <dt>
            <Carbon size={21} /> Huella estimada
            <Hint label="Qué significa CO2e">
              La huella se mide en dióxido de carbono equivalente. El verde indica emisiones bajas
              frente a compras equivalentes, el naranja intermedias y el rojo altas.
            </Hint>
          </dt>
          <dd>
            <CarbonValue grams={result.totalCo2Grams} min={min} max={max} />
          </dd>
        </div>
      </dl>
    </>
  )
}

export interface Preferences {
  budget: string
  priority: Priority
}

function Settings({ value, apply }: { value: Preferences; apply: (value: Preferences) => void }) {
  const [budget, setBudget] = useState(value.budget)
  const [priority, setPriority] = useState(value.priority)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(budget)
    if (
      input.current?.validity.badInput ||
      !Number.isInteger(amount) ||
      amount < 0 ||
      amount > maxBudget
    ) {
      setError('Escribe un monto en pesos entre $0 y $10.000.000, sin decimales.')
      input.current?.focus()
      return
    }
    apply({ budget, priority })
  }

  return (
    <details
      className="purchase-prefs"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          setBudget(value.budget)
          setPriority(value.priority)
          setError('')
        }
      }}
    >
      <summary>
        <Sliders size={17} /> Preferencias <ChevronDown size={18} />
      </summary>
      <form className="basket-form" onSubmit={submit} noValidate>
        <label htmlFor={id + '-priority'}>¿Qué quieres priorizar?</label>
        <Select
          id={id + '-priority'}
          label="¿Qué quieres priorizar?"
          options={Object.entries(options)}
          value={priority}
          onChange={(value) => setPriority(value as Priority)}
        />
        <label htmlFor={id}>Presupuesto en pesos (opcional)</label>
        <input
          type="number"
          ref={input}
          id={id}
          step="1"
          min="0"
          max={maxBudget}
          inputMode="numeric"
          placeholder="Sin límite adicional"
          value={budget}
          onChange={(event) => {
            setBudget(event.target.value)
            setError('')
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? id + '-error' : undefined}
        />
        {error && (
          <small id={id + '-error'} role="alert" className="basket-hint">
            {error}
          </small>
        )}
        <button type="submit" className="basket-primary">
          Aplicar preferencias
        </button>
      </form>
    </details>
  )
}

function BasketEdit({
  store,
  beforeRemoval,
  review,
}: {
  store: Store
  beforeRemoval: () => void
  review: (order: OrderRequest) => void
}) {
  return (
    <>
      <ul className="basket-lines" aria-label="Productos de mi lista">
        {store.cart.map((line) => {
          const item = store.catalog.find((product) => product.id === line.productId)
          if (!item) return null
          const label = item.name + ' de ' + item.brand
          return (
            <li className="basket-line" key={line.productId}>
              <img src={store.photo(item)} alt="" width="52" height="52" />
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.brand}, {item.size}
                </small>
                <strong>{store.money(item.price * line.quantity)}</strong>
              </div>
              <div className="basket-stepper">
                <button
                  className="basket-icon-button"
                  type="button"
                  aria-label={'Quitar una unidad de ' + label}
                  onClick={() => {
                    if (line.quantity === 1) beforeRemoval()
                    store.add(item, -1)
                  }}
                >
                  <Minus size={16} />
                </button>
                <output aria-label={'Cantidad de ' + label}>{line.quantity}</output>
                <button
                  className="basket-icon-button"
                  type="button"
                  aria-label={'Agregar una unidad de ' + label}
                  disabled={line.quantity >= maxQuantity}
                  onClick={() => store.add(item)}
                >
                  <Plus size={16} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="order-actions">
        <div className="order-total">
          Total de mi lista <strong>{store.money(store.total)}</strong>
        </div>
        {store.offline ? (
          <p className="basket-warning" role="status">
            Podrás confirmar tu compra cuando recuperes la conexión.
          </p>
        ) : (
          <button
            type="button"
            className="basket-primary"
            onClick={() =>
              review({
                items: store.cart,
                expectedTotal: store.total,
                paymentMethod: 'cash-on-delivery',
              })
            }
          >
            Ir a pagar <ArrowRight size={19} />
          </button>
        )}
      </div>
    </>
  )
}

interface Suggestion {
  body: string
  attempt: number
  result?: OptimizationResult
  issue?: string
}

export default function BasketPanel({
  store,
  panel,
  close,
  preferences,
  savePreferences,
}: BasketPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const backdropPointer = useRef(false)
  const titleId = useId()
  const [suggestion, setSuggestion] = useState<Suggestion>()
  const [attempt, setAttempt] = useState(0)
  const product = typeof panel === 'string' ? null : panel
  const empty = store.cart.length === 0
  const [order, review] = useState<OrderRequest>()
  const [receipt, setReceipt] = useState<OrderReceipt>()
  const [busy, setBusy] = useState(false)
  const title = receipt
    ? 'Pedido confirmado'
    : order
      ? 'Revisa tu pedido'
      : product
        ? 'Elegir producto'
        : panel === 'optimize'
          ? 'Optimizar compra'
          : 'Mi lista'
  const budget =
    preferences.budget === '' ? store.total : Math.min(Number(preferences.budget), store.total)
  const requestBody =
    panel !== 'optimize' || empty || store.offline
      ? null
      : JSON.stringify({
          items: store.cart,
          budget,
          priority: preferences.priority,
        } satisfies OptimizationRequest)
  const current =
    suggestion?.body === requestBody && suggestion.attempt === attempt ? suggestion : undefined

  useEffect(() => {
    if (!requestBody) return
    const body = requestBody
    const controller = new AbortController()

    async function prepareSuggestion() {
      try {
        const response = await fetchApi('/api/v1/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (response.status === 429) {
          setSuggestion({ body, attempt, issue: 'Espera un momento antes de volver a intentarlo.' })
          return
        }
        if (!response.ok) throw new Error('Optimization failed')
        const result: OptimizationResult = await response.json()
        if (!controller.signal.aborted) setSuggestion({ body, attempt, result })
      } catch {
        if (!controller.signal.aborted) {
          setSuggestion({
            body,
            attempt,
            issue: 'No pudimos preparar tu propuesta. Tus productos siguen en la lista.',
          })
        }
      }
    }

    void prepareSuggestion()
    return () => controller.abort()
  }, [requestBody, attempt])

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const origin = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    dialog.current?.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [title, product?.id, attempt])

  function showSuggestion() {
    setAttempt((last) => last + 1)
  }

  return (
    <dialog
      className="basket-panel"
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
      onPointerDown={(event) => {
        backdropPointer.current = isBackdrop(event)
      }}
      onClick={(event) => {
        if (!busy && backdropPointer.current && isBackdrop(event)) close()
        backdropPointer.current = false
      }}
    >
      <div className="basket-panel-content">
        <header className="basket-panel-header">
          <h2 id={titleId} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button
            className="basket-icon-button"
            type="button"
            aria-label="Cerrar"
            disabled={busy}
            onClick={close}
          >
            <X size={21} />
          </button>
        </header>
        {receipt ? (
          <Confirmation receipt={receipt} close={close} />
        ) : order ? (
          <Review
            store={store}
            order={order}
            busy={busy}
            setBusy={setBusy}
            back={() => review(undefined)}
            finish={(value) => {
              setReceipt(value)
              store.completeOrder()
            }}
          />
        ) : product ? (
          <ProductDetails key={product.id} store={store} product={product} />
        ) : empty ? (
          <div className="basket-empty">
            <ShoppingBag size={32} />
            <h3>Aún no tienes productos en tu lista</h3>
            <button type="button" className="basket-primary" onClick={close}>
              Explorar productos
            </button>
          </div>
        ) : panel === 'cart' ? (
          <BasketEdit
            store={store}
            beforeRemoval={() => heading.current?.focus({ preventScroll: true })}
            review={review}
          />
        ) : store.offline ? (
          <p className="basket-warning" role="status">
            Conéctate a internet para optimizar tu compra.
          </p>
        ) : current?.issue ? (
          <>
            <p role="alert" className="basket-warning">
              {current.issue}
            </p>
            <button type="button" className="basket-primary" onClick={showSuggestion}>
              Volver a intentar
            </button>
          </>
        ) : current?.result ? (
          <BasketResult
            result={current.result}
            budget={budget}
            store={store}
            edit={store.openCart}
            settings={
              <Settings
                value={preferences}
                apply={(next) => {
                  savePreferences(next)
                  showSuggestion()
                }}
              />
            }
          />
        ) : (
          <p role="status" className="purchase-pending">
            Preparando tu propuesta...
          </p>
        )}
      </div>
    </dialog>
  )
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent, ReactNode } from 'react'
import type { OptimizationRequest, OptimizationResult } from '@liquiverde/shared'
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Leaf,
  Minus,
  Pencil,
  PiggyBank,
  Plus,
  ShoppingBag,
  Sliders,
  X,
} from '../icons'
import type { Item, Store } from '../store'
import { fetchApi } from '../api'
import Hint from './Hint'
import { groupSelections } from './groupSelections'
import { Carbon, Indicators, footprint } from './Impact'
import './basket.css'

interface BasketPanelProps {
  store: Store
  panel: Item | 'cart'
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
          <Indicators score={selected.score} co2Grams={selected.co2Grams} />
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
                <Indicators score={item.score} co2Grams={item.co2Grams} />
              </span>
              <span className="basket-amount">
                <strong>{store.money(item.price)}</strong>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {limit && <p className="basket-hint">{limit}</p>}
      <button
        className="basket-primary"
        type="button"
        disabled={Boolean(limit)}
        onClick={() => {
          store.add(selected)
          store.openCart()
        }}
      >
        Agregar a mi lista <ShoppingBag size={19} aria-hidden="true" />
      </button>
    </>
  )
}

function BasketResult({
  result,
  store,
  edit,
  settings,
}: {
  settings: ReactNode
  result: OptimizationResult
  store: Store
  edit: () => void
}) {
  const catalog = new Map(store.catalog.map((product) => [product.id, product]))
  const items = groupSelections(result.items)
  const schedule = new Map<string, OptimizationResult['plan'][number]>()
  for (const line of result.plan) {
    const key = line.week + ':' + line.productId
    const existing = schedule.get(key)
    schedule.set(
      key,
      existing
        ? {
            ...existing,
            quantity: existing.quantity + line.quantity,
            cost: existing.cost + line.cost,
          }
        : line,
    )
  }
  const plan = [...schedule.values()].sort((first, second) => first.week - second.week)
  const planTotal = plan.reduce((total, line) => total + line.cost, 0)

  if (
    result.items.some((line) => !catalog.has(line.originalId) || !catalog.has(line.productId)) ||
    plan.some((line) => !catalog.has(line.productId))
  ) {
    return (
      <>
        <p className="basket-warning" role="alert">
          El catálogo cambió. Vuelve a calcular tu lista.
        </p>
        <button className="basket-primary" type="button" onClick={edit}>
          Editar mi lista
        </button>
      </>
    )
  }

  return (
    <>
      {!result.feasible && (
        <p className="basket-warning">
          Tu presupuesto no alcanza para todos los productos de la lista.
        </p>
      )}

      <Summary result={result} store={store} />
      {settings}
      <h3 className="purchase-list-title">Productos sugeridos</h3>
      <ul aria-label="Lista de compras" className="basket-lines">
        {items.map(({ productId, quantity }) => {
          const product = catalog.get(productId)!
          return (
            <li className="basket-line basket-result-line" key={product.id}>
              <img src={store.photo(product)} alt="" width="52" height="52" />
              <div>
                <strong>
                  {quantity} × {product.name}
                </strong>
                <small>
                  {product.brand}, {product.size}
                </small>
              </div>
              <strong className="basket-amount">{store.money(product.price * quantity)}</strong>
            </li>
          )
        })}
      </ul>
      {plan.length > 0 && (
        <details className="basket-disclosure">
          <summary>
            <CalendarDays size={18} aria-hidden="true" /> Plan de compra por semana
          </summary>
          <p>
            Total estimado para las cuatro semanas <strong>{store.money(planTotal)}</strong>
          </p>
          <ul className="basket-plan">
            {plan.map((line) => {
              const product = catalog.get(line.productId)!
              return (
                <li key={line.week + ':' + line.productId}>
                  <strong>Semana {line.week}</strong>
                  <span>
                    {line.quantity} × {product.name} de {product.brand}
                  </span>
                  <strong>{store.money(line.cost)}</strong>
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </>
  )
}

function Summary({ result, store }: { result: OptimizationResult; store: Store }) {
  const points = result.items.reduce((sum, line) => sum + line.score * line.quantity, 0)
  const units = result.items.reduce((sum, line) => sum + line.quantity, 0)
  const score = Math.round(points / units)

  return (
    <>
      <dl className="purchase-cost">
        <div className="purchase-saving">
          <dt>
            <PiggyBank size={25} /> {result.savings > 0 ? 'Ahorras' : 'Ahorro'}
          </dt>
          <dd>{store.money(result.savings)}</dd>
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
            {score}
            <span>/100</span>
          </dd>
        </div>
        <div>
          <dt>
            <Carbon size={21} /> Huella estimada
            <Hint label="Qué significa CO2e">
              La huella de carbono se expresa en dióxido de carbono equivalente.
            </Hint>
          </dt>
          <dd>{footprint(result.totalCo2Grams)}</dd>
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
        <select
          id={id + '-priority'}
          value={priority}
          onChange={(event) => setPriority(event.target.value as Priority)}
        >
          {Object.entries(options).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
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
  suggest,
}: {
  store: Store
  beforeRemoval: () => void
  suggest: () => void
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
      <p className="basket-total">
        <strong>Total de mi lista</strong> <strong>{store.money(store.total)}</strong>
      </p>
      {store.offline ? (
        <p className="basket-warning" role="status">
          Podrás ver tu sugerencia cuando recuperes la conexión.
        </p>
      ) : (
        <button type="button" className="basket-primary" onClick={suggest}>
          Ver lista sugerida <ArrowRight size={19} />
        </button>
      )}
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
  const [editing, setEditing] = useState(false)
  const [suggestion, setSuggestion] = useState<Suggestion>()
  const [attempt, setAttempt] = useState(0)
  const product = panel === 'cart' ? null : panel
  const empty = store.cart.length === 0
  const title = product ? 'Compara alternativas' : 'Mi lista'
  const requestBody =
    product || editing || empty || store.offline
      ? null
      : JSON.stringify({
          items: store.cart,
          budget:
            preferences.budget === ''
              ? store.total
              : Math.min(Number(preferences.budget), store.total),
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
            issue: 'No pudimos preparar tu sugerencia. Tus productos siguen en la lista.',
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
  }, [title, product?.id, attempt, editing])

  function showSuggestion() {
    setEditing(false)
    setAttempt((last) => last + 1)
  }

  return (
    <dialog
      className="basket-panel"
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onPointerDown={(event) => {
        backdropPointer.current = isBackdrop(event)
      }}
      onClick={(event) => {
        if (backdropPointer.current && isBackdrop(event)) close()
        backdropPointer.current = false
      }}
    >
      <div className="basket-panel-content">
        <header className="basket-panel-header">
          <h2 id={titleId} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button className="basket-icon-button" type="button" aria-label="Cerrar" onClick={close}>
            <X size={21} />
          </button>
        </header>
        {!product && !empty && !store.offline && (
          <div className="purchase-tabs">
            <button
              type="button"
              aria-pressed={!editing}
              onClick={() => {
                if (editing) showSuggestion()
              }}
            >
              Sugerencia
            </button>
            <button type="button" aria-pressed={editing} onClick={() => setEditing(true)}>
              <Pencil size={15} /> Editar mi lista
            </button>
          </div>
        )}
        {product ? (
          <ProductDetails key={product.id} store={store} product={product} />
        ) : empty ? (
          <div className="basket-empty">
            <ShoppingBag size={32} />
            <h3>Aún no tienes productos en tu lista</h3>
            <button type="button" className="basket-primary" onClick={close}>
              Explorar productos
            </button>
          </div>
        ) : editing || store.offline ? (
          <BasketEdit
            store={store}
            beforeRemoval={() => heading.current?.focus({ preventScroll: true })}
            suggest={showSuggestion}
          />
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
            store={store}
            edit={() => setEditing(true)}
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
            Preparando tu lista...
          </p>
        )}
      </div>
    </dialog>
  )
}

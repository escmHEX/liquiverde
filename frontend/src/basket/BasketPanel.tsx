import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import type { OptimizationRequest, OptimizationResult } from '@liquiverde/shared'
import { ArrowRight, CalendarDays, Leaf, Minus, Plus, ShoppingBag, X } from '../icons'
import type { Item, Store } from '../store'
import { fetchApi } from '../api'
import Hint from './Hint'
import { groupSelections } from './groupSelections'
import './basket.css'

interface BasketPanelProps {
  store: Store
  panel: Item | 'cart'
  close: () => void
}

const maxQuantity = 20
const maxDistinctProducts = 20
const maxBudget = 10_000_000
const numbers = new Intl.NumberFormat('es-CL')
const options = {
  savings: 'Menor precio',
  balanced: 'Equilibrar precio y sostenibilidad',
  sustainability: 'Mayor puntaje de sostenibilidad',
}
type Priority = keyof typeof options

function grams(amount: number) {
  return numbers.format(amount) + ' g de CO2e'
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
          <span className="basket-score">
            <Leaf size={16} aria-hidden="true" /> {selected.score}/100 en sostenibilidad
          </span>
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
                <small>{item.score}/100 en sostenibilidad</small>
                <small>Huella estimada de {grams(item.co2Grams)}</small>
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
}: {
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

      <dl className="basket-result-summary">
        <div>
          <dt>Total</dt>
          <dd className="basket-result-total">{store.money(result.totalCost)}</dd>
        </div>
        <div>
          <dt>
            Huella estimada{' '}
            <Hint label="Qué significa CO2e">
              Las emisiones de tu compra se expresan en gramos de dióxido de carbono equivalente.
            </Hint>
          </dt>
          <dd>{grams(result.totalCo2Grams)}</dd>
        </div>
      </dl>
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

      <button className="basket-primary" type="button" onClick={edit}>
        Editar mi lista
      </button>
    </>
  )
}

export default function BasketPanel({ store, panel, close }: BasketPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const budgetInput = useRef<HTMLInputElement>(null)
  const backdropPointer = useRef(false)
  const request = useRef<AbortController | null>(null)
  const titleId = useId()
  const budgetId = useId()
  const hintId = useId()
  const [budget, setBudget] = useState('')
  const [priority, setPriority] = useState<Priority>('savings')
  const [result, setResult] = useState<OptimizationResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [issue, setIssue] = useState('')
  const [budgetError, setBudgetError] = useState('')
  const product = panel === 'cart' ? null : panel
  const title = product
    ? 'Compara alternativas'
    : result
      ? result.feasible
        ? 'Tu lista de compras'
        : 'Lista de compras'
      : 'Mi lista'

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const origin = document.activeElement
    element.showModal()
    return () => {
      request.current?.abort()
      request.current = null
      element.close()
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    dialog.current?.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [title, product?.id])

  async function optimize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || store.cart.length === 0) return
    const limit = budget === '' ? store.total : Number(budget)
    if (
      budgetInput.current?.validity.badInput ||
      !Number.isInteger(limit) ||
      limit < 0 ||
      limit > maxBudget
    ) {
      setBudgetError('Escribe un monto en pesos entre $0 y $10.000.000, sin decimales.')
      budgetInput.current?.focus()
      return
    }

    setBudgetError('')
    setIssue('')
    setLoading(true)
    const controller = new AbortController()
    request.current = controller
    const body: OptimizationRequest = { items: store.cart, budget: limit, priority }
    try {
      const response = await fetchApi('/api/v1/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      if (response.status === 429) {
        setIssue('Espera un momento antes de volver a intentarlo.')
        return
      }
      if (!response.ok) throw new Error('Optimization failed')
      const next: OptimizationResult = await response.json()
      if (!controller.signal.aborted) setResult(next)
    } catch {
      if (!controller.signal.aborted)
        setIssue('No pudimos actualizar tu lista. Inténtalo de nuevo.')
    } finally {
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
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
            <X size={21} aria-hidden="true" />
          </button>
        </header>

        {product ? (
          <ProductDetails key={product.id} store={store} product={product} />
        ) : result ? (
          <BasketResult result={result} store={store} edit={() => setResult(null)} />
        ) : store.cart.length === 0 ? (
          <div className="basket-empty">
            <ShoppingBag size={32} aria-hidden="true" />
            <h3>Aún no tienes productos en tu lista</h3>
            <button className="basket-primary" type="button" onClick={close}>
              Explorar productos
            </button>
          </div>
        ) : (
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
                        disabled={loading}
                        onClick={() => {
                          if (line.quantity === 1) heading.current?.focus({ preventScroll: true })
                          store.add(item, -1)
                        }}
                      >
                        <Minus size={16} aria-hidden="true" />
                      </button>
                      <output aria-label={'Cantidad de ' + label}>{line.quantity}</output>
                      <button
                        className="basket-icon-button"
                        type="button"
                        aria-label={'Agregar una unidad de ' + label}
                        disabled={loading || line.quantity >= maxQuantity}
                        onClick={() => store.add(item)}
                      >
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>

            <p className="basket-total">
              <strong>Total de mi lista</strong> <strong>{store.money(store.total)}</strong>
            </p>

            <form className="basket-form" onSubmit={optimize} noValidate>
              <fieldset disabled={loading}>
                <legend>Presupuesto y preferencias</legend>
                <label htmlFor={budgetId}>Presupuesto en pesos</label>
                <input
                  type="number"
                  inputMode="numeric"
                  id={budgetId}
                  ref={budgetInput}
                  min={0}
                  max={maxBudget}
                  step={1}
                  value={budget}
                  aria-invalid={budgetError ? true : undefined}
                  aria-describedby={hintId}
                  onChange={(event) => {
                    setBudget(event.target.value)
                    setBudgetError('')
                  }}
                />
                <small className="basket-hint" id={hintId} role={budgetError ? 'alert' : undefined}>
                  {budgetError || 'Opcional.'}
                </small>
                <label htmlFor={budgetId + '-priority'}>¿Qué quieres priorizar?</label>
                <select
                  id={budgetId + '-priority'}
                  value={priority}
                  onChange={(event) => setPriority(event.target.value as Priority)}
                >
                  {Object.entries(options).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </fieldset>
              {issue && (
                <p className="basket-warning" role="alert">
                  {issue}
                </p>
              )}
              {loading && (
                <p className="basket-hint" role="status">
                  Preparando tu lista...
                </p>
              )}
              <button className="basket-primary" type="submit" disabled={loading}>
                {loading ? 'Calculando...' : 'Optimizar mi lista'}{' '}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>
          </>
        )}
      </div>
    </dialog>
  )
}

import { useState } from 'react'
import type { OrderReceipt, OrderRequest } from '@liquiverde/shared'
import { fetchApi } from '../api'
import { ShoppingBag, Pencil } from '../icons'
import { money, photo, type Store } from '../store'
import './checkout.css'

interface ReviewProps {
  order: OrderRequest
  store: Store
  busy: boolean
  setBusy: (value: boolean) => void
  back: () => void
  finish: (receipt: OrderReceipt) => void
}

// Keep the same key when a response is lost and the customer retries this review.
function orderKey() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(
    bytes,
    (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0'),
  ).join('')
}

export function Review({ order, store, busy, setBusy, back, finish }: ReviewProps) {
  const [key] = useState(orderKey)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  async function confirm() {
    if (busy || changed || store.offline) return
    setBusy(true)
    setError('')
    try {
      const response = await fetchApi('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify(order),
      })
      if (response.status === 409 || response.status === 400) {
        setChanged(true)
        setError(
          'El catálogo cambió. Actualiza la página y revisa los productos antes de confirmar.',
        )
        return
      }
      if (response.status === 429) {
        setError('Espera un momento antes de volver a confirmar.')
        return
      }
      if (!response.ok) throw new Error('Order unavailable')
      const receipt: OrderReceipt = await response.json()
      if (
        !receipt.orderNumber ||
        receipt.total !== order.expectedTotal ||
        receipt.paymentMethod !== order.paymentMethod
      )
        throw new Error('Invalid receipt')
      finish(receipt)
    } catch {
      setError('No pudimos confirmar el pedido. Tu lista sigue disponible. Vuelve a intentarlo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="order-back" disabled={busy} onClick={back}>
        <Pencil size={16} />
        Volver a mi lista
      </button>
      <ul aria-label="Productos del pedido" className="basket-lines">
        {order.items.map(({ productId, quantity }) => {
          const product = store.catalog.find((item) => item.id === productId)!
          return (
            <li className="basket-line basket-result-line" key={productId}>
              <img width="52" height="52" src={photo(product)} alt="" />
              <div>
                <strong>
                  {quantity} × {product.name}
                </strong>
                <small>
                  {product.brand}, {product.size}
                </small>
              </div>
              <strong className="basket-amount">{money(quantity * product.price)}</strong>
            </li>
          )
        })}
      </ul>
      <div className="order-payment">
        <ShoppingBag size={23} />
        <div>
          <strong>Pago contra entrega</strong>
          <p>Pagas al recibir tu compra.</p>
        </div>
      </div>
      <div className="order-actions">
        {store.offline ? (
          <p role="status" className="basket-warning">
            Conéctate a internet para confirmar el pedido.
          </p>
        ) : (
          error && (
            <p role="alert" className="basket-warning">
              {error}
            </p>
          )
        )}
        <div className="order-total">
          Total a pagar <strong>{money(order.expectedTotal)}</strong>
        </div>
        <button
          type="button"
          className="basket-primary"
          disabled={busy || store.offline || changed}
          onClick={confirm}
        >
          {busy ? 'Confirmando...' : 'Confirmar pedido'}
        </button>
      </div>
    </>
  )
}

export function Confirmation({ receipt, close }: { receipt: OrderReceipt; close: () => void }) {
  return (
    <div className="order-receipt">
      <svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="currentColor" />
        <path
          d="m6.5 12 3.5 3.5 7.5-7.5"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <h3>Gracias por tu compra</h3>
      <p>Número de pedido</p>
      <strong className="order-number">{receipt.orderNumber}</strong>
      <div className="order-total">
        Pago contra entrega <strong>{money(receipt.total)}</strong>
      </div>
      <button type="button" className="basket-primary" onClick={close}>
        Seguir comprando
      </button>
    </div>
  )
}

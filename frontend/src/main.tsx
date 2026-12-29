import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { money, photo, type Item, type Store } from './store'
import './base.css'
import './registerWorker'
import Market from './catalog/Market'
import { useCatalog } from './catalog/useCatalog'
import BasketPanel, { type Preferences } from './basket/BasketPanel'

interface BasketEntry {
  item: Item
  options: Item[]
  quantity: number
}

interface Detail {
  item: Item
  options: Item[]
}

function Shop() {
  const { groups, ...catalogState } = useCatalog()
  const [preferences, savePreferences] = useState<Preferences>({ budget: '', priority: 'balanced' })
  const [basket, setBasket] = useState<BasketEntry[]>([])
  const [panel, setPanel] = useState<Detail | 'cart' | 'optimize' | null>(null)
  const [notice, setNotice] = useState<{ product: string } | null>(null)

  const catalog = useMemo(() => {
    const byId = new Map<string, Item>()
    for (const line of basket) {
      for (const option of line.options) byId.set(option.id, option)
    }
    if (panel && typeof panel !== 'string') {
      for (const option of panel.options) byId.set(option.id, option)
    }
    for (const group of groups) {
      for (const option of group.products) byId.set(option.id, option)
    }
    // Keep the displayed basket price stable and retain all optimizer choices
    // without caching the pages the user has browsed.
    for (const line of basket) byId.set(line.item.id, line.item)
    return [...byId.values()]
  }, [basket, groups, panel])
  const cart = basket.map(({ item, quantity }) => ({ productId: item.id, quantity }))

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function optionsFor(item: Item) {
    return catalog.filter((option) => option.groupId === item.groupId)
  }

  function add(item: Item, delta = 1) {
    const existing = basket.find((line) => line.item.id === item.id)
    const quantity = (existing?.quantity ?? 0) + delta
    if (quantity > 20 || quantity < 0 || (!existing && (quantity === 0 || basket.length >= 20)))
      return

    if (!existing) setBasket([...basket, { item, quantity, options: optionsFor(item) }])
    else if (quantity === 0) setBasket(basket.filter((line) => line !== existing))
    else setBasket(basket.map((line) => (line === existing ? { ...line, quantity } : line)))

    if (panel && typeof panel !== 'string') {
      setPanel(null)
      setNotice({ product: item.name.charAt(0).toLocaleLowerCase('es-CL') + item.name.slice(1) })
    }
  }

  function open(next: Item | 'cart') {
    setNotice(null)
    setPanel(next === 'cart' ? next : { item: next, options: optionsFor(next) })
  }

  const store: Store = {
    ...catalogState,
    catalog,
    cart,
    optimizeCart: () => {
      setNotice(null)
      setPanel('optimize')
    },
    applyProposal: (items) => {
      setBasket(
        items.map(({ productId, quantity }) => {
          const item = catalog.find((product) => product.id === productId)!
          return { item, quantity, options: optionsFor(item) }
        }),
      )
      open('cart')
    },
    completeOrder: () => setBasket([]),
    money,
    photo,
    show: open,
    openCart: () => open('cart'),
    add,
    count: cart.reduce((sum, item) => sum + item.quantity, 0),
    total: basket.reduce((sum, line) => sum + line.quantity * line.item.price, 0),
  }

  return (
    <>
      <Market {...store} />

      <div role="status" aria-live="polite" className="shop-notice">
        {notice && (
          <span>
            Agregaste <strong>{notice.product}</strong> a tu lista.{' '}
            <button type="button" onClick={store.openCart}>
              Ver mi lista
            </button>
          </span>
        )}
      </div>
      {panel && (
        <BasketPanel
          store={store}
          preferences={preferences}
          savePreferences={savePreferences}
          panel={typeof panel === 'string' ? panel : panel.item}
          close={() => setPanel(null)}
        />
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<Shop />)

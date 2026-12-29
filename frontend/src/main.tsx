import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { BasketItem } from '@liquiverde/shared'
import { indexCatalog, money, type Item, type Store } from './store'
import './base.css'
import Market from './catalog/Market'
import BasketPanel from './basket/BasketPanel'

function Shop({ catalog }: { catalog: Item[] }) {
  const index = useMemo(() => indexCatalog(catalog), [catalog])
  const [cart, setCart] = useState<BasketItem[]>([])
  const [panel, setPanel] = useState<Item | 'cart' | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [notice, setNotice] = useState<{ text: string } | null>(null)
  const products = useMemo(() => index.filter(search, category), [index, search, category])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function add(item: Item, delta = 1) {
    const existing = cart.find((line) => line.productId === item.id)
    const quantity = (existing?.quantity ?? 0) + delta
    if (quantity > 20 || quantity < 0 || (!existing && cart.length >= 20)) return
    if (!existing) setCart([...cart, { productId: item.id, quantity }])
    else if (quantity === 0) setCart(cart.filter((line) => line !== existing))
    else setCart(cart.map((line) => (line === existing ? { ...line, quantity } : line)))
    if (!panel)
      setNotice({ text: 'Agregaste ' + item.name.toLocaleLowerCase('es-CL') + ' a tu lista.' })
  }
  function open(next: Item | 'cart') {
    setNotice(null)
    setPanel(next)
  }
  const store: Store = {
    catalog,
    cart,
    products,
    search,
    setSearch,
    category,
    setCategory,
    categories: index.categories,
    money,
    photo: index.photo,

    show: open,
    openCart: () => open('cart'),
    add,
    count: cart.reduce((sum, item) => sum + item.quantity, 0),
    total: cart.reduce(
      (sum, line) => sum + line.quantity * index.byId.get(line.productId)!.price,
      0,
    ),
  }
  return (
    <>
      <Market {...store} />

      <div role="status" aria-live="polite" className="shop-notice">
        {notice && (
          <span>
            {notice.text}{' '}
            <button type="button" onClick={store.openCart}>
              Ver mi lista
            </button>
          </span>
        )}
      </div>
      {panel && <BasketPanel store={store} panel={panel} close={() => setPanel(null)} />}
    </>
  )
}

function App() {
  const [catalog, setCatalog] = useState<Item[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 12000)
    let current = true
    async function load() {
      try {
        const response = await fetch('/api/v1/products', { signal: controller.signal })
        if (!response.ok) throw new Error('Catalog request failed')
        const products: Item[] = await response.json()
        if (current) setCatalog(products)
      } catch {
        if (current) setFailed(true)
      } finally {
        window.clearTimeout(timer)
      }
    }
    void load()
    return () => {
      current = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [attempt])

  if (catalog?.length) return <Shop catalog={catalog} />
  return (
    <main className="shop-message">
      <h1>LiquiVerde</h1>
      <p role={failed ? 'alert' : 'status'}>
        {failed
          ? 'No pudimos cargar los productos.'
          : catalog
            ? 'No hay productos disponibles en este momento.'
            : 'Cargando productos...'}
      </p>
      {(failed || catalog) && (
        <button
          type="button"
          onClick={() => {
            setFailed(false)
            setCatalog(null)
            retry((value) => value + 1)
          }}
        >
          Volver a intentar
        </button>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

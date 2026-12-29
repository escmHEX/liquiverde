import { useEffect, useRef } from 'react'
import { ArrowDown, ArrowRight, Leaf, Plus, Search, ShoppingBag, X } from '../icons'
import haul from '../assets/haul.webp'
import type { Item, Store } from '../store'
import StoresButton from '../stores/StoresButton'
import BarcodeLookup from './BarcodeLookup'
import './market.css'
import MarketFooter from './MarketFooter'
import { Indicators } from '../basket/Impact'

// Keep the first, last and nearby pages accessible without rendering a long list.
function pageLinks(page: number, last: number): (number | null)[] {
  const start = Math.max(2, Math.min(page - 1, last - 3))
  const end = Math.min(last - 1, start + 2)
  const links: (number | null)[] = [1]
  if (start > 2) links.push(null)
  for (let i = start; i <= end; i++) links.push(i)
  if (end < last - 1) links.push(null)
  links.push(last)
  return links
}

const barcodePattern = /^[0-9]{8,14}$/

function ProductCard({ item, store, eager }: { item: Item; store: Store; eager: boolean }) {
  const quantity = store.cart.find((line) => line.productId === item.id)?.quantity ?? 0
  const atLimit = quantity >= 20 || (quantity === 0 && store.cart.length >= 20)
  const productLabel = `${item.name} de ${item.brand}`

  return (
    <article className="market-card">
      <button
        className="market-product-photo"
        type="button"
        onClick={() => store.show(item)}
        aria-label={`Comparar marcas de ${productLabel}`}
      >
        <span className="market-compare-tag">Comparar marcas</span>
        <img
          src={store.photo(item)}
          alt=""
          width="312"
          height="312"
          loading={eager ? 'eager' : 'lazy'}
        />
      </button>
      <div className="market-card-body">
        <span className="market-product-brand">{item.brand}</span>
        <h3>{item.name}</h3>
        <span className="market-product-size">{item.size}</span>
        <Indicators score={item.score} co2Grams={item.co2Grams} />
        <div className="market-card-price">
          <strong>{store.money(item.price)}</strong>
          {quantity > 0 && <small>{quantity} en tu lista</small>}
        </div>
        <button
          className="market-add"
          type="button"
          onClick={() => store.add(item)}
          disabled={atLimit}
          aria-label={`Agregar ${productLabel} a la lista`}
        >
          {!atLimit && <Plus aria-hidden="true" size={18} />}
          {atLimit ? 'Límite alcanzado' : 'Agregar'}
        </button>
      </div>
    </article>
  )
}

export default function Market(s: Store) {
  const searchInput = useRef<HTMLInputElement>(null)
  const productsHeading = useRef<HTMLHeadingElement>(null)
  const moveToProducts = useRef(false)
  const query = s.search.trim()
  const lastPage = Math.ceil(s.totalProducts / s.pageSize)
  useEffect(() => {
    if (s.loading) return
    if (moveToProducts.current) {
      moveToProducts.current = false
      goToProducts()
    } else if (location.hash === '#store-footer' && !query && !s.category && s.page === 1) {
      document.getElementById('store-footer')?.scrollIntoView({ block: 'end' })
      history.replaceState(history.state, '', location.pathname + location.search)
    }
  }, [s.loading, query, s.category, s.page])
  const filtered = Boolean(query || s.category)
  const barcode =
    !s.offline &&
    s.products.length === 0 &&
    !s.category &&
    barcodePattern.test(query) &&
    !s.catalog.some((item) => item.barcode === query)
  const resultTitle = query ? 'Resultados de búsqueda' : s.category || 'Productos para tu lista'
  const listLabel = `Mi lista, ${s.count} ${s.count === 1 ? 'unidad' : 'unidades'}`

  function goToProducts() {
    productsHeading.current?.focus({ preventScroll: true })
    productsHeading.current?.scrollIntoView({ block: 'start' })
  }

  function reset() {
    s.setSearch('')
    s.setCategory('')
  }

  return (
    <div className="market">
      <header className="market-header">
        <div className="market-wrap market-header-row">
          <button
            className="market-brand"
            type="button"
            onClick={() => {
              reset()
              window.scrollTo(0, 0)
            }}
            aria-label="LiquiVerde, inicio"
          >
            <span>
              <Leaf size={25} aria-hidden="true" strokeWidth={2.5} />
            </span>
            LiquiVerde
          </button>
          <form
            className="market-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              goToProducts()
            }}
          >
            <input
              ref={searchInput}
              type="search"
              maxLength={120}
              aria-label="Escribe el nombre de un producto, código o categoría"
              placeholder="Escribe el nombre de un producto, código o categoría"
              value={s.search}
              onChange={(event) => s.setSearch(event.target.value)}
            />
            {s.search && (
              <button
                className="market-search-end"
                type="button"
                onClick={() => {
                  s.setSearch('')
                  searchInput.current?.focus()
                }}
                aria-label="Borrar búsqueda"
              >
                <X size={19} aria-hidden="true" />
              </button>
            )}
            <button className="market-search-submit" type="submit" aria-label="Buscar">
              <Search size={21} strokeWidth={2.7} />
            </button>
          </form>
          <div className="market-actions">
            <StoresButton offline={s.offline} />
            <button
              className="market-list-button"
              type="button"
              onClick={s.openCart}
              aria-label={listLabel}
            >
              <ShoppingBag size={21} aria-hidden="true" />
              <span>Mi lista</span>
              <strong>{s.count}</strong>
            </button>
          </div>
        </div>
      </header>
      {s.offline && (
        <div className="offline-info" role="status">
          <strong>Sin conexión.</strong>{' '}
          {s.offlineSince && (
            <>
              Catálogo actualizado el{' '}
              <time dateTime={new Date(s.offlineSince).toISOString()}>
                {new Date(s.offlineSince).toLocaleString('es-CL', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>{' '}
            </>
          )}
          <button type="button" onClick={s.retry}>
            Reconectar
          </button>
        </div>
      )}
      <nav className="market-categories" aria-label="Categorías de productos">
        <div className="market-wrap market-categories-row">
          <button type="button" aria-pressed={!s.category} onClick={() => s.setCategory('')}>
            Todos
          </button>
          {s.categories.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={s.category === category}
              onClick={() => s.setCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </nav>
      <main className="market-wrap market-main">
        {!filtered && (
          <section className="market-hero" aria-labelledby="market-title">
            <img src={haul} width="1983" height="793" alt="" fetchPriority="high" />
            <div className="market-hero-copy">
              <h1 id="market-title">¿Cuánto puedes ahorrar?</h1>
              <p>Agrega tus productos para ver el ahorro y la huella de carbono de tu compra.</p>
              <button className="market-primary" type="button" onClick={goToProducts}>
                Explorar productos <ArrowDown size={17} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
        <section className="market-products" aria-labelledby="market-products-title">
          <div className="market-products-head">
            <div>
              {filtered ? (
                <h1 id="market-products-title" ref={productsHeading} tabIndex={-1}>
                  {resultTitle}
                </h1>
              ) : (
                <h2 id="market-products-title" ref={productsHeading} tabIndex={-1}>
                  {resultTitle}
                </h2>
              )}
              {query && !s.loading && !s.loadError && (
                <p role="status">
                  {s.totalProducts === 1 ? '1 resultado' : `${s.totalProducts} resultados`} para{' '}
                  <bdi>{query}</bdi>
                </p>
              )}
            </div>
            {filtered ? (
              <button
                type="button"
                className="market-clear"
                onClick={() => {
                  reset()
                  searchInput.current?.focus()
                }}
              >
                Limpiar filtros <X size={15} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="market-clear" onClick={s.openCart}>
                Ver mi lista <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          {s.loading ? (
            <p className="market-loading" role="status">
              Cargando productos...
            </p>
          ) : s.loadError ? (
            <div className="market-empty">
              <p role="alert">
                {s.offline ? 'Conéctate a internet para descargar el catálogo.' : s.loadError}
              </p>
              <button type="button" className="market-primary" onClick={s.retry}>
                Volver a intentar
              </button>
            </div>
          ) : s.products.length > 0 ? (
            <div className="market-grid">
              {s.products.map((item, index) => (
                <ProductCard key={item.id} item={item} store={s} eager={index < 5} />
              ))}
            </div>
          ) : (
            <div className="market-empty">
              <Search size={31} aria-hidden="true" />
              <h2>{barcode ? 'Este código no está en el catálogo' : 'No encontramos productos'}</h2>
              {barcode ? (
                <BarcodeLookup key={query} code={query} />
              ) : (
                <p>
                  {s.category
                    ? 'Elige otra categoría o cambia tu búsqueda.'
                    : 'Busca por nombre, marca o código de barras.'}
                </p>
              )}
              {filtered && (
                <button
                  type="button"
                  className={barcode ? 'market-clear' : 'market-primary'}
                  onClick={reset}
                >
                  Ver todos los productos
                </button>
              )}
            </div>
          )}
          {lastPage > 1 && (
            <nav className="market-pages" aria-label="Páginas de productos">
              {pageLinks(s.page, lastPage).map((n, index) =>
                n === null ? (
                  <span key={'gap' + index} aria-hidden="true">
                    ...
                  </span>
                ) : (
                  <button
                    type="button"
                    key={n}
                    aria-label={'Página ' + n}
                    aria-current={n === s.page ? 'page' : undefined}
                    onClick={() => {
                      if (n === s.page) return
                      moveToProducts.current = true
                      s.setPage(n)
                    }}
                  >
                    {n}
                  </button>
                ),
              )}
            </nav>
          )}
        </section>
      </main>
      <MarketFooter
        onSearch={() => {
          searchInput.current?.focus({ preventScroll: true })
          searchInput.current?.scrollIntoView({ block: 'center' })
          searchInput.current?.select()
        }}
        onList={s.openCart}
      />
    </div>
  )
}

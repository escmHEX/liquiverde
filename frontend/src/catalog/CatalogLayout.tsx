import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Sliders, X } from '../icons'
import { money, type CatalogFilters, type CatalogSort, type Store } from '../store'
import './catalog-layout.css'

const options = [
  ['relevance', 'Relevancia'],
  ['price-asc', 'Menor a mayor precio'],
  ['price-desc', 'Mayor a menor precio'],
  ['name-asc', 'Nombre de A a Z'],
  ['name-desc', 'Nombre de Z a A'],
] as const
const views = [
  ['grid', 'Cuadrícula', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  [
    'compact',
    'Cuadrícula compacta',
    'M3 3h4v4H3z M10 3h4v4h-4z M17 3h4v4h-4z M3 10h4v4H3z M10 10h4v4h-4z M17 10h4v4h-4z M3 17h4v4H3z M10 17h4v4h-4z M17 17h4v4h-4z',
  ],
  ['list', 'Lista', 'M3 4h4v4H3z M11 6h10 M3 10h4v4H3z M11 12h10 M3 16h4v4H3z M11 18h10'],
] as const
type Field = 'brand' | 'type' | 'size' | 'format'
const empty: CatalogFilters = { brand: [], type: [], format: [], size: [] }
const fields: Field[] = ['brand', 'type', 'size', 'format']

function PriceRange({ store: s }: { store: Store }) {
  const [error, setError] = useState('')
  const filters = s.filters
  return (
    <form
      className="filter-prices"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const low = String(data.get('low') ?? '').trim()
        const high = String(data.get('high') ?? '').trim()
        if ([low, high].some((n) => !/^\d*$/.test(n) || Number(n) > 2147483647))
          return setError('Escribe los precios en pesos enteros.')
        if (low && high && Number(low) > Number(high))
          return setError('El precio mínimo supera al máximo.')
        setError('')
        s.setFilters({
          ...filters,
          minPrice: low ? Number(low) : undefined,
          maxPrice: high ? Number(high) : undefined,
        })
      }}
    >
      <label>
        Desde
        <input
          name="low"
          inputMode="numeric"
          maxLength={10}
          defaultValue={filters.minPrice}
          placeholder={money(s.facets!.minPrice)}
        />
      </label>
      <label>
        Hasta
        <input
          name="high"
          inputMode="numeric"
          maxLength={10}
          defaultValue={filters.maxPrice}
          placeholder={money(s.facets!.maxPrice)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit">Aplicar precio</button>
    </form>
  )
}

function FilterFields({ store: s }: { store: Store }) {
  const f = s.facets!
  const { filters } = s
  function group(key: Field, label: string, values: string[]) {
    if (!values.length) return null
    const selection = filters[key]
    const count = selection.filter((value) => values.includes(value)).length
    return (
      <details open={key === 'brand' || count > 0} className="filter-group">
        <summary>
          {label}
          {count > 0 && <span>{count}</span>}
          <ChevronDown size={17} />
        </summary>
        <div className="filter-values">
          {values.map((value) => {
            const selected = selection.includes(value)
            return (
              <label key={value}>
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={!selected && selection.length >= 20}
                  onChange={() =>
                    s.setFilters({
                      ...filters,
                      [key]: selected
                        ? selection.filter((v) => v !== value)
                        : [...selection, value],
                    })
                  }
                />
                {value}
              </label>
            )
          })}
        </div>
      </details>
    )
  }
  const units = f.formats.filter((value) => /\b(unidades|rollos)\b/i.test(value))
  const formats = f.formats.filter((value) => !units.includes(value))
  return (
    <>
      {group('brand', 'Marcas', f.brands)}
      <details
        className="filter-group"
        open={filters.minPrice !== undefined || filters.maxPrice !== undefined}
      >
        <summary>
          Precio
          <ChevronDown size={17} />
        </summary>
        <PriceRange key={String(filters.minPrice) + '-' + filters.maxPrice} store={s} />
      </details>
      {group('type', 'Tipo de producto', f.types)}
      {group('size', 'Talla', f.sizes)}
      {group('format', 'Unidades', units)}
      {group('format', 'Contenido', formats)}
    </>
  )
}

function filterChips(s: Store) {
  const chips = fields.flatMap((key) =>
    s.filters[key].map((value) => ({
      title: key === 'size' ? 'Talla ' + value : value,
      remove: () =>
        s.setFilters({ ...s.filters, [key]: s.filters[key].filter((v) => v !== value) }),
    })),
  )
  const { minPrice, maxPrice } = s.filters
  if (minPrice !== undefined || maxPrice !== undefined)
    chips.push({
      title: [
        minPrice !== undefined ? 'Desde ' + money(minPrice) : '',
        maxPrice !== undefined
          ? (minPrice === undefined ? 'Hasta ' : 'hasta ') + money(maxPrice)
          : '',
      ]
        .join(' ')
        .trim(),
      remove: () => s.setFilters({ ...s.filters, minPrice: undefined, maxPrice: undefined }),
    })
  return chips
}

export default function CatalogLayout({
  store: s,
  children,
}: {
  store: Store
  children: ReactNode
}) {
  const [view, changeView] = useState<(typeof views)[number][0]>('grid')
  const drawer = useRef<HTMLDialogElement>(null)
  const chips = filterChips(s)
  const refining = Boolean(s.category && s.facets?.brands.length)
  const start = (s.page - 1) * s.pageSize
  const count = s.loading
    ? 'Actualizando…'
    : s.totalProducts === 0
      ? 'Sin resultados'
      : s.totalProducts === 1
        ? '1 producto'
        : start +
          1 +
          ' a ' +
          Math.min(start + s.pageSize, s.totalProducts) +
          ' de ' +
          s.totalProducts +
          ' productos'
  const heading = (
    <div className="filter-title">
      <Sliders size={18} />
      <h2>Filtros</h2>
      {chips.length > 0 && (
        <button type="button" onClick={() => s.setFilters(empty)}>
          Borrar
        </button>
      )}
    </div>
  )
  return (
    <div className={'catalog-layout' + (refining ? ' has-filters' : '')} data-view={view}>
      {refining && (
        <aside className="catalog-side" aria-label="Filtros de productos">
          {heading}
          <FilterFields key={s.category + s.search} store={s} />
        </aside>
      )}
      <div className="catalog-results">
        {!s.loadError && (
          <div className="catalog-toolbar">
            <span role="status" className="catalog-count">
              {count}
            </span>
            {refining && (
              <>
                <button
                  type="button"
                  className="open-filters"
                  aria-haspopup="dialog"
                  onClick={() => drawer.current?.showModal()}
                >
                  <Sliders size={17} />
                  Filtrar{chips.length ? ' (' + chips.length + ')' : ''}
                </button>
                <dialog ref={drawer} className="filter-drawer" aria-label="Filtros de productos">
                  <div className="filter-head">
                    {heading}
                    <button
                      type="button"
                      aria-label="Cerrar filtros"
                      onClick={() => drawer.current?.close()}
                    >
                      <X size={20} />
                    </button>
                  </div>
                  <div className="filter-scroll">
                    <FilterFields key={s.category + s.search} store={s} />
                  </div>
                  <button
                    className="market-primary"
                    type="button"
                    onClick={() => drawer.current?.close()}
                  >
                    {s.loading
                      ? 'Actualizando…'
                      : s.totalProducts
                        ? 'Ver ' +
                          s.totalProducts +
                          (s.totalProducts === 1 ? ' producto' : ' productos')
                        : 'Volver al catálogo'}
                  </button>
                </dialog>
              </>
            )}
            <label className="catalog-sort">
              <span>Ordenar por</span>
              <select
                aria-label="Ordenar por"
                value={s.sort}
                onChange={(event) => s.setSort(event.target.value as CatalogSort)}
              >
                {options.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
            <div className="catalog-views" role="group" aria-label="Presentación de productos">
              {views.map(([id, title, path]) => (
                <button
                  type="button"
                  key={id}
                  title={title}
                  aria-label={title}
                  aria-pressed={view === id}
                  onClick={() => changeView(id)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="19"
                    height="19"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={id === 'compact' ? 1.6 : 1.9}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d={path} />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}
        {chips.length > 0 && (
          <div className="applied-filters">
            {chips.map((chip) => (
              <button
                type="button"
                key={chip.title}
                onClick={chip.remove}
                aria-label={'Quitar ' + chip.title}
              >
                {chip.title}
                <X size={14} />
              </button>
            ))}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

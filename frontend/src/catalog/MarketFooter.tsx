import { useEffect, useRef } from 'react'
import { Leaf, Search, ShoppingBag, X } from '../icons'
import './footer.css'

interface FooterProps {
  onSearch: () => void
  onList: () => void
}

export default function MarketFooter({ onSearch, onList }: FooterProps) {
  const help = useRef<HTMLDialogElement>(null)
  const footer = useRef<HTMLElement>(null)
  useEffect(() => {
    // The catalog request can finish after the browser resolves the fragment.
    if (location.hash === '#store-footer') footer.current?.scrollIntoView({ block: 'end' })
  }, [])
  return (
    <footer ref={footer} className="market-footer" id="store-footer">
      <div className="market-wrap market-footer-row">
        <div className="market-brand">
          <span>
            <Leaf size={22} strokeWidth={2.5} />
          </span>
          LiquiVerde
        </div>
        <nav aria-label="Mi compra">
          <button type="button" onClick={onSearch}>
            <Search size={20} /> Buscar productos
          </button>
          <button type="button" onClick={onList}>
            <ShoppingBag size={20} /> Mi lista
          </button>
          <button type="button" aria-haspopup="dialog" onClick={() => help.current?.showModal()}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9.5" />
              <path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3v.1" />
            </svg>
            Ayuda
          </button>
        </nav>
      </div>
      <dialog
        ref={help}
        className="market-help"
        aria-labelledby="help-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) help.current?.close()
        }}
      >
        <section>
          <header>
            <h2 id="help-title">Ayuda con tu compra</h2>
            <button type="button" aria-label="Cerrar ayuda" onClick={() => help.current?.close()}>
              <X size={20} />
            </button>
          </header>
          <details name="shopping-help">
            <summary>¿Cómo armo mi lista?</summary>
            <p>
              Busca un producto por nombre, marca o código de barras y pulsa <b>Agregar</b>. En{' '}
              <b>Mi lista</b> puedes cambiar la cantidad o quitar el producto.
            </p>
          </details>
          <details name="shopping-help">
            <summary>¿Dónde puedo elegir otra marca?</summary>
            <p>
              Pulsa <b>Comparar marcas</b> en la foto del producto. Elige la marca que prefieras y
              pulsa <b>Agregar a mi lista</b>.
            </p>
          </details>
          <details name="shopping-help">
            <summary>¿Cómo fijo un presupuesto?</summary>
            <p>
              Abre <b>Mi lista</b>, escribe cuánto quieres gastar en pesos y pulsa
              <b> Optimizar mi lista</b>.
            </p>
          </details>
          <details name="shopping-help">
            <summary>¿Qué puedo comprar cada semana?</summary>
            <p>
              Una vez que optimices tu lista, abre <b>Plan de compra por semana</b> para ver qué
              productos comprar y cuánto gastarías cada semana.
            </p>
          </details>
        </section>
      </dialog>
    </footer>
  )
}

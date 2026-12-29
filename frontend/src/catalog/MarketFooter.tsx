import { useRef } from 'react'
import { Leaf, Search, ShoppingBag, X } from '../icons'
import './footer.css'

interface FooterProps {
  onSearch: () => void
  onList: () => void
}

const socialLinks = [
  {
    name: 'Facebook',
    href: 'https://www.facebook.com/',
    icon: (
      <path
        fill="currentColor"
        stroke="none"
        d="M14 22v-9h3l.5-3.5H14V7.2c0-1 .3-1.7 1.8-1.7H18V2.3a20 20 0 0 0-2.8-.2C12.4 2.1 10.5 3.8 10.5 7v2.5H7V13h3.5v9Z"
      />
    ),
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.6" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    name: 'WhatsApp',
    href: 'https://wa.me/',
    icon: (
      <>
        <path d="M3 21l1.2-4.4A9 9 0 1 1 7.5 20Z" />
        <path
          fill="currentColor"
          stroke="none"
          d="M8.5 7.1c.5-.3.9-.2 1.1.2l1.1 2.3c.2.4-.4 1-.8 1.4.6 1.3 1.7 2.4 3 3 .4-.4 1-1 1.4-.8l2.3 1.1c.4.2.5.6.2 1.1-.5 1-1.5 1.5-2.5 1.3-3.5-.6-6.4-3.5-7.1-7-.2-1.1.3-2.1 1.3-2.6Z"
        />
      </>
    ),
  },
]

export default function MarketFooter({ onSearch, onList }: FooterProps) {
  const help = useRef<HTMLDialogElement>(null)
  return (
    <footer className="market-footer" id="store-footer">
      <div className="market-footer-delivery">
        <div className="market-wrap market-footer-delivery-content">
          <svg
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 17H3V5h13v12m-7 0h7m0-8h3l3 3v5h-2" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="18" cy="17" r="2" />
          </svg>
          <strong>Despacho sin costo en la Región Metropolitana</strong>
        </div>
      </div>
      <div className="market-wrap market-footer-row">
        <div className="market-brand">
          <span>
            <Leaf size={22} strokeWidth={2.5} />
          </span>
          LiquiVerde
        </div>
        <nav className="market-footer-nav" aria-label="Mi compra">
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
        <nav className="market-footer-socials" aria-label="Redes sociales">
          {socialLinks.map(({ href, name, icon }) => {
            const label = `${name} (abre otra pestaña)`
            return (
              <a
                key={name}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={label}
                aria-label={label}
              >
                <svg
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {icon}
                </svg>
              </a>
            )
          })}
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
              Busca por nombre, marca o código de barras, o elige una categoría. Pulsa{' '}
              <b>Agregar</b> en el producto y abre <b>Mi lista</b> para ver la sugerencia. Pulsa{' '}
              <b>Editar mi lista</b> para cambiar la cantidad o quitar un producto.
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
            <summary>¿Cómo termino mi compra?</summary>
            <p>
              En <b>Mi lista</b> puedes mantener tu marca si prefieres la que elegiste. Pulsa{' '}
              <b>Ir a pagar</b>, revisa el total y elige <b>Confirmar pedido</b>. Pagas al recibir
              tu compra.
            </p>
          </details>
          <details name="shopping-help">
            <summary>¿Cómo fijo un presupuesto?</summary>
            <p>
              En <b>Mi lista</b>, abre <b>Preferencias</b>. Escribe tu monto máximo y pulsa{' '}
              <b>Aplicar preferencias</b>.
            </p>
          </details>
        </section>
      </dialog>
    </footer>
  )
}

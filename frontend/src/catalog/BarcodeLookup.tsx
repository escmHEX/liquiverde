import { useEffect, useRef, useState } from 'react'

interface Identification {
  name: string
  brand?: string
  size?: string
  sourceUrl: string
}

type LookupState =
  | { status: 'idle' | 'pending' | 'missing' | 'limited' | 'error' }
  | { status: 'found'; product: Identification }

export default function BarcodeLookup({ code }: { code: string }) {
  const [lookup, setLookup] = useState<LookupState>({ status: 'idle' })
  const active = useRef<AbortController | null>(null)

  useEffect(() => () => active.current?.abort(), [])

  async function identify() {
    if (active.current) return

    const request = new AbortController()
    active.current = request
    setLookup({ status: 'pending' })
    try {
      const response = await fetch(`/api/v1/barcodes/${encodeURIComponent(code)}`, {
        signal: request.signal,
      })
      if (response.status === 404) {
        setLookup({ status: 'missing' })
      } else if (response.status === 429) {
        setLookup({ status: 'limited' })
      } else if (response.ok) {
        const product: Identification = await response.json()
        setLookup({ status: 'found', product })
      } else {
        setLookup({ status: 'error' })
      }
    } catch {
      if (!request.signal.aborted) setLookup({ status: 'error' })
    } finally {
      active.current = null
    }
  }

  return (
    <div className="market-barcode-lookup">
      <div role="status" className="market-barcode-result">
        {lookup.status === 'idle' && <p>¿Quieres buscar este código fuera del catálogo?</p>}
        {lookup.status === 'pending' && <p>Buscando el producto...</p>}
        {lookup.status === 'missing' && (
          <p>
            No encontramos ese código. Revisa los números e inténtalo de nuevo.
          </p>
        )}
        {lookup.status === 'limited' && (
          <p>Hay muchas consultas en este momento. Vuelve a intentarlo en un minuto.</p>
        )}
        {lookup.status === 'error' && (
          <p>No pudimos buscar el producto. Vuelve a intentarlo.</p>
        )}
        {lookup.status === 'found' && (
          <>
            <h3>{lookup.product.name}</h3>
            {lookup.product.brand && <p>Marca: {lookup.product.brand}</p>}
            {lookup.product.size && <p>Formato: {lookup.product.size}</p>}
            <p>Este producto aún no está disponible en LiquiVerde.</p>
            <a
              href={lookup.product.sourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Ver producto en Open Food Facts (abre otra pestaña)"
            >
              Ver producto en Open Food Facts
            </a>
          </>
        )}
      </div>
      {lookup.status !== 'found' && lookup.status !== 'missing' && (
        <button
          type="button"
          className="market-primary"
          onClick={identify}
          disabled={lookup.status === 'pending'}
        >
          {lookup.status === 'error' || lookup.status === 'limited'
            ? 'Volver a intentar'
            : 'Buscar por código de barras'}
        </button>
      )}
    </div>
  )
}

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Pin } from '../icons'
import type Locator from './Locator'

export default function StoresButton({ offline }: { offline: boolean }) {
  const [Panel, setPanel] = useState<typeof Locator>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  async function open() {
    if (loading) return
    setError(false)
    setLoading(true)
    try {
      const { default: directory } = await import('./Locator')
      setPanel(() => directory)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className="stores-button"
        aria-label="Tiendas"
        aria-haspopup="dialog"
        aria-busy={loading}
        aria-disabled={loading}
        onClick={open}
        title="Tiendas"
      >
        <Pin />
        <span>Tiendas</span>
      </button>
      {Panel &&
        createPortal(<Panel offline={offline} close={() => setPanel(undefined)} />, document.body)}
      {error &&
        createPortal(
          <div role="alert" className="shop-notice">
            <span>
              No pudimos cargar las tiendas. <button onClick={open}>Volver a intentar</button>
              <button onClick={() => setError(false)}>Cerrar</button>
            </span>
          </div>,
          document.body,
        )}
    </>
  )
}

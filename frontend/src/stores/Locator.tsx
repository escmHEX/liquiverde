import { useState, useEffect, useRef, useMemo } from 'react'
import L from 'leaflet'
import { Search, X, Pin } from '../icons'
import { branches, normalize, type Branch } from './branches'
import MapPanel from './MapPanel'
import './locator.css'
function directions(branch: Branch) {
  return (
    <a
      className="directions"
      href={'https://www.google.com/maps/dir/?api=1&destination=' + branch.point.join(',')}
      target="_blank"
      rel="noopener noreferrer"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <path d="M2 10 22 2l-8 20-3-9z" />
      </svg>
      Cómo llegar
    </a>
  )
}
export default function Locator({ close, offline }: { close: () => void; offline: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const [chosen, choose] = useState<Branch | null>(null)
  const [origin, locate] = useState<L.LatLng | null>(null)
  const [notice, setNotice] = useState('')
  const [connected, setOnline] = useState(navigator.onLine)
  const online = connected && !offline
  const [locating, busy] = useState(false)
  const matches = useMemo(() => {
    const query = normalize(search)
    const found = branches.filter((b) =>
      normalize([b.name, b.sector, b.city].join(' ')).includes(query),
    )
    return origin
      ? found.sort((a, b) => origin.distanceTo(a.point) - origin.distanceTo(b.point))
      : found
  }, [search, origin])
  const current = chosen && matches.includes(chosen) ? chosen : matches[0]

  useEffect(() => {
    const node = dialog.current!
    const trigger = document.activeElement
    node.showModal()
    node.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    const sync = () => setOnline(navigator.onLine)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      node.close()
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])
  useEffect(() => {
    const list = dialog.current?.querySelector('.branch-scroll')
    if (!list) return
    const selected = list.querySelector('.branch-row:has(.place[aria-pressed=true])')
    const follow = new ResizeObserver(() =>
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    )
    follow.observe(list)
    return () => follow.disconnect()
  }, [current])
  function nearby() {
    if (origin) {
      locate(null)
      choose(null)
      return
    }
    const failure = () => {
      busy(false)
      setNotice('No pudimos obtener tu ubicación. Busca por comuna o ciudad.')
    }
    if (!navigator.geolocation) return failure()
    busy(true)
    setNotice('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        busy(false)
        locate(L.latLng(coords.latitude, coords.longitude))
        setSearch('')
        choose(null)
      },
      failure,
      { timeout: 9000 },
    )
  }
  function clear() {
    setSearch('')
    choose(null)
    setNotice('')
  }
  function distance(b: Branch) {
    return origin
      ? ' · ' +
          (origin.distanceTo(b.point) / 1000).toLocaleString('es-CL', {
            maximumFractionDigits: 1,
          }) +
          ' km'
      : ''
  }
  return (
    <dialog
      className="locator"
      ref={dialog}
      aria-labelledby="store-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target !== dialog.current) return
        const r = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom
        )
          close()
      }}
    >
      <header>
        <h2 id="store-title" tabIndex={-1}>
          <span>
            <Pin />
          </span>
          Tiendas
        </h2>
        <button className="close-map" onClick={close} aria-label="Cerrar tiendas">
          <X />
        </button>
      </header>
      <div className="finder">
        <div className="branch-search">
          <Search size={19} />
          <input
            type="text"
            aria-label="Buscar por comuna o ciudad"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              choose(null)
              setNotice('')
            }}
            placeholder="Comuna o ciudad"
            maxLength={60}
          />
          {search && (
            <button aria-label="Borrar búsqueda de tiendas" onClick={clear}>
              <X size={18} />
            </button>
          )}
        </div>
        <button className="near" onClick={nearby} disabled={locating} aria-pressed={!!origin}>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" />
            <path d="M12 0v4m0 16v4M0 12h4m16 0h4" />
          </svg>
          {locating ? 'Buscando…' : origin ? 'Quitar ubicación' : 'Cerca de mí'}
        </button>
      </div>
      {notice && (
        <p role="status" className="geo-note">
          {notice}
        </p>
      )}
      {current ? (
        <div className="results">
          <MapPanel
            key={String(online)}
            offline={!online}
            matches={matches}
            current={current}
            onPick={choose}
          />
          <section className="branch-list" aria-label="Tiendas">
            <p aria-live="polite">
              {matches.length === 1 ? '1 tienda' : matches.length + ' tiendas'}
              {origin ? ' por cercanía' : ''}
            </p>
            <div className="branch-scroll">
              {matches.map((b) => (
                <div key={b.name} className="branch-row">
                  <button
                    type="button"
                    className="place"
                    onClick={() => choose(b)}
                    aria-pressed={b === current}
                  >
                    <Pin />
                    <span>
                      <strong>{b.name}</strong>
                      <small>
                        {b.sector}
                        {distance(b)}
                      </small>
                    </span>
                  </button>
                  {b === current && online && directions(b)}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="map-status">
          <Pin />
          <strong>No encontramos tiendas en esa zona</strong>
          <button onClick={clear}>Ver todas las tiendas</button>
        </div>
      )}
    </dialog>
  )
}

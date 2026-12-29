import { useState, useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Pin } from '../icons'
import type { Branch } from './branches'
const marker = L.divIcon({
  className: 'shop-pin',
  iconSize: [36, 43],
  iconAnchor: [18, 42],
  html: '<svg viewBox="0 0 36 43" aria-hidden="true"><path fill="currentColor" stroke="white" stroke-width="2" d="M18 41S1 28 1 18a17 17 0 1 1 34 0c0 10-17 23-17 23Z"/><path d="M10 17l2-6h12l2 6q-2 4-4 0-2 4-4 0-2 4-4 0-2 4-4 0m2 3v5h12v-5m-8 5v-4h4v4" fill="none" stroke="var(--ink,white)" stroke-linejoin="round" stroke-width="1.8"/></svg>',
})
export default function MapPanel({
  matches,
  current,
  onPick,
  offline,
}: {
  offline: boolean
  matches: Branch[]
  current: Branch
  onPick: (place: Branch) => void
}) {
  const container = useRef<HTMLDivElement>(null)

  const [failed, fail] = useState(false)
  const initial = useRef(current)
  const map = useRef<L.Map | null>(null)
  const pick = useRef(onPick)
  const pins = useRef(new Map<Branch, L.Marker>())
  useEffect(() => {
    pick.current = onPick
  }, [onPick])
  useEffect(() => {
    if (!container.current || offline || failed) return
    const node = container.current
    const instance = L.map(node, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 4,
      maxZoom: 19,
    }).setView(initial.current.point, 13)
    map.current = instance
    L.control.attribution({ prefix: false }).addTo(instance)
    L.control
      .zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' })
      .addTo(instance)
    let loaded = false
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      maxZoom: 19,
    })
      .on('tileload', () => {
        loaded = true
      })
      .on('load', () => {
        if (!loaded) fail(true)
      })
      .addTo(instance)
    const obs = new ResizeObserver(() => instance.invalidateSize())
    obs.observe(node)
    return () => {
      obs.disconnect()
      instance.off()
      instance.remove()
      map.current = null
    }
  }, [offline, failed])
  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const group = L.layerGroup().addTo(instance)
    const byBranch = pins.current
    for (const place of matches) {
      const pin = L.marker(place.point, { icon: marker, keyboard: true, title: place.name }).addTo(
        group,
      )
      pin.getElement()?.setAttribute('aria-label', place.name)
      pin.on('click', () => pick.current(place))
      byBranch.set(place, pin)
    }
    return () => {
      group.remove()
      byBranch.clear()
    }
  }, [matches, offline, failed])
  useEffect(() => {
    const instance = map.current
    if (!instance) return
    for (const [place, pin] of pins.current) {
      pin.setZIndexOffset(place === current ? 1000 : 0)
      pin.getElement()?.classList.toggle('active', place === current)
      pin.getElement()?.setAttribute('aria-pressed', String(place === current))
    }
    instance.setView(current.point, Math.max(13, instance.getZoom()), { animate: false })
  }, [current, matches, offline, failed])
  return offline || failed ? (
    <div className="map-status">
      <Pin />
      <strong>{offline ? 'El mapa necesita conexión' : 'No se pudo cargar el mapa'}</strong>
      {failed && !offline && <button onClick={() => fail(false)}>Volver a intentar</button>}
    </div>
  ) : (
    <div className="map-box" ref={container} aria-label="Mapa de tiendas" role="region" />
  )
}

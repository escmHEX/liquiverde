import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { ArrowDown, ArrowRight } from '../icons'
import haul from '../assets/haul.webp'
import sustainable from '../assets/sustainable.webp'
import footprint from '../assets/footprint.webp'
import './carousel.css'

const slides = [
  {
    id: 'savings',
    label: 'Ahorro',
    title: '¿Cuánto puedes ahorrar?',
    description: 'Agrega tus productos para ver el ahorro y la huella de carbono de tu compra.',
    action: 'Explorar productos',
    image: haul,
    width: 1983,
    height: 793,
  },
  {
    id: 'sustainability',
    label: 'Sostenibilidad',
    title: 'Puntaje de sostenibilidad',
    description:
      'La hoja verde indica el puntaje de cada producto según su precio, impacto ambiental y origen.',
    action: 'Ver puntajes',
    image: sustainable,
    width: 1760,
    height: 704,
  },
  {
    id: 'footprint',
    label: 'Huella de carbono',
    title: 'La huella de tu compra',
    description: 'La nube azul indica las emisiones estimadas de cada producto en CO₂e.',
    action: 'Ver emisiones',
    image: footprint,
    width: 1920,
    height: 768,
  },
] as const

const rotationDelayMs = 8000

function wrap(index: number) {
  return (index + slides.length) % slides.length
}

export default function Carousel({ onExplore }: { onExplore: () => void }) {
  const stageId = useId()
  const [active, setActive] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [pauseOverride, setPauseOverride] = useState<boolean | null>(null)
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [pageHidden, setPageHidden] = useState(() => document.hidden)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const [touching, setTouching] = useState(false)
  const gesture = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  const previousButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)

  const paused = pauseOverride ?? reducedMotion
  const rotating = !paused && !pageHidden && !hovering && !focused && !touching
  const rotationAction = paused ? 'Reanudar diapositivas' : 'Pausar diapositivas'

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotion = () => setReducedMotion(motion.matches)
    const updateVisibility = () => setPageHidden(document.hidden)
    motion.addEventListener('change', updateMotion)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      motion.removeEventListener('change', updateMotion)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])

  useEffect(() => {
    if (!rotating) return
    const timer = window.setTimeout(() => setActive(wrap(active + 1)), rotationDelayMs)
    return () => window.clearTimeout(timer)
  }, [active, rotating])

  function select(index: number) {
    const next = wrap(index)
    if (next === active) return
    setActive(next)
    setAnnouncement(`${slides[next].label}, ${next + 1} de ${slides.length}`)
  }

  function navigateWithKeyboard(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const forward = event.key === 'ArrowRight'
    event.preventDefault()
    // The slide becomes inert. Keep keyboard focus on a control that stays visible.
    if ((event.target as HTMLElement).closest('.market-carousel-slide')) {
      ;(forward ? nextButton : previousButton).current?.focus({ preventScroll: true })
    }
    select(active + (forward ? 1 : -1))
  }

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return
    if ((event.target as HTMLElement).closest('button')) return
    gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
    setTouching(true)
  }

  function endSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current
    if (!start || start.pointerId !== event.pointerId) return
    gesture.current = null
    setTouching(false)
    if (event.type === 'pointercancel') return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) >= 45 && Math.abs(dx) >= Math.abs(dy) * 1.35) {
      select(active + (dx < 0 ? 1 : -1))
    }
  }

  return (
    <section
      className="market-carousel"
      aria-label="Destacados de LiquiVerde"
      aria-roledescription="carrusel"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovering(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setHovering(false)
      }}
      onFocusCapture={(event) => {
        setFocused(true)
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          event.target.matches(':focus-visible')
        ) {
          setPauseOverride(true)
        }
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      onKeyDown={navigateWithKeyboard}
    >
      <div className="market-carousel-controls">
        <button
          type="button"
          className="market-carousel-rotation"
          aria-label={rotationAction}
          title={rotationAction}
          aria-controls={stageId}
          onClick={() => setPauseOverride(!paused)}
        >
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
            {paused ? (
              <path d="M6 3.5v13l10-6.5Z" />
            ) : (
              <path d="M5 4h3.5v12H5zm6.5 0H15v12h-3.5z" />
            )}
          </svg>
        </button>
        <div className="market-carousel-pages" role="group" aria-label="Elegir diapositiva">
          {slides.map((slide, index) => (
            <button
              className="market-carousel-page"
              key={slide.id}
              type="button"
              aria-current={active === index ? 'true' : undefined}
              aria-label={`Ver diapositiva ${index + 1}: ${slide.label}`}
              aria-controls={stageId + '-' + slide.id}
              onClick={() => select(index)}
            />
          ))}
        </div>
      </div>

      <div
        className="market-carousel-stage"
        id={stageId}
        onPointerDown={startSwipe}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
      >
        <button
          ref={previousButton}
          className="market-carousel-arrow market-carousel-previous"
          type="button"
          aria-label="Diapositiva anterior"
          aria-controls={stageId}
          onClick={() => select(active - 1)}
        >
          <ArrowRight size={20} />
        </button>
        <button
          ref={nextButton}
          className="market-carousel-arrow market-carousel-next"
          type="button"
          aria-label="Diapositiva siguiente"
          aria-controls={stageId}
          onClick={() => select(active + 1)}
        >
          <ArrowRight size={20} />
        </button>
        {slides.map((slide, index) => {
          const isActive = index === active
          return (
            <div
              className={`market-carousel-slide market-carousel-${slide.id}`}
              id={stageId + '-' + slide.id}
              key={slide.id}
              role="group"
              aria-roledescription="diapositiva"
              aria-label={`${slide.label}, ${index + 1} de ${slides.length}`}
              aria-hidden={!isActive}
              inert={!isActive}
            >
              <img
                className="market-carousel-photo"
                src={slide.image}
                width={slide.width}
                height={slide.height}
                alt=""
                loading={index === 0 ? 'eager' : 'lazy'}
                fetchPriority={index === 0 ? 'high' : 'low'}
              />
              <div className="market-carousel-copy">
                {index === 0 ? <h1 id="market-title">{slide.title}</h1> : <h2>{slide.title}</h2>}
                <p>{slide.description}</p>
                <button className="market-primary" type="button" onClick={onExplore}>
                  {slide.action} <ArrowDown size={17} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <span className="market-carousel-status" role="status">
        {announcement}
      </span>
    </section>
  )
}

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from '../icons'
import './select.css'

interface SelectProps {
  id?: string
  label: string
  options: readonly (readonly [string, string])[]
  value: string
  onChange: (value: string) => void
}

const viewportMargin = 8
const gap = 5
const menuHeightLimit = 260

function positionMenu(button: HTMLButtonElement, menu: HTMLElement) {
  const anchor = button.getBoundingClientRect()
  const viewport = window.visualViewport
  const viewportTop = viewport?.offsetTop ?? 0
  const viewportLeft = viewport?.offsetLeft ?? 0
  const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
  const viewportWidth = viewport?.width ?? window.innerWidth
  const width = Math.min(Math.max(anchor.width, 210), viewportWidth - 2 * viewportMargin)
  const left = Math.max(
    viewportLeft + viewportMargin,
    Math.min(anchor.left, viewportLeft + viewportWidth - viewportMargin - width),
  )
  menu.style.width = width + 'px'
  menu.style.left = left + 'px'

  const above = anchor.top - gap - viewportTop - viewportMargin
  const below = viewportBottom - viewportMargin - anchor.bottom - gap
  const desiredHeight = Math.min(
    menuHeightLimit,
    menu.scrollHeight + menu.offsetHeight - menu.clientHeight,
  )
  const opensAbove = below < desiredHeight && above > below
  menu.dataset.side = opensAbove ? 'above' : 'below'
  menu.style.top = (opensAbove ? anchor.top - gap : anchor.bottom + gap) + 'px'
  menu.style.maxHeight = Math.max(0, Math.min(menuHeightLimit, opensAbove ? above : below)) + 'px'
}

function normalizeLabel(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CL')
}

export default function Select({ id, label, options, value, onChange }: SelectProps) {
  const uid = useId()
  const fieldId = id ?? uid
  const listId = uid + '-list'
  const valueId = uid + '-value'
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const typeahead = useRef({ text: '', time: 0 })
  const reveal = useRef(true)
  const [active, setActive] = useState<number | null>(null)
  const selected = options.findIndex(([key]) => key === value)
  const expanded = active !== null && options.length > 0
  const hasPopover = typeof HTMLElement.prototype.showPopover === 'function'

  useLayoutEffect(() => {
    const anchor = button.current
    const list = menu.current
    if (!expanded || !anchor || !list) return

    if (hasPopover) list.showPopover()
    positionMenu(anchor, list)
    let frame = 0
    const viewport = window.visualViewport
    const reposition = (event?: Event) => {
      if (frame || (event?.target instanceof Node && list.contains(event.target))) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        positionMenu(anchor, list)
      })
    }

    const intersection = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setActive(null)
    })
    const resize = new ResizeObserver(() => reposition())
    intersection.observe(anchor)
    resize.observe(anchor)

    const elsewhere = (event: Event) => {
      const target = event.target
      if (target instanceof Node && !anchor.contains(target) && !list.contains(target)) {
        setActive(null)
      }
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || document.activeElement !== anchor) return
      event.preventDefault()
      event.stopPropagation()
      setActive(null)
    }
    const onToggle = () => {
      if (!list.matches(':popover-open')) setActive(null)
    }

    document.addEventListener('pointerdown', elsewhere, true)
    document.addEventListener('focusin', elsewhere, true)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    viewport?.addEventListener('resize', reposition)
    viewport?.addEventListener('scroll', reposition)
    if (hasPopover) list.addEventListener('toggle', onToggle)

    return () => {
      intersection.disconnect()
      resize.disconnect()
      window.cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', elsewhere, true)
      document.removeEventListener('focusin', elsewhere, true)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
      viewport?.removeEventListener('resize', reposition)
      viewport?.removeEventListener('scroll', reposition)
      if (hasPopover) {
        list.removeEventListener('toggle', onToggle)
        if (list.isConnected && list.matches(':popover-open')) list.hidePopover()
      }
    }
  }, [expanded, hasPopover])

  useLayoutEffect(() => {
    if (active === null) return
    if (active >= options.length) {
      setActive(options.length ? Math.max(0, selected) : null)
      return
    }
    const list = menu.current
    const option = list?.children[active]
    if (!list || !(option instanceof HTMLElement) || !reveal.current) return
    const bounds = list.getBoundingClientRect()
    const row = option.getBoundingClientRect()
    if (row.top < bounds.top + list.clientTop) {
      list.scrollTop += row.top - bounds.top - list.clientTop
    } else if (row.bottom > bounds.top + list.clientTop + list.clientHeight) {
      list.scrollTop += row.bottom - bounds.top - list.clientTop - list.clientHeight
    }
  }, [active, options.length, selected])

  function highlight(index: number) {
    reveal.current = true
    setActive(index)
  }

  function open(index = selected >= 0 ? selected : 0) {
    typeahead.current = { text: '', time: 0 }
    highlight(index)
  }

  function choose(index: number) {
    const option = options[index]
    if (!option) return
    setActive(null)
    button.current?.focus({ preventScroll: true })
    if (option[0] !== value) onChange(option[0])
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.ctrlKey || event.metaKey || !options.length) return
    const last = options.length - 1
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()
        const next = event.key === 'ArrowDown'
        if (active === null) open(selected >= 0 ? selected : next ? 0 : last)
        else highlight(Math.max(0, Math.min(last, active + (next ? 1 : -1))))
        return
      }
      case 'Home':
      case 'End':
        event.preventDefault()
        if (active === null) open(event.key === 'Home' ? 0 : last)
        else highlight(event.key === 'Home' ? 0 : last)
        return
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (active === null) open()
        else choose(active)
        return
      case 'Tab':
        setActive(null)
        return
    }

    if (event.altKey || event.key.length !== 1) return
    const character = normalizeLabel(event.key)
    if (!character) return
    event.preventDefault()
    const time = Date.now()
    const previous = time - typeahead.current.time < 650 ? typeahead.current.text : ''
    const text = previous === character ? character : previous + character
    const start = Math.max(0, (active ?? selected) + (text.length === 1 ? 1 : 0))
    typeahead.current = { text, time }
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length
      if (normalizeLabel(options[index][1]).startsWith(text)) {
        highlight(index)
        return
      }
    }
  }

  const activeId = active !== null && options[active] ? listId + '-' + active : undefined
  const popup = expanded && (
    <div
      className="shop-select-menu"
      id={listId}
      ref={menu}
      role="listbox"
      aria-label={label}
      popover={hasPopover ? 'manual' : undefined}
    >
      {options.map(([key, text], index) => (
        <div
          key={key}
          id={listId + '-' + index}
          role="option"
          aria-selected={key === value}
          data-active={index === active ? '' : undefined}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch') return
            reveal.current = false
            setActive(index)
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(index)}
        >
          {text}
        </div>
      ))}
    </div>
  )

  return (
    <div className="shop-select">
      <button
        className="shop-select-trigger"
        id={fieldId}
        type="button"
        ref={button}
        role="combobox"
        aria-label={label}
        aria-describedby={valueId}
        aria-haspopup="listbox"
        aria-controls={expanded ? listId : undefined}
        aria-expanded={expanded}
        aria-activedescendant={expanded ? activeId : undefined}
        disabled={options.length === 0}
        onClick={() => (expanded ? setActive(null) : open())}
        onKeyDown={handleKey}
      >
        <span id={valueId}>{options[selected]?.[1] ?? label}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      {popup &&
        (hasPopover
          ? popup
          : createPortal(popup, button.current?.closest('dialog') ?? document.body))}
    </div>
  )
}

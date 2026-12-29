import { useEffect, useId, useRef, useState } from 'react'

export default function Hint({ label, children }: { label: string; children: string }) {
  const id = useId()
  const host = useRef<HTMLSpanElement>(null)
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!visible) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        show(false)
      }
    }
    const dismiss = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) show(false)
    }
    document.addEventListener('keydown', escape, true)
    document.addEventListener('pointerdown', dismiss, true)
    return () => {
      document.removeEventListener('keydown', escape, true)
      document.removeEventListener('pointerdown', dismiss, true)
    }
  }, [visible])
  return (
    <span
      ref={host}
      className="hint"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') show(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !host.current?.contains(document.activeElement))
          show(false)
      }}
      onBlur={() => show(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) show(true)
        }}
        onClick={() => show(true)}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="8" />
          <path d="M10 9v5m0-9v2" />
        </svg>
      </button>
      <span role="tooltip" id={id} hidden={!visible}>
        {children}
      </span>
    </span>
  )
}

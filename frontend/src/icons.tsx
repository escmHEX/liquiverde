// Lucide 1.96.0 vector paths. See public/licenses/lucide.txt.
import type { ReactNode, SVGProps } from 'react'
function icon(children: ReactNode) {
  return function Icon({ size = 24, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {children}
      </svg>
    )
  }
}
export const Leaf = icon(
  <>
    <path d="M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20"></path>
    <path d="M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13"></path>
  </>,
)
export const Minus = icon(
  <>
    <path d="M5 12h14"></path>
  </>,
)
export const Plus = icon(
  <>
    <path d="M5 12h14"></path>
    <path d="M12 5v14"></path>
  </>,
)
export const ShoppingBag = icon(
  <>
    <path d="M16 10a4 4 0 0 1-8 0"></path>
    <path d="M3.103 6.034h17.794"></path>
    <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"></path>
  </>,
)
export const X = icon(
  <>
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </>,
)
export const CalendarDays = icon(
  <>
    <path d="M8 2v3"></path>
    <path d="M16 2v3"></path>
    <rect x="3" y="3" width="18" height="18" rx="2"></rect>
    <path d="M3 9h18"></path>
    <path d="M8 13h.01"></path>
    <path d="M12 13h.01"></path>
    <path d="M16 13h.01"></path>
    <path d="M8 17h.01"></path>
    <path d="M12 17h.01"></path>
    <path d="M16 17h.01"></path>
  </>,
)
export const ArrowDown = icon(
  <>
    <path d="M12 5v14"></path>
    <path d="m19 12-7 7-7-7"></path>
  </>,
)
export const ArrowRight = icon(
  <>
    <path d="M5 12h14"></path>
    <path d="m12 5 7 7-7 7"></path>
  </>,
)
export const Search = icon(
  <>
    <path d="m21 21-4.34-4.34"></path>
    <circle cx="11" cy="11" r="8"></circle>
  </>,
)
export const Cloud = icon(
  <>
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9" />
  </>,
)
export const Sliders = icon(
  <>
    <path d="M10 5H3" />
    <path d="M12 19H3" />
    <path d="M14 3v4" />
    <path d="M16 17v4" />
    <path d="M21 12h-9" />
    <path d="M21 19h-5" />
    <path d="M21 5h-7" />
    <path d="M8 10v4" />
    <path d="M8 12H3" />
  </>,
)
export const PiggyBank = icon(
  <>
    <path d="M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z" />
    <path d="M16 10h.01" />
    <path d="M2 8v1a2 2 0 0 0 2 2h1" />
  </>,
)
export const Pencil = icon(
  <>
    <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    <path d="m15 5 4 4" />
  </>,
)
export const ChevronDown = icon(
  <>
    <path d="m6 9 6 6 6-6" />
  </>,
)

export function Pin() {
  return (
    <svg
      width="23"
      height="23"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M20 10c0 5.2-8 12-8 12S4 15.2 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  )
}

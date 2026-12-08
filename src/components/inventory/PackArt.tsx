import { colorFor } from './shelfLayout'
import type { ReactNode } from 'react'

const FOIL = '#e2e8f0'
const FOIL_EDGE = '#94a3b8'

/** Blister pills laid out in a grid on a foil card. */
function pills(cols: number[], rows: number, top: number, gap: number, light: string, body: string) {
  return cols.flatMap((cx) =>
    Array.from({ length: rows }, (_, r) => (
      <ellipse
        key={`${cx}-${r}`}
        cx={cx}
        cy={top + r * gap}
        rx="2.4"
        ry="1.9"
        fill={light}
        stroke={body}
        strokeWidth="0.9"
      />
    )),
  )
}

/** Each pack type drawn on a 32-unit-tall canvas; the number is that drawing's width. */
function shape(packType: string, body: string, light: string): [number, ReactNode] {
  switch (packType) {
    case 'sheet':
      return [
        22,
        <>
          <rect x="1" y="1" width="20" height="30" rx="2" fill={FOIL} stroke={FOIL_EDGE} strokeWidth="1" />
          <path d="M11 2 V30" stroke={FOIL_EDGE} strokeWidth="0.6" strokeDasharray="1.5 1.5" />
          {pills([6.3, 15.7], 5, 5.2, 5.4, light, body)}
        </>,
      ]
    case 'strip':
      return [
        12,
        <>
          <rect x="1" y="1" width="10" height="30" rx="2" fill={FOIL} stroke={FOIL_EDGE} strokeWidth="1" />
          {pills([6], 5, 5.2, 5.4, light, body)}
        </>,
      ]
    case 'bottle':
      return [
        20,
        <>
          <rect x="5" y="1" width="10" height="5" rx="1.2" fill={body} />
          <rect x="6" y="6" width="8" height="2.5" fill={body} opacity="0.7" />
          <rect x="2" y="8.5" width="16" height="22.5" rx="3.5" fill="#fff" stroke={body} strokeWidth="1.4" />
          <rect x="2.7" y="14" width="14.6" height="10" fill={light} />
          <path d="M6 17.5 H14 M6 20.5 H12" stroke={body} strokeWidth="1.2" strokeLinecap="round" />
          <rect x="4" y="10.5" width="1.6" height="18" rx="0.8" fill="#fff" opacity="0.7" />
        </>,
      ]
    case 'tube':
      return [
        14,
        <>
          <path d="M1 3 H13 L11 24 H3 Z" fill={light} stroke={body} strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M1 3 H13" stroke={body} strokeWidth="2.6" />
          <path d="M3.5 1.5 V4.5 M6 1.5 V4.5 M8.5 1.5 V4.5 M11 1.5 V4.5" stroke="#fff" strokeWidth="0.6" />
          <path d="M4 10 H10 M4.5 13 H9.5" stroke={body} strokeWidth="1" strokeLinecap="round" />
          <rect x="4" y="24" width="6" height="7" rx="1" fill={body} />
        </>,
      ]
    case 'vial':
      return [
        14,
        <>
          <rect x="3" y="1" width="8" height="5" rx="1" fill={body} />
          <rect x="4" y="6" width="6" height="3" fill="#cbd5e1" />
          <rect x="1.5" y="9" width="11" height="22" rx="2" fill="#fff" stroke={body} strokeWidth="1.2" />
          <rect x="2.2" y="19" width="9.6" height="11.3" rx="1.4" fill={light} />
          <rect x="3" y="11" width="1.4" height="17" rx="0.7" fill="#fff" opacity="0.8" />
        </>,
      ]
    case 'ampoule':
      return [
        12,
        <>
          <circle cx="6" cy="4" r="2.6" fill="#fff" stroke={body} strokeWidth="1" />
          <path
            d="M4.8 6.4 L5 10 Q2 12 2 15 V29 Q2 31 4 31 H8 Q10 31 10 29 V15 Q10 12 7 10 L7.2 6.4"
            fill="#fff"
            stroke={body}
            strokeWidth="1"
          />
          <path d="M4.6 8.6 H7.4" stroke={body} strokeWidth="1.4" />
          <rect x="2.6" y="20" width="6.8" height="10.4" rx="1.6" fill={light} />
        </>,
      ]
    case 'jar':
      return [
        22,
        <>
          <rect x="2" y="4" width="18" height="5" rx="1.2" fill={body} />
          <rect x="1" y="9" width="20" height="22" rx="4" fill="#fff" stroke={body} strokeWidth="1.3" />
          <rect x="1.7" y="15" width="18.6" height="9" fill={light} />
        </>,
      ]
    case 'can':
      return [
        18,
        <>
          <rect x="1" y="4" width="16" height="26" rx="1.5" fill={light} stroke={body} strokeWidth="1.3" />
          <ellipse cx="9" cy="4" rx="8" ry="2" fill="#cbd5e1" stroke={body} strokeWidth="1" />
          <path d="M1 9 H17 M1 25 H17" stroke={body} strokeWidth="0.8" />
          <rect x="3" y="12" width="12" height="10" rx="1" fill="#fff" opacity="0.65" />
        </>,
      ]
    case 'roll':
      return [
        26,
        <>
          <circle cx="13" cy="19" r="12" fill={light} stroke={body} strokeWidth="1.3" />
          <circle cx="13" cy="19" r="8" fill="none" stroke={body} strokeWidth="0.6" opacity="0.6" />
          <circle cx="13" cy="19" r="4" fill="#fff" stroke={body} strokeWidth="1.1" />
        </>,
      ]
    case 'container':
      return [
        26,
        <>
          <rect x="1" y="9" width="24" height="5" rx="1.2" fill={body} />
          <path d="M2.5 14 H23.5 L21.5 31 H4.5 Z" fill={light} stroke={body} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M6 19 H20" stroke="#fff" strokeWidth="1.6" opacity="0.8" />
        </>,
      ]
    case 'bag':
    case 'sack':
      return [
        24,
        <>
          <path
            d="M7 9 Q2 15 2 24 Q2 31 12 31 Q22 31 22 24 Q22 15 17 9 Z"
            fill={light}
            stroke={body}
            strokeWidth="1.3"
          />
          <path d="M8 9 L9.5 3 Q12 1.5 14.5 3 L16 9" fill={light} stroke={body} strokeWidth="1.2" />
          <path d="M7.5 9 H16.5" stroke={body} strokeWidth="2" strokeLinecap="round" />
          <rect x="6" y="18" width="12" height="7" rx="1" fill="#fff" opacity="0.7" />
        </>,
      ]
    case 'pack':
    case 'packet':
    case 'pouch':
    case 'sachet':
      return [
        20,
        <>
          <path
            d="M2 6 L4 3.5 L6 6 L8 3.5 L10 6 L12 3.5 L14 6 L16 3.5 L18 6 V29 Q18 31 16 31 H4 Q2 31 2 29 Z"
            fill={light}
            stroke={body}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M2 9 H18" stroke={body} strokeWidth="0.8" />
          <rect x="5" y="15" width="10" height="8" rx="1.5" fill="#fff" opacity="0.75" />
        </>,
      ]
    case 'bundle':
      return [
        26,
        <>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x="1"
              y={13 + i * 6}
              width="24"
              height="6"
              rx="1.5"
              fill={light}
              stroke={body}
              strokeWidth="1"
            />
          ))}
          <rect x="11" y="12" width="4" height="20" fill={body} opacity="0.85" />
        </>,
      ]
    case 'piece':
      return [
        16,
        <>
          <rect x="1.5" y="12" width="13" height="19" rx="3.5" fill={light} stroke={body} strokeWidth="1.3" />
          <circle cx="8" cy="21.5" r="2.6" fill="#fff" stroke={body} strokeWidth="1" />
        </>,
      ]
    default: // box, carton and anything new
      return [
        28,
        <>
          <path d="M2 10 L14 5 L26 10 L26 27 L14 31 L2 27 Z" fill={light} stroke={body} strokeWidth="1.3" />
          <path d="M2 10 L14 14.5 L26 10" fill="none" stroke={body} strokeWidth="1.3" />
          <path d="M14 14.5 L14 31" stroke={body} strokeWidth="1.3" />
          <path d="M7.5 7.8 L19.5 12.3" stroke={body} strokeWidth="2.2" opacity="0.55" />
        </>,
      ]
  }
}

/** One pack of an item, drawn by its pack type (sheet, strip, bottle, tube…). */
export function ProductUnit({
  packType,
  colorKey,
  size = 30,
  anchored = false,
}: {
  packType: string
  colorKey: string
  size?: number
  /** Inside another SVG: place the pack with its bottom-centre at the current origin. */
  anchored?: boolean
}) {
  const { body, light } = colorFor(colorKey)
  const [width, art] = shape(packType.toLowerCase(), body, light)
  const w = (size * width) / 32
  return (
    <svg
      width={w}
      height={size}
      viewBox={`0 0 ${width} 32`}
      aria-hidden
      className="drop-shadow-sm"
      {...(anchored ? { x: -w / 2, y: -size, overflow: 'visible' } : {})}
    >
      {art}
    </svg>
  )
}

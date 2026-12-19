import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function Svg({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {children}
    </svg>
  )
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.6c0-1.1 1.2-1.8 2.2-1.2l10 6.4c.9.6.9 1.9 0 2.4l-10 6.4c-1 .6-2.2-.1-2.2-1.2V5.6Z" />
    </svg>
  )
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  )
}

export function PlusIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.8">
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function ChevronLeftIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.8">
      <path d="m15 5-7 7 7 7" />
    </Svg>
  )
}

export function ChevronDownIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.8">
      <path d="m5 9 7 7 7-7" />
    </Svg>
  )
}

export function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  )
}

export function SortIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <path d="M4 7h12M4 12h9M4 17h6" />
      <path d="M18 8v8M15 13l3 3 3-3" />
    </Svg>
  )
}

export function RewindIcon({ seconds = 15 }: { seconds?: number }) {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <path d="M4 8V3m0 5 4-4M4 8l4 4" />
      <path d="M5.3 13a7.4 7.4 0 1 0 1.2-6" />
      <text
        x="12"
        y="14.5"
        fill="currentColor"
        stroke="none"
        fontSize="6"
        fontWeight="700"
        textAnchor="middle"
      >
        {seconds}
      </text>
    </Svg>
  )
}

export function ForwardIcon({ seconds = 30 }: { seconds?: number }) {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <path d="M20 8V3m0 5-4-4m4 4-4 4" />
      <path d="M18.7 13a7.4 7.4 0 1 1-1.2-6" />
      <text
        x="12"
        y="14.5"
        fill="currentColor"
        stroke="none"
        fontSize="6"
        fontWeight="700"
        textAnchor="middle"
      >
        {seconds}
      </text>
    </Svg>
  )
}

export function SearchIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <circle cx="10.5" cy="10.5" r="6.2" />
      <path d="m15.2 15.2 4.8 4.8" />
    </Svg>
  )
}

export function QueueIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <path d="M5 5h3v14H5zM10.5 8h3v11h-3zM16 11h3v8h-3z" />
    </Svg>
  )
}

export function ShuffleIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.7">
      <path d="M4 7h2.5c5.5 0 5.5 10 11 10H20" />
      <path d="m17 14 3 3-3 3M4 17h2.5c2.2 0 3.5-1.6 4.7-3.5M14.5 9.2C15.3 8 16.2 7 17.5 7H20" />
      <path d="m17 4 3 3-3 3" />
    </Svg>
  )
}

export function ArrowRightIcon() {
  return (
    <Svg stroke="currentColor" strokeWidth="1.8">
      <path d="m9 5 7 7-7 7" />
    </Svg>
  )
}

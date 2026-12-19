import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
  type ReactNode,
} from 'react'

interface TiltCardProps {
  children: ReactNode
  className?: string
  strength?: number
  style?: CSSProperties
  onClick?: (event: ReactMouseEvent<HTMLDivElement>) => void
  locked?: boolean
}

export function TiltCard({
  children,
  className = '',
  strength = 12,
  style,
  onClick,
  locked = false,
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const startPointRef = useRef({ x: 0, y: 0 })
  const startedAtRef = useRef(0)
  const movedRef = useRef(false)
  const [pressing, setPressing] = useState(false)

  const updateTilt = (clientX: number, clientY: number) => {
    const card = cardRef.current
    if (!card) return
    const bounds = card.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width))
    const y = Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height))
    card.style.setProperty('--tilt-x', `${(0.5 - y) * strength * 2}deg`)
    card.style.setProperty('--tilt-y', `${(x - 0.5) * strength * 2}deg`)
    card.style.setProperty('--glow-x', `${x * 100}%`)
    card.style.setProperty('--glow-y', `${y * 100}%`)
  }

  const resetTilt = () => {
    setPressing(false)
    const card = cardRef.current
    if (!card) return
    card.style.setProperty('--tilt-x', '0deg')
    card.style.setProperty('--tilt-y', '0deg')
  }

  useEffect(() => {
    if (!pressing) return
    const handleMove = (event: PointerEvent) => {
      const dx = event.clientX - startPointRef.current.x
      const dy = event.clientY - startPointRef.current.y
      if (Math.hypot(dx, dy) > 10) movedRef.current = true
      updateTilt(event.clientX, event.clientY)
    }
    const handleEnd = () => resetTilt()
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleEnd)
    window.addEventListener('pointercancel', handleEnd)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleEnd)
      window.removeEventListener('pointercancel', handleEnd)
    }
  }, [pressing])

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    startPointRef.current = { x: event.clientX, y: event.clientY }
    startedAtRef.current = performance.now()
    movedRef.current = false
    setPressing(true)
    updateTilt(event.clientX, event.clientY)
  }

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const heldFor = performance.now() - startedAtRef.current
    if (movedRef.current || heldFor > 360) return
    onClick?.(event)
  }

  return (
    <div
      ref={cardRef}
      className={`tilt-card ${locked ? 'tilt-card--locked' : ''} ${pressing ? 'is-pressing' : ''} ${className}`.trim()}
      style={style}
      data-no-swipe={locked ? '' : undefined}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      {children}
    </div>
  )
}

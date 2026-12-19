import { useEffect, useRef } from 'react'

interface RubberBandState {
  startX: number
  startY: number
  edgeStartY: number | null
  direction: -1 | 1 | null
  dragging: boolean
  resetTimer: number
  active: boolean
}

export function useRubberBandScroll<T extends HTMLElement>() {
  const elementRef = useRef<T | null>(null)

  useEffect(() => {
    const element = elementRef.current
    if (!element) return

    const state: RubberBandState = {
      startX: 0,
      startY: 0,
      edgeStartY: null,
      direction: null,
      dragging: false,
      resetTimer: 0,
      active: false,
    }

    const reset = (immediate = false) => {
      window.clearTimeout(state.resetTimer)
      state.edgeStartY = null
      state.direction = null
      state.dragging = false
      element.style.transition = immediate
        ? 'none'
        : 'transform 0.56s cubic-bezier(0.2, 1.34, 0.32, 1)'
      element.style.transform = 'translate3d(0, 0, 0)'
      state.resetTimer = window.setTimeout(() => {
        element.style.transition = ''
        element.style.transform = ''
      }, 600)
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      state.active = false
      const target = event.target as HTMLElement
      if (target.closest('.tilt-card, [data-no-bounce]')) return

      state.active = true
      window.clearTimeout(state.resetTimer)
      element.style.transition = 'none'
      element.style.transform = ''
      state.startX = event.touches[0].clientX
      state.startY = event.touches[0].clientY
      state.edgeStartY = null
      state.direction = null
      state.dragging = false
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!state.active || event.touches.length !== 1) return
      const touchX = event.touches[0].clientX
      const touchY = event.touches[0].clientY
      const delta = touchY - state.startY
      const horizontalDelta = touchX - state.startX
      const verticalIntent =
        Math.abs(delta) > 5 && Math.abs(delta) > Math.abs(horizontalDelta) * 1.12
      const maxScrollTop = Math.max(0, element.scrollHeight - element.clientHeight)
      const atTop = element.scrollTop <= 0
      const atBottom = element.scrollTop >= maxScrollTop - 1
      const direction: -1 | 1 | null =
        verticalIntent && atTop && delta > 0
          ? 1
          : verticalIntent && atBottom && delta < 0
            ? -1
            : null

      if (!direction) {
        if (state.dragging) reset()
        return
      }

      if (state.edgeStartY == null || state.direction !== direction) {
        state.edgeStartY = touchY
        state.direction = direction
      }

      const pullDistance = Math.min(
        132,
        Math.abs(touchY - state.edgeStartY) * 0.92,
      )
      const resistedDistance =
        direction * Math.min(88, Math.pow(pullDistance, 0.82) * 1.45)
      state.dragging = true
      event.preventDefault()
      element.style.transition = 'none'
      element.style.transform = `translate3d(0, ${resistedDistance}px, 0)`
    }

    const onTouchEnd = () => {
      state.active = false
      if (state.dragging) reset()
    }

    element.addEventListener('touchstart', onTouchStart, { passive: true })
    element.addEventListener('touchmove', onTouchMove, { passive: false })
    element.addEventListener('touchend', onTouchEnd, { passive: true })
    element.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      window.clearTimeout(state.resetTimer)
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  return elementRef
}

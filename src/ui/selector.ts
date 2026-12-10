const DEGREES_PER_DETENT = 30
const TICK_DEGREES = 4
const DRAG_PX_PER_DETENT = 22

interface SelectorDrag {
  pointerId: number
  startX: number
  startY: number
  startValue: number
  hasMoved: boolean
}

// === PUBLIC API ===

/**
 * <bro-selector> — rotary lever with one detent per integer between `min` and `max`.
 * Tap either half to step, drag, or use arrows; listen for `change`.
 */
export class Selector extends HTMLElement {
  min = 0
  max = 6
  label = ''
  private currentValue = 0
  private drag: SelectorDrag | undefined

  get value() { return this.currentValue }
  set value(value: number) {
    this.currentValue = Math.max(this.min, Math.min(this.max, Math.round(value)))
    this.draw()
  }

  connectedCallback() {
    if (this.firstChild) return
    this.innerHTML = '<div class="selector__ticks"></div><div class="selector__seat"></div><div class="selector__hub"></div><div class="selector__lever"></div>'
    this.setAttribute('role', 'slider')
    this.tabIndex = 0
    this.title = 'Tap either side or drag to change'
    this.addEventListener('pointerdown', this.startDrag)
    this.addEventListener('pointermove', this.moveDrag)
    this.addEventListener('pointerup', this.endDrag)
    this.addEventListener('pointercancel', this.endDrag)
    this.addEventListener('keydown', this.handleKey)
    this.draw()
  }

  // === PRIVATE HELPERS ===

  private commit(value: number) {
    const previousValue = this.currentValue
    this.value = value
    if (this.currentValue !== previousValue) this.dispatchEvent(new Event('change', { bubbles: true }))
  }

  private draw() {
    const middle = (this.min + this.max) / 2
    this.style.setProperty('--turn', `${(this.currentValue - middle) * DEGREES_PER_DETENT}deg`)
    this.style.setProperty('--ticks', this.tickGradient())
    this.setAttribute('aria-label', this.label)
    this.setAttribute('aria-valuemin', String(this.min))
    this.setAttribute('aria-valuemax', String(this.max))
    this.setAttribute('aria-valuenow', String(this.currentValue))
  }

  private tickGradient() {
    const detentCount = this.max - this.min + 1
    const middleIndex = (detentCount - 1) / 2
    const startDegrees = -middleIndex * DEGREES_PER_DETENT - TICK_DEGREES / 2
    const stops: string[] = []
    for (let index = 0; index < detentCount; index++) {
      const tickStart = index * DEGREES_PER_DETENT
      const tickEnd = tickStart + TICK_DEGREES
      const colour = index === middleIndex ? 'var(--ice)' : 'var(--silver)'
      stops.push(`${colour} ${tickStart}deg ${tickEnd}deg`, `transparent ${tickEnd}deg ${tickStart + DEGREES_PER_DETENT}deg`)
    }
    stops[stops.length - 1] = `transparent ${(detentCount - 1) * DEGREES_PER_DETENT + TICK_DEGREES}deg`
    return `conic-gradient(from ${startDegrees}deg,${stops.join(',')})`
  }

  private startDrag = (event: PointerEvent) => {
    if (event.button > 0) return
    event.preventDefault()
    this.setPointerCapture(event.pointerId)
    this.focus()
    this.drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startValue: this.currentValue, hasMoved: false }
  }

  private moveDrag = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.pointerId !== event.pointerId) return
    const travelPx = event.clientX - drag.startX + (drag.startY - event.clientY)
    const detents = Math.round(travelPx / DRAG_PX_PER_DETENT)
    if (detents !== 0) drag.hasMoved = true
    if (drag.hasMoved) this.commit(drag.startValue + detents)
  }

  private endDrag = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.pointerId !== event.pointerId) return
    this.drag = undefined
    if (drag.hasMoved || event.type !== 'pointerup') return
    const bounds = this.getBoundingClientRect()
    const isLeftHalf = event.clientX < bounds.left + bounds.width / 2
    this.commit(this.currentValue + (isLeftHalf ? -1 : 1))
  }

  private handleKey = (event: KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }
    const step = steps[event.key]
    if (step === undefined) return
    event.preventDefault()
    this.commit(this.currentValue + step)
  }
}
customElements.define('bro-selector', Selector)

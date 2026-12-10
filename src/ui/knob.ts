const SWEEP_DEGREES = 270
const FINE_DRAG_DIVISOR = 5
const COARSE_KEY_MULTIPLIER = 10

interface KnobDrag {
  pointerId: number
  startX: number
  startY: number
  startValue: number
}

// === PUBLIC API ===

/**
 * <bro-knob> — continuous value with a value ring and an optional modulation arc.
 * Configure `min`, `max`, `step`, `defaultValue`, `formatValue` and `label`, then listen for `input`.
 */
export class Knob extends HTMLElement {
  min = 0
  max = 100
  step = 0.5
  defaultValue = 0
  formatValue: (value: number) => string = value => String(Math.round(value))
  label = ''
  private currentValue = 0
  private modulationFraction = 0
  private drag: KnobDrag | undefined

  get value() { return this.currentValue }
  set value(value: number) {
    const snapped = Math.round(value / this.step) * this.step
    this.currentValue = Math.max(this.min, Math.min(this.max, snapped))
    this.draw()
  }

  get valueText() { return this.formatValue(this.currentValue) }

  /** Modulation range shown around the value, as a fraction of the full sweep (0–1). */
  set modulationSpan(fraction: number) {
    this.modulationFraction = Math.max(0, Math.min(1, fraction))
    this.draw()
  }

  connectedCallback() {
    if (this.firstChild) return
    this.innerHTML = '<div class="knob__mod"></div><div class="knob__ring"></div><div class="knob__cap"></div>'
    this.setAttribute('role', 'slider')
    this.tabIndex = 0
    this.title = 'Drag · arrows for fine · double-click resets'
    this.addEventListener('pointerdown', this.startDrag)
    this.addEventListener('pointermove', this.moveDrag)
    this.addEventListener('pointerup', this.endDrag)
    this.addEventListener('pointercancel', this.endDrag)
    this.addEventListener('dblclick', () => this.commit(this.defaultValue))
    this.addEventListener('keydown', this.handleKey)
    this.draw()
  }

  // === PRIVATE HELPERS ===

  private commit(value: number) {
    const previousValue = this.currentValue
    this.value = value
    if (this.currentValue !== previousValue) this.dispatchEvent(new Event('input', { bubbles: true }))
  }

  private draw() {
    const turnDegrees = ((this.currentValue - this.min) / (this.max - this.min)) * SWEEP_DEGREES
    const halfSpanDegrees = (this.modulationFraction * SWEEP_DEGREES) / 2
    const modulationFrom = Math.max(0, turnDegrees - halfSpanDegrees)
    const modulationTo = Math.min(SWEEP_DEGREES, turnDegrees + halfSpanDegrees)
    this.style.setProperty('--turn', `${turnDegrees}deg`)
    this.style.setProperty('--mod-from', `${modulationFrom}deg`)
    this.style.setProperty('--mod-span', `${modulationTo - modulationFrom}deg`)
    this.setAttribute('aria-label', this.label)
    this.setAttribute('aria-valuemin', String(this.min))
    this.setAttribute('aria-valuemax', String(this.max))
    this.setAttribute('aria-valuenow', String(this.currentValue))
    this.setAttribute('aria-valuetext', this.valueText)
  }

  private startDrag = (event: PointerEvent) => {
    if (event.button > 0) return
    event.preventDefault()
    this.setPointerCapture(event.pointerId)
    this.focus()
    this.drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startValue: this.currentValue }
  }

  private moveDrag = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.pointerId !== event.pointerId) return
    const travelPx = drag.startY - event.clientY + (event.clientX - drag.startX)
    const valuePerPx = event.shiftKey ? this.step / FINE_DRAG_DIVISOR : this.step
    this.commit(drag.startValue + travelPx * valuePerPx)
  }

  private endDrag = (event: PointerEvent) => {
    if (this.drag?.pointerId === event.pointerId) this.drag = undefined
  }

  private handleKey = (event: KeyboardEvent) => {
    const keyStep = event.shiftKey ? this.step * COARSE_KEY_MULTIPLIER : this.step
    const targets: Record<string, number> = {
      ArrowUp: this.currentValue + keyStep,
      ArrowRight: this.currentValue + keyStep,
      ArrowDown: this.currentValue - keyStep,
      ArrowLeft: this.currentValue - keyStep,
      Home: this.min,
      End: this.max
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    this.commit(target)
  }
}
customElements.define('bro-knob', Knob)

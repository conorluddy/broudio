export interface NoteGesture {
  /** Identifies the pointer, so the same source can later lift the note. */
  source: string
  note: number
  /** True when Shift was held, asking for the note to be pinned or unpinned. */
  shouldTogglePin: boolean
}
export interface KeybedState {
  /** MIDI note of the lowest key; expected to be a C. */
  baseNote: number
  /** Typing hint per key, indexed by semitone above `baseNote`. */
  hints: readonly string[]
  activeNotes: ReadonlySet<number>
  pinnedNotes: ReadonlySet<number>
}
export interface NoteBend {
  source: string
  bendCents: number
}
declare global {
  interface HTMLElementEventMap {
    notepress: CustomEvent<NoteGesture>
    notelift: CustomEvent<NoteGesture>
    notebend: CustomEvent<NoteBend>
  }
}

const KEY_COUNT = 25
const WHITE_KEY_COUNT = 15
const BLACK_PITCH_CLASSES = [1, 3, 6, 8, 10]
/** The outer 15% on each side of a key is its bend zone; the middle 70% plays in tune. */
export const BEND_ZONE_FRACTION = 0.15
const MAX_BEND_CENTS = 200

interface PointerPress {
  note: number | null
  /** Where the pressed key sits, so a sideways drag can be measured against it. */
  keyCentreX: number
  keyWidth: number
}

interface KeyParts {
  key: HTMLElement
  name: HTMLElement | null
  hint: HTMLElement
}

// === PUBLIC API ===

/**
 * <bro-keybed> — two octaves of keys. Touch, slide and multi-touch emit
 * `notepress` / `notelift`; the owner decides what sounds and passes it back via `update`.
 * With `isBendEnabled`, a finger stays on the key it pressed and sideways movement into the
 * key's edge zones, or beyond the key, emits `notebend` instead of sliding to the next key.
 */
export class Keybed extends HTMLElement {
  private keys: KeyParts[] = []
  private state: KeybedState = { baseNote: 48, hints: [], activeNotes: new Set(), pinnedNotes: new Set() }
  private pointerPresses = new Map<number, PointerPress>()

  get isBendEnabled() { return this.hasAttribute('data-bend') }
  set isBendEnabled(isEnabled: boolean) { this.toggleAttribute('data-bend', isEnabled) }

  update(state: KeybedState) {
    this.state = state
    this.draw()
  }

  connectedCallback() {
    if (this.firstChild) return
    this.build()
    this.addEventListener('pointerdown', this.startPointer)
    this.addEventListener('pointermove', this.trackPointer)
    this.addEventListener('pointerup', this.endPointer)
    this.addEventListener('pointercancel', this.endPointer)
    this.addEventListener('contextmenu', event => event.preventDefault())
    this.draw()
  }

  // === PRIVATE HELPERS ===

  private build() {
    const whiteKeys: HTMLElement[] = []
    const blackKeys: HTMLElement[] = []
    for (let offset = 0; offset < KEY_COUNT; offset++) {
      const isBlack = BLACK_PITCH_CLASSES.includes(offset % 12)
      const key = document.createElement('div')
      key.className = isBlack ? 'key key--black' : 'key key--white'
      key.dataset.offset = String(offset)
      key.innerHTML = `${isBlack ? '' : '<span class="key__name"></span>'}<span class="key__hint"></span><span class="key__tick"></span>`
      if (isBlack) key.style.left = `${(whiteKeys.length / WHITE_KEY_COUNT) * 100}%`
      ;(isBlack ? blackKeys : whiteKeys).push(key)
      this.keys.push({ key, name: key.querySelector('.key__name'), hint: key.querySelector('.key__hint')! })
    }
    this.append(...whiteKeys, ...blackKeys)
  }

  private draw() {
    const { baseNote, hints, activeNotes, pinnedNotes } = this.state
    for (const [offset, { key, name, hint }] of this.keys.entries()) {
      const note = baseNote + offset
      key.classList.toggle('is-down', activeNotes.has(note))
      key.classList.toggle('is-pinned', pinnedNotes.has(note))
      hint.textContent = hints[offset] ?? ''
      if (name) name.textContent = note % 12 === 0 ? `C${note / 12 - 1}` : ''
    }
  }

  private keyAtPoint(clientX: number, clientY: number): HTMLElement | null {
    const key = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-offset]')
    return key && this.contains(key) ? key : null
  }

  private emit(type: 'notepress' | 'notelift', event: PointerEvent, note: number) {
    const detail = { source: `pointer${event.pointerId}`, note, shouldTogglePin: event.shiftKey }
    this.dispatchEvent(new CustomEvent<NoteGesture>(type, { detail }))
  }

  private startPointer = (event: PointerEvent) => {
    if (event.button > 0) return
    event.preventDefault()
    this.setPointerCapture(event.pointerId)
    this.pointerPresses.set(event.pointerId, { note: null, keyCentreX: 0, keyWidth: 0 })
    this.trackPointer(event)
  }

  private trackPointer = (event: PointerEvent) => {
    const press = this.pointerPresses.get(event.pointerId)
    if (!press) return
    if (this.isBendEnabled && press.note !== null) return this.bend(event, press)
    const key = this.keyAtPoint(event.clientX, event.clientY)
    const nextNote = key ? this.state.baseNote + Number(key.dataset.offset) : null
    if (nextNote === press.note) return
    if (press.note !== null) this.emit('notelift', event, press.note)
    press.note = nextNote
    if (!key || nextNote === null) return
    const keyBounds = key.getBoundingClientRect()
    press.keyCentreX = keyBounds.left + keyBounds.width / 2
    press.keyWidth = keyBounds.width
    this.emit('notepress', event, nextNote)
    // A press that lands in an edge zone starts already bent.
    if (this.isBendEnabled) this.bend(event, press)
  }

  private bend(event: PointerEvent, press: PointerPress) {
    const distanceFromCentre = event.clientX - press.keyCentreX
    const inTuneHalfWidth = press.keyWidth * (0.5 - BEND_ZONE_FRACTION)
    const distanceIntoZone = Math.sign(distanceFromCentre) * Math.max(0, Math.abs(distanceFromCentre) - inTuneHalfWidth)
    // The full bend is reached one key-width past the in-tune area, so there is room for fine control beyond the key's edge.
    const bendCents = Math.max(-MAX_BEND_CENTS, Math.min(MAX_BEND_CENTS, (distanceIntoZone / press.keyWidth) * MAX_BEND_CENTS))
    this.dispatchEvent(new CustomEvent<NoteBend>('notebend', { detail: { source: `pointer${event.pointerId}`, bendCents } }))
  }

  private endPointer = (event: PointerEvent) => {
    const press = this.pointerPresses.get(event.pointerId)
    this.pointerPresses.delete(event.pointerId)
    if (press && press.note !== null) this.emit('notelift', event, press.note)
  }
}
customElements.define('bro-keybed', Keybed)

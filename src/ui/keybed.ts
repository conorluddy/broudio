export interface NoteGesture {
  /** Identifies the pointer, so the same source can later lift the note. */
  source: string
  note: number
}
export interface KeybedState {
  /** MIDI note of the lowest key; expected to be a C. */
  baseNote: number
  /** Typing hint per key, indexed by semitone above `baseNote`. */
  hints: readonly string[]
  activeNotes: ReadonlySet<number>
}
declare global {
  interface HTMLElementEventMap {
    notepress: CustomEvent<NoteGesture>
    notelift: CustomEvent<NoteGesture>
  }
}

const KEY_COUNT = 25
const WHITE_KEY_COUNT = 15
const BLACK_PITCH_CLASSES = [1, 3, 6, 8, 10]

interface KeyParts {
  key: HTMLElement
  name: HTMLElement | null
  hint: HTMLElement
}

// === PUBLIC API ===

/**
 * <bro-keybed> — two octaves of keys. Touch, slide and multi-touch emit
 * `notepress` / `notelift`; the owner decides what sounds and passes it back via `update`.
 */
export class Keybed extends HTMLElement {
  private keys: KeyParts[] = []
  private state: KeybedState = { baseNote: 48, hints: [], activeNotes: new Set() }
  private pointerNotes = new Map<number, number | null>()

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
    const { baseNote, hints, activeNotes } = this.state
    for (const [offset, { key, name, hint }] of this.keys.entries()) {
      const note = baseNote + offset
      key.classList.toggle('is-down', activeNotes.has(note))
      hint.textContent = hints[offset] ?? ''
      if (name) name.textContent = note % 12 === 0 ? `C${note / 12 - 1}` : ''
    }
  }

  private noteAtPoint(clientX: number, clientY: number): number | null {
    const key = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-offset]')
    if (!key || !this.contains(key)) return null
    return this.state.baseNote + Number(key.dataset.offset)
  }

  private emit(type: 'notepress' | 'notelift', pointerId: number, note: number) {
    this.dispatchEvent(new CustomEvent<NoteGesture>(type, { detail: { source: `pointer${pointerId}`, note } }))
  }

  private startPointer = (event: PointerEvent) => {
    if (event.button > 0) return
    event.preventDefault()
    this.setPointerCapture(event.pointerId)
    this.pointerNotes.set(event.pointerId, null)
    this.trackPointer(event)
  }

  private trackPointer = (event: PointerEvent) => {
    const previousNote = this.pointerNotes.get(event.pointerId)
    if (previousNote === undefined) return
    const nextNote = this.noteAtPoint(event.clientX, event.clientY)
    if (nextNote === previousNote) return
    this.pointerNotes.set(event.pointerId, nextNote)
    if (previousNote !== null) this.emit('notelift', event.pointerId, previousNote)
    if (nextNote !== null) this.emit('notepress', event.pointerId, nextNote)
  }

  private endPointer = (event: PointerEvent) => {
    const note = this.pointerNotes.get(event.pointerId)
    this.pointerNotes.delete(event.pointerId)
    if (note !== undefined && note !== null) this.emit('notelift', event.pointerId, note)
  }
}
customElements.define('bro-keybed', Keybed)

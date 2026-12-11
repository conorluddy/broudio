import { POLYPHONY, type Instrument } from './engine.js'

export interface ManualState {
  octave: number
  isLatched: boolean
  activeNotes: Set<number>
  /** Notes that keep sounding after their key is lifted, until unpinned or released. */
  pinnedNotes: Set<number>
}
export const OCTAVE_MIN = 0
export const OCTAVE_MAX = 6

interface HeldNote {
  manualIndex: number
  note: number
}

// === PUBLIC API ===

/** Note state for several keyboards that feed one instrument and share its voices. */
export class Manuals {
  readonly states: ManualState[]
  private held = new Map<string, HeldNote>()
  private soundingOrder: number[] = []
  private instrument: Instrument | undefined

  constructor(
    startOctaves: number[],
    private ensureInstrument: () => Instrument,
    private onChange: () => void
  ) {
    this.states = startOctaves.map(octave => ({ octave, isLatched: false, activeNotes: new Set<number>(), pinnedNotes: new Set<number>() }))
  }

  get voiceCount() { return this.soundingOrder.length }

  baseNote(manualIndex: number) { return 12 * (this.states[manualIndex].octave + 1) }

  /**
   * `source` identifies the finger or key, so the same source can later lift the note.
   * `shouldTogglePin` pins the note so it outlives the press, or unpins and stops a pinned one.
   */
  press(source: string, manualIndex: number, note: number, shouldTogglePin = false) {
    if (this.held.has(source)) return
    this.instrument = this.ensureInstrument()
    const manual = this.states[manualIndex]
    if (shouldTogglePin && manual.pinnedNotes.delete(note)) {
      if (!this.isHeld(manualIndex, note)) this.removeNote(manualIndex, note)
      return this.onChange()
    }
    if (shouldTogglePin) manual.pinnedNotes.add(note)
    this.held.set(source, { manualIndex, note })
    if (manual.isLatched && manual.activeNotes.has(note)) this.removeNote(manualIndex, note)
    else if (!manual.activeNotes.has(note)) this.addNote(this.instrument, manualIndex, note)
    this.onChange()
  }

  /** Bends the note this source is holding; the bend ends when the source lifts. */
  bend(source: string, bendCents: number) {
    const heldNote = this.held.get(source)
    if (heldNote) this.instrument?.bendNote(heldNote.note, bendCents)
  }

  lift(source: string) {
    const heldNote = this.held.get(source)
    if (!heldNote) return
    this.held.delete(source)
    const { manualIndex, note } = heldNote
    // A latched note keeps sounding after the finger lifts, so it must come back to pitch.
    this.instrument?.bendNote(note, 0)
    if (!this.shouldKeepSounding(manualIndex, note)) this.removeNote(manualIndex, note)
    this.onChange()
  }

  /** Pins every note being held right now; with nothing held, unpins everything instead. */
  togglePinsForHeldNotes() {
    if (this.held.size === 0) {
      for (const [manualIndex, manual] of this.states.entries()) {
        const pinnedNotes = [...manual.pinnedNotes]
        manual.pinnedNotes.clear()
        if (!manual.isLatched) for (const note of pinnedNotes) this.removeNote(manualIndex, note)
      }
    }
    for (const { manualIndex, note } of this.held.values()) this.states[manualIndex].pinnedNotes.add(note)
    this.onChange()
  }

  toggleLatch(manualIndex: number) {
    const manual = this.states[manualIndex]
    manual.isLatched = !manual.isLatched
    if (!manual.isLatched) {
      for (const note of [...manual.activeNotes]) if (!this.shouldKeepSounding(manualIndex, note)) this.removeNote(manualIndex, note)
    }
    this.onChange()
  }

  setOctave(manualIndex: number, octave: number) {
    const clampedOctave = Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, octave))
    if (clampedOctave === this.states[manualIndex].octave) return
    this.releaseManual(manualIndex)
    this.states[manualIndex].octave = clampedOctave
    this.onChange()
  }

  releaseManual(manualIndex: number) {
    for (const [source, heldNote] of [...this.held]) if (heldNote.manualIndex === manualIndex) this.held.delete(source)
    this.states[manualIndex].pinnedNotes.clear()
    for (const note of [...this.states[manualIndex].activeNotes]) this.removeNote(manualIndex, note)
    this.onChange()
  }

  releaseAll() {
    this.held.clear()
    this.soundingOrder = []
    for (const manual of this.states) {
      manual.activeNotes.clear()
      manual.pinnedNotes.clear()
    }
    this.instrument?.releaseAll()
    this.onChange()
  }

  // === PRIVATE HELPERS ===

  private addNote(instrument: Instrument, manualIndex: number, note: number) {
    if (!this.soundingOrder.includes(note)) {
      if (this.soundingOrder.length >= POLYPHONY) {
        // The engine steals its oldest voice inside noteOn; soundingOrder mirrors its order.
        const stolenNote = this.soundingOrder.shift()!
        for (const manual of this.states) {
          manual.activeNotes.delete(stolenNote)
          manual.pinnedNotes.delete(stolenNote)
        }
      }
      this.soundingOrder.push(note)
    }
    this.states[manualIndex].activeNotes.add(note)
    instrument.noteOn(note)
  }

  private removeNote(manualIndex: number, note: number) {
    if (!this.states[manualIndex].activeNotes.delete(note)) return
    if (this.states.some(manual => manual.activeNotes.has(note))) return
    this.soundingOrder = this.soundingOrder.filter(soundingNote => soundingNote !== note)
    this.instrument?.noteOff(note)
  }

  private shouldKeepSounding(manualIndex: number, note: number) {
    const manual = this.states[manualIndex]
    return manual.isLatched || manual.pinnedNotes.has(note) || this.isHeld(manualIndex, note)
  }

  private isHeld(manualIndex: number, note: number) {
    for (const heldNote of this.held.values()) if (heldNote.manualIndex === manualIndex && heldNote.note === note) return true
    return false
  }
}

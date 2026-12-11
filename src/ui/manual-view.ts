import { OCTAVE_MAX, OCTAVE_MIN, type Manuals } from '../manuals.js'
import { Keybed } from './keybed.js'
import { Selector } from './selector.js'

export interface ManualViewOptions {
  label: string
  manualIndex: number
  manuals: Manuals
  /** Typing hint per key, indexed by semitone above the manual's lowest key. */
  hints: readonly string[]
  press(source: string, manualIndex: number, note: number, shouldTogglePin: boolean): void
}
export interface ManualView {
  element: HTMLElement
  keybed: Keybed
  draw(): void
}

// === PUBLIC API ===

export function formatManualRange(octave: number) { return `C${octave}–C${octave + 2}` }

/** ManualStrip (octave Selector, latch Switch + LED, release Push) beside a Well of Keys. */
export function createManualView({ label, manualIndex, manuals, hints, press }: ManualViewOptions): ManualView {
  const element = document.createElement('div')
  element.className = 'manual'
  element.innerHTML = `
    <div class="manual-strip label">
      <div class="manual-strip__heading"><span>${label}</span><span class="manual-strip__range"></span></div>
      <div class="manual-strip__controls">
        <div class="manual-strip__stack"><span data-slot="selector"></span><span>Octave</span></div>
        <div class="manual-strip__stack">
          <div class="manual-strip__latch"><span class="led"></span>Latch</div>
          <button class="switch" aria-pressed="false" aria-label="${label} latch"></button>
          <button class="push" aria-label="${label} release"></button>
          <span>Release</span>
        </div>
      </div>
    </div>
    <div class="well manual__bed"><span data-slot="keybed"></span></div>`

  const selector = new Selector()
  selector.min = OCTAVE_MIN
  selector.max = OCTAVE_MAX
  selector.label = `${label} octave`
  selector.addEventListener('change', () => manuals.setOctave(manualIndex, selector.value))
  element.querySelector('[data-slot=selector]')!.replaceWith(selector)

  const keybed = new Keybed()
  keybed.setAttribute('role', 'group')
  keybed.setAttribute('aria-label', `${label} keys`)
  keybed.addEventListener('notepress', event => press(event.detail.source, manualIndex, event.detail.note, event.detail.shouldTogglePin))
  keybed.addEventListener('notelift', event => manuals.lift(event.detail.source))
  keybed.addEventListener('notebend', event => manuals.bend(event.detail.source, event.detail.bendCents))
  element.querySelector('[data-slot=keybed]')!.replaceWith(keybed)

  const range = element.querySelector<HTMLElement>('.manual-strip__range')!
  const latchLed = element.querySelector<HTMLElement>('.led')!
  const latchSwitch = element.querySelector<HTMLButtonElement>('.switch')!
  latchSwitch.addEventListener('click', () => manuals.toggleLatch(manualIndex))
  element.querySelector<HTMLButtonElement>('.push')!.addEventListener('click', () => manuals.releaseManual(manualIndex))

  const draw = () => {
    const { octave, isLatched, activeNotes, pinnedNotes } = manuals.states[manualIndex]
    selector.value = octave
    range.textContent = formatManualRange(octave)
    latchLed.dataset.state = isLatched ? 'active' : 'off'
    latchSwitch.setAttribute('aria-pressed', String(isLatched))
    keybed.update({ baseNote: manuals.baseNote(manualIndex), hints, activeNotes, pinnedNotes })
  }
  draw()
  return { element, keybed, draw }
}

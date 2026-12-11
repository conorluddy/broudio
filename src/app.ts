import { parameters, patch, type Id } from './model.js'
import { Pad, POLYPHONY, type Instrument } from './engine.js'
import { Manuals } from './manuals.js'
import { startMidi, type MidiConnection } from './midi.js'
import { createCapture, type Capture } from './capture.js'
import { createOutput, readStoredVolumePercent, storeVolumePercent, volumeDefinition, type Output } from './output.js'
import type { Knob } from './ui/knob.js'
import { createManualView, formatManualRange } from './ui/manual-view.js'
import { createScope, type Scope } from './ui/scope.js'
import { createParameterControl } from './ui/parameter-control.js'

const MANUAL_LABELS = ['Lower', 'Upper']
const START_OCTAVES = [2, 4]
// Z–M plays the lower manual's first octave; Q–I plays the upper manual's first octave plus its top C.
const TYPING_CODES = ['KeyZ','KeyS','KeyX','KeyD','KeyC','KeyV','KeyG','KeyB','KeyH','KeyN','KeyJ','KeyM','KeyQ','Digit2','KeyW','Digit3','KeyE','KeyR','Digit5','KeyT','Digit6','KeyY','Digit7','KeyU','KeyI']
const LOWER_TYPED_KEY_COUNT = 12
// Full Movement sweeps Tone across 60° of the knob's 270° travel.
const TONE_MODULATION_MAX_SPAN = 60 / 270

// === AUDIO ===

let audioContext: AudioContext | undefined
let output: Output | undefined
let instrument: Instrument | undefined
let volumePercent = readStoredVolumePercent()
function ensureInstrument(): Instrument {
  audioContext ??= new AudioContext()
  output ??= createOutput(audioContext, volumePercent)
  instrument ??= new Pad(audioContext, output.input)
  if (audioContext.state !== 'running') void audioContext.resume().catch(reportAudioError)
  return instrument
}
function reportAudioError(error: unknown) {
  console.error(JSON.stringify({ event: 'audio_unavailable', message: String(error) }))
  manuals.releaseAll()
  statusOutput.textContent = 'Audio unavailable. Try playing again.'
}
function press(source: string, manualIndex: number, note: number) {
  try { manuals.press(source, manualIndex, note) } catch (error) { reportAudioError(error) }
}

// === DISPLAY ===

const statusOutput = document.querySelector<HTMLOutputElement>('#status')!
const rangeLabel = document.querySelector<HTMLElement>('#range')!
const voiceLeds = Array.from({ length: POLYPHONY }, () => {
  const led = document.createElement('span')
  led.className = 'led'
  return led
})
document.querySelector('#voices')!.append(...voiceLeds)
document.querySelector('#patch-name')!.textContent = patch.name

function draw() {
  for (const view of manualViews) view.draw()
  const voiceCount = manuals.voiceCount
  if (voiceCount) wakeScope()
  statusOutput.textContent = voiceCount ? `${voiceCount} / ${POLYPHONY} voices` : 'Ready'
  voiceLeds.forEach((led, index) => { led.dataset.state = index < voiceCount ? 'voice' : 'off' })
  rangeLabel.textContent = manuals.states.map(manual => formatManualRange(manual.octave)).reverse().join(' / ')
}

// === PARAMETERS ===

const knobs = {} as Record<Id, Knob>
function drawToneModulation() { knobs.tone.modulationSpan = (patch.values.movement / 100) * TONE_MODULATION_MAX_SPAN }
for (const id of Object.keys(parameters) as Id[]) {
  const control = createParameterControl(parameters[id], patch.values[id], value => {
    patch.values[id] = value
    instrument?.setParameter(id, value)
    drawToneModulation()
  })
  knobs[id] = control.knob
  document.querySelector('#parameters')!.append(control.element)
}
drawToneModulation()
document.querySelector('#parameters')!.append(createParameterControl(volumeDefinition, volumePercent, value => {
  volumePercent = value
  output?.setVolume(value)
  storeVolumePercent(value)
}).element)

// === MANUALS ===

const manuals = new Manuals(START_OCTAVES, ensureInstrument, draw)
const typingHints = TYPING_CODES.map(code => code.replace(/^Key|^Digit/, ''))
const manualViews = MANUAL_LABELS.map((label, manualIndex) => createManualView({
  label, manualIndex, manuals, press,
  hints: manualIndex === 0 ? typingHints.slice(0, LOWER_TYPED_KEY_COUNT) : typingHints.slice(LOWER_TYPED_KEY_COUNT)
}))
// Upper manual sits above the lower one, like an organ.
document.querySelector('#manuals')!.append(...manualViews.map(view => view.element).reverse())
draw()

// === TYPING ===

window.addEventListener('keydown', event => {
  if (event.key === 'Escape') return manuals.releaseAll()
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  const typedIndex = TYPING_CODES.indexOf(event.code)
  if (typedIndex < 0) return
  const manualIndex = typedIndex < LOWER_TYPED_KEY_COUNT ? 0 : 1
  const semitone = manualIndex === 0 ? typedIndex : typedIndex - LOWER_TYPED_KEY_COUNT
  press(event.code, manualIndex, manuals.baseNote(manualIndex) + semitone)
})
window.addEventListener('keyup', event => manuals.lift(event.code))
window.addEventListener('blur', () => manuals.releaseAll())

// === MIDI ===

const midiSwitch = document.createElement('button')
midiSwitch.className = 'switch'
midiSwitch.setAttribute('aria-pressed', 'false')
midiSwitch.setAttribute('aria-label', 'MIDI input')
const midiLed = document.createElement('span')
midiLed.className = 'led'
midiLed.dataset.state = 'off'
const midiLabel = document.createElement('span')
midiLabel.className = 'label'
midiLabel.textContent = 'MIDI'
const midiStatus = document.createElement('span')
midiStatus.className = 'midi__status'
midiStatus.textContent = 'Off'
const midiControl = document.createElement('div')
midiControl.className = 'midi'
midiControl.append(midiLed, midiLabel, midiSwitch, midiStatus)
document.querySelector('#utilities')!.append(midiControl)

let midiConnection: MidiConnection | undefined
let isMidiStarting = false

function showMidi(isOn: boolean, text: string) {
  midiSwitch.setAttribute('aria-pressed', String(isOn))
  midiLed.dataset.state = isOn ? 'active' : 'off'
  midiStatus.textContent = text
}
function stopMidi() {
  midiConnection?.stop()
  midiConnection = undefined
  showMidi(false, 'Off')
}
async function startMidiInput() {
  isMidiStarting = true
  const result = await startMidi({
    onNoteOn: (source, note) => press(source, note < manuals.baseNote(1) ? 0 : 1, note),
    onNoteOff: source => manuals.lift(source),
    onDeviceNamesChanged: deviceNames => showMidi(true, deviceNames.join(', ') || 'No MIDI device')
  })
  isMidiStarting = false
  if (result.ok) midiConnection = result.connection
  else showMidi(false, 'MIDI unavailable')
}
midiSwitch.addEventListener('click', () => {
  if (isMidiStarting) return
  if (midiConnection) stopMidi()
  else void startMidiInput()
})

// === CAPTURE ===

const captureControl = document.createElement('div')
captureControl.className = 'capture'
captureControl.innerHTML = `<span class="led"></span><span>Record</span>
  <button class="switch" aria-pressed="false" aria-label="Record"></button>
  <span class="capture__elapsed">0:00</span>`
document.querySelector('#utilities')!.append(captureControl)
const captureLed = captureControl.querySelector<HTMLElement>('.led')!
const captureSwitch = captureControl.querySelector<HTMLButtonElement>('.switch')!
const captureElapsed = captureControl.querySelector<HTMLElement>('.capture__elapsed')!
let capture: Capture | undefined
let captureTimerId: number | undefined

function drawCapture() {
  const isRecording = capture?.state.phase === 'recording'
  captureLed.dataset.state = isRecording ? 'active' : 'off'
  captureSwitch.setAttribute('aria-pressed', String(isRecording))
  const elapsedSeconds = Math.floor(capture?.elapsedSeconds ?? 0)
  captureElapsed.textContent = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`
  if (!isRecording) clearInterval(captureTimerId)
}

async function startCapture() {
  ensureInstrument()
  capture ??= createCapture(audioContext!, output!.postLimiter, drawCapture)
  try {
    await capture.start(patch.name)
  } catch {
    // capture.start has already logged the structured error.
    statusOutput.textContent = 'Recording unavailable.'
    return
  }
  captureTimerId = window.setInterval(drawCapture, 1000)
  drawCapture()
}

captureSwitch.addEventListener('click', () => {
  if (capture?.state.phase === 'recording') return capture.stop()
  void startCapture()
})

// === SCOPE ===

const scopeCanvas = document.querySelector<HTMLCanvasElement>('#scope')!
let scope: Scope | undefined
function wakeScope() {
  if (!audioContext || !output) return
  if (!scope) {
    const analyser = audioContext.createAnalyser()
    output.postLimiter.connect(analyser)
    scope = createScope(scopeCanvas, analyser)
  }
  scope.wake()
}

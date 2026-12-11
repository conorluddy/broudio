import { createDrumControls } from './ui/drum-controls.js'
import { parameters, type Id } from './model.js'
import { Pad, POLYPHONY, type Instrument } from './engine.js'
import { Manuals } from './manuals.js'
import { startMidi, type MidiConnection } from './midi.js'
import { createCapture, type Capture } from './capture.js'
import { createOutput, readStoredVolumePercent, storeVolumePercent, volumeDefinition, type Output } from './output.js'
import { createManualView, formatManualRange } from './ui/manual-view.js'
import { createScope, type Scope } from './ui/scope.js'
import { createParameterControl, type ParameterControl } from './ui/parameter-control.js'
import { createPatchControls } from './ui/patch-controls.js'
import { builtInPatches, createDefaultLibrary, haveSameValues, listPatches, nameCopy, parseLibrary, serialiseLibrary, type PatchLibrary } from './patches.js'

const MANUAL_LABELS = ['Lower', 'Upper']
const START_OCTAVES = [2, 4]
// Both rows follow the piano pattern: letters are white keys, the row above holds the black keys.
// Z–/ plays the lower manual from its lowest C up to E; Q–] plays the upper manual from C up to G.
const LOWER_TYPING_CODES = ['KeyZ','KeyS','KeyX','KeyD','KeyC','KeyV','KeyG','KeyB','KeyH','KeyN','KeyJ','KeyM','Comma','KeyL','Period','Semicolon','Slash']
const UPPER_TYPING_CODES = ['KeyQ','Digit2','KeyW','Digit3','KeyE','KeyR','Digit5','KeyT','Digit6','KeyY','Digit7','KeyU','KeyI','Digit9','KeyO','Digit0','KeyP','BracketLeft','Equal','BracketRight']
const TYPING_CODES = [...LOWER_TYPING_CODES, ...UPPER_TYPING_CODES]
const LOWER_TYPED_KEY_COUNT = LOWER_TYPING_CODES.length
const PUNCTUATION_HINTS: Record<string, string> = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', BracketLeft: '[', BracketRight: ']', Equal: '=' }
// Full Movement sweeps Tone across 60° of the knob's 270° travel.
const TONE_MODULATION_MAX_SPAN = 60 / 270
const PATCHES_STORAGE_KEY = 'broudio.patches'

// === AUDIO ===

let audioContext: AudioContext | undefined
let output: Output | undefined
let instrument: Instrument | undefined
let volumePercent = readStoredVolumePercent()
function ensureAudio() {
  audioContext ??= new AudioContext()
  output ??= createOutput(audioContext, volumePercent)
  if (audioContext.state !== 'running') void audioContext.resume().catch(reportAudioError)
  return { context: audioContext, destination: output.input }
}
function ensureInstrument(): Instrument {
  const { context, destination } = ensureAudio()
  return instrument ??= new Pad(context, destination, library.currentValues)
}
function reportAudioError(error: unknown) {
  console.error(JSON.stringify({ event: 'audio_unavailable', message: String(error) }))
  drumControls.stop()
  manuals.releaseAll()
  statusOutput.textContent = 'Audio unavailable. Try playing again.'
}
function press(source: string, manualIndex: number, note: number, shouldTogglePin = false) {
  try { manuals.press(source, manualIndex, note, shouldTogglePin) } catch (error) { reportAudioError(error) }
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

function draw() {
  for (const view of manualViews) view.draw()
  const voiceCount = manuals.voiceCount
  if (voiceCount) wakeScope()
  statusOutput.textContent = voiceCount ? `${voiceCount} / ${POLYPHONY} voices` : 'Ready'
  voiceLeds.forEach((led, index) => { led.dataset.state = index < voiceCount ? 'voice' : 'off' })
  rangeLabel.textContent = manuals.states.map(manual => formatManualRange(manual.octave)).reverse().join(' / ')
}

// === PARAMETERS ===

const library = readStoredLibrary()
const parameterControls = {} as Record<Id, ParameterControl>
function drawToneModulation() { parameterControls.tone.knob.modulationSpan = (library.currentValues.movement / 100) * TONE_MODULATION_MAX_SPAN }
for (const id of Object.keys(parameters) as Id[]) {
  const control = createParameterControl(parameters[id], library.currentValues[id], value => {
    library.currentValues[id] = value
    instrument?.setParameter(id, value)
    drawToneModulation()
    drawPatch()
    storeLibrary()
  })
  parameterControls[id] = control
  document.querySelector('#parameters')!.append(control.element)
}
drawToneModulation()
document.querySelector('#parameters')!.append(createParameterControl(volumeDefinition, volumePercent, value => {
  volumePercent = value
  output?.setVolume(value)
  storeVolumePercent(value)
}).element)

// === PATCHES ===

const patchNumberLabel = document.querySelector<HTMLElement>('#patch-number')!
const patchControls = createPatchControls({
  nameElement: document.querySelector<HTMLElement>('#patch-name')!,
  onPrevious: () => loadPatch(library.currentIndex - 1),
  onNext: () => loadPatch(library.currentIndex + 1),
  onSave: savePatch,
  onRename: renamePatch
})
document.querySelector('.display__name')!.after(patchControls.element)
drawPatch()

function currentPatch() { return listPatches(library)[library.currentIndex] }
function isUserPatch() { return library.currentIndex >= builtInPatches.length }

/** Switches patch, discarding unsaved edits of the one left; the index wraps. */
function loadPatch(index: number) {
  const patchCount = listPatches(library).length
  library.currentIndex = (index + patchCount) % patchCount
  library.currentValues = { ...currentPatch().values }
  for (const id of Object.keys(parameters) as Id[]) {
    parameterControls[id].setValue(library.currentValues[id])
    instrument?.setParameter(id, library.currentValues[id])
  }
  drawToneModulation()
  drawPatch()
  storeLibrary()
}
function savePatch() {
  const values = { ...library.currentValues }
  if (isUserPatch()) {
    library.userPatches[library.currentIndex - builtInPatches.length] = { ...currentPatch(), values }
  } else {
    const name = nameCopy(currentPatch().name, listPatches(library).map(patch => patch.name))
    library.userPatches.push({ version: 1, engine: 'pad', name, values })
    library.currentIndex = listPatches(library).length - 1
  }
  drawPatch()
  storeLibrary()
}
function renamePatch(name: string) {
  if (!isUserPatch()) return
  library.userPatches[library.currentIndex - builtInPatches.length] = { ...currentPatch(), name }
  drawPatch()
  storeLibrary()
}
function drawPatch() {
  const patch = currentPatch()
  patchNumberLabel.textContent = `Patch ${String(library.currentIndex + 1).padStart(2, '0')} · Pad`
  document.title = `Broudio · ${patch.name}`
  patchControls.draw({ name: patch.name, isEdited: !haveSameValues(patch.values, library.currentValues), isRenamable: isUserPatch() })
}
function readStoredLibrary(): PatchLibrary {
  const json = localStorage.getItem(PATCHES_STORAGE_KEY)
  if (json === null) return createDefaultLibrary()
  const result = parseLibrary(json)
  if (result.ok) return result.value
  console.error(JSON.stringify({ event: 'patches_unreadable', code: result.error.code, message: result.error.message }))
  return createDefaultLibrary()
}
function storeLibrary() { localStorage.setItem(PATCHES_STORAGE_KEY, serialiseLibrary(library)) }

// === MANUALS ===

const manuals = new Manuals(START_OCTAVES, ensureInstrument, draw)
const typingHints = TYPING_CODES.map(code => PUNCTUATION_HINTS[code] ?? code.replace(/^Key|^Digit/, ''))
const manualViews = MANUAL_LABELS.map((label, manualIndex) => createManualView({
  label, manualIndex, manuals, press,
  hints: manualIndex === 0 ? typingHints.slice(0, LOWER_TYPED_KEY_COUNT) : typingHints.slice(LOWER_TYPED_KEY_COUNT)
}))
// Upper manual sits above the lower one, like an organ.
document.querySelector('#manuals')!.append(...manualViews.map(view => view.element).reverse())
draw()

const drumControls = createDrumControls(ensureAudio, wakeScope, reportAudioError)

// === TYPING ===

// Leave text editing and native form controls in charge of their keys.
const isTypingInField = (event: KeyboardEvent) => event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select'))
const isDrumButton = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest('.beat-header button, .drum-pad')
window.addEventListener('keydown', event => {
  if (isTypingInField(event) || event.metaKey || event.ctrlKey || event.altKey) return
  if (isDrumButton(event) && (event.code === 'Space' || event.code === 'Enter')) {
    if (event.repeat) event.preventDefault()
    return
  }
  if (event.key === 'Escape') { drumControls.stop(); manuals.releaseAll(); return }
  if (event.code === 'Space') {
    // Stops the page scrolling; the keyup guard below stops a focused switch or button from being clicked.
    event.preventDefault()
    if (!event.repeat) manuals.togglePinsForHeldNotes()
    return
  }
  if (event.repeat) return
  if (drumControls.handleShortcut(event.code)) { event.preventDefault(); return }
  const typedIndex = TYPING_CODES.indexOf(event.code)
  if (typedIndex < 0) return
  const manualIndex = typedIndex < LOWER_TYPED_KEY_COUNT ? 0 : 1
  const semitone = manualIndex === 0 ? typedIndex : typedIndex - LOWER_TYPED_KEY_COUNT
  press(event.code, manualIndex, manuals.baseNote(manualIndex) + semitone, event.shiftKey)
})
window.addEventListener('keyup', event => {
  if (event.code === 'Space' && !isTypingInField(event) && !isDrumButton(event)) event.preventDefault()
  manuals.lift(event.code)
})
window.addEventListener('blur', () => manuals.releaseAll())

// === BEND ===

const bendControl = document.createElement('div')
bendControl.className = 'bend'
bendControl.innerHTML = `<span class="led"></span><span>Bend</span>
  <button class="switch" aria-pressed="false" aria-label="Pitch bend on key edges"></button>`
document.querySelector('#utilities')!.append(bendControl)
const bendLed = bendControl.querySelector<HTMLElement>('.led')!
const bendSwitch = bendControl.querySelector<HTMLButtonElement>('.switch')!
bendSwitch.addEventListener('click', () => {
  const isBendEnabled = bendSwitch.getAttribute('aria-pressed') !== 'true'
  bendSwitch.setAttribute('aria-pressed', String(isBendEnabled))
  bendLed.dataset.state = isBendEnabled ? 'active' : 'off'
  for (const view of manualViews) view.keybed.isBendEnabled = isBendEnabled
})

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
  ensureAudio()
  capture ??= createCapture(audioContext!, output!.postLimiter, () => currentPatch().name, drawCapture)
  try {
    await capture.start()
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

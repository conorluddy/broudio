import { parameters, patch, type Id } from './model.js'
import { Pad, type Instrument } from './engine.js'

let context: AudioContext | undefined
let engine: Instrument | undefined
class Parameter extends HTMLElement {
  connectedCallback() {
    const id = this.dataset.id as Id
    const def = parameters[id]
    this.innerHTML = `<label for="p-${id}">${def.label}<output></output></label><input id="p-${id}" type="range" min="${def.min}" max="${def.max}" step="0.5" title="Arrow keys for fine adjustment. Double-click to reset.">`
    const input = this.querySelector('input')!
    input.value = String(patch.values[id])
    const update = () => {
      patch.values[id] = input.valueAsNumber
      const value = input.value + def.unit
      this.querySelector('output')!.value = value
      input.setAttribute('aria-valuetext', value)
      engine?.setParameter(id, input.valueAsNumber)
    }
    input.oninput = update
    input.ondblclick = () => { input.value = String(def.initial); update() }
    update()
  }
}
customElements.define('pad-parameter', Parameter)
for (const id of Object.keys(parameters)) {
  const control = document.createElement('pad-parameter')
  control.dataset.id = id
  document.querySelector('#controls')!.append(control)
}

const layout = 'awsedftgyhujk'
const held = new Map<string, number>()
const active = new Set<number>()
const keys: HTMLButtonElement[] = []
const latch = document.querySelector<HTMLButtonElement>('#latch')!
let latched = false
function draw() {
  keys.forEach((key, i) => key.classList.toggle('active', active.has(i+60)))
  document.querySelector('#status')!.textContent = active.size ? active.size + ' / 8 voices' : 'Ready to play'
}
function stop(note: number) { active.delete(note); engine?.noteOff(note) }
function clearNotes() { held.clear(); active.clear(); engine?.releaseAll(); draw() }
function press(source: string, note: number) {
  if (held.has(source)) return
  try {
    context ??= new AudioContext()
    engine ??= new Pad(context)
    if (context.state !== 'running') void context.resume().catch(audioError)
    held.set(source, note)
    if (latched && active.has(note)) stop(note)
    else if (!active.has(note)) {
      if (active.size === 8) active.delete(active.values().next().value!)
      engine.noteOn(note)
      active.add(note)
    }
    draw()
  } catch { audioError() }
}
function audioError() { clearNotes(); document.querySelector('#status')!.textContent = 'Audio unavailable. Try playing again.' }
function lift(source: string) {
  const note = held.get(source)
  held.delete(source)
  if (note !== undefined && !latched && ![...held.values()].includes(note)) stop(note)
  draw()
}
let white = 0
for (const [i, letter] of [...layout].entries()) {
  const key = document.createElement('button')
  key.className = 'key'
  if ('wetyu'.includes(letter)) {
    key.classList.add('black')
    key.style.left = white * 12.5 + '%'
  } else white++
  key.textContent = letter.toUpperCase()
  key.setAttribute('aria-label', ['C4','C sharp 4','D4','E flat 4','E4','F4','F sharp 4','G4','A flat 4','A4','B flat 4','B4','C5'][i])
  key.onpointerdown = e => { if (e.button === 0) { key.setPointerCapture(e.pointerId); press('p'+e.pointerId, 60+i) } }
  key.onlostpointercapture = e => lift('p'+e.pointerId)
  key.onkeydown = e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) press('focus',60+i) } }
  key.onkeyup = () => lift('focus')
  key.onblur = () => lift('focus')
  keys.push(key)
  document.querySelector('#keys')!.append(key)
}
latch.onclick = () => {
  latched = !latched
  latch.setAttribute('aria-pressed', String(latched))
  if (!latched) for (const note of active) if (![...held.values()].includes(note)) stop(note)
  draw()
}
document.querySelector<HTMLButtonElement>('#release')!.onclick = clearNotes
window.onkeydown = e => {
  if (e.key === 'Escape') clearNotes()
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !/^Key[A-Z]$/.test(e.code)) return
  const i = layout.indexOf(e.code.slice(3).toLowerCase())
  if (i >= 0) press(e.code, 60+i)
}
window.onkeyup = e => lift(e.code)
window.onblur = clearNotes

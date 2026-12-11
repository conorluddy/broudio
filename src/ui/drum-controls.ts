import { Beat } from '../beat.js'
import { drumKeys, isGenre, kits, readDrumSettings } from '../drums.js'
import { Percussion } from '../percussion.js'
import { volumeDefinition } from '../output.js'
import { createParameterControl } from './parameter-control.js'

interface DrumAudio { context: AudioContext; destination: AudioNode }

export function createDrumControls(ensureAudio: () => DrumAudio, wakeScope: () => void, reportError: (error: unknown) => void) {
  const storageKey = 'broudio.drums'
  const settings = readDrumSettings(localStorage.getItem(storageKey))
  const genreSelect = document.querySelector<HTMLSelectElement>('#drum-genre')!
  const tempo = document.querySelector<HTMLInputElement>('#tempo')!
  const play = document.querySelector<HTMLButtonElement>('#beat-play')!
  const row = document.querySelector<HTMLElement>('#drum-pads')!
  let context: AudioContext | undefined
  let drums: Percussion | undefined
  let interval: number | undefined
  const beat = new Beat(settings.genre, settings.bpm, (sound, time, velocity) => drums!.strike(sound, time, velocity))
  const buttons = drumKeys.map((code, index) => {
    const button = document.createElement('button')
    button.className = 'drum-pad'
    const hint = document.createElement('kbd')
    hint.textContent = code === 'Quote' ? "'" : code.slice(3)
    const name = document.createElement('span')
    button.append(hint, name)
    button.addEventListener('pointerdown', event => { if (event.button === 0) hit(index) })
    button.addEventListener('click', event => { if (event.detail === 0) hit(index) })
    row.append(button)
    return { button, name }
  })
  let displayedGenre: string | undefined
  function drawKit() {
    if (displayedGenre === beat.activeGenre) return
    displayedGenre = beat.activeGenre
    kits[beat.activeGenre].pads.forEach((pad, index) => { buttons[index].name.textContent = pad.label })
  }
  function persist() { localStorage.setItem(storageKey, JSON.stringify(settings)) }
  function prepare() {
    const audio = ensureAudio()
    context = audio.context
    drums ??= new Percussion(context, audio.destination, settings.level)
    return context
  }
  function hit(index: number) {
    try {
      const now = prepare().currentTime
      beat.tick(now)
      drawKit()
      drums!.strike(kits[beat.activeGenre].pads[index].sound, now)
      buttons[index].button.animate([{ backgroundColor: 'var(--signal)' }, { backgroundColor: 'var(--ink-600)' }], 140)
      wakeScope()
    } catch (error) { reportError(error) }
  }
  function select() {
    beat.select(settings.genre, settings.bpm, context?.currentTime ?? 0)
    drawKit()
    persist()
  }
  function stop() {
    clearInterval(interval)
    beat.stop(context?.currentTime ?? 0)
    play.textContent = 'Play beat'
    play.setAttribute('aria-pressed', 'false')
    drawKit()
  }
  for (const genre of Object.keys(kits)) genreSelect.add(new Option(genre, genre))
  genreSelect.value = settings.genre
  tempo.value = String(settings.bpm)
  genreSelect.addEventListener('change', () => {
    if (!isGenre(genreSelect.value)) return
    settings.genre = genreSelect.value
    settings.bpm = kits[settings.genre].bpm
    tempo.value = String(settings.bpm)
    select()
  })
  function commitTempo() {
    if (tempo.value !== '' && tempo.validity.valid && settings.bpm !== tempo.valueAsNumber) {
      settings.bpm = tempo.valueAsNumber
      select()
    }
    tempo.value = String(settings.bpm)
  }
  tempo.addEventListener('change', commitTempo)
  tempo.addEventListener('keydown', event => { if (event.key === 'Enter') tempo.blur() })
  play.addEventListener('click', () => {
    if (beat.isPlaying) return stop()
    try {
      const audio = prepare()
      beat.start(audio.currentTime)
      wakeScope()
      interval = window.setInterval(() => { beat.tick(audio.currentTime); drawKit(); wakeScope() }, 25)
      play.textContent = 'Stop beat'
      play.setAttribute('aria-pressed', 'true')
    } catch (error) { stop(); reportError(error) }
  })
  row.after(createParameterControl({ ...volumeDefinition, label: 'Drum level', initial: 50 }, settings.level, value => {
    settings.level = value
    drums?.setLevel(value)
    persist()
  }).element)
  drawKit()
  return {
    stop,
    handleShortcut(code: string) {
      const index = drumKeys.findIndex(key => key === code)
      if (index < 0) return false
      hit(index)
      return true
    }
  }
}

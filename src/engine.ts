import { parameters, type Id } from './model.js'

export interface Instrument {
  noteOn(note: number): void
  noteOff(note: number): void
  releaseAll(): void
  /** Shifts one sounding note's pitch; 0 returns it to pitch. */
  bendNote(note: number, bendCents: number): void
  setParameter(id: Id, value: number): void
}
export const POLYPHONY = 8
// Exponential approach reaches ~98% after 4 time constants, so "seconds" is the audible length of the fade.
const TIME_CONSTANTS_PER_ENVELOPE = 4
const SMOOTHING_SECONDS = 0.04
interface Voice {
  sawtooth: OscillatorNode
  triangle: OscillatorNode
  sub: OscillatorNode
  bendCents: number
  sawtoothLevel: GainNode
  triangleLevel: GainNode
  subLevel: GainNode
  stop(fadeTimeConstantSeconds: number): void
}
export class Pad implements Instrument {
  private attackSeconds: number
  private releaseSeconds: number
  private values: Record<Id, number>
  private voices = new Map<number, Voice>()
  private filter: BiquadFilterNode
  private motion: GainNode
  private wet: GainNode
  constructor(private ctx: BaseAudioContext, destination: AudioNode, initialValues: Record<Id, number>) {
    this.values = { ...initialValues }
    this.attackSeconds = parameters.attack.scale(initialValues.attack)
    this.releaseSeconds = parameters.release.scale(initialValues.release)
    this.filter = ctx.createBiquadFilter()
    this.filter.Q.value = 1.4
    this.motion = ctx.createGain()
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.13
    lfo.connect(this.motion).connect(this.filter.detune)
    lfo.start()
    const reverb = ctx.createConvolver()
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const samples = impulse.getChannelData(ch)
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random()*2-1) * (1-i/samples.length)**3
    }
    reverb.buffer = impulse
    this.wet = ctx.createGain()
    this.filter.connect(reverb).connect(this.wet).connect(destination)
    this.filter.connect(destination)
    for (const id of Object.keys(initialValues) as Id[]) this.setParameter(id, initialValues[id])
  }
  setParameter(id: Id, value: number) {
    const now = this.ctx.currentTime
    this.values[id] = value
    // Oscillator settings reach sounding voices too, so a latched chord can be shaped by ear.
    if (id === 'shape' || id === 'detune' || id === 'sub') for (const voice of this.voices.values()) this.shapeVoice(voice, now)
    if (id === 'tone') this.filter.frequency.setTargetAtTime(180 * 40 ** (value/100), now, 0.04)
    if (id === 'movement') this.motion.gain.setTargetAtTime(value * 8, now, 0.04)
    if (id === 'space') this.wet.gain.setTargetAtTime(value/100, now, 0.04)
    if (id === 'attack') this.attackSeconds = parameters.attack.scale(value)
    if (id === 'release') this.releaseSeconds = parameters.release.scale(value)
  }
  noteOn(note: number) {
    if (this.voices.has(note)) return
    if (this.voices.size >= POLYPHONY) this.stop(this.voices.keys().next().value!, 0.015)
    const ctx = this.ctx, now = ctx.currentTime
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0, now)
    amp.gain.setTargetAtTime(0.048, now, this.attackSeconds / TIME_CONSTANTS_PER_ENVELOPE)
    amp.connect(this.filter)
    const frequencyHz = 440 * 2 ** ((note-69)/12)
    const startOscillator = (type: OscillatorType, oscillatorFrequencyHz: number) => {
      const oscillator = ctx.createOscillator()
      oscillator.type = type
      oscillator.frequency.value = oscillatorFrequencyHz
      const level = ctx.createGain()
      level.gain.value = 0
      oscillator.connect(level).connect(amp)
      oscillator.start()
      return { oscillator, level }
    }
    const sawtooth = startOscillator('sawtooth', frequencyHz)
    const triangle = startOscillator('triangle', frequencyHz)
    const sub = startOscillator('sine', frequencyHz / 2)
    const oscillators = [sawtooth.oscillator, triangle.oscillator, sub.oscillator]
    const voice: Voice = {
      sawtooth: sawtooth.oscillator, triangle: triangle.oscillator, sub: sub.oscillator, bendCents: 0,
      sawtoothLevel: sawtooth.level, triangleLevel: triangle.level, subLevel: sub.level,
      stop: fadeTimeConstantSeconds => {
        const end = ctx.currentTime
        amp.gain.cancelAndHoldAtTime(end)
        amp.gain.setTargetAtTime(0, end, fadeTimeConstantSeconds)
        oscillators[0].onended = () => amp.disconnect()
        oscillators.forEach(oscillator => oscillator.stop(end + fadeTimeConstantSeconds*8))
      }
    }
    this.shapeVoice(voice)
    this.voices.set(note, voice)
  }
  /** Applies Shape, Detune, Sub and the voice's bend to one voice: immediately for a new voice, smoothed at `smoothFromTime` for a sounding one. */
  private shapeVoice(voice: Voice, smoothFromTime?: number) {
    const set = (parameter: AudioParam, value: number) => {
      if (smoothFromTime === undefined) parameter.value = value
      else parameter.setTargetAtTime(value, smoothFromTime, SMOOTHING_SECONDS)
    }
    const sawtoothShare = this.values.shape / 100
    const detuneCents = parameters.detune.scale(this.values.detune)
    // The two levels always sum to 2, the level of the original equal mix, so Shape changes colour more than loudness.
    set(voice.sawtoothLevel.gain, sawtoothShare * 2)
    set(voice.triangleLevel.gain, (1 - sawtoothShare) * 2)
    set(voice.subLevel.gain, this.values.sub / 100)
    set(voice.sawtooth.detune, voice.bendCents - detuneCents)
    set(voice.triangle.detune, voice.bendCents + detuneCents)
    set(voice.sub.detune, voice.bendCents)
  }
  bendNote(note: number, bendCents: number) {
    const voice = this.voices.get(note)
    if (!voice || voice.bendCents === bendCents) return
    voice.bendCents = bendCents
    this.shapeVoice(voice, this.ctx.currentTime)
  }
  private stop(note: number, fadeTimeConstantSeconds: number) {
    this.voices.get(note)?.stop(fadeTimeConstantSeconds)
    this.voices.delete(note)
  }
  noteOff(note: number) { this.stop(note, this.releaseSeconds / TIME_CONSTANTS_PER_ENVELOPE) }
  releaseAll() { for (const note of this.voices.keys()) this.stop(note, 0.015) }
}

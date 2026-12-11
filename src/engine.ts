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
// Slow modulators with periods that share no common multiple for minutes, so a held chord does not audibly loop.
const FILTER_SWEEP_PERIOD_SECONDS = 7.7
const PITCH_DRIFT_PERIOD_SECONDS = 11.3
const BLEND_DRIFT_PERIOD_SECONDS = 17.9
const PAN_DRIFT_PERIODS_SECONDS = [13.7, 23.3]
// Depths at Movement 100.
const MAX_FILTER_SWEEP_CENTS = 800
const MAX_PITCH_DRIFT_CENTS = 7
const MAX_BLEND_DRIFT = 0.35
const MAX_PAN_DRIFT = 0.6
const REVERB_SEED = 0x51ab
// The panner's equal-power law takes 3 dB off a centred voice; √2 puts it back.
const VOICE_LEVEL = 0.048 * Math.SQRT2

/** A modulator output and its mirror image, so neighbouring voices can move in opposite directions. */
interface Drift {
  rising: GainNode
  falling: GainNode
}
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
  private filterSweep: GainNode
  private pitchDrift: Drift
  private blendDrift: Drift
  private panDrifts: Drift[]
  private startedVoiceCount = 0
  private wet: GainNode
  constructor(private ctx: BaseAudioContext, destination: AudioNode, initialValues: Record<Id, number>) {
    this.values = { ...initialValues }
    this.attackSeconds = parameters.attack.scale(initialValues.attack)
    this.releaseSeconds = parameters.release.scale(initialValues.release)
    this.filter = ctx.createBiquadFilter()
    this.filter.Q.value = 1.4
    this.filterSweep = ctx.createGain()
    this.startModulator(FILTER_SWEEP_PERIOD_SECONDS).connect(this.filterSweep).connect(this.filter.detune)
    this.pitchDrift = this.createDrift(PITCH_DRIFT_PERIOD_SECONDS)
    this.blendDrift = this.createDrift(BLEND_DRIFT_PERIOD_SECONDS)
    this.panDrifts = PAN_DRIFT_PERIODS_SECONDS.map(periodSeconds => this.createDrift(periodSeconds))
    const reverb = ctx.createConvolver()
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
    // Seeded so two renders of the same performance are identical and can be compared.
    const nextRandom = createSeededRandom(REVERB_SEED)
    for (let ch = 0; ch < 2; ch++) {
      const samples = impulse.getChannelData(ch)
      for (let i = 0; i < samples.length; i++) samples[i] = (nextRandom()*2-1) * (1-i/samples.length)**3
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
    if (id === 'movement') {
      const depth = value / 100
      const setDepth = (gain: AudioParam, target: number) => gain.setTargetAtTime(target, now, SMOOTHING_SECONDS)
      const setDriftDepth = (drift: Drift, target: number) => { setDepth(drift.rising.gain, target); setDepth(drift.falling.gain, -target) }
      setDepth(this.filterSweep.gain, depth * MAX_FILTER_SWEEP_CENTS)
      setDriftDepth(this.pitchDrift, depth * MAX_PITCH_DRIFT_CENTS)
      setDriftDepth(this.blendDrift, depth * MAX_BLEND_DRIFT)
      for (const panDrift of this.panDrifts) setDriftDepth(panDrift, depth * MAX_PAN_DRIFT)
    }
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
    amp.gain.setTargetAtTime(VOICE_LEVEL, now, this.attackSeconds / TIME_CONSTANTS_PER_ENVELOPE)
    // Each voice follows a different pan modulator or its mirror, so a chord spreads and shifts across the stereo field.
    const panner = ctx.createStereoPanner()
    const panDrift = this.panDrifts[this.startedVoiceCount % this.panDrifts.length]
    const panSource = Math.floor(this.startedVoiceCount / this.panDrifts.length) % 2 ? panDrift.falling : panDrift.rising
    this.startedVoiceCount++
    panSource.connect(panner.pan)
    amp.connect(panner).connect(this.filter)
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
    // The pair drifts apart and back, and trades level, so the beating and colour of a held note keep changing.
    const modulations: [AudioNode, AudioParam][] = [
      [panSource, panner.pan],
      [this.pitchDrift.rising, sawtooth.oscillator.detune], [this.pitchDrift.falling, triangle.oscillator.detune],
      [this.blendDrift.rising, sawtooth.level.gain], [this.blendDrift.falling, triangle.level.gain]
    ]
    for (const [source, parameter] of modulations.slice(1)) source.connect(parameter)
    const oscillators = [sawtooth.oscillator, triangle.oscillator, sub.oscillator]
    const voice: Voice = {
      sawtooth: sawtooth.oscillator, triangle: triangle.oscillator, sub: sub.oscillator, bendCents: 0,
      sawtoothLevel: sawtooth.level, triangleLevel: triangle.level, subLevel: sub.level,
      stop: fadeTimeConstantSeconds => {
        const end = ctx.currentTime
        amp.gain.cancelAndHoldAtTime(end)
        amp.gain.setTargetAtTime(0, end, fadeTimeConstantSeconds)
        oscillators[0].onended = () => {
          panner.disconnect()
          for (const [source, parameter] of modulations) source.disconnect(parameter)
        }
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
  private startModulator(periodSeconds: number): OscillatorNode {
    const modulator = this.ctx.createOscillator()
    modulator.frequency.value = 1 / periodSeconds
    modulator.start()
    return modulator
  }
  private createDrift(periodSeconds: number): Drift {
    const modulator = this.startModulator(periodSeconds)
    const drift = { rising: this.ctx.createGain(), falling: this.ctx.createGain() }
    drift.rising.gain.value = 0
    drift.falling.gain.value = 0
    modulator.connect(drift.rising)
    modulator.connect(drift.falling)
    return drift
  }
  private stop(note: number, fadeTimeConstantSeconds: number) {
    this.voices.get(note)?.stop(fadeTimeConstantSeconds)
    this.voices.delete(note)
  }
  noteOff(note: number) { this.stop(note, this.releaseSeconds / TIME_CONSTANTS_PER_ENVELOPE) }
  releaseAll() { for (const note of this.voices.keys()) this.stop(note, 0.015) }
}

// mulberry32: small, fast and good enough for a noise burst.
function createSeededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

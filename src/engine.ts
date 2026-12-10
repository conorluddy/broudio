import { parameters, type Id } from './model.js'

export interface Instrument {
  noteOn(note: number): void
  noteOff(note: number): void
  releaseAll(): void
  setParameter(id: Id, value: number): void
}
export const POLYPHONY = 8
// Exponential approach reaches ~98% after 4 time constants, so "seconds" is the audible length of the fade.
const TIME_CONSTANTS_PER_ENVELOPE = 4
export class Pad implements Instrument {
  private attackSeconds: number
  private releaseSeconds: number
  private voices = new Map<number, (fade: number) => void>()
  private filter: BiquadFilterNode
  private motion: GainNode
  private wet: GainNode
  constructor(private ctx: BaseAudioContext, destination: AudioNode, initialValues: Record<Id, number>) {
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
    const oscillators = (['sawtooth','triangle'] as const).map((type, i) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = 440 * 2 ** ((note-69)/12)
      osc.detune.value = i ? 6 : -6
      osc.connect(amp)
      osc.start()
      return osc
    })
    this.voices.set(note, fade => {
      const end = ctx.currentTime
      amp.gain.cancelAndHoldAtTime(end)
      amp.gain.setTargetAtTime(0, end, fade)
      oscillators[0].onended = () => amp.disconnect()
      oscillators.forEach(osc => osc.stop(end + fade*8))
    })
  }
  private stop(note: number, fade: number) {
    this.voices.get(note)?.(fade)
    this.voices.delete(note)
  }
  noteOff(note: number) { this.stop(note, this.releaseSeconds / TIME_CONSTANTS_PER_ENVELOPE) }
  releaseAll() { for (const note of this.voices.keys()) this.stop(note, 0.015) }
}

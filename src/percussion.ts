import type { DrumSound } from './drums.js'

/** One shared mix control. Each strike gets its own source so tails can overlap. */
export class Percussion {
  private buffers = new Map<DrumSound, AudioBuffer>()
  private gain: GainNode

  constructor(private context: BaseAudioContext, destination: AudioNode, level: number) {
    this.gain = context.createGain()
    this.gain.gain.value = (level / 100) ** 2
    this.gain.connect(destination)
  }

  setLevel(level: number) {
    this.gain.gain.setTargetAtTime((level / 100) ** 2, this.context.currentTime, 0.015)
  }

  strike(sound: DrumSound, time: number, velocity = 1): () => void {
    let buffer = this.buffers.get(sound)
    if (!buffer) {
      buffer = renderHit(this.context, sound)
      this.buffers.set(sound, buffer)
    }
    const source = this.context.createBufferSource()
    const accent = this.context.createGain()
    accent.gain.value = velocity
    source.buffer = buffer
    source.connect(accent).connect(this.gain)
    source.onended = () => { source.disconnect(); accent.disconnect() }
    source.start(time)
    return () => source.stop()
  }
}

function renderHit(context: BaseAudioContext, sound: DrumSound): AudioBuffer {
  const { sampleRate } = context
  const buffer = context.createBuffer(1, Math.ceil(sampleRate * 0.8), sampleRate)
  const samples = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  let seed = 12345
  let previousNoise = 0
  for (let index = 0; index < samples.length; index++) {
    const t = index / sampleRate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    const bright = (noise - previousNoise) / 2
    previousNoise = noise
    const decay = (rate: number) => Math.exp(-t * rate)
    const sine = (hz: number) => Math.sin(tau * hz * t)
    let hit: number
    switch (sound) {
      case 'roundKick': case 'tightKick': case 'deepKick': {
        const [baseHz, rate] = sound === 'roundKick' ? [52, 12] : sound === 'tightKick' ? [60, 20] : [44, 9]
        hit = 0.8 * decay(rate) * Math.sin(tau * (baseHz * t + 2.8 * (1 - decay(55))))
        break
      }
      case 'snare': case 'ghostSnare':
        hit = (sound === 'ghostSnare' ? 0.38 : 0.7) * (noise * decay(24) + 0.45 * sine(185) * decay(40))
        break
      case 'rim': hit = 0.45 * (sine(840) + 0.5 * sine(1660)) * decay(85); break
      case 'clap': {
        const burst = t < 0.03 ? Math.exp(-140 * (t % 0.01)) : Math.exp(-32 * (t - 0.03))
        hit = 0.7 * bright * burst
        break
      }
      case 'ping': hit = 0.34 * (sine(730) + 0.55 * sine(1186) + 0.2 * sine(2080)) * decay(13); break
      case 'shaker': hit = 0.55 * bright * (1 - decay(100)) * decay(30); break
      case 'fastHat': case 'closedHat': case 'openHat':
        hit = 0.46 * (bright + 0.12 * sine(5690)) * decay(sound === 'openHat' ? 15 : sound === 'fastHat' ? 80 : 55)
        break
    }
    samples[index] = hit * Math.min(1, t * 1600, (samples.length - 1 - index) / (sampleRate * 0.005))
  }
  return buffer
}

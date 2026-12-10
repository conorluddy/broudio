import { formatPercent, type ParameterDefinition } from './model.js'

export interface Output {
  /** Instruments connect here. */
  input: AudioNode
  /** The limited signal before the volume control, so capture and metering ignore monitoring level. */
  postLimiter: AudioNode
  setVolume(volumePercent: number): void
}

/** Volume is a device setting, not part of a patch. */
export const volumeDefinition: ParameterDefinition = { label: 'Volume', initial: 80, min: 0, max: 100, scale: position => position, format: formatPercent }

// === PUBLIC API ===

/** input → limiter → volume → destination */
export function createOutput(context: BaseAudioContext, volumePercent: number): Output {
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.003
  limiter.release.value = 0.25
  const volume = context.createGain()
  volume.gain.value = volumeGain(volumePercent)
  limiter.connect(volume).connect(context.destination)
  return {
    input: limiter,
    postLimiter: limiter,
    setVolume(nextVolumePercent) {
      volume.gain.setTargetAtTime(volumeGain(nextVolumePercent), context.currentTime, VOLUME_SMOOTHING_SECONDS)
    }
  }
}

export function readStoredVolumePercent(): number {
  const stored = Number(localStorage.getItem(VOLUME_STORAGE_KEY) ?? NaN)
  const isUsable = stored >= volumeDefinition.min && stored <= volumeDefinition.max
  return isUsable ? stored : volumeDefinition.initial
}

export function storeVolumePercent(volumePercent: number) {
  localStorage.setItem(VOLUME_STORAGE_KEY, String(volumePercent))
}

// === PRIVATE ===

const VOLUME_STORAGE_KEY = 'broudio.volume'
const VOLUME_SMOOTHING_SECONDS = 0.04

// Squared so the knob's travel feels even to the ear; 100% is unity gain.
function volumeGain(volumePercent: number) { return (volumePercent / 100) ** 2 }

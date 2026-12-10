import { encodeWav } from './wav.js'

export type CaptureState = { phase: 'idle' } | { phase: 'recording', startedAt: Date }

export interface Capture {
  readonly state: CaptureState
  readonly elapsedSeconds: number
  /** Rejects, after logging, when the recorder worklet cannot load. */
  start(): Promise<void>
  /** Encodes and downloads the take. Safe to call when idle. */
  stop(): void
}

// Ten minutes of stereo float at 48 kHz is about 230 MB held in memory.
export const MAX_CAPTURE_SECONDS = 10 * 60

// === PUBLIC API ===

/** Records `tap` live, naming the file from `readPatchName()` at stop time; `onStop` fires after every stop, including the one at the cap. */
export function createCapture(context: AudioContext, tap: AudioNode, readPatchName: () => string, onStop: () => void): Capture {
  let state: CaptureState = { phase: 'idle' }
  let recorderNode: AudioWorkletNode | undefined
  let leftBlocks: Float32Array[] = []
  let rightBlocks: Float32Array[] = []
  let recordedFrameCount = 0
  const maxFrameCount = MAX_CAPTURE_SECONDS * context.sampleRate

  function stop() {
    if (state.phase !== 'recording') return
    const { startedAt } = state
    state = { phase: 'idle' }
    tap.disconnect(recorderNode!)
    recorderNode!.port.onmessage = null
    const channels = [joinBlocks(leftBlocks, recordedFrameCount), joinBlocks(rightBlocks, recordedFrameCount)]
    leftBlocks = []
    rightBlocks = []
    downloadWav(encodeWav(channels, context.sampleRate), formatFileName(readPatchName(), startedAt))
    onStop()
  }

  async function start() {
    if (state.phase === 'recording') return
    recorderNode ??= await loadRecorder(context)
    recordedFrameCount = 0
    state = { phase: 'recording', startedAt: new Date() }
    recorderNode.port.onmessage = (event: MessageEvent<[Float32Array, Float32Array]>) => {
      const [left, right] = event.data
      leftBlocks.push(left)
      rightBlocks.push(right)
      recordedFrameCount += left.length
      if (recordedFrameCount >= maxFrameCount) stop()
    }
    tap.connect(recorderNode)
  }

  return {
    get state() { return state },
    get elapsedSeconds() { return recordedFrameCount / context.sampleRate },
    start,
    stop
  }
}

// === PRIVATE ===

async function loadRecorder(context: AudioContext): Promise<AudioWorkletNode> {
  try {
    await context.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url))
  } catch (error) {
    console.error(JSON.stringify({ event: 'capture_unavailable', message: String(error) }))
    throw error
  }
  // No outputs: Chrome still pulls it, and nothing it produces reaches the speakers.
  return new AudioWorkletNode(context, 'recorder', {
    numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit'
  })
}

function joinBlocks(blocks: Float32Array[], frameCount: number): Float32Array {
  const joined = new Float32Array(frameCount)
  let offset = 0
  for (const block of blocks) {
    joined.set(block.subarray(0, frameCount - offset), offset)
    offset += block.length
    if (offset >= frameCount) break
  }
  return joined
}

function formatFileName(patchName: string, startedAt: Date): string {
  const patchKebab = patchName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const twoDigits = (value: number) => String(value).padStart(2, '0')
  const date = `${startedAt.getFullYear()}${twoDigits(startedAt.getMonth() + 1)}${twoDigits(startedAt.getDate())}`
  const time = `${twoDigits(startedAt.getHours())}${twoDigits(startedAt.getMinutes())}`
  return `broudio-${patchKebab}-${date}-${time}.wav`
}

function downloadWav(wav: ArrayBuffer, fileName: string) {
  const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // Revoke later: Chrome reads the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

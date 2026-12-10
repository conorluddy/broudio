// === PUBLIC API ===

/** 24-bit PCM WAV, channels interleaved, samples clamped to [-1, 1]. */
export function encodeWav(channels: Float32Array[], sampleRateHz: number): ArrayBuffer {
  const channelCount = channels.length
  const frameCount = channels[0]?.length ?? 0
  const blockAlignBytes = channelCount * BYTES_PER_SAMPLE
  const dataLengthBytes = frameCount * blockAlignBytes
  const buffer = new ArrayBuffer(HEADER_LENGTH_BYTES + dataLengthBytes)
  const view = new DataView(buffer)

  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataLengthBytes, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, PCM_FORMAT, true)
  view.setUint16(22, channelCount, true)
  view.setUint32(24, sampleRateHz, true)
  view.setUint32(28, sampleRateHz * blockAlignBytes, true)
  view.setUint16(32, blockAlignBytes, true)
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataLengthBytes, true)

  let offset = HEADER_LENGTH_BYTES
  for (let frame = 0; frame < frameCount; frame++) {
    for (const channel of channels) {
      writeInt24(view, offset, toInt24(channel[frame]))
      offset += BYTES_PER_SAMPLE
    }
  }
  return buffer
}

// === PRIVATE ===

const HEADER_LENGTH_BYTES = 44
const BYTES_PER_SAMPLE = 3
const PCM_FORMAT = 1
const INT24_MAX = 0x7fffff

function toInt24(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample))
  return Math.round(clamped * INT24_MAX)
}

function writeInt24(view: DataView, offset: number, value: number) {
  view.setUint8(offset, value & 0xff)
  view.setUint8(offset + 1, (value >> 8) & 0xff)
  view.setUint8(offset + 2, (value >> 16) & 0xff)
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let index = 0; index < text.length; index++) view.setUint8(offset + index, text.charCodeAt(index))
}

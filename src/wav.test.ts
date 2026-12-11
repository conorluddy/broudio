import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encodeWav } from './wav.js'

const view = new DataView(encodeWav([new Float32Array([1, -1]), new Float32Array([0, 2])], 48000))
const readAscii = (offset: number) => String.fromCharCode(...new Uint8Array(view.buffer, offset, 4))

test('header describes stereo 24-bit PCM at the given sample rate', () => {
  assert.equal(readAscii(0), 'RIFF')
  assert.equal(view.getUint32(4, true), 36 + 12)
  assert.equal(readAscii(8), 'WAVE')
  assert.equal(readAscii(12), 'fmt ')
  assert.equal(view.getUint32(16, true), 16)
  assert.equal(view.getUint16(20, true), 1)
  assert.equal(view.getUint16(22, true), 2)
  assert.equal(view.getUint32(24, true), 48000)
  assert.equal(view.getUint32(28, true), 48000 * 6)
  assert.equal(view.getUint16(32, true), 6)
  assert.equal(view.getUint16(34, true), 24)
  assert.equal(readAscii(36), 'data')
  assert.equal(view.getUint32(40, true), 12)
})

test('file length is the header plus two stereo frames', () => {
  assert.equal(view.byteLength, 44 + 12)
})

test('samples are interleaved, little-endian and clamped', () => {
  assert.deepEqual(Array.from(new Uint8Array(view.buffer, 44)), [
    0xff, 0xff, 0x7f, // left +1
    0x00, 0x00, 0x00, // right 0
    0x01, 0x00, 0x80, // left -1
    0xff, 0xff, 0x7f  // right 2, clamped to +1
  ])
})

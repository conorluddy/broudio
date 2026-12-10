import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMidiMessage } from './midi.js'

test('note on with velocity is a note on', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x90, 60, 100])), { kind: 'noteOn', note: 60 })
})
test('note on with velocity 0 is a note off', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x90, 60, 0])), { kind: 'noteOff', note: 60 })
})
test('note off is a note off', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x80, 48, 64])), { kind: 'noteOff', note: 48 })
})
test('any channel is accepted', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x9f, 72, 90])), { kind: 'noteOn', note: 72 })
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x85, 72, 0])), { kind: 'noteOff', note: 72 })
})
test('other messages and short messages are ignored', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0xb0, 64, 127])), { kind: 'ignored' })
  assert.deepEqual(parseMidiMessage(new Uint8Array([0xf8])), { kind: 'ignored' })
})

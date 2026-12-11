import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatSeconds, parameters } from './model.js'

const closeTo = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test('attack spans 0.01 s to 8 s', () => {
  closeTo(parameters.attack.scale(0), 0.01)
  closeTo(parameters.attack.scale(100), 8)
})

test('release spans 0.05 s to 12 s', () => {
  closeTo(parameters.release.scale(0), 0.05)
  closeTo(parameters.release.scale(100), 12)
})

test('default attack is about 0.5 s and release about 0.6 s', () => {
  assert.equal(parameters.attack.format(parameters.attack.initial), '0.50 s')
  assert.equal(parameters.release.format(parameters.release.initial), '0.61 s')
})

test('time scales rise monotonically with knob position', () => {
  for (const definition of [parameters.attack, parameters.release]) {
    for (let position = 1; position <= 100; position++) {
      assert.ok(definition.scale(position) > definition.scale(position - 1))
    }
  }
})

test('percent parameters keep identity scale and percent readout', () => {
  assert.equal(parameters.tone.scale(42), 42)
  assert.equal(parameters.tone.format(41.6), '42%')
})

test('seconds readout uses two decimals under 1 s, one under 10 s, none above', () => {
  assert.equal(formatSeconds(0.5), '0.50 s')
  assert.equal(formatSeconds(4.23), '4.2 s')
  assert.equal(formatSeconds(12), '12 s')
})

test('default shape, detune and sub keep the original voice', () => {
  assert.equal(parameters.shape.initial, 50)
  closeTo(parameters.detune.scale(parameters.detune.initial), 6)
  assert.equal(parameters.detune.format(parameters.detune.initial), '6 ct')
  assert.equal(parameters.sub.initial, 0)
})

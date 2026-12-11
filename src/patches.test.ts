import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parameters, type Patch } from './model.js'
import { builtInPatches, createDefaultLibrary, nameCopy, parseLibrary, parsePatch, serialiseLibrary } from './patches.js'

const savedPatch: Patch = { version: 1, engine: 'pad', name: 'Old save', values: { shape: 60, detune: 70, sub: 80, tone: 10, movement: 20, space: 30, attack: 40, release: 50 } }

test('an older patch missing a parameter opens with that parameter at its initial position', () => {
  const { release: _release, ...olderValues } = savedPatch.values
  const result = parsePatch({ ...savedPatch, values: olderValues })
  assert.ok(result.ok)
  assert.equal(result.value.values.release, parameters.release.initial)
  assert.equal(result.value.values.tone, 10)
})

test('out-of-range values are clamped to the parameter range', () => {
  const result = parsePatch({ ...savedPatch, values: { ...savedPatch.values, tone: 140, space: -5 } })
  assert.ok(result.ok)
  assert.equal(result.value.values.tone, 100)
  assert.equal(result.value.values.space, 0)
})

test('unknown parameter ids are dropped', () => {
  const result = parsePatch({ ...savedPatch, values: { ...savedPatch.values, wobble: 3 } })
  assert.ok(result.ok)
  assert.deepEqual(Object.keys(result.value.values).sort(), Object.keys(parameters).sort())
})

test('a patch from another version is rejected', () => {
  const result = parsePatch({ ...savedPatch, version: 2 })
  assert.ok(!result.ok)
  assert.equal(result.error.code, 'unsupported_version')
})

test('a patch without a name is rejected', () => {
  const result = parsePatch({ ...savedPatch, name: '  ' })
  assert.ok(!result.ok)
  assert.equal(result.error.code, 'missing_name')
})

test('corrupt stored JSON is an error, not a throw', () => {
  const result = parseLibrary('{"userPatches": [')
  assert.ok(!result.ok)
  assert.equal(result.error.code, 'corrupt_json')
})

test('a library survives a round trip through storage', () => {
  const library = { ...createDefaultLibrary(), userPatches: [savedPatch], currentIndex: builtInPatches.length }
  library.currentValues.tone = 77
  assert.deepEqual(parseLibrary(serialiseLibrary(library)), { ok: true, value: library })
})

test('copies get a number when the copy name is taken', () => {
  assert.equal(nameCopy('Wide wash', []), 'Wide wash copy')
  assert.equal(nameCopy('Wide wash', ['Wide wash copy', 'Wide wash copy 2']), 'Wide wash copy 3')
})

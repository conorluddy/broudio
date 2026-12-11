import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Instrument } from './engine.js'
import { Manuals } from './manuals.js'

function createManuals() {
  const sounding = new Set<number>()
  const instrument: Instrument = {
    noteOn: note => { sounding.add(note) },
    noteOff: note => { sounding.delete(note) },
    releaseAll: () => sounding.clear(),
    bendNote: () => {},
    setParameter: () => {}
  }
  return { manuals: new Manuals([2, 4], () => instrument, () => {}), sounding }
}

test('a note pressed with the pin toggle keeps sounding after its key lifts', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  assert.deepEqual([...sounding], [36])
  assert.ok(manuals.states[0].pinnedNotes.has(36))
})

test('other notes on the same manual still stop when lifted while one is pinned', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  manuals.press('KeyX', 0, 38)
  manuals.lift('KeyX')
  assert.deepEqual([...sounding], [36])
})

test('the pin toggle on a pinned note unpins and stops it', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  assert.equal(sounding.size, 0)
  assert.equal(manuals.states[0].pinnedNotes.size, 0)
})

test('a plain press on a pinned note leaves it pinned', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  manuals.press('KeyZ', 0, 36)
  manuals.lift('KeyZ')
  assert.deepEqual([...sounding], [36])
})

test('pinning held notes keeps the whole chord after the keys lift, across manuals', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36)
  manuals.press('KeyQ', 1, 60)
  manuals.togglePinsForHeldNotes()
  manuals.lift('KeyZ')
  manuals.lift('KeyQ')
  assert.deepEqual([...sounding].sort(), [36, 60])
})

test('pinning with nothing held unpins and stops every pinned note', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  manuals.togglePinsForHeldNotes()
  assert.equal(sounding.size, 0)
})

test('releasing a manual clears its pins', () => {
  const { manuals, sounding } = createManuals()
  manuals.press('KeyZ', 0, 36, true)
  manuals.lift('KeyZ')
  manuals.releaseManual(0)
  assert.equal(sounding.size, 0)
  assert.equal(manuals.states[0].pinnedNotes.size, 0)
})

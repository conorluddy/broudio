import test from 'node:test'
import assert from 'node:assert/strict'
import { Beat } from './beat.js'
import { kits, readDrumSettings, type Genre, type DrumSound } from './drums.js'

function instrument(genre: Genre, bpm: number) {
  const events: { sound: DrumSound; time: number; cancelled: boolean }[] = []
  const beat = new Beat(genre, bpm, (sound, time) => {
    const hit = { sound, time, cancelled: false }
    events.push(hit)
    return () => { hit.cancelled = true }
  })
  beat.start(0)
  return {
    beat, events,
    advance(from: number, to: number) {
      for (let ms = from; ms <= to; ms += 10) beat.tick(ms / 1000)
    }
  }
}

for (const genre of Object.keys(kits) as Genre[]) {
  test(genre + ' repeats its accented bar exactly twice', () => {
    const kit = kits[genre]
    const expected: [DrumSound, number, number][] = []
    const actual: typeof expected = []
    const stepSeconds = 15 / kit.bpm
    for (let step = 0; step < 32; step++) {
      for (const pad of kit.pads) {
        assert.match(pad.pattern, /^[.1-9]{16}$/)
        const accent = pad.pattern[step % 16]
        if (accent !== '.') expected.push([pad.sound, step, Number(accent) / 9])
      }
    }
    const beat = new Beat(genre, kit.bpm, (sound, time, velocity) => {
      actual.push([sound, Math.round(time / stepSeconds), velocity])
      return () => {}
    })
    beat.start(0)
    for (let time = 0; time <= 31 * stepSeconds; time += 0.02) beat.tick(time)
    assert.deepEqual(actual.filter(([,step]) => step < 32), expected)
  })
}

test('editing tempo just before a beat preserves the downbeat and retimes its subdivisions', () => {
  const { beat, events, advance } = instrument('Techno', 120)
  advance(0, 490)
  beat.select('Techno', 240, 0.49)
  advance(500, 800)
  const times = events.filter(hit => !hit.cancelled && hit.sound === 'closedHat').map(hit => hit.time)
  assert.deepEqual(times.slice(0, 4), [0, 0.25, 0.5, 0.625])
})

test('switching a queued downbeat replaces its kit and tempo together', () => {
  const { beat, events, advance } = instrument('House', 120)
  advance(0, 1990)
  beat.select('DnB', 174, 1.99)
  assert.equal(beat.activeGenre, 'House')
  advance(2000, 2400)
  assert.equal(beat.activeGenre, 'DnB')
  const audible = events.filter(hit => !hit.cancelled && hit.time >= 2)
  assert.deepEqual(audible.filter(hit => hit.time === 2).map(hit => hit.sound), ['tightKick', 'fastHat'])
  assert.ok(audible.some(hit => hit.sound === 'snare' && Math.abs(hit.time - 2 - 60 / 174) < 1e-8))
})

test('stopping immediately before a hit cancels only future sources and restart plays step zero', () => {
  const { beat, events, advance } = instrument('House', 120)
  advance(0, 490)
  beat.stop(0.49)
  assert.ok(events.some(hit => hit.cancelled))
  assert.ok(events.every(hit => hit.cancelled === (hit.time > 0.49)))
  beat.tick(1)
  beat.start(1)
  assert.equal(events.at(-1)?.sound, 'roundKick')
  assert.equal(events.at(-1)?.time, 1)
})

test('stored settings retain edited tempo independently of the kit default', () => {
  assert.deepEqual(readDrumSettings('{"genre":"DnB","level":0,"bpm":160}'), { genre: 'DnB', level: 0, bpm: 160 })
  assert.deepEqual(readDrumSettings(null), { genre: 'House', level: 50, bpm: 124 })
})

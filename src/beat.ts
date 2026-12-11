import { kits, type Genre, type DrumSound } from './drums.js'

interface Step {
  index: number
  time: number
  genre: Genre
  bpm: number
}
interface ScheduledStep { step: Step; cancel: (() => void)[] }
type Strike = (sound: DrumSound, time: number, velocity: number) => () => void

/** The UI polls this transport. Hit timestamps always come from the audio clock. */
export class Beat {
  private last?: Step
  private queued: ScheduledStep[] = []
  private playing = false

  constructor(private genre: Genre, private bpm: number, private strike: Strike) {}
  get isPlaying() { return this.playing }
  get activeGenre() { return this.last?.genre ?? this.genre }

  start(now: number) {
    if (this.playing) return
    this.playing = true
    this.schedule({ index: 0, time: now, genre: this.genre, bpm: this.bpm })
    this.tick(now)
  }

  stop(now: number) {
    this.consume(now)
    this.cancelFuture()
    this.playing = false
    this.last = undefined
  }

  select(genre: Genre, bpm: number, now: number) {
    this.consume(now)
    this.cancelFuture()
    this.genre = genre
    this.bpm = bpm
    this.tick(now)
  }

  tick(now: number) {
    if (!this.playing) return
    this.consume(now)
    let previous = this.queued.at(-1)?.step ?? this.last!
    while (true) {
      const time = previous.time + 15 / previous.bpm
      if (time > now + 0.1) break
      const index = (previous.index + 1) % 16
      const genre = index === 0 ? this.genre : previous.genre
      const bpm = index % 4 === 0 && genre === this.genre ? this.bpm : previous.bpm
      previous = { index, genre, time, bpm }
      // A throttled tab can miss a step. Keep phase without replaying missed hits in a burst.
      if (time < now) this.last = previous
      else this.schedule(previous)
    }
    this.consume(now)
  }

  private schedule(step: Step) {
    const cancel: (() => void)[] = []
    for (const pad of kits[step.genre].pads) {
      const accent = pad.pattern[step.index]
      if (accent !== '.') cancel.push(this.strike(pad.sound, step.time, Number(accent) / 9))
    }
    this.queued.push({ step, cancel })
  }

  private consume(now: number) {
    while (this.queued.length && this.queued[0].step.time <= now) this.last = this.queued.shift()!.step
  }

  private cancelFuture() {
    for (const { cancel } of this.queued) for (const stop of cancel) stop()
    this.queued = []
  }
}

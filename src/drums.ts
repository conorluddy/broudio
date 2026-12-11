export type Genre = 'House' | 'Techno' | 'DnB'
export type DrumSound = 'roundKick' | 'deepKick' | 'tightKick' | 'clap' | 'rim' | 'snare' | 'openHat' | 'closedHat' | 'fastHat' | 'shaker' | 'ping' | 'ghostSnare'
export interface DrumPad { label: string; sound: DrumSound; pattern: string }
interface Kit { bpm: number; pads: readonly [DrumPad, DrumPad, DrumPad, DrumPad] }

export const drumKeys = ['KeyA', 'KeyF', 'KeyK', 'Quote'] as const
// Each character is a sixteenth note. Digits give velocity from 1 to 9.
export const kits: Record<Genre, Kit> = {
  House: { bpm: 124, pads: [
    { label: 'Kick', sound: 'roundKick', pattern: '9...8...9...8...' },
    { label: 'Clap', sound: 'clap', pattern: '....8.......9...' },
    { label: 'Open hat', sound: 'openHat', pattern: '..7...8...7...8.' },
    { label: 'Shaker', sound: 'shaker', pattern: '.3.4...3.3.5...4' }
  ] },
  Techno: { bpm: 132, pads: [
    { label: 'Deep kick', sound: 'deepKick', pattern: '9...9...9...9...' },
    { label: 'Rim', sound: 'rim', pattern: '....8.......8..4' },
    { label: 'Closed hat', sound: 'closedHat', pattern: '4.7.4.7.4.7.4.7.' },
    { label: 'Metal ping', sound: 'ping', pattern: '...5..4....5..4.' }
  ] },
  DnB: { bpm: 174, pads: [
    { label: 'Tight kick', sound: 'tightKick', pattern: '9.........8..6..' },
    { label: 'Snare', sound: 'snare', pattern: '....9.......9...' },
    { label: 'Fast hat', sound: 'fastHat', pattern: '7.4.6.457.4.6.45' },
    { label: 'Ghost snare', sound: 'ghostSnare', pattern: '.......3...2..3.' }
  ] }
}

export interface DrumSettings { genre: Genre; bpm: number; level: number }
export const defaultDrums: DrumSettings = { genre: 'House', bpm: kits.House.bpm, level: 50 }
export function isGenre(value: unknown): value is Genre {
  return typeof value === 'string' && Object.hasOwn(kits, value)
}
export function readDrumSettings(raw: string | null): DrumSettings {
  if (raw === null) return { ...defaultDrums }
  try {
    const value = JSON.parse(raw)
    if (isGenre(value?.genre) && Number.isInteger(value.bpm) && value.bpm >= 40 && value.bpm <= 240 &&
        Number.isInteger(value.level) && value.level >= 0 && value.level <= 100) {
      return { genre: value.genre, bpm: value.bpm, level: value.level }
    }
  } catch (error) {
    console.warn(JSON.stringify({ event: 'drum_settings_unreadable', message: String(error) }))
    return { ...defaultDrums }
  }
  console.warn(JSON.stringify({ event: 'drum_settings_invalid' }))
  return { ...defaultDrums }
}

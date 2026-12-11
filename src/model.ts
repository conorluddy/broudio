/** Knob position is always 0–100; `scale` turns it into the value the engine uses, `format` into the readout. */
export interface ParameterDefinition {
  label: string
  initial: number
  min: number
  max: number
  scale(position: number): number
  format(position: number): string
}

// === PUBLIC API ===

export const parameters = {
  tone: percentParameter('Tone', 42),
  movement: percentParameter('Movement', 55),
  space: percentParameter('Space', 38),
  attack: secondsParameter('Attack', 58.5, 0.01, 8),
  release: secondsParameter('Release', 45.5, 0.05, 12)
} satisfies Record<string, ParameterDefinition>
export type Id = keyof typeof parameters
export interface Patch {
  version: 1
  engine: 'pad'
  name: string
  values: Record<Id, number>
}
export const patch: Patch = {
  version: 1, engine: 'pad', name: 'Slow bloom',
  values: {
    tone: parameters.tone.initial,
    movement: parameters.movement.initial,
    space: parameters.space.initial,
    attack: parameters.attack.initial,
    release: parameters.release.initial
  }
}

export function formatPercent(position: number): string { return `${Math.round(position)}%` }

export function formatSeconds(seconds: number): string {
  return seconds < 1 ? `${seconds.toFixed(2)} s` : seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`
}

// === PRIVATE HELPERS ===

function percentParameter(label: string, initial: number): ParameterDefinition {
  return { label, initial, min: 0, max: 100, scale: position => position, format: formatPercent }
}

// Exponential so each equal knob turn changes the time by the same ratio, which is how we hear durations.
function secondsParameter(label: string, initial: number, minSeconds: number, maxSeconds: number): ParameterDefinition {
  const scale = (position: number) => minSeconds * (maxSeconds / minSeconds) ** (position / 100)
  return { label, initial, min: 0, max: 100, scale, format: position => formatSeconds(scale(position)) }
}

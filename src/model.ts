export interface ParameterDefinition {
  label: string
  initial: number
  min: number
  max: number
  unit: string
}
export const parameters = {
  tone: { label: 'Tone', initial: 42, min: 0, max: 100, unit: '%' },
  movement: { label: 'Movement', initial: 55, min: 0, max: 100, unit: '%' },
  space: { label: 'Space', initial: 38, min: 0, max: 100, unit: '%' }
} as const
export type Id = keyof typeof parameters
export interface Patch {
  version: 1
  engine: 'pad'
  name: string
  values: Record<Id, number>
}
export const patch: Patch = {
  version: 1, engine: 'pad', name: 'Slow bloom',
  values: { tone: parameters.tone.initial, movement: parameters.movement.initial, space: parameters.space.initial }
}

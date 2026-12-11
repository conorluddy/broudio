import { parameters, type Id, type Patch } from './model.js'

export type Result<T, E> = { ok: true, value: T } | { ok: false, error: E }
export interface PatchError {
  code: 'not_an_object' | 'unsupported_version' | 'unsupported_engine' | 'missing_name' | 'corrupt_json'
  message: string
}
/** What `broudio.patches` holds: user patches, the current patch index (built-ins first) and its unsaved knob positions. */
export interface PatchLibrary {
  userPatches: Patch[]
  currentIndex: number
  currentValues: Record<Id, number>
}

// === PUBLIC API ===

export const builtInPatches: readonly Patch[] = [
  createPatch('Slow bloom', { shape: 50, detune: 24, sub: 0, tone: 42, movement: 55, space: 38, attack: 58.5, release: 45.5 }),
  createPatch('Glass pluck', { shape: 15, detune: 8, sub: 0, tone: 82, movement: 12, space: 30, attack: 0, release: 30 }),
  createPatch('Deep drone', { shape: 70, detune: 40, sub: 80, tone: 12, movement: 25, space: 55, attack: 85, release: 85 }),
  createPatch('Wide wash', { shape: 85, detune: 72, sub: 25, tone: 60, movement: 90, space: 100, attack: 75, release: 100 })
]

export function createDefaultLibrary(): PatchLibrary {
  return { userPatches: [], currentIndex: 0, currentValues: { ...builtInPatches[0].values } }
}

export function listPatches(library: PatchLibrary): Patch[] {
  return [...builtInPatches, ...library.userPatches]
}

/** Clamps values, fills missing parameters with their initial position and drops unknown ids, so older saves still open. */
export function parsePatch(input: unknown): Result<Patch, PatchError> {
  if (!isRecord(input)) return failure('not_an_object', `Expected a patch object, got ${typeof input}.`)
  if (input.version !== 1) return failure('unsupported_version', `Expected version 1, got ${String(input.version)}.`)
  if (input.engine !== 'pad') return failure('unsupported_engine', `Expected engine "pad", got ${String(input.engine)}.`)
  if (typeof input.name !== 'string' || !input.name.trim()) return failure('missing_name', 'Expected a non-empty patch name.')
  return { ok: true, value: { version: 1, engine: 'pad', name: input.name.trim(), values: parseValues(input.values) } }
}

export function serialiseLibrary(library: PatchLibrary): string {
  return JSON.stringify(library)
}

export function parseLibrary(json: string): Result<PatchLibrary, PatchError> {
  let input: unknown
  try { input = JSON.parse(json) } catch (error) { return failure('corrupt_json', `Stored patches are not JSON: ${String(error)}`) }
  if (!isRecord(input) || !Array.isArray(input.userPatches)) return failure('not_an_object', 'Expected { userPatches, currentIndex, currentValues }.')
  const userPatches: Patch[] = []
  for (const candidate of input.userPatches) {
    const parsed = parsePatch(candidate)
    if (!parsed.ok) return parsed
    userPatches.push(parsed.value)
  }
  const patchCount = builtInPatches.length + userPatches.length
  const storedIndex = input.currentIndex
  const currentIndex = typeof storedIndex === 'number' && Number.isInteger(storedIndex) && storedIndex >= 0 && storedIndex < patchCount ? storedIndex : 0
  return { ok: true, value: { userPatches, currentIndex, currentValues: parseValues(input.currentValues) } }
}

/** "<name> copy", then "<name> copy 2", 3… until unused. */
export function nameCopy(name: string, takenNames: readonly string[]): string {
  const base = `${name} copy`
  if (!takenNames.includes(base)) return base
  let number = 2
  while (takenNames.includes(`${base} ${number}`)) number++
  return `${base} ${number}`
}

export function haveSameValues(first: Record<Id, number>, second: Record<Id, number>): boolean {
  return (Object.keys(parameters) as Id[]).every(id => first[id] === second[id])
}

// === PRIVATE HELPERS ===

function createPatch(name: string, values: Record<Id, number>): Patch {
  return { version: 1, engine: 'pad', name, values }
}

function parseValues(input: unknown): Record<Id, number> {
  const source = isRecord(input) ? input : {}
  const values = {} as Record<Id, number>
  for (const id of Object.keys(parameters) as Id[]) {
    const definition = parameters[id]
    const candidate = source[id]
    values[id] = typeof candidate === 'number' && Number.isFinite(candidate)
      ? Math.min(definition.max, Math.max(definition.min, candidate))
      : definition.initial
  }
  return values
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
}

function failure(code: PatchError['code'], message: string): { ok: false, error: PatchError } {
  return { ok: false, error: { code, message } }
}

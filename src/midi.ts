// Host adapter: Web MIDI input -> note callbacks.

export type MidiMessage =
  | { kind: 'noteOn'; note: number }
  | { kind: 'noteOff'; note: number }
  | { kind: 'ignored' }

export interface MidiCallbacks {
  /** `source` is unique per input and note, so it can be passed to `Manuals.lift`. */
  onNoteOn(source: string, note: number): void
  onNoteOff(source: string): void
  onDeviceNamesChanged(deviceNames: string[]): void
}
export interface MidiConnection { stop(): void }
export type MidiStartResult =
  | { ok: true; connection: MidiConnection }
  | { ok: false; code: 'midi_unsupported' | 'midi_denied'; message: string }

const NOTE_OFF_STATUS = 0x80
const NOTE_ON_STATUS = 0x90

// === PUBLIC API ===

export function parseMidiMessage(bytes: Uint8Array): MidiMessage {
  if (bytes.length < 3) return { kind: 'ignored' }
  const status = bytes[0] & 0xf0
  const note = bytes[1]
  if (status === NOTE_ON_STATUS && bytes[2] > 0) return { kind: 'noteOn', note }
  if (status === NOTE_OFF_STATUS || status === NOTE_ON_STATUS) return { kind: 'noteOff', note }
  return { kind: 'ignored' }
}

export async function startMidi(callbacks: MidiCallbacks): Promise<MidiStartResult> {
  if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) {
    return failure('midi_unsupported', 'Web MIDI is not available in this browser.')
  }
  let access: MIDIAccess
  try {
    access = await navigator.requestMIDIAccess()
  } catch (error) {
    return failure('midi_denied', `MIDI access was refused: ${String(error)}`)
  }

  const heldSourcesByInput = new Map<string, Set<string>>()
  const liftHeldSources = (inputId: string) => {
    for (const source of heldSourcesByInput.get(inputId) ?? []) callbacks.onNoteOff(source)
    heldSourcesByInput.delete(inputId)
  }
  const handleMessage = (input: MIDIInput, event: MIDIMessageEvent) => {
    if (!event.data) return
    const message = parseMidiMessage(event.data)
    if (message.kind === 'ignored') return
    const source = `midi${input.id}:${message.note}`
    const heldSources = heldSourcesByInput.get(input.id) ?? new Set<string>()
    heldSourcesByInput.set(input.id, heldSources)
    if (message.kind === 'noteOn') {
      heldSources.add(source)
      callbacks.onNoteOn(source, message.note)
    } else {
      heldSources.delete(source)
      callbacks.onNoteOff(source)
    }
  }
  const syncInputs = () => {
    const connectedIds = new Set<string>()
    const deviceNames: string[] = []
    for (const input of access.inputs.values()) {
      if (input.state !== 'connected') continue
      connectedIds.add(input.id)
      deviceNames.push(input.name ?? 'MIDI device')
      input.onmidimessage = event => handleMessage(input, event)
    }
    for (const inputId of [...heldSourcesByInput.keys()]) if (!connectedIds.has(inputId)) liftHeldSources(inputId)
    callbacks.onDeviceNamesChanged(deviceNames)
  }

  access.onstatechange = syncInputs
  syncInputs()
  return {
    ok: true,
    connection: {
      stop() {
        access.onstatechange = null
        for (const input of access.inputs.values()) input.onmidimessage = null
        for (const inputId of [...heldSourcesByInput.keys()]) liftHeldSources(inputId)
      }
    }
  }
}

// === PRIVATE HELPERS ===

function failure(code: 'midi_unsupported' | 'midi_denied', message: string): MidiStartResult {
  console.error(JSON.stringify({ event: code, message }))
  return { ok: false, code, message }
}

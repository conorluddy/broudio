// AudioWorklet module: posts each stereo render quantum to the main thread and outputs nothing.
// Kept a script (no import/export) so addModule accepts it; the block scope stops its names leaking into the app.
{
  interface ProcessorBase { readonly port: MessagePort }
  interface RecorderWorkletScope {
    AudioWorkletProcessor: new () => ProcessorBase
    registerProcessor(name: string, processor: new () => ProcessorBase): void
  }
  const workletScope = globalThis as unknown as RecorderWorkletScope

  class RecorderProcessor extends workletScope.AudioWorkletProcessor {
    process(inputs: Float32Array[][]): boolean {
      const channels = inputs[0]
      if (!channels || channels.length === 0) return true
      const left = channels[0].slice()
      // A mono input still yields a stereo file.
      const right = (channels[1] ?? channels[0]).slice()
      this.port.postMessage([left, right], [left.buffer, right.buffer])
      return true
    }
  }

  workletScope.registerProcessor('recorder', RecorderProcessor)
}

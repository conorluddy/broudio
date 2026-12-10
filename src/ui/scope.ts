export interface Scope {
  /** Start tracing; the loop stops itself once the output has been silent for a moment. */
  wake(): void
}

const SILENCE_PEAK = 10 ** (-70 / 20)
const SILENCE_BEFORE_SLEEP_MS = 1000
const LINE_WIDTH_CSS_PIXELS = 1.5
const TRACE_COLOR_PROPERTY = '--signal'

// === PUBLIC API ===

/** Draws the analyser's time-domain waveform on the canvas, only while there is signal. */
export function createScope(canvas: HTMLCanvasElement, analyser: AnalyserNode): Scope {
  const context = canvas.getContext('2d')!
  const samples = new Float32Array(analyser.fftSize)
  const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let isRunning = false
  let silentSinceMs: number | undefined

  // Resizing clears the canvas; an idle scope shows nothing so it never strikes through the patch name.
  new ResizeObserver(() => resizeToDisplaySize(canvas)).observe(canvas)

  function wake() {
    silentSinceMs = undefined
    if (isRunning || prefersReducedMotion.matches) return
    isRunning = true
    requestAnimationFrame(drawFrame)
  }

  function drawFrame(nowMs: number) {
    analyser.getFloatTimeDomainData(samples)
    if (peakOf(samples) < SILENCE_PEAK) {
      silentSinceMs ??= nowMs
      if (nowMs - silentSinceMs > SILENCE_BEFORE_SLEEP_MS) {
        isRunning = false
        context.clearRect(0, 0, canvas.width, canvas.height)
        return
      }
    } else {
      silentSinceMs = undefined
    }
    drawTrace()
    requestAnimationFrame(drawFrame)
  }

  function drawTrace() {
    const { width, height } = canvas
    const start = findRisingZeroCrossing(samples)
    const visibleCount = samples.length - start
    prepareLine()
    for (let column = 0; column < width; column++) {
      const sample = samples[start + Math.floor((column / width) * visibleCount)]
      // Limited output peaks near ±1; leave a margin so the line is never clipped.
      const y = (0.5 - sample * 0.45) * height
      if (column === 0) context.moveTo(column, y)
      else context.lineTo(column, y)
    }
    context.stroke()
  }

  function prepareLine() {
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = getComputedStyle(canvas).getPropertyValue(TRACE_COLOR_PROPERTY).trim()
    context.lineWidth = LINE_WIDTH_CSS_PIXELS * devicePixelRatio
    context.beginPath()
  }

  return { wake }
}

// === PRIVATE ===

function resizeToDisplaySize(canvas: HTMLCanvasElement) {
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio)
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio)
}

function peakOf(samples: Float32Array): number {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  return peak
}

// Searches only the first half so a full half-buffer of samples remains to draw.
function findRisingZeroCrossing(samples: Float32Array): number {
  for (let index = 1; index < samples.length / 2; index++) {
    if (samples[index - 1] < 0 && samples[index] >= 0) return index
  }
  return 0
}

// Audio del grabador → trozos mono a 16 kHz para TinyASR. Va suelto en public/ porque el navegador
// carga los worklets por URL. Remuestreo: media de 3 muestras para no crear agudos falsos e
// interpolación lineal, como en la demo de TinyASR.
const TARGET_RATE = 16000
const PIECE = 640 // 40 ms

class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / TARGET_RATE
    this.position = 0
    this.lastRaw = 0
    this.lastSmooth = 0
    this.out = []
  }

  process(inputs) {
    const channels = inputs[0]
    if (!channels || channels.length === 0) return true
    const length = channels[0].length
    const mono = new Float32Array(length)
    for (const channel of channels) for (let i = 0; i < length; i++) mono[i] += channel[i] / channels.length

    let smooth = mono
    if (this.ratio >= 2) {
      smooth = new Float32Array(length)
      for (let i = 0; i < length; i++) {
        const before = i > 0 ? mono[i - 1] : this.lastRaw
        const after = i + 1 < length ? mono[i + 1] : mono[i]
        smooth[i] = (before + mono[i] + after) / 3
      }
    }

    // `position` puede ser negativa: apunta entre la última muestra del bloque anterior y la primera de este
    let t = this.position
    while (t < length - 1) {
      const lower = Math.floor(t)
      const from = lower < 0 ? this.lastSmooth : smooth[lower]
      this.out.push(from + (smooth[lower + 1] - from) * (t - lower))
      t += this.ratio
    }
    this.position = t - length
    this.lastRaw = mono[length - 1]
    this.lastSmooth = smooth[length - 1]

    if (this.out.length >= PIECE) {
      const pcm = Float32Array.from(this.out)
      this.out = []
      this.port.postMessage(pcm, [pcm.buffer])
    }
    return true
  }
}

registerProcessor('pcm-worklet', PcmWorklet)

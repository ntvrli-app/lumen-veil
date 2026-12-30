/**
 * Noise, impacts and inharmonic resonances for a sheet of living glass.
 * The live graph and the offline film mix share the same sample-accurate cues.
 * Nothing is fetched. The first user gesture creates the context.
 */

const MIN = .00001
const clamp = n => Math.max(0, Math.min(1, n))

export class Soundscape {
  constructor() {
    this.enabled = false
    this.seed = 0x57ca17
    this.last = Object.create(null)
  }

  // Stable excitation noise and scattering, even when rendering frame by frame.
  rand() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  enable(on) {
    if (on && !this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) return false
      try {
        this._init(new Context({ latencyHint: 'interactive' }))
      } catch {
        this.ctx?.close?.().catch(() => {})
        this.ctx = null
        return false
      }
      document.addEventListener('visibilitychange', () => this._listen())
    }
    this.enabled = Boolean(on)
    if (this.ctx) this._listen()
    return this.enabled
  }

  _listen() {
    clearTimeout(this.pauseTimer)
    const audible = this.enabled && !document.hidden
    if (audible) this.ctx.resume().catch(() => {})
    else this.cancel()
    this.out.gain.setTargetAtTime(audible ? 1 : 0, this.ctx.currentTime, .029)
    if (!audible) {
      this.pauseTimer = setTimeout(() => this.ctx.suspend().catch(() => {}), 170)
    }
  }

  _init(ctx) {
    this.ctx = ctx
    this.out = this._gain(ctx.destination, 0)
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -15
    comp.ratio.value = 6
    comp.knee.value = 10
    comp.attack.value = .003
    comp.release.value = .22
    comp.connect(this.out)
    this.room = this._gain(comp, .82)
    this.direct = this._gain(comp, .35)

    // Diffuse, dark tail with sparse early reflections. The reflections are
    // added before normalization so the impulse's total energy stays bounded.
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.95), ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const samples = ir.getChannelData(c)
      let low = 0
      for (let i = Math.floor(.024 * ctx.sampleRate); i < samples.length; i++) {
        low += .38 * (this.rand() * 2 - 1 - low)
        samples[i] = low * Math.exp(-i * 3.45 / ctx.sampleRate)
      }
      for (const delay of [.035, .061, .106, .195, .32]) {
        samples[Math.floor((delay + .012 * this.rand()) * ctx.sampleRate)] += 5 * Math.exp(-6 * delay)
      }
    }
    const reverb = ctx.createConvolver()
    reverb.buffer = ir
    this.room.connect(reverb)
    reverb.connect(this._gain(comp, .92))

    // A shared loop, read at decorrelated offsets and rates. The low, moving
    // surf and high air layers leave space for the resonant transients.
    this.noise = ctx.createBuffer(1, 6 * 24000, 24000)
    const s = this.noise.getChannelData(0)
    for (let i = 0; i < s.length; i++) s[i] = 2 * this.rand() - 1
    for (const [freq, excursion, rate, volume, pan] of [
      [133, 50, .053, .43, -.48], [211, 90, .083, .26, .49],
      [610, 292, .064, .069, .68], [1160, 700, .037, .036, -.76]
    ]) {
      const gain = this._gain(this.direct, volume)
      const [, filter] = this._air(gain, 0, freq, freq, 0, 1.1, pan)
      const lfo = ctx.createOscillator()
      lfo.frequency.value = rate
      lfo.connect(this._gain(filter.frequency, excursion))
      lfo.connect(this._gain(gain.gain, volume * .5))
      lfo.start()
    }
  }

  _gain(dest, value) {
    const g = this.ctx.createGain()
    g.gain.value = value
    g.connect(dest)
    return g
  }

  _pan(dest, pos) {
    const p = this.ctx.createStereoPanner()
    p.pan.value = pos
    p.connect(dest)
    return p
  }

  _air(dest, t, start, end, rise, q, pan) {
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = q
    f.frequency.setValueAtTime(start, t)
    if (rise) f.frequency.exponentialRampToValueAtTime(end, t + rise)
    f.connect(this._pan(dest, pan))
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = .72 + this.rand() * .48
    src.loop = true
    src.connect(f)
    src.start(t, this.rand() * this.noise.duration)
    return [src, f]
  }

  _envelope(dest, t, attack, length, peak) {
    const env = this._gain(dest, 0)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + attack)
    env.gain.exponentialRampToValueAtTime(MIN, t + length)
    return env
  }

  _gust(t, from, to, attack, length, volume, pan, q = .8) {
    const env = this._envelope(this.room, t, attack, length, volume)
    const [src] = this._air(env, t, from, to, length * .68, q, pan)
    src.stop(t + length)
  }

  _ring(t, from, to, attack, length, volume, pan = 0) {
    const osc = this.ctx.createOscillator()
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length * .35)
    osc.connect(this._envelope(this._pan(this.room, pan), t, attack, length, volume))
    osc.start(t)
    osc.stop(t + length)
  }

  _scatter(t, center, count, spread, volume) {
    // A spray of tiny glass particles. Random delay, detuning and location
    // keep adjacent crystals distinct when a wave develops several at once.
    for (let i = 0; i < count; i++) {
      const delay = this.rand() ** 2
      const f = center * (.71 + this.rand() * 1.92)
      const pan = (this.rand() * 2 - 1) * .94
      const amp = volume * (1 - delay * .68) * (.48 + this.rand() * .52)
      const start = t + delay * spread
      this._ring(start, f * 1.006, f, .003, .24 + this.rand() * 1.62, amp, pan)
      this._gust(start, f * 2, f, .002, .072, amp * 2.3, pan)
    }
  }

  _at(name, interval) {
    if (!this.enabled || !this.ctx) return null
    const t = this.time ?? this.ctx.currentTime
    if (t - (this.last[name] ?? -Infinity) < interval) return null
    this.last[name] = t
    return t
  }

  hold(polarity = 1) {
    const t = this._at('hold', .055)
    if (t === null) return
    this.cancel()
    const grow = polarity > 0
    const gate = this._gain(this.room, 1)
    const sources = []
    for (const side of [-1, 1]) {
      const lift = this._gain(gate, 0)
      lift.gain.setValueAtTime(.004, t)
      lift.gain.linearRampToValueAtTime(.21, t + .88)
      lift.gain.setTargetAtTime(.15, t + .9, .4)
      const [air] = this._air(lift, t, grow ? 120 : 1580, (grow ? 1060 : 190) * (1 + side * .065), .96, 3, side * .52)
      sources.push(air)
      const resonance = this.ctx.createOscillator()
      resonance.frequency.setValueAtTime(grow ? 132 : 334, t)
      resonance.frequency.exponentialRampToValueAtTime((grow ? 358 : 99) + 1.85 * side, t + 1)
      resonance.connect(this._gain(this._pan(lift, side * .31), .27))
      resonance.start(t)
      sources.push(resonance)
    }
    this.held = {gate, sources}
    this._gust(t, 390, 1730, .035, .48, .23, 0)
  }

  cancel() {
    if (!this.held) return
    const t = this.time ?? this.ctx.currentTime
    const {gate, sources} = this.held
    gate.gain.setTargetAtTime(0, t, .02)
    for (const src of sources) src.stop(t + .14)
    this.held = null
  }

  release(charge = 1, polarity = 1) {
    this.cancel()
    const t = this._at('release', .075)
    if (t === null) return
    const amp = .43 + .57 * clamp(charge)
    const grow = polarity > 0
    this._ring(t, grow ? 157 : 114, 46, .009, 1.18, .46 * amp)
    this._ring(t + .029, 207, 92, .018, .68, .14 * amp)
    this._gust(t, 1630, 151, .008, .6, .66 * amp, 0)
    for (const side of [-1, 1]) {
      this._gust(t + .05, grow ? 255 : 1170, grow ? 1430 : 125, .26, 2.32, .34 * amp, side * .77)
    }
    this._scatter(t + .034, grow ? 1290 : 617, grow ? 6 : 4, .47, .048 * amp)
  }

  bloom(index = 0) {
    const t = this._at('bloom', .096)
    if (t === null) return
    const center = 557 + Math.sin(index * 3.74 + .62) * 133
    this._gust(t, 530, 3340, .13, 1.45, .34, -.27, 1.3)
    this._gust(t + .1, 132, 350, .26, 2.9, .63, .29)
    for (const ratio of [1, 1.031, 2.46, 3.89]) {
      const f = center * ratio
      this._ring(t + .08, f * .974, f, .046, 4.42 / Math.sqrt(ratio), .092 / ratio, this.rand() - .5)
    }
    this._scatter(t + .074, 1575, 11, 1.29, .047)
  }

  finale() {
    const t = this._at('finale', 1.5)
    if (t === null) return
    this._ring(t, 88, 43, .32, 5.33, .43)
    this._gust(t, 127, 2140, 1.06, 4.93, .54, 0)
    for (const side of [-1, 1]) {
      this._gust(t + .8, 645, 106, .32, 6.2, .46, side * .87)
      this._ring(t + 1, 176, 83 + side, .02, 4.1, .17, side * .32)
    }
    this._scatter(t + .97, 1224, 21, 3.55, .066)
    this._scatter(t + 2.1, 630, 8, 3.6, .049)
  }

  hover() {
    const t = this._at('hover', .115)
    if (t === null) return
    this._gust(t, 2400, 1330, .005, .13, .067, 0)
    this._ring(t, 1380, 1273, .003, .21, .034)
  }
}

/** Render [seconds, cue, ...args] events into a stereo, 48 kHz AudioBuffer. */
export async function offlineCues(duration, events = []) {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Invalid mix duration')
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * 48000), 48000)
  const fx = new Soundscape()
  fx._init(ctx)
  fx.enabled = true
  const fade = fx.out.gain
  fade.setValueAtTime(0, 0)
  fade.linearRampToValueAtTime(1, Math.min(1.25, duration / 5))
  fade.setValueAtTime(1, duration - Math.min(1.68, duration / 4))
  fade.linearRampToValueAtTime(0, duration)
  const batches = new Map()
  for (const [time, method, ...args] of [...events].sort((a, b) => a[0] - b[0])) {
    if (!Number.isFinite(time) || time < 0 || time >= duration) continue
    if (!['hold', 'cancel', 'release', 'bloom', 'finale', 'hover'].includes(method)) continue
    // Schedule just ahead of the playhead. Otherwise some browsers process
    // every filter from frame zero, even for events a minute in the future.
    const batch = ctx.suspend && ctx.resume ? Math.floor(time / 2) * 2 : 0
    if (!batches.has(batch)) batches.set(batch, [])
    batches.get(batch).push([time, method, args])
  }
  function schedule(batch) {
    for (const [time, method, args] of batch) {
      fx.time = time
      fx[method](...args)
    }
  }
  const pending = []
  for (const [when, batch] of batches) {
    if (!when) schedule(batch)
    else pending.push(ctx.suspend(when).then(() => {
      schedule(batch)
      return ctx.resume()
    }))
  }
  const [mix] = await Promise.all([ctx.startRendering(), ...pending])
  return mix
}

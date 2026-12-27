import type { CombatEvent } from '../sim/types.js'
import { random } from './paint.js'

// Layered, studio-grade procedural Web Audio synth:
// Master compressor + warm lowpass + subtle stereo plate reverb.
// Zero external recordings, zero harsh buzzing sine sweeps.
export class Sound {
  muted = false
  private ctx?: AudioContext
  private master?: GainNode
  private wet?: GainNode
  private pinkNoise?: AudioBuffer
  private whiteNoise?: AudioBuffer
  private failed = false

  get status(): string {
    return this.ctx?.state ?? 'silent'
  }

  unlock(): void {
    if (this.failed) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return
    }
    try {
      const Ctor = window.AudioContext
      if (!Ctor) {
        this.failed = true
        return
      }
      const c = (this.ctx = new Ctor())
      const comp = c.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.knee.value = 18
      comp.ratio.value = 6
      comp.attack.value = 0.004
      comp.release.value = 0.14

      const warmth = c.createBiquadFilter()
      warmth.type = 'lowpass'
      warmth.frequency.value = 11500
      warmth.Q.value = 0.7

      const out = (this.master = c.createGain())
      out.gain.value = this.muted ? 0 : 0.42
      out.connect(warmth).connect(comp).connect(c.destination)

      // Subtle procedural stereo plate reverb (0.34s exponentially decaying filtered noise).
      const reverbLen = Math.floor(c.sampleRate * 0.34)
      const ir = c.createBuffer(2, reverbLen, c.sampleRate)
      const rand = random(9182)
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch)
        let lp = 0
        for (let i = 0; i < reverbLen; i++) {
          const env = Math.pow(1 - i / reverbLen, 2.6)
          const raw = (rand() * 2 - 1) * env
          lp = lp * 0.55 + raw * 0.45
          d[i] = lp
        }
      }
      const convolver = c.createConvolver()
      convolver.buffer = ir
      const wet = (this.wet = c.createGain())
      wet.gain.value = 0.14
      convolver.connect(wet).connect(out)

      // Pre-build deterministic white & pink noise buffers.
      const len = Math.floor(c.sampleRate * 1.2)
      this.whiteNoise = c.createBuffer(1, len, c.sampleRate)
      this.pinkNoise = c.createBuffer(1, len, c.sampleRate)
      const wData = this.whiteNoise.getChannelData(0)
      const pData = this.pinkNoise.getChannelData(0)
      let b0 = 0, b1 = 0, b2 = 0
      for (let i = 0; i < len; i++) {
        const white = rand() * 2 - 1
        wData[i] = white
        b0 = 0.997 * b0 + white * 0.029
        b1 = 0.985 * b1 + white * 0.032
        b2 = 0.950 * b2 + white * 0.048
        pData[i] = (b0 + b1 + b2 + white * 0.18) * 1.5
      }

      if (c.state === 'suspended') void c.resume().catch(() => {})
    } catch {
      this.failed = true
    }
  }

  toggle(): boolean {
    this.muted = !this.muted
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.015)
    }
    return this.muted
  }

  private route(node: AudioNode, sendWet = true): void {
    node.connect(this.master!)
    if (sendWet && this.wet) node.connect(this.wet)
  }

  private tone(
    type: OscillatorType,
    startHz: number,
    endHz: number,
    duration: number,
    peak: number,
    offset = 0,
    sendWet = true,
  ): void {
    const c = this.ctx!
    const t = c.currentTime + offset
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(startHz, t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t + duration)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(g)
    this.route(g, sendWet)
    osc.start(t)
    osc.stop(t + duration + 0.02)
  }

  private noiseBurst(
    buffer: AudioBuffer,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    q: number,
    duration: number,
    peak: number,
    offset = 0,
    sendWet = true,
  ): void {
    const c = this.ctx!
    const t = c.currentTime + offset
    const src = c.createBufferSource()
    src.buffer = buffer
    const flt = c.createBiquadFilter()
    flt.type = filterType
    flt.frequency.setValueAtTime(startHz, t)
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), t + duration)
    flt.Q.value = q
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(flt).connect(g)
    this.route(g, sendWet)
    src.start(t)
    src.stop(t + duration + 0.02)
  }

  private playSwing(heavy: boolean, isSpecial: boolean): void {
    const dur = isSpecial ? 0.34 : heavy ? 0.22 : 0.13
    this.noiseBurst(this.pinkNoise!, 'bandpass', heavy ? 920 : 1650, heavy ? 280 : 520, 1.4, dur, heavy ? 0.42 : 0.26, 0, true)
    // Subtle hydraulic servo hum.
    this.tone('triangle', heavy ? 190 : 280, heavy ? 95 : 140, dur * 0.8, 0.12, 0, false)
  }

  private playHit(heavy: boolean, isSuper: boolean, combo: number): void {
    // Warm sub-bass body thump.
    this.tone('sine', isSuper ? 165 : heavy ? 138 : 155, isSuper ? 34 : 42, isSuper ? 0.32 : heavy ? 0.20 : 0.13, isSuper ? 0.82 : heavy ? 0.65 : 0.46, 0, false)
    // Tight dual-band armor crack.
    this.noiseBurst(this.whiteNoise!, 'bandpass', isSuper ? 2600 : heavy ? 2100 : 2800, 620, 1.1, isSuper ? 0.20 : 0.09, isSuper ? 0.56 : heavy ? 0.44 : 0.30, 0, true)
    // Crisp combo-escalating metallic harmonic ping.
    const semitones = Math.min(8, Math.max(0, combo - 1))
    const pingHz = (heavy ? 320 : 440) * Math.pow(2, semitones / 12)
    this.tone('triangle', pingHz, pingHz * 0.92, 0.11, isSuper ? 0.24 : 0.14, 0.005, true)
    if (isSuper) {
      this.tone('sawtooth', 110, 48, 0.45, 0.16, 0.02, true)
    }
  }

  private playBlock(isSuper: boolean): void {
    // Resonant FM-like energy shield clang.
    this.tone('triangle', 980, 640, isSuper ? 0.22 : 0.12, 0.28, 0, true)
    this.tone('sine', 1620, 1180, 0.09, 0.16, 0, true)
    this.noiseBurst(this.whiteNoise!, 'highpass', 3200, 2200, 1.2, 0.07, 0.22, 0, true)
    this.tone('sine', 140, 68, 0.09, 0.28, 0, false)
  }

  private playDash(): void {
    this.noiseBurst(this.pinkNoise!, 'bandpass', 1100, 420, 1.0, 0.16, 0.30, 0, true)
    this.tone('sine', 150, 72, 0.14, 0.18, 0, false)
  }

  private playSuperActivate(): void {
    // Fighting-game Overdrive chord swell + sub drop.
    this.tone('sine', 180, 36, 0.55, 0.72, 0, false)
    for (const [hz, off] of [[261.6, 0], [329.6, 0.03], [392.0, 0.06], [523.3, 0.09]] as const) {
      this.tone('sawtooth', hz * 0.98, hz * 1.02, 0.42, 0.07, off, true)
      this.tone('triangle', hz, hz * 1.5, 0.38, 0.10, off, true)
    }
    this.noiseBurst(this.pinkNoise!, 'bandpass', 420, 3400, 1.6, 0.35, 0.28, 0, true)
  }

  private playRoundCue(isFight: boolean): void {
    if (isFight) {
      this.tone('triangle', 523.3, 523.3, 0.28, 0.26, 0, true)
      this.tone('triangle', 659.3, 659.3, 0.34, 0.24, 0.03, true)
      this.tone('sine', 784.0, 784.0, 0.40, 0.20, 0.06, true)
    } else {
      this.tone('triangle', 392.0, 392.0, 0.22, 0.20, 0, true)
      this.tone('triangle', 493.9, 493.9, 0.24, 0.16, 0.08, true)
    }
  }

  private playKo(): void {
    this.tone('sine', 135, 28, 0.78, 0.85, 0, false)
    this.noiseBurst(this.pinkNoise!, 'lowpass', 1800, 220, 0.8, 0.58, 0.55, 0, true)
    this.tone('triangle', 440, 220, 0.55, 0.22, 0.06, true)
  }

  private playMatchOver(p1Won: boolean): void {
    const notes = p1Won ? [392.0, 493.9, 587.3, 784.0] : [392.0, 349.2, 311.1, 261.6]
    notes.forEach((hz, i) => {
      this.tone('triangle', hz, hz, 0.36, 0.20, i * 0.095, true)
    })
  }

  handleEvents(events: CombatEvent[]): void {
    if (!this.ctx || this.failed || this.muted || this.ctx.state !== 'running') return
    for (const ev of events) {
      switch (ev.type) {
        case 'swing':
          this.playSwing(ev.moveId === 'heavy' || ev.moveId === 'overhead', ev.moveId === 'special')
          break
        case 'hit':
          this.playHit(ev.isHeavy, ev.isSuper, ev.comboCount)
          break
        case 'block':
          this.playBlock(ev.isSuper)
          break
        case 'dash':
        case 'jump':
          this.playDash()
          break
        case 'super_activate':
          this.playSuperActivate()
          break
        case 'round_start':
          this.playRoundCue(false)
          break
        case 'fight':
          this.playRoundCue(true)
          break
        case 'ko':
        case 'time_over':
          this.playKo()
          break
        case 'match_over':
          this.playMatchOver(ev.winner === 'p1')
          break
      }
    }
  }
}

import type { CombatEvent } from '../sim/types.js'
import { random } from './paint.js'

const SFX_FILES = [
  'bong_001.ogg',
  'confirmation_001.ogg',
  'confirmation_002.ogg',
  'explosionCrunch_000.ogg',
  'explosionCrunch_002.ogg',
  'footstep_concrete_000.ogg',
  'forceField_000.ogg',
  'forceField_003.ogg',
  'glitch_001.ogg',
  'impactMetal_heavy_000.ogg',
  'impactMetal_heavy_002.ogg',
  'impactMetal_light_000.ogg',
  'impactMetal_light_002.ogg',
  'impactPlate_heavy_001.ogg',
  'impactPlate_medium_000.ogg',
  'impactPunch_heavy_000.ogg',
  'impactPunch_heavy_002.ogg',
  'impactPunch_medium_000.ogg',
  'impactPunch_medium_001.ogg',
  'laserLarge_000.ogg',
  'laserLarge_002.ogg',
  'laserSmall_000.ogg',
  'laserSmall_002.ogg',
  'lowFrequency_explosion_000.ogg',
  'select_002.ogg',
  'thrusterFire_000.ogg',
] as const

interface PlayOptions {
  gain?: number
  rate?: number
  pan?: number
  duration?: number
  fadeOut?: number
  offset?: number
  jitter?: number
}

// Layered CC0 Kenney.nl real sampled audio engine with stereo panning,
// pitch randomization, dynamic compression, and silent fallback.
export class Sound {
  muted = false
  private ctx?: AudioContext
  private master?: GainNode
  private buffers = new Map<string, AudioBuffer>()
  private loading = false
  private failed = false
  private readonly rand = random(1521202)
  private readonly arenaHalfWidth: number

  constructor(arenaHalfWidth = 7.2) {
    this.arenaHalfWidth = arenaHalfWidth
  }

  get status(): string {
    return this.ctx?.state ?? 'silent'
  }

  get loadedCount(): number {
    return this.buffers.size
  }

  unlock(): void {
    if (this.failed) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      if (!this.loading && this.buffers.size === 0) void this.preloadAll()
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
      comp.threshold.value = -10
      comp.knee.value = 16
      comp.ratio.value = 5
      comp.attack.value = 0.003
      comp.release.value = 0.12

      const out = (this.master = c.createGain())
      out.gain.value = this.muted ? 0 : 0.72
      out.connect(comp).connect(c.destination)

      if (c.state === 'suspended') void c.resume().catch(() => {})
      void this.preloadAll()
    } catch {
      this.failed = true
    }
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx || this.loading || this.failed) return
    this.loading = true
    const c = this.ctx
    await Promise.all(
      SFX_FILES.map(async file => {
        try {
          const res = await fetch(`./sfx/${file}`)
          if (!res.ok) return
          const bytes = await res.arrayBuffer()
          const buf = await c.decodeAudioData(bytes)
          this.buffers.set(file, buf)
        } catch {
          // Graceful silent skip if decoding is unsupported or blocked.
        }
      }),
    )
    this.loading = false
  }

  toggle(): boolean {
    this.muted = !this.muted
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.012)
    }
    return this.muted
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.rand() * items.length) % items.length]
  }

  private worldPan(worldX: number): number {
    return Math.max(-0.78, Math.min(0.78, worldX / this.arenaHalfWidth))
  }

  private playSample(file: (typeof SFX_FILES)[number], opts: PlayOptions = {}): void {
    if (!this.ctx || !this.master || this.failed || this.muted || this.ctx.state !== 'running') return
    const buf = this.buffers.get(file)
    if (!buf) return

    const c = this.ctx
    const startAt = c.currentTime + (opts.offset ?? 0)
    const src = c.createBufferSource()
    src.buffer = buf

    const jitter = opts.jitter ?? 0.06
    const rateJitter = 1 - jitter + this.rand() * (jitter * 2)
    src.playbackRate.value = Math.max(0.4, Math.min(2.2, (opts.rate ?? 1) * rateJitter))

    const gainNode = c.createGain()
    const peak = Math.max(0.001, opts.gain ?? 0.65)
    gainNode.gain.setValueAtTime(peak, startAt)

    const maxPlay = opts.duration !== undefined ? Math.min(opts.duration, buf.duration) : buf.duration
    if (opts.duration !== undefined) {
      const fade = Math.min(opts.fadeOut ?? 0.09, maxPlay * 0.7)
      const fadeStart = Math.max(startAt + 0.005, startAt + maxPlay - fade)
      gainNode.gain.setValueAtTime(peak, fadeStart)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + maxPlay)
    }

    if (typeof c.createStereoPanner === 'function') {
      const panner = c.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0))
      src.connect(gainNode).connect(panner).connect(this.master)
    } else {
      src.connect(gainNode).connect(this.master)
    }

    if (opts.duration !== undefined) {
      src.start(startAt, 0, maxPlay + 0.01)
    } else {
      src.start(startAt)
    }
  }

  playSelect(): void {
    this.unlock()
    this.playSample('select_002.ogg', { gain: 0.42, rate: 1.0, jitter: 0.03 })
  }

  playLand(worldX: number): void {
    this.playSample('footstep_concrete_000.ogg', {
      gain: 0.55,
      rate: 0.86,
      pan: this.worldPan(worldX),
      jitter: 0.05,
    })
  }

  handleEvents(events: CombatEvent[]): void {
    if (!this.ctx || this.failed || this.muted || this.ctx.state !== 'running') return
    for (const ev of events) {
      switch (ev.type) {
        case 'swing': {
          const pan = this.worldPan(ev.x)
          if (ev.moveId === 'special') {
            this.playSample('laserLarge_002.ogg', { gain: 0.62, rate: 0.96, pan, duration: 0.34, fadeOut: 0.14 })
            this.playSample('glitch_001.ogg', { gain: 0.34, rate: 1.05, pan, duration: 0.18, fadeOut: 0.08 })
          } else if (ev.moveId === 'heavy' || ev.moveId === 'overhead') {
            this.playSample(this.pick(['laserLarge_000.ogg', 'laserLarge_002.ogg']), {
              gain: 0.46,
              rate: 1.08,
              pan,
              duration: 0.26,
              fadeOut: 0.11,
            })
          } else {
            this.playSample(this.pick(['laserSmall_000.ogg', 'laserSmall_002.ogg']), {
              gain: 0.38,
              rate: ev.moveId === 'low' ? 0.92 : 1.08,
              pan,
            })
          }
          break
        }
        case 'hit': {
          const pan = this.worldPan(ev.x)
          const comboBoost = 1 + Math.min(0.18, Math.max(0, ev.comboCount - 1) * 0.025)
          if (ev.isSuper) {
            this.playSample(this.pick(['explosionCrunch_000.ogg', 'explosionCrunch_002.ogg']), {
              gain: 0.85,
              rate: 0.96 * comboBoost,
              pan,
              duration: 0.56,
              fadeOut: 0.22,
            })
            this.playSample('lowFrequency_explosion_000.ogg', {
              gain: 0.78,
              rate: 0.92,
              pan,
              duration: 0.52,
              fadeOut: 0.22,
            })
            this.playSample('impactMetal_heavy_000.ogg', { gain: 0.68, rate: 0.92 * comboBoost, pan })
            this.playSample('glitch_001.ogg', { gain: 0.40, rate: 1.12, pan, duration: 0.16, fadeOut: 0.08 })
          } else if (ev.isHeavy) {
            this.playSample(this.pick(['impactPunch_heavy_000.ogg', 'impactPunch_heavy_002.ogg']), {
              gain: 0.84,
              rate: 0.98 * comboBoost,
              pan,
            })
            this.playSample(this.pick(['impactMetal_heavy_000.ogg', 'impactMetal_heavy_002.ogg']), {
              gain: 0.66,
              rate: comboBoost,
              pan,
            })
            this.playSample('lowFrequency_explosion_000.ogg', {
              gain: 0.48,
              rate: 1.14,
              pan,
              duration: 0.32,
              fadeOut: 0.14,
            })
          } else {
            this.playSample(this.pick(['impactPunch_medium_000.ogg', 'impactPunch_medium_001.ogg']), {
              gain: 0.68,
              rate: comboBoost,
              pan,
            })
            this.playSample(this.pick(['impactMetal_light_000.ogg', 'impactMetal_light_002.ogg']), {
              gain: 0.52,
              rate: 1.04 * comboBoost,
              pan,
            })
          }
          break
        }
        case 'block': {
          const pan = this.worldPan(ev.x)
          this.playSample(ev.isSuper ? 'impactPlate_heavy_001.ogg' : 'impactPlate_medium_000.ogg', {
            gain: ev.isSuper ? 0.82 : 0.68,
            rate: ev.isSuper ? 0.92 : 1.06,
            pan,
          })
          this.playSample('forceField_000.ogg', {
            gain: ev.isSuper ? 0.56 : 0.42,
            rate: 1.16,
            pan,
            duration: 0.22,
            fadeOut: 0.10,
          })
          break
        }
        case 'dash': {
          const pan = this.worldPan(ev.x)
          // Clip thrusterFire cleanly to a snappy 0.24s burst with rapid fade-out.
          this.playSample('thrusterFire_000.ogg', {
            gain: 0.50,
            rate: ev.direction > 0 ? 1.12 : 0.96,
            pan,
            duration: 0.24,
            fadeOut: 0.11,
          })
          break
        }
        case 'jump': {
          const pan = this.worldPan(ev.x)
          this.playSample('thrusterFire_000.ogg', {
            gain: 0.44,
            rate: 1.24,
            pan,
            duration: 0.24,
            fadeOut: 0.11,
          })
          this.playSample('footstep_concrete_000.ogg', {
            gain: 0.34,
            rate: 1.08,
            pan,
          })
          break
        }
        case 'super_activate': {
          const pan = this.worldPan(ev.x)
          this.playSample('forceField_003.ogg', {
            gain: 0.72,
            rate: 0.98,
            pan,
            duration: 0.55,
            fadeOut: 0.22,
          })
          this.playSample('lowFrequency_explosion_000.ogg', {
            gain: 0.62,
            rate: 0.86,
            pan,
            duration: 0.45,
            fadeOut: 0.20,
          })
          this.playSample('glitch_001.ogg', {
            gain: 0.44,
            rate: 0.92,
            pan,
            duration: 0.24,
            fadeOut: 0.10,
          })
          break
        }
        case 'round_start':
          this.playSample('bong_001.ogg', { gain: 0.62, rate: 0.95, jitter: 0.01 })
          break
        case 'fight':
          this.playSample('confirmation_002.ogg', { gain: 0.64, rate: 1.0, jitter: 0.01 })
          this.playSample('bong_001.ogg', { gain: 0.58, rate: 1.25, jitter: 0.01 })
          break
        case 'ko':
        case 'time_over':
          this.playSample('explosionCrunch_002.ogg', { gain: 0.86, rate: 0.88, duration: 0.85, fadeOut: 0.34 })
          this.playSample('lowFrequency_explosion_000.ogg', { gain: 0.80, rate: 0.76, duration: 0.72, fadeOut: 0.30 })
          this.playSample('bong_001.ogg', { gain: 0.65, rate: 0.72, jitter: 0.01 })
          break
        case 'match_over':
          this.playSample('confirmation_001.ogg', { gain: 0.58, rate: ev.winner === 'p1' ? 1.04 : 0.86, jitter: 0.01 })
          this.playSample('confirmation_002.ogg', { gain: 0.62, rate: ev.winner === 'p1' ? 1.08 : 0.78, offset: 0.14, jitter: 0.01 })
          break
      }
    }
  }
}

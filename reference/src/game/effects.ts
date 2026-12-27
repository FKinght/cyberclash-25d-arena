import * as THREE from 'three'
import type { CombatEvent, FighterSlot } from '../sim/types.js'
import { createCircuitRingTexture, createHexShieldTexture, random } from './paint.js'

interface SparkStreak {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  len: number
}

interface RingBurst {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  life: number
  maxLife: number
  maxScale: number
}

interface Starburst {
  group: THREE.Group
  mat: THREE.MeshBasicMaterial
  life: number
  maxLife: number
  maxScale: number
}

export class EffectsManager {
  private readonly group = new THREE.Group()
  private readonly sparks: SparkStreak[] = []
  private readonly rings: RingBurst[] = []
  private readonly hexRipples: RingBurst[] = []
  private readonly bursts: Starburst[] = []
  private readonly dust: SparkStreak[] = []
  private readonly superCircle: THREE.Mesh
  private readonly superCircleMat: THREE.MeshBasicMaterial
  private readonly superThreads: THREE.Mesh[] = []
  private readonly superThreadMat: THREE.MeshBasicMaterial
  private superAuraLife = 0
  private readonly rand = random(2026)

  private lightIntensity = 0
  private readonly impactLight: THREE.PointLight

  constructor(scene: THREE.Scene, impactLight: THREE.PointLight) {
    this.impactLight = impactLight
    scene.add(this.group)

    // Pre-allocate razor-thin elongated metallic spark needles (bounce crisply off deck!).
    const streakGeo = new THREE.BoxGeometry(1, 0.024, 0.024)
    for (let i = 0; i < 120; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffcf5c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(streakGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.sparks.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35, len: 0.4 })
    }

    // Subtle dust streaks on dash/jump landing.
    const dustGeo = new THREE.PlaneGeometry(0.30, 0.11)
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x99b8e6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(dustGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.dust.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.28, len: 1 })
    }

    // Ultra-sleek thin shockwave rings.
    const ringGeo = new THREE.RingGeometry(0.92, 0.985, 36)
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(ringGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.26, maxScale: 2.0 })
    }

    // Dedicated glowing hexagonal shield ripple planes for guard/block impacts.
    const hexTex = createHexShieldTexture()
    const hexGeo = new THREE.PlaneGeometry(1.15, 1.15)
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: hexTex,
        color: 0x00f0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(hexGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.hexRipples.push({ mesh, mat, life: 0, maxLife: 0.28, maxScale: 1.45 })
    }

    // Crisp 4-point cross slash starburst at contact point.
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff0c0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const g = new THREE.Group()
      const h = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.015), mat)
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.4, 0.015), mat)
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.028, 0.015), mat)
      d1.rotation.z = Math.PI * 0.25
      const d2 = d1.clone()
      d2.rotation.z = -Math.PI * 0.25
      g.add(h, v, d1, d2)
      g.visible = false
      this.group.add(g)
      this.bursts.push({ group: g, mat, life: 0, maxLife: 0.11, maxScale: 1.35 })
    }

    // Restrained translucent Super Overdrive ground cyber-circuit sigil + 4 thin rising light threads.
    this.superCircleMat = new THREE.MeshBasicMaterial({
      map: createCircuitRingTexture(),
      color: 0x00e5ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    this.superCircle = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), this.superCircleMat)
    this.superCircle.rotation.x = -Math.PI * 0.5
    this.superCircle.position.y = 0.035
    this.superCircle.visible = false
    this.group.add(this.superCircle)

    this.superThreadMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const threadGeo = new THREE.BoxGeometry(0.04, 3.4, 0.04)
    for (let i = 0; i < 4; i++) {
      const th = new THREE.Mesh(threadGeo, this.superThreadMat)
      th.visible = false
      this.superThreads.push(th)
      this.group.add(th)
    }
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    len: number,
    color: number,
  ): void {
    const slot = this.sparks.find(s => s.life <= 0) ?? this.sparks[0]
    slot.mat.color.setHex(color)
    slot.mat.opacity = 1
    slot.mesh.position.set(x, y, z)
    slot.mesh.rotation.z = Math.atan2(vy, vx)
    slot.mesh.scale.set(len, 1, 1)
    slot.mesh.visible = true
    slot.vx = vx
    slot.vy = vy
    slot.vz = vz
    slot.life = life
    slot.maxLife = life
    slot.len = len
  }

  private spawnDust(x: number, y: number, vx: number, vy: number, color: number): void {
    const slot = this.dust.find(d => d.life <= 0) ?? this.dust[0]
    slot.mat.color.setHex(color)
    slot.mat.opacity = 0.48
    slot.mesh.position.set(x, y, 0.15)
    slot.mesh.scale.setScalar(0.8 + this.rand() * 0.6)
    slot.mesh.visible = true
    slot.vx = vx
    slot.vy = vy
    slot.vz = 0
    slot.life = 0.26 + this.rand() * 0.12
    slot.maxLife = slot.life
    slot.len = 1
  }

  private spawnRing(x: number, y: number, color: number, maxScale: number, life: number): void {
    const slot = this.rings.find(r => r.life <= 0) ?? this.rings[0]
    slot.mesh.position.set(x, y, 0.50)
    slot.mesh.scale.setScalar(0.25)
    slot.mat.color.setHex(color)
    slot.mat.opacity = 0.72
    slot.mesh.visible = true
    slot.life = life
    slot.maxLife = life
    slot.maxScale = maxScale
  }

  private spawnHexRipple(x: number, y: number, color: number, maxScale = 1.45): void {
    const slot = this.hexRipples.find(r => r.life <= 0) ?? this.hexRipples[0]
    slot.mesh.position.set(x, y, 0.56)
    slot.mesh.scale.setScalar(0.45)
    slot.mat.color.setHex(color)
    slot.mat.opacity = 0.90
    slot.mesh.visible = true
    slot.life = 0.26
    slot.maxLife = 0.26
    slot.maxScale = maxScale
  }

  private spawnStarburst(x: number, y: number, color: number, maxScale: number): void {
    const slot = this.bursts.find(b => b.life <= 0) ?? this.bursts[0]
    slot.group.position.set(x, y, 0.58)
    slot.group.rotation.z = this.rand() * 0.5
    slot.group.scale.setScalar(0.32)
    slot.mat.color.setHex(color)
    slot.mat.opacity = 0.94
    slot.group.visible = true
    slot.life = 0.11
    slot.maxLife = 0.11
    slot.maxScale = maxScale
  }

  spawnLandingDust(x: number, slot: FighterSlot): void {
    const tint = slot === 'p1' ? 0x8aefff : 0xff9ec8
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 === 0 ? -1 : 1
      this.spawnDust(x + dir * (0.1 + this.rand() * 0.2), 0.08, dir * (1.2 + this.rand() * 1.8), 0.35 + this.rand() * 0.4, i % 3 === 0 ? tint : 0x99aacc)
    }
  }

  handleEvents(events: CombatEvent[]): { shakeAmount: number; kickDir: number } {
    let shakeAmount = 0
    let kickDir = 0
    for (const ev of events) {
      if (ev.type === 'hit') {
        const dir = ev.attacker === 'p1' ? 1 : -1
        const count = ev.isSuper ? 32 : ev.isHeavy ? 22 : 12
        const baseColor = ev.isSuper ? 0x00f0ff : ev.attacker === 'p1' ? 0xffd15c : 0xff4fa0
        for (let i = 0; i < count; i++) {
          const spread = (this.rand() - 0.5) * (ev.isSuper ? 2.2 : 1.55)
          const angle = (dir > 0 ? 0 : Math.PI) + spread
          const speed = (ev.isSuper ? 7.0 : 4.5) + this.rand() * (ev.isHeavy ? 11.0 : 6.8)
          this.spawnSpark(
            ev.x,
            ev.y,
            0.35 + (this.rand() - 0.5) * 0.3,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed + 2.4,
            (this.rand() - 0.5) * 2.2,
            0.22 + this.rand() * 0.26,
            ev.isSuper ? 0.62 : ev.isHeavy ? 0.46 : 0.30,
            i % 3 === 0 ? 0xffffff : baseColor,
          )
        }
        this.spawnStarburst(ev.x, ev.y, ev.isSuper ? 0x8efaff : 0xffe49c, ev.isSuper ? 2.0 : ev.isHeavy ? 1.45 : 1.0)
        this.spawnRing(ev.x, ev.y, baseColor, ev.isSuper ? 2.9 : ev.isHeavy ? 1.95 : 1.35, ev.isSuper ? 0.34 : 0.22)
        this.impactLight.position.set(ev.x, ev.y, 1.35)
        this.impactLight.color.setHex(baseColor)
        this.lightIntensity = ev.isSuper ? 7.0 : ev.isHeavy ? 4.8 : 2.8
        shakeAmount = Math.max(shakeAmount, ev.isSuper ? 0.34 : ev.isHeavy ? 0.22 : 0.09)
        kickDir = dir
      } else if (ev.type === 'block') {
        const dir = ev.attacker === 'p1' ? 1 : -1
        for (let i = 0; i < 10; i++) {
          const angle = (dir > 0 ? 0 : Math.PI) + (this.rand() - 0.5) * 2.0
          const speed = 3.2 + this.rand() * 4.8
          this.spawnSpark(ev.x, ev.y, 0.44, Math.cos(angle) * speed, Math.sin(angle) * speed + 1.2, 0.4, 0.18 + this.rand() * 0.14, 0.26, 0x6ef4ff)
        }
        this.spawnHexRipple(ev.x, ev.y, ev.isSuper ? 0x88ffff : 0x00e5ff, ev.isSuper ? 1.85 : 1.35)
        this.spawnRing(ev.x, ev.y, 0x62f0ff, 1.35, 0.18)
        this.impactLight.position.set(ev.x, ev.y, 1.35)
        this.impactLight.color.setHex(0x62f0ff)
        this.lightIntensity = 3.0
        shakeAmount = Math.max(shakeAmount, 0.07)
        kickDir = dir
      } else if (ev.type === 'dash') {
        const tint = ev.slot === 'p1' ? 0x00e5ff : 0xff2e7e
        for (let i = 0; i < 6; i++) {
          this.spawnDust(ev.x - ev.direction * 0.2, 0.12 + this.rand() * 0.36, -ev.direction * (1.8 + this.rand() * 2.4), 0.18 + this.rand() * 0.35, tint)
        }
      } else if (ev.type === 'jump') {
        this.spawnLandingDust(ev.x, ev.slot)
      } else if (ev.type === 'super_activate') {
        const color = ev.slot === 'p1' ? 0x00e5ff : 0xff2e7e
        this.superCircle.position.set(ev.x, 0.035, 0)
        this.superCircleMat.color.setHex(color)
        this.superCircleMat.opacity = 0.85
        this.superCircle.visible = true
        this.superThreadMat.color.setHex(color)
        this.superThreadMat.opacity = 0.38
        for (let i = 0; i < this.superThreads.length; i++) {
          const a = (Math.PI * 0.5) * i + 0.4
          this.superThreads[i].position.set(ev.x + Math.cos(a) * 0.95, 1.2, Math.sin(a) * 0.45)
          this.superThreads[i].visible = true
        }
        this.superAuraLife = 0.58
        this.spawnRing(ev.x, ev.y, color, 3.2, 0.38)
        this.impactLight.position.set(ev.x, ev.y, 1.6)
        this.impactLight.color.setHex(color)
        this.lightIntensity = 6.2
        shakeAmount = Math.max(shakeAmount, 0.26)
      } else if (ev.type === 'ko') {
        for (let i = 0; i < 40; i++) {
          const angle = this.rand() * Math.PI * 2
          const speed = 4.2 + this.rand() * 11.5
          this.spawnSpark(
            ev.x,
            ev.y,
            0.35,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed + 3.0,
            (this.rand() - 0.5) * 3.0,
            0.40 + this.rand() * 0.42,
            0.58,
            i % 2 === 0 ? 0xffd24a : 0xffffff,
          )
        }
        this.spawnStarburst(ev.x, ev.y, 0xffe48a, 2.6)
        this.spawnRing(ev.x, ev.y, 0xffd24a, 4.0, 0.48)
        shakeAmount = Math.max(shakeAmount, 0.44)
      }
    }
    return { shakeAmount, kickDir }
  }

  update(dt: number): void {
    for (const s of this.sparks) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) {
        s.mesh.visible = false
        continue
      }
      s.mesh.position.x += s.vx * dt
      s.mesh.position.y += s.vy * dt
      s.mesh.position.z += s.vz * dt
      s.vy -= 18.5 * dt
      if (s.mesh.position.y <= 0.03 && s.vy < 0) {
        s.mesh.position.y = 0.03
        s.vy = -s.vy * 0.46
        s.vx *= 0.72
      }
      s.mesh.rotation.z = Math.atan2(s.vy, s.vx)
      const ratio = s.life / s.maxLife
      s.mat.opacity = ratio
      s.mesh.scale.set(s.len * (0.45 + ratio * 0.85), 0.7 + ratio * 0.4, 1)
    }

    for (const d of this.dust) {
      if (d.life <= 0) continue
      d.life -= dt
      if (d.life <= 0) {
        d.mesh.visible = false
        continue
      }
      d.mesh.position.x += d.vx * dt
      d.mesh.position.y += d.vy * dt
      d.vx *= 0.90
      const ratio = d.life / d.maxLife
      d.mat.opacity = 0.45 * ratio
      d.mesh.scale.setScalar(1.0 + (1 - ratio) * 1.1)
    }

    for (const r of this.rings) {
      if (r.life <= 0) continue
      r.life -= dt
      if (r.life <= 0) {
        r.mesh.visible = false
        continue
      }
      const p = 1 - r.life / r.maxLife
      r.mesh.scale.setScalar(0.3 + p * r.maxScale)
      r.mat.opacity = (1 - p) * 0.72
    }

    for (const r of this.hexRipples) {
      if (r.life <= 0) continue
      r.life -= dt
      if (r.life <= 0) {
        r.mesh.visible = false
        continue
      }
      const p = 1 - r.life / r.maxLife
      r.mesh.scale.setScalar(0.45 + p * r.maxScale)
      r.mat.opacity = (1 - p) * 0.90
    }

    for (const b of this.bursts) {
      if (b.life <= 0) continue
      b.life -= dt
      if (b.life <= 0) {
        b.group.visible = false
        continue
      }
      const p = 1 - b.life / b.maxLife
      b.group.scale.setScalar(0.32 + p * b.maxScale)
      b.mat.opacity = (1 - p) * 0.94
    }

    if (this.superAuraLife > 0) {
      this.superAuraLife -= dt
      if (this.superAuraLife <= 0) {
        this.superCircle.visible = false
        for (const th of this.superThreads) th.visible = false
      } else {
        const p = 1 - this.superAuraLife / 0.58
        this.superCircle.rotation.z += dt * 3.8
        this.superCircle.scale.setScalar(0.85 + p * 0.95)
        this.superCircleMat.opacity = (1 - p) * 0.85
        this.superThreadMat.opacity = (1 - p) * 0.36
        for (const th of this.superThreads) {
          th.position.y = 1.2 + p * 2.2
        }
      }
    }

    this.lightIntensity = Math.max(0, this.lightIntensity - dt * 24)
    this.impactLight.intensity = this.lightIntensity
  }
}

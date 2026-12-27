import * as THREE from 'three'
import type { CombatEvent } from '../sim/types.js'
import { createGlowTexture, random } from './paint.js'

interface SparkParticle {
  mesh: THREE.Sprite
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  size: number
}

interface RingBurst {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  life: number
  maxLife: number
  maxScale: number
}

export class EffectsManager {
  private readonly group = new THREE.Group()
  private readonly sparks: SparkParticle[] = []
  private readonly rings: RingBurst[] = []
  private readonly superPillar: THREE.Mesh
  private readonly superPillarMat: THREE.MeshBasicMaterial
  private superPillarLife = 0
  private readonly rand = random(2026)

  private readonly sparkTexGold = createGlowTexture('#ffd35e')
  private readonly sparkTexCyan = createGlowTexture('#00e5ff')
  private readonly sparkTexMagenta = createGlowTexture('#ff2e7e')
  private readonly sparkTexWhite = createGlowTexture('#ffffff')

  private lightIntensity = 0
  private readonly impactLight: THREE.PointLight

  constructor(scene: THREE.Scene, impactLight: THREE.PointLight) {
    this.impactLight = impactLight
    scene.add(this.group)

    // Pre-allocate pooled spark sprites.
    for (let i = 0; i < 110; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sparkTexGold,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const sprite = new THREE.Sprite(mat)
      sprite.visible = false
      this.group.add(sprite)
      this.sparks.push({ mesh: sprite, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4, size: 0.3 })
    }

    // Pre-allocate pooled shockwave / guard hex rings.
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, i < 6 ? 6 : 24), mat)
      mesh.visible = false
      this.group.add(mesh)
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.35, maxScale: 2.5 })
    }

    // Dramatic vertical Super Overdrive energy pillar.
    this.superPillarMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    this.superPillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 12, 16, 1, true), this.superPillarMat)
    this.superPillar.position.y = 6
    this.superPillar.visible = false
    this.group.add(this.superPillar)
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    tex: THREE.CanvasTexture,
  ): void {
    const slot = this.sparks.find(s => s.life <= 0) ?? this.sparks[0]
    slot.mesh.material.map = tex
    slot.mesh.material.opacity = 1
    slot.mesh.position.set(x, y, z)
    slot.mesh.scale.setScalar(size)
    slot.mesh.visible = true
    slot.vx = vx
    slot.vy = vy
    slot.vz = vz
    slot.life = life
    slot.maxLife = life
    slot.size = size
  }

  private spawnRing(x: number, y: number, color: number, maxScale: number, life: number): void {
    const slot = this.rings.find(r => r.life <= 0) ?? this.rings[0]
    slot.mesh.position.set(x, y, 0.52)
    slot.mesh.scale.setScalar(0.35)
    slot.mat.color.setHex(color)
    slot.mat.opacity = 0.92
    slot.mesh.visible = true
    slot.life = life
    slot.maxLife = life
    slot.maxScale = maxScale
  }

  handleEvents(events: CombatEvent[]): { shakeAmount: number } {
    let shakeAmount = 0
    for (const ev of events) {
      if (ev.type === 'hit') {
        const count = ev.isSuper ? 38 : ev.isHeavy ? 24 : 14
        const tex = ev.isSuper ? this.sparkTexCyan : ev.attacker === 'p1' ? this.sparkTexGold : this.sparkTexMagenta
        for (let i = 0; i < count; i++) {
          const angle = this.rand() * Math.PI * 2
          const speed = (ev.isSuper ? 4.5 : 3.0) + this.rand() * (ev.isHeavy ? 9.5 : 6.0)
          this.spawnSpark(
            ev.x,
            ev.y,
            0.35 + (this.rand() - 0.5) * 0.4,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed + 1.5,
            (this.rand() - 0.5) * 3.2,
            0.22 + this.rand() * 0.28,
            ev.isSuper ? 0.55 : ev.isHeavy ? 0.42 : 0.28,
            i % 3 === 0 ? this.sparkTexWhite : tex,
          )
        }
        this.spawnRing(ev.x, ev.y, ev.isSuper ? 0x00f0ff : ev.isHeavy ? 0xffd24a : 0xff7b42, ev.isSuper ? 5.2 : ev.isHeavy ? 3.2 : 2.1, ev.isSuper ? 0.48 : 0.28)
        this.impactLight.position.set(ev.x, ev.y, 1.4)
        this.impactLight.color.setHex(ev.isSuper ? 0x00f0ff : 0xffcb5c)
        this.lightIntensity = ev.isSuper ? 14 : ev.isHeavy ? 9 : 5
        shakeAmount = Math.max(shakeAmount, ev.isSuper ? 0.42 : ev.isHeavy ? 0.24 : 0.10)
      } else if (ev.type === 'block') {
        for (let i = 0; i < 12; i++) {
          const angle = (this.rand() - 0.5) * Math.PI * 1.4
          const speed = 2.5 + this.rand() * 4.5
          this.spawnSpark(ev.x, ev.y, 0.45, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.8, 0.22, 0.28, this.sparkTexCyan)
        }
        this.spawnRing(ev.x, ev.y, 0x62f0ff, 2.2, 0.24)
        this.impactLight.position.set(ev.x, ev.y, 1.4)
        this.impactLight.color.setHex(0x62f0ff)
        this.lightIntensity = 5.5
        shakeAmount = Math.max(shakeAmount, 0.08)
      } else if (ev.type === 'dash' || ev.type === 'jump') {
        const tex = ev.slot === 'p1' ? this.sparkTexCyan : this.sparkTexMagenta
        for (let i = 0; i < 9; i++) {
          this.spawnSpark(
            ev.x,
            ev.y,
            (this.rand() - 0.5) * 0.4,
            ev.type === 'dash' ? -ev.direction * (2.5 + this.rand() * 4.0) : (this.rand() - 0.5) * 2.8,
            ev.type === 'jump' ? -1.5 - this.rand() * 2.2 : (this.rand() - 0.5) * 1.5,
            (this.rand() - 0.5) * 1.2,
            0.24 + this.rand() * 0.16,
            0.34,
            tex,
          )
        }
      } else if (ev.type === 'super_activate') {
        const color = ev.slot === 'p1' ? 0x00e5ff : 0xff2e7e
        this.superPillar.position.set(ev.x, 5.8, 0)
        this.superPillarMat.color.setHex(color)
        this.superPillarMat.opacity = 0.72
        this.superPillar.visible = true
        this.superPillarLife = 0.55
        this.spawnRing(ev.x, ev.y, color, 6.4, 0.52)
        this.spawnRing(ev.x, ev.y, 0xffffff, 4.2, 0.36)
        this.impactLight.position.set(ev.x, ev.y, 1.8)
        this.impactLight.color.setHex(color)
        this.lightIntensity = 18
        shakeAmount = Math.max(shakeAmount, 0.35)
      } else if (ev.type === 'ko') {
        for (let i = 0; i < 44; i++) {
          const angle = this.rand() * Math.PI * 2
          const speed = 3.5 + this.rand() * 11
          this.spawnSpark(
            ev.x,
            ev.y,
            0.4,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed + 2.5,
            (this.rand() - 0.5) * 3.5,
            0.45 + this.rand() * 0.45,
            0.55,
            i % 2 === 0 ? this.sparkTexGold : this.sparkTexWhite,
          )
        }
        this.spawnRing(ev.x, ev.y, 0xffd24a, 6.8, 0.65)
        shakeAmount = Math.max(shakeAmount, 0.55)
      }
    }
    return { shakeAmount }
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
      s.vy -= 9.5 * dt
      const ratio = s.life / s.maxLife
      s.mesh.material.opacity = ratio
      s.mesh.scale.setScalar(s.size * (0.4 + ratio * 0.9))
    }

    for (const r of this.rings) {
      if (r.life <= 0) continue
      r.life -= dt
      if (r.life <= 0) {
        r.mesh.visible = false
        continue
      }
      const p = 1 - r.life / r.maxLife
      const scale = 0.4 + p * r.maxScale
      r.mesh.scale.setScalar(scale)
      r.mat.opacity = (1 - p) * 0.92
    }

    if (this.superPillarLife > 0) {
      this.superPillarLife -= dt
      if (this.superPillarLife <= 0) {
        this.superPillar.visible = false
      } else {
        const r = this.superPillarLife / 0.55
        this.superPillarMat.opacity = r * 0.72
        this.superPillar.scale.set(0.6 + (1 - r) * 1.4, 1, 0.6 + (1 - r) * 1.4)
      }
    }

    this.lightIntensity = Math.max(0, this.lightIntensity - dt * 28)
    this.impactLight.intensity = this.lightIntensity
  }
}

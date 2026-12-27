import * as THREE from 'three'
import type { ArenaConfig, MatchSnapshot } from '../sim/types.js'

export class CameraController {
  readonly camera: THREE.PerspectiveCamera
  private readonly cfg: ArenaConfig['camera']
  private currentX = 0
  private currentY: number
  private currentZ: number
  private currentFov: number
  private shake = 0
  private kickX = 0
  private kickY = 0
  private zoomPunch = 0
  private shakePhase = 0

  constructor(cfg: ArenaConfig['camera'], aspect: number) {
    this.cfg = cfg
    this.camera = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.2, 120)
    this.currentY = cfg.baseY
    this.currentZ = 9.0
    this.currentFov = cfg.fov
    this.camera.position.set(0, this.currentY, this.currentZ)
    this.camera.lookAt(0, cfg.lookY, 0)
  }

  addShake(amount: number, kickDir = 0): void {
    this.shake = Math.min(0.45, Math.max(this.shake, amount))
    if (kickDir !== 0) {
      this.kickX = Math.max(-0.42, Math.min(0.42, kickDir * amount * 1.15))
      this.kickY = Math.min(0.18, amount * 0.42)
    }
    if (amount >= 0.20) {
      this.zoomPunch = Math.min(2.6, amount * 6.5)
    }
  }

  update(snap: MatchSnapshot, dt: number): void {
    const midX = (snap.p1.x + snap.p2.x) * 0.5
    const sep = Math.abs(snap.p1.x - snap.p2.x)
    const maxY = Math.max(snap.p1.y, snap.p2.y)

    const targetX = Math.max(-this.cfg.xClamp, Math.min(this.cfg.xClamp, midX))
    let targetZ = Math.max(this.cfg.minDist, Math.min(this.cfg.maxDist, 6.2 + sep * 0.84))
    let targetY = this.cfg.baseY + maxY * 0.26

    if (snap.phase === 'menu') {
      targetZ = 8.4
      targetY = 2.15
    } else if (snap.superFlashFrames > 0) {
      targetZ = Math.max(6.8, targetZ - 1.15)
    }

    const alpha = Math.min(1, dt * 8.5)
    this.currentX += (targetX - this.currentX) * alpha
    this.currentY += (targetY - this.currentY) * alpha
    this.currentZ += (targetZ - this.currentZ) * alpha

    // Damped high-frequency micro-tremor + directional impulse recoil.
    this.shakePhase += dt * 78
    const sx = Math.sin(this.shakePhase * 1.17) * this.shake + this.kickX
    const sy = Math.cos(this.shakePhase * 1.63) * this.shake * 0.65 + this.kickY
    this.shake = Math.max(0, this.shake - dt * 2.8)
    this.kickX *= Math.pow(0.01, dt)
    this.kickY *= Math.pow(0.01, dt)
    this.zoomPunch = Math.max(0, this.zoomPunch - dt * 11)

    const nextFov = this.cfg.fov - this.zoomPunch
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov
      this.camera.fov = nextFov
      this.camera.updateProjectionMatrix()
    }

    this.camera.position.set(this.currentX + sx, this.currentY + sy, this.currentZ)
    this.camera.lookAt(this.currentX + this.kickX * 0.35, this.cfg.lookY + maxY * 0.22, 0)
  }

  diagnostics() {
    return Object.freeze({
      x: Number(this.camera.position.x.toFixed(3)),
      y: Number(this.camera.position.y.toFixed(3)),
      z: Number(this.camera.position.z.toFixed(3)),
      fov: Number(this.camera.fov.toFixed(2)),
    })
  }
}

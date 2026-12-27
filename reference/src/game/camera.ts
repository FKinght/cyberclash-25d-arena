import * as THREE from 'three'
import type { ArenaConfig, MatchSnapshot } from '../sim/types.js'

export class CameraController {
  readonly camera: THREE.PerspectiveCamera
  private readonly cfg: ArenaConfig['camera']
  private currentX = 0
  private currentY: number
  private currentZ: number
  private shake = 0
  private shakePhase = 0

  constructor(cfg: ArenaConfig['camera'], aspect: number) {
    this.cfg = cfg
    this.camera = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.2, 120)
    this.currentY = cfg.baseY
    this.currentZ = 9.2
    this.camera.position.set(0, this.currentY, this.currentZ)
    this.camera.lookAt(0, cfg.lookY, 0)
  }

  addShake(amount: number): void {
    this.shake = Math.min(0.65, Math.max(this.shake, amount))
  }

  update(snap: MatchSnapshot, dt: number): void {
    const midX = (snap.p1.x + snap.p2.x) * 0.5
    const sep = Math.abs(snap.p1.x - snap.p2.x)
    const maxY = Math.max(snap.p1.y, snap.p2.y)

    const targetX = Math.max(-this.cfg.xClamp, Math.min(this.cfg.xClamp, midX))
    let targetZ = Math.max(this.cfg.minDist, Math.min(this.cfg.maxDist, 6.2 + sep * 0.85))
    let targetY = this.cfg.baseY + maxY * 0.26

    if (snap.phase === 'menu') {
      targetZ = 8.4
      targetY = 2.18
    } else if (snap.superFlashFrames > 0) {
      targetZ = Math.max(6.8, targetZ - 1.3)
    }

    const alpha = Math.min(1, dt * 8.5)
    this.currentX += (targetX - this.currentX) * alpha
    this.currentY += (targetY - this.currentY) * alpha
    this.currentZ += (targetZ - this.currentZ) * alpha

    this.shakePhase += dt * 46
    const sx = Math.sin(this.shakePhase * 1.1) * this.shake
    const sy = Math.cos(this.shakePhase * 1.7) * this.shake * 0.72
    this.shake = Math.max(0, this.shake - dt * 2.1)

    this.camera.position.set(this.currentX + sx, this.currentY + sy, this.currentZ)
    this.camera.lookAt(this.currentX, this.cfg.lookY + maxY * 0.22, 0)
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

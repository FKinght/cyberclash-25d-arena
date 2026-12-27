import * as THREE from 'three'
import type { ArenaConfig, CombatEvent, FighterId, MatchSnapshot } from '../sim/types.js'
import { buildArena, type ArenaBuild } from './arena.js'
import { CameraController } from './camera.js'
import { EffectsManager } from './effects.js'
import { MechRig } from './mech.js'

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly arena: ArenaBuild
  readonly effects: EffectsManager
  readonly cameraCtrl: CameraController
  high = true
  hitboxesVisible = false
  frames = 0

  private p1Rig: MechRig
  private p2Rig: MechRig
  private elapsed = 0

  constructor(canvas: HTMLCanvasElement, config: ArenaConfig, initial: MatchSnapshot) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.18
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.scene = new THREE.Scene()
    this.arena = buildArena(this.scene, config)
    this.effects = new EffectsManager(this.scene, this.arena.impactLight)
    this.cameraCtrl = new CameraController(config.camera, window.innerWidth / Math.max(1, window.innerHeight))
    this.p1Rig = new MechRig(this.scene, 'p1', initial.p1.id)
    this.p2Rig = new MechRig(this.scene, 'p2', initial.p2.id)
    this.resize()
  }

  private syncMechModels(p1Id: FighterId, p2Id: FighterId): void {
    if (this.p1Rig.fighterId !== p1Id) {
      this.p1Rig.dispose(this.scene)
      this.p1Rig = new MechRig(this.scene, 'p1', p1Id)
    }
    if (this.p2Rig.fighterId !== p2Id) {
      this.p2Rig.dispose(this.scene)
      this.p2Rig = new MechRig(this.scene, 'p2', p2Id)
    }
  }

  resize(): void {
    const w = Math.max(320, window.innerWidth)
    const h = Math.max(240, window.innerHeight)
    const cap = this.high ? 2 : 1.25
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap))
    this.renderer.setSize(w, h, false)
    this.cameraCtrl.camera.aspect = w / h
    this.cameraCtrl.camera.updateProjectionMatrix()
  }

  handleEvents(events: CombatEvent[]): void {
    const { shakeAmount } = this.effects.handleEvents(events)
    if (shakeAmount > 0) this.cameraCtrl.addShake(shakeAmount)
  }

  render(snap: MatchSnapshot, dt: number): void {
    const stepDt = snap.paused ? 0 : dt
    this.elapsed += stepDt
    this.syncMechModels(snap.p1.id, snap.p2.id)

    const p1Jitter = snap.hitstopFrames > 0 && snap.p1.state === 'hitstun'
      ? Math.sin(this.elapsed * 120) * 0.08
      : 0
    const p2Jitter = snap.hitstopFrames > 0 && snap.p2.state === 'hitstun'
      ? Math.sin(this.elapsed * 120 + 1.1) * 0.08
      : 0

    this.p1Rig.update(snap.p1, this.elapsed, this.hitboxesVisible, p1Jitter)
    this.p2Rig.update(snap.p2, this.elapsed, this.hitboxesVisible, p2Jitter)
    this.arena.update(this.elapsed, snap.cornerWallHit, snap.superFlashFrames > 0)
    if (!snap.paused) {
      this.effects.update(stepDt)
      this.cameraCtrl.update(snap, stepDt)
    }

    this.renderer.render(this.scene, this.cameraCtrl.camera)
    this.frames += 1
  }

  diagnostics() {
    return Object.freeze({
      camera: this.cameraCtrl.diagnostics(),
      pixelRatio: Number(this.renderer.getPixelRatio().toFixed(2)),
      frames: this.frames,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      hitboxesVisible: this.hitboxesVisible,
      highQuality: this.high,
    })
  }
}

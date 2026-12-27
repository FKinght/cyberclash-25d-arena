import * as THREE from 'three'
import type { ArenaConfig, CombatEvent, FighterId, FrameDataSpec, MatchSnapshot } from '../sim/types.js'
import { buildArena, type ArenaBuild } from './arena.js'
import { CameraController } from './camera.js'
import { EffectsManager } from './effects.js'
import { MechRig } from './mech.js'

// Lightweight offline procedural neon studio environment map (zero external HDR downloads).
function buildProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x161436)
  const makePanel = (color: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    envScene.add(m)
  }
  makePanel(0xfff4dc, 0, 8, 2, 10, 4)    // Warm overhead studio softbox
  makePanel(0x00e5ff, -8, 2, 2, 6, 8)    // Cyan left neon strip
  makePanel(0xff2e7e, 8, 2, 2, 6, 8)     // Magenta right neon strip
  makePanel(0x9a82ff, 0, 2, -9, 14, 5)   // Violet rear fill
  makePanel(0x28365e, 0, -6, 0, 18, 18)  // Cool steel floor bounce

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const target = pmrem.fromScene(envScene, 0.04)
  pmrem.dispose()
  return target.texture
}

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly arena: ArenaBuild
  readonly effects: EffectsManager
  readonly cameraCtrl: CameraController
  private readonly frameData: FrameDataSpec
  high = true
  hitboxesVisible = false
  frames = 0

  private p1Rig: MechRig
  private p2Rig: MechRig
  private prevP1Y = 0
  private prevP2Y = 0
  private elapsed = 0

  constructor(canvas: HTMLCanvasElement, config: ArenaConfig, frameData: FrameDataSpec, initial: MatchSnapshot) {
    this.frameData = frameData
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.scene = new THREE.Scene()
    this.scene.environment = buildProceduralEnvMap(this.renderer)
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
    const { shakeAmount, kickDir } = this.effects.handleEvents(events)
    if (shakeAmount > 0) this.cameraCtrl.addShake(shakeAmount, kickDir)
  }

  detectLandings(snap: MatchSnapshot): Array<{ slot: 'p1' | 'p2'; x: number }> {
    const landed: Array<{ slot: 'p1' | 'p2'; x: number }> = []
    if (this.prevP1Y > 0.02 && snap.p1.y <= 0.001) {
      this.p1Rig.triggerLandingSquash()
      this.effects.spawnLandingDust(snap.p1.x, 'p1')
      landed.push({ slot: 'p1', x: snap.p1.x })
    }
    if (this.prevP2Y > 0.02 && snap.p2.y <= 0.001) {
      this.p2Rig.triggerLandingSquash()
      this.effects.spawnLandingDust(snap.p2.x, 'p2')
      landed.push({ slot: 'p2', x: snap.p2.x })
    }
    this.prevP1Y = snap.p1.y
    this.prevP2Y = snap.p2.y
    return landed
  }

  render(snap: MatchSnapshot, dt: number): void {
    const stepDt = snap.paused ? 0 : dt
    this.elapsed += stepDt
    this.syncMechModels(snap.p1.id, snap.p2.id)

    const p1Jitter = snap.hitstopFrames > 0 && snap.p1.state === 'hitstun'
      ? Math.sin(this.elapsed * 145) * 0.065
      : 0
    const p2Jitter = snap.hitstopFrames > 0 && snap.p2.state === 'hitstun'
      ? Math.sin(this.elapsed * 145 + 1.1) * 0.065
      : 0

    this.p1Rig.update(snap.p1, this.frameData.fighters[snap.p1.id], this.elapsed, this.hitboxesVisible, p1Jitter, stepDt)
    this.p2Rig.update(snap.p2, this.frameData.fighters[snap.p2.id], this.elapsed, this.hitboxesVisible, p2Jitter, stepDt)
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

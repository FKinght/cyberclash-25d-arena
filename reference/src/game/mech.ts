import * as THREE from 'three'
import type { AABB, FighterId, FighterSlot, FighterSnapshot } from '../sim/types.js'
import { createArmorTexture } from './paint.js'

function makeBoxOverlay(fillColor: number, borderColor: number, z: number): {
  group: THREE.Group
  sync(box: AABB | null, visible: boolean): void
} {
  const group = new THREE.Group()
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: fillColor,
      transparent: true,
      opacity: 0.34,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  fill.renderOrder = 30
  group.add(fill)

  // Thick 3D border frame bars so Hitbox/Hurtbox edges stay razor-sharp at any DPR.
  const barMat = new THREE.MeshBasicMaterial({
    color: borderColor,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  })
  const topBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), barMat)
  const botBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), barMat)
  const leftBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), barMat)
  const rightBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), barMat)
  for (const bar of [topBar, botBar, leftBar, rightBar]) {
    bar.renderOrder = 31
    group.add(bar)
  }

  group.position.z = z
  group.visible = false
  return {
    group,
    sync(box, visible) {
      if (!box || !visible) {
        group.visible = false
        return
      }
      const w = Math.max(0.08, box.maxX - box.minX)
      const h = Math.max(0.08, box.maxY - box.minY)
      const t = 0.045
      group.position.x = (box.minX + box.maxX) * 0.5
      group.position.y = (box.minY + box.maxY) * 0.5
      fill.scale.set(w, h, 1)
      topBar.position.set(0, h * 0.5 - t * 0.5, 0.01)
      topBar.scale.set(w, t, 1)
      botBar.position.set(0, -h * 0.5 + t * 0.5, 0.01)
      botBar.scale.set(w, t, 1)
      leftBar.position.set(-w * 0.5 + t * 0.5, 0, 0.01)
      leftBar.scale.set(t, h, 1)
      rightBar.position.set(w * 0.5 - t * 0.5, 0, 0.01)
      rightBar.scale.set(t, h, 1)
      group.visible = true
    },
  }
}

export class MechRig {
  readonly slot: FighterSlot
  readonly fighterId: FighterId
  readonly root = new THREE.Group()
  readonly bodyRoot = new THREE.Group()
  readonly debugRoot = new THREE.Group()
  readonly shadow: THREE.Mesh

  private readonly accentColor: number
  private readonly primaryMat: THREE.MeshStandardMaterial
  private readonly secondaryMat: THREE.MeshStandardMaterial
  private readonly accentMat: THREE.MeshBasicMaterial
  private readonly reactorMat: THREE.MeshBasicMaterial
  private readonly slashArcMat: THREE.MeshBasicMaterial
  private readonly slashArc: THREE.Mesh
  private readonly guardBubble: THREE.Mesh
  private readonly guardBubbleMat: THREE.MeshBasicMaterial

  private readonly pelvis = new THREE.Group()
  private readonly torso = new THREE.Group()
  private readonly head = new THREE.Group()
  private readonly leftArm = new THREE.Group()
  private readonly rightArm = new THREE.Group()
  private readonly leftLeg = new THREE.Group()
  private readonly rightLeg = new THREE.Group()
  private readonly wingLeft?: THREE.Mesh
  private readonly wingRight?: THREE.Mesh

  private readonly hurtOverlay: ReturnType<typeof makeBoxOverlay>
  private readonly hitOverlay: ReturnType<typeof makeBoxOverlay>
  private readonly baseEmissive = new THREE.Color(0x000000)
  private readonly flashEmissive = new THREE.Color(0xffffff)

  constructor(scene: THREE.Scene, slot: FighterSlot, fighterId: FighterId) {
    this.slot = slot
    this.fighterId = fighterId

    // Distinct team neon accent so P1/P2 are immediately readable even in mirror matches.
    const isP1 = slot === 'p1'
    this.accentColor = isP1 ? 0x00e5ff : 0xff2e7e
    const accentHex = isP1 ? '#00e5ff' : '#ff2e7e'
    const primaryHex = fighterId === 'vanguard'
      ? (isP1 ? '#b8d0ed' : '#e2b1cb')
      : (isP1 ? '#70a4dc' : '#b28cd2')
    const darkHex = '#232a46'

    const armorTex = createArmorTexture(primaryHex, accentHex, darkHex, fighterId === 'vanguard' ? 11 : 73)
    this.primaryMat = new THREE.MeshStandardMaterial({
      map: armorTex,
      roughness: fighterId === 'vanguard' ? 0.32 : 0.24,
      metalness: 0.62,
    })
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: fighterId === 'vanguard' ? 0x3b4d74 : 0x453b6e,
      roughness: 0.38,
      metalness: 0.68,
    })
    this.accentMat = new THREE.MeshBasicMaterial({ color: this.accentColor })
    this.reactorMat = new THREE.MeshBasicMaterial({ color: isP1 ? 0x7ef8ff : 0xff82b8 })

    this.root.add(this.bodyRoot)
    this.bodyRoot.add(this.pelvis)
    this.pelvis.position.set(0, 1.02, 0)
    this.pelvis.add(this.torso, this.leftLeg, this.rightLeg)

    if (fighterId === 'vanguard') {
      // ===== VANGUARD (重甲壁垒) =====
      // Heavy waist & armor skirt.
      const waist = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.50), this.secondaryMat)
      this.pelvis.add(waist)
      const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.56), this.primaryMat)
      skirtL.position.set(-0.24, -0.10, 0)
      skirtL.rotation.z = 0.14
      const skirtR = skirtL.clone()
      skirtR.position.x = 0.24
      skirtR.rotation.z = -0.14
      this.pelvis.add(skirtL, skirtR)

      // Broad hexagonal torso + glowing arc reactor core.
      this.torso.position.set(0, 0.18, 0)
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.64), this.primaryMat)
      chest.position.y = 0.34
      this.torso.add(chest)
      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.20), this.primaryMat)
      chestPlate.position.set(0.06, 0.38, 0.28)
      this.torso.add(chestPlate)
      const coreFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 6), this.secondaryMat)
      coreFrame.rotation.x = Math.PI * 0.5
      coreFrame.position.set(0.10, 0.38, 0.39)
      const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.12, 6), this.reactorMat)
      coreGlow.rotation.x = Math.PI * 0.5
      coreGlow.position.set(0.10, 0.38, 0.40)
      this.torso.add(coreFrame, coreGlow)

      // Twin dorsal thruster stacks.
      for (const sz of [-0.18, 0.18]) {
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.22), this.secondaryMat)
        pack.position.set(-0.34, 0.42, sz)
        pack.rotation.z = 0.12
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 8), this.accentMat)
        nozzle.position.set(-0.42, 0.08, sz)
        this.torso.add(pack, nozzle)
      }

      // Armored visor-crest helmet.
      this.head.position.set(0.04, 0.72, 0)
      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.38), this.primaryMat)
      helm.position.y = 0.16
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.32), this.accentMat)
      visor.position.set(0.18, 0.18, 0)
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.07), this.accentMat)
      crest.position.set(0.06, 0.36, 0)
      crest.rotation.z = -0.2
      this.head.add(helm, visor, crest)
      this.torso.add(this.head)

      // Right arm: oversized pauldron + Hydraulic Pilebunker Gauntlet.
      this.rightArm.position.set(0.06, 0.56, 0.48)
      const rPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.40, 0.44), this.primaryMat)
      rPauldron.position.set(0, 0.10, 0.06)
      const rPauldronGlow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.10), this.accentMat)
      rPauldronGlow.position.set(0, 0.28, 0.14)
      const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.24), this.secondaryMat)
      rUpper.position.set(0.05, -0.22, 0.06)
      const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.30, 0.32), this.primaryMat)
      gauntlet.position.set(0.38, -0.44, 0.06)
      const bunkerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.58, 6), this.accentMat)
      bunkerSpike.rotation.z = -Math.PI * 0.5
      bunkerSpike.position.set(0.95, -0.44, 0.06)
      this.rightArm.add(rPauldron, rPauldronGlow, rUpper, gauntlet, bunkerSpike)
      this.torso.add(this.rightArm)

      // Left arm: Aegis energy buckler shield.
      this.leftArm.position.set(0.02, 0.56, -0.48)
      const lPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.40), this.primaryMat)
      lPauldron.position.set(0, 0.10, -0.04)
      const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.22), this.secondaryMat)
      lUpper.position.set(0.04, -0.22, -0.06)
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.56), this.primaryMat)
      shield.position.set(0.32, -0.34, -0.14)
      const shieldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.64, 0.12), this.accentMat)
      shieldTrim.position.set(0.33, -0.34, -0.14)
      this.leftArm.add(lPauldron, lUpper, shield, shieldTrim)
      this.torso.add(this.leftArm)

      // Heavy armored greaves & broad thruster boots.
      const buildVanguardLeg = (z: number) => {
        const leg = new THREE.Group()
        leg.position.set(0, -0.04, z)
        const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.30), this.secondaryMat)
        thigh.position.set(0, -0.22, 0)
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.34), this.accentMat)
        knee.position.set(0.10, -0.46, 0)
        const shin = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.50, 0.34), this.primaryMat)
        shin.position.set(-0.02, -0.68, 0)
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.38), this.primaryMat)
        foot.position.set(0.12, -0.92, 0)
        leg.add(thigh, knee, shin, foot)
        return leg
      }
      this.leftLeg = buildVanguardLeg(-0.22)
      this.rightLeg = buildVanguardLeg(0.22)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    } else {
      // ===== STRIKER (疾风刃影) =====
      // Tapered agile pelvis.
      const waist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.38), this.secondaryMat)
      this.pelvis.add(waist)

      // Sleek forward-swept torso.
      this.torso.position.set(0, 0.16, 0)
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.50), this.primaryMat)
      chest.position.y = 0.34
      chest.rotation.z = -0.10
      this.torso.add(chest)
      const vCore = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.36), this.reactorMat)
      vCore.position.set(0.32, 0.38, 0)
      vCore.rotation.z = -0.18
      this.torso.add(vCore)

      // Iconic swept neon wing-thruster backpack.
      const wingGeo = new THREE.BoxGeometry(0.95, 0.16, 0.06)
      const wingMat = new THREE.MeshBasicMaterial({ color: this.accentColor, transparent: true, opacity: 0.9 })
      this.wingLeft = new THREE.Mesh(wingGeo, wingMat)
      this.wingLeft.position.set(-0.56, 0.68, -0.34)
      this.wingLeft.rotation.set(0.25, 0.38, 0.58)
      this.wingRight = new THREE.Mesh(wingGeo, wingMat)
      this.wingRight.position.set(-0.56, 0.68, 0.34)
      this.wingRight.rotation.set(-0.25, -0.38, 0.58)
      const wingFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.08), this.secondaryMat)
      wingFrameL.position.set(-0.46, 0.54, -0.26)
      wingFrameL.rotation.z = 0.45
      const wingFrameR = wingFrameL.clone()
      wingFrameR.position.z = 0.26
      this.torso.add(this.wingLeft, this.wingRight, wingFrameL, wingFrameR)

      // Sleek V-visor hunter helmet with twin antennae.
      this.head.position.set(0.06, 0.68, 0)
      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.32), this.primaryMat)
      helm.position.y = 0.14
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.28), this.accentMat)
      visor.position.set(0.15, 0.16, 0)
      const antGeo = new THREE.BoxGeometry(0.05, 0.34, 0.05)
      const antL = new THREE.Mesh(antGeo, this.accentMat)
      antL.position.set(-0.08, 0.34, -0.14)
      antL.rotation.z = 0.52
      const antR = antL.clone()
      antR.position.z = 0.14
      this.head.add(helm, visor, antL, antR)
      this.torso.add(this.head)

      // Twin glowing forearm Plasma Blade arms.
      const buildStrikerArm = (z: number) => {
        const arm = new THREE.Group()
        arm.position.set(0.04, 0.52, z)
        const sh = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 5), this.primaryMat)
        sh.rotation.z = 0.35
        sh.position.set(-0.04, 0.08, Math.sign(z) * 0.05)
        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.40, 0.18), this.secondaryMat)
        upper.position.set(0.06, -0.20, 0)
        const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.20), this.primaryMat)
        forearm.position.set(0.26, -0.40, 0)
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.07, 0.06), this.accentMat)
        blade.position.set(0.84, -0.40, 0)
        const bladeCore = new THREE.Mesh(
          new THREE.BoxGeometry(0.96, 0.03, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        )
        bladeCore.position.set(0.82, -0.40, 0)
        arm.add(sh, upper, forearm, blade, bladeCore)
        return arm
      }
      this.leftArm = buildStrikerArm(-0.36)
      this.rightArm = buildStrikerArm(0.36)
      this.torso.add(this.leftArm, this.rightArm)

      // Agile sleek blade-runner legs.
      const buildStrikerLeg = (z: number) => {
        const leg = new THREE.Group()
        leg.position.set(0, -0.02, z)
        const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.22), this.secondaryMat)
        thigh.position.set(0.02, -0.22, 0)
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), this.accentMat)
        knee.position.set(0.10, -0.48, 0)
        const shin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.22), this.primaryMat)
        shin.position.set(-0.04, -0.70, 0)
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.26), this.primaryMat)
        foot.position.set(0.10, -0.94, 0)
        leg.add(thigh, knee, shin, foot)
        return leg
      }
      this.leftLeg = buildStrikerLeg(-0.18)
      this.rightLeg = buildStrikerLeg(0.18)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    }

    // Weapon slash arc effect during active attack frames.
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: this.accentColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.slashArc = new THREE.Mesh(new THREE.RingGeometry(0.56, 1.16, 18, 1, -0.85, 1.7), this.slashArcMat)
    this.slashArc.position.set(0.45, 1.30, 0.45)
    this.slashArc.visible = false
    this.bodyRoot.add(this.slashArc)

    // Translucent hexagonal guard energy shield dome shown when blocking.
    this.guardBubbleMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0,
      wireframe: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.guardBubble = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 1.65, 8, 4, true, -Math.PI * 0.36, Math.PI * 0.72),
      this.guardBubbleMat,
    )
    this.guardBubble.rotation.y = Math.PI * 0.5
    this.guardBubble.position.set(0.55, 1.05, 0)
    this.guardBubble.visible = false
    this.bodyRoot.add(this.guardBubble)

    // Soft ground contact shadow disc.
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(fighterId === 'vanguard' ? 0.92 : 0.78, 24),
      new THREE.MeshBasicMaterial({ color: 0x050814, transparent: true, opacity: 0.62, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI * 0.5
    this.shadow.position.y = 0.02

    // 3D AABB Hurtbox / Hitbox debug overlays placed cleanly in front of mech silhouettes.
    this.hurtOverlay = makeBoxOverlay(0x00ff77, 0x55ffaa, 0.82)
    this.hitOverlay = makeBoxOverlay(0xff2950, 0xff758f, 0.92)
    this.debugRoot.add(this.hurtOverlay.group, this.hitOverlay.group)

    scene.add(this.root, this.shadow, this.debugRoot)
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root, this.shadow, this.debugRoot)
  }

  update(snap: FighterSnapshot, time: number, hitboxesVisible: boolean, jitterX = 0): void {
    this.root.position.set(snap.x + jitterX, snap.y, 0)
    // Facing +1 => angle 0 (faces +X); Facing -1 => angle PI (faces -X).
    this.bodyRoot.rotation.y = snap.facing === 1 ? 0 : Math.PI

    // Shadow shrinks cleanly as mech leaps upward.
    const heightScale = Math.max(0.35, 1 - snap.y * 0.2)
    this.shadow.position.set(snap.x, 0.025, 0)
    this.shadow.scale.setScalar(heightScale)
    ;(this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.62 * heightScale

    // Reset default neutral pose before applying state kinematics.
    this.pelvis.position.set(0, 1.02, 0)
    this.pelvis.rotation.set(0, 0, 0)
    this.torso.rotation.set(0, 0, 0)
    this.head.rotation.set(0, 0, 0)
    this.leftArm.rotation.set(0, 0, 0.16)
    this.rightArm.rotation.set(0, 0, 0.24)
    this.leftLeg.rotation.set(0, 0, 0.08)
    this.rightLeg.rotation.set(0, 0, -0.08)
    this.slashArc.visible = false
    this.guardBubble.visible = false

    const t = time
    if (this.wingLeft && this.wingRight) {
      const flap = Math.sin(t * 4.5) * 0.06
      this.wingLeft.rotation.z = 0.58 + flap
      this.wingRight.rotation.z = 0.58 + flap
    }

    switch (snap.state) {
      case 'idle': {
        const breath = Math.sin(t * 4.2 + (this.slot === 'p1' ? 0 : 1.7))
        this.pelvis.position.y = 1.02 + breath * 0.045
        this.torso.rotation.z = -0.06 + breath * 0.025
        this.rightArm.rotation.z = 0.22 + breath * 0.08
        this.leftArm.rotation.z = 0.34 - breath * 0.06
        break
      }
      case 'walk_f':
      case 'walk_b': {
        const dir = snap.state === 'walk_f' ? 1 : -1
        const g = Math.sin(t * 11.0 * dir)
        this.pelvis.position.y = 1.00 + Math.abs(g) * 0.06
        this.torso.rotation.z = -0.14 * dir
        this.leftLeg.rotation.z = g * 0.42
        this.rightLeg.rotation.z = -g * 0.42
        this.leftArm.rotation.z = -g * 0.25 + 0.3
        this.rightArm.rotation.z = g * 0.25 + 0.2
        break
      }
      case 'crouch': {
        this.pelvis.position.y = 0.64
        this.torso.rotation.z = -0.24
        this.leftLeg.rotation.z = 0.72
        this.rightLeg.rotation.z = -0.62
        this.leftArm.rotation.z = 0.68
        this.rightArm.rotation.z = 0.55
        break
      }
      case 'jump': {
        const rising = snap.vy > 0
        this.torso.rotation.z = rising ? -0.18 : 0.14
        this.leftLeg.rotation.z = rising ? 0.55 : -0.28
        this.rightLeg.rotation.z = rising ? -0.35 : 0.42
        this.rightArm.rotation.z = 0.58
        this.leftArm.rotation.z = -0.22
        break
      }
      case 'dash_f': {
        this.pelvis.position.y = 0.90
        this.torso.rotation.z = -0.44
        this.leftLeg.rotation.z = -0.68
        this.rightLeg.rotation.z = 0.46
        this.leftArm.rotation.z = -0.58
        this.rightArm.rotation.z = -0.45
        break
      }
      case 'dash_b': {
        this.pelvis.position.y = 0.94
        this.torso.rotation.z = 0.32
        this.leftLeg.rotation.z = 0.52
        this.rightLeg.rotation.z = -0.42
        this.rightArm.rotation.z = 0.66
        break
      }
      case 'hitstun': {
        this.torso.rotation.z = 0.42
        this.head.rotation.z = 0.32
        this.rightArm.rotation.z = -0.55
        this.leftArm.rotation.z = 0.62
        this.pelvis.position.y = 0.96
        break
      }
      case 'blockstun': {
        this.pelvis.position.y = snap.guardKind === 'crouch' ? 0.66 : 0.95
        this.torso.rotation.z = 0.14
        this.leftArm.rotation.z = 1.08
        this.rightArm.rotation.z = 0.85
        this.guardBubble.visible = true
        this.guardBubble.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.08
        this.guardBubbleMat.opacity = 0.45 + Math.sin(t * 28) * 0.12
        break
      }
      case 'ko': {
        this.pelvis.position.y = 0.36
        this.pelvis.rotation.z = 1.38
        this.torso.rotation.z = 0.25
        this.leftArm.rotation.z = -0.65
        this.rightArm.rotation.z = 0.85
        break
      }
      case 'victory': {
        const bounce = Math.sin(t * 5.0) * 0.04
        this.pelvis.position.y = 1.08 + bounce
        this.torso.rotation.z = 0.08
        this.rightArm.rotation.z = 2.35
        this.leftArm.rotation.z = -0.25
        break
      }
      case 'attack': {
        this.applyAttackPose(snap)
        break
      }
    }

    // Also render subtle cyan guard stance shimmer when actively holding Back guard.
    if (snap.guardKind !== 'none' && snap.state !== 'blockstun') {
      this.guardBubble.visible = true
      this.guardBubble.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.06
      this.guardBubbleMat.opacity = 0.14
    }

    // Emissive white-hot hit flash on damage frames.
    const flashing = snap.hitFlashFrames > 0
    this.primaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.primaryMat.emissiveIntensity = flashing ? 0.82 : 0.0
    this.secondaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.secondaryMat.emissiveIntensity = flashing ? 0.65 : 0.0

    // Sync exact AABB Hurtbox/Hitbox overlays.
    this.hurtOverlay.sync(snap.hurtbox, hitboxesVisible)
    this.hitOverlay.sync(snap.hitbox, hitboxesVisible)
  }

  private applyAttackPose(snap: FighterSnapshot): void {
    const p = snap.movePhase
    const move = snap.moveId
    if (move === 'light') {
      if (p === 'startup') {
        this.torso.rotation.z = 0.16
        this.rightArm.rotation.z = -0.25
      } else if (p === 'active') {
        this.torso.rotation.z = -0.28
        this.rightArm.rotation.z = 1.48
        this.showSlash(0.85, 1.38, 0.72, 0.1, this.accentColor, 0.85)
      } else {
        this.torso.rotation.z = -0.10
        this.rightArm.rotation.z = 0.72
      }
    } else if (move === 'heavy') {
      if (p === 'startup') {
        this.torso.rotation.z = 0.36
        this.rightArm.rotation.z = -0.95
        this.leftArm.rotation.z = -0.45
      } else if (p === 'active') {
        this.torso.rotation.z = -0.44
        this.rightArm.rotation.z = 1.62
        this.leftArm.rotation.z = 1.22
        this.showSlash(1.02, 1.32, 1.15, -0.15, 0xffd24a, 0.95)
      } else {
        this.torso.rotation.z = -0.18
        this.rightArm.rotation.z = 0.65
      }
    } else if (move === 'low') {
      this.pelvis.position.y = 0.56
      if (p === 'startup') {
        this.torso.rotation.z = 0.18
        this.rightLeg.rotation.z = -0.55
      } else if (p === 'active') {
        this.torso.rotation.z = -0.32
        this.rightLeg.rotation.z = 1.28
        this.leftLeg.rotation.z = -0.78
        this.showSlash(0.95, 0.52, 0.98, -0.55, 0xff8a2b, 0.90)
      } else {
        this.torso.rotation.z = -0.12
        this.rightLeg.rotation.z = 0.45
      }
    } else if (move === 'overhead') {
      if (p === 'startup') {
        this.rightArm.rotation.z = 2.45
        this.torso.rotation.z = 0.25
      } else if (p === 'active') {
        this.rightArm.rotation.z = 0.92
        this.torso.rotation.z = -0.42
        this.showSlash(0.75, 0.85, 1.05, -0.85, 0xff62a8, 0.92)
      } else {
        this.rightArm.rotation.z = 0.45
      }
    } else if (move === 'special') {
      if (p === 'startup') {
        this.pelvis.position.y = 0.86
        this.torso.rotation.z = 0.38
        this.rightArm.rotation.z = -1.18
        this.leftArm.rotation.z = -0.95
        this.showSlash(0.35, 1.24, 1.35, 0.0, this.accentColor, 0.55)
      } else if (p === 'active') {
        this.pelvis.position.y = 0.98
        this.torso.rotation.z = -0.48
        this.rightArm.rotation.z = 1.65
        this.leftArm.rotation.z = 1.55
        this.showSlash(1.22, 1.24, 1.85, 0.0, 0xffffff, 0.98)
      } else {
        this.torso.rotation.z = -0.16
        this.rightArm.rotation.z = 0.55
      }
    }
  }

  private showSlash(x: number, y: number, scale: number, rotZ: number, color: number, opacity: number): void {
    this.slashArc.visible = true
    this.slashArc.position.set(x, y, 0.42)
    this.slashArc.scale.setScalar(scale)
    this.slashArc.rotation.z = rotZ
    this.slashArcMat.color.setHex(color)
    this.slashArcMat.opacity = opacity
  }
}

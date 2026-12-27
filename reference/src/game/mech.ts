import * as THREE from 'three'
import type { AABB, FighterId, FighterSlot, FighterSpec, FighterSnapshot } from '../sim/types.js'
import { createArmorTexture, createShadowTexture } from './paint.js'

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// Chamfered beveled armor plate so mechs have crisp sculpted metallic highlights.
function beveledPlate(w: number, h: number, depth: number, bevel = 0.035): THREE.ExtrudeGeometry {
  const hw = w * 0.5 - bevel
  const hh = h * 0.5 - bevel
  const s = new THREE.Shape()
  s.moveTo(-hw, -hh)
  s.lineTo(hw, -hh)
  s.lineTo(hw, hh)
  s.lineTo(-hw, hh)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  })
  geo.center()
  return geo
}

// Tapered diamond plasma blade geometry.
function diamondBlade(length: number, width: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, -width * 0.5)
  s.lineTo(length * 0.72, -width * 0.34)
  s.lineTo(length, 0)
  s.lineTo(length * 0.72, width * 0.34)
  s.lineTo(0, width * 0.5)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: width * 0.12,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -depth * 0.5)
  return geo
}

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
      opacity: 0.22,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  fill.renderOrder = 30
  group.add(fill)

  const barMat = new THREE.MeshBasicMaterial({
    color: borderColor,
    transparent: true,
    opacity: 0.94,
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
      const t = 0.038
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
  readonly groundGlow: THREE.Mesh

  private readonly accentColor: number
  private readonly primaryMat: THREE.MeshStandardMaterial
  private readonly secondaryMat: THREE.MeshStandardMaterial
  private readonly accentMat: THREE.MeshBasicMaterial
  private readonly reactorMat: THREE.MeshBasicMaterial
  private readonly slashArcMat: THREE.MeshBasicMaterial
  private readonly slashArc: THREE.Mesh
  private readonly guardBubble: THREE.Mesh
  private readonly guardBubbleMat: THREE.MeshBasicMaterial

  // 2-stage articulated skeleton.
  private readonly pelvis = new THREE.Group()
  private readonly torso = new THREE.Group()
  private readonly head = new THREE.Group()
  private readonly leftArm = new THREE.Group()
  private readonly leftForearm = new THREE.Group()
  private readonly rightArm = new THREE.Group()
  private readonly rightForearm = new THREE.Group()
  private readonly leftLeg = new THREE.Group()
  private readonly leftShin = new THREE.Group()
  private readonly rightLeg = new THREE.Group()
  private readonly rightShin = new THREE.Group()
  private readonly pileSpike?: THREE.Mesh
  private readonly wingLeft?: THREE.Group
  private readonly wingRight?: THREE.Group

  private readonly hurtOverlay: ReturnType<typeof makeBoxOverlay>
  private readonly hitOverlay: ReturnType<typeof makeBoxOverlay>
  private readonly baseEmissive = new THREE.Color(0x000000)
  private readonly flashEmissive = new THREE.Color(0xff9c4a)
  private landSquash = 0

  constructor(scene: THREE.Scene, slot: FighterSlot, fighterId: FighterId) {
    this.slot = slot
    this.fighterId = fighterId

    const isP1 = slot === 'p1'
    this.accentColor = isP1 ? 0x00e5ff : 0xff2e7e
    const accentHex = isP1 ? '#00e5ff' : '#ff2e7e'
    const primaryHex = fighterId === 'vanguard'
      ? (isP1 ? '#b9cee6' : '#dbb0c8')
      : (isP1 ? '#6fa0d6' : '#a984cc')
    const darkHex = '#1e253d'

    const armorTex = createArmorTexture(primaryHex, accentHex, darkHex, fighterId === 'vanguard' ? 11 : 73)
    this.primaryMat = new THREE.MeshStandardMaterial({
      map: armorTex,
      roughness: fighterId === 'vanguard' ? 0.28 : 0.22,
      metalness: 0.78,
      envMapIntensity: 1.25,
    })
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: fighterId === 'vanguard' ? 0x2c3c60 : 0x382e5c,
      roughness: 0.34,
      metalness: 0.84,
      envMapIntensity: 1.15,
    })
    this.accentMat = new THREE.MeshBasicMaterial({ color: this.accentColor })
    this.reactorMat = new THREE.MeshBasicMaterial({ color: isP1 ? 0x8efaff : 0xff8ec2 })

    this.root.add(this.bodyRoot)
    this.bodyRoot.add(this.pelvis)
    this.pelvis.position.set(0, 1.04, 0)
    this.pelvis.add(this.torso)

    if (fighterId === 'vanguard') {
      // ===== VANGUARD (VG-01 重甲壁垒) — Sculpted Beveled Heavy Mecha =====
      const waist = new THREE.Mesh(beveledPlate(0.64, 0.26, 0.48, 0.03), this.secondaryMat)
      this.pelvis.add(waist)
      const skirtL = new THREE.Mesh(beveledPlate(0.28, 0.36, 0.56, 0.03), this.primaryMat)
      skirtL.position.set(-0.26, -0.09, 0)
      skirtL.rotation.z = 0.16
      const skirtR = skirtL.clone()
      skirtR.position.x = 0.26
      skirtR.rotation.z = -0.16
      this.pelvis.add(skirtL, skirtR)

      // Broad chamfered armored torso + turbine arc reactor core.
      this.torso.position.set(0, 0.16, 0)
      const chest = new THREE.Mesh(beveledPlate(0.94, 0.68, 0.66, 0.055), this.primaryMat)
      chest.position.y = 0.34
      const collar = new THREE.Mesh(beveledPlate(0.66, 0.18, 0.54, 0.03), this.secondaryMat)
      collar.position.set(0, 0.66, 0)
      const chestFront = new THREE.Mesh(beveledPlate(0.70, 0.42, 0.22, 0.04), this.primaryMat)
      chestFront.position.set(0.10, 0.38, 0.28)
      chestFront.rotation.z = -0.06
      const coreFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 8), this.secondaryMat)
      coreFrame.rotation.z = Math.PI * 0.5
      coreFrame.position.set(0.49, 0.38, 0)
      const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8), this.reactorMat)
      coreGlow.rotation.z = Math.PI * 0.5
      coreGlow.position.set(0.50, 0.38, 0)
      this.torso.add(chest, collar, chestFront, coreFrame, coreGlow)

      // Twin dorsal thruster pods.
      for (const sz of [-0.19, 0.19]) {
        const pack = new THREE.Mesh(beveledPlate(0.30, 0.64, 0.22, 0.03), this.secondaryMat)
        pack.position.set(-0.42, 0.42, sz)
        pack.rotation.z = 0.14
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.16, 10), this.accentMat)
        nozzle.position.set(-0.48, 0.08, sz)
        this.torso.add(pack, nozzle)
      }

      // Recessed glowing visor-crest helmet.
      this.head.position.set(0.05, 0.72, 0)
      const helm = new THREE.Mesh(beveledPlate(0.44, 0.34, 0.38, 0.045), this.primaryMat)
      helm.position.y = 0.17
      const visorSlot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.30), this.secondaryMat)
      visorSlot.position.set(0.18, 0.18, 0)
      const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.065, 0.24), this.accentMat)
      visorGlow.position.set(0.20, 0.18, 0)
      const crest = new THREE.Mesh(beveledPlate(0.34, 0.14, 0.07, 0.018), this.accentMat)
      crest.position.set(0.05, 0.36, 0)
      crest.rotation.z = -0.22
      this.head.add(helm, visorSlot, visorGlow, crest)
      this.torso.add(this.head)

      // Right Arm (2-stage): Pauldron + Upper + Elbow + Hydraulic Pilebunker Forearm.
      this.rightArm.position.set(0.06, 0.56, 0.48)
      const rPauldron = new THREE.Mesh(beveledPlate(0.48, 0.36, 0.44, 0.045), this.primaryMat)
      rPauldron.position.set(0, 0.10, 0.06)
      rPauldron.rotation.x = 0.14
      const rTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.08), this.accentMat)
      rTrim.position.set(0, 0.25, 0.22)
      const rUpper = new THREE.Mesh(beveledPlate(0.24, 0.40, 0.24, 0.025), this.secondaryMat)
      rUpper.position.set(0.04, -0.18, 0.05)
      this.rightArm.add(rPauldron, rTrim, rUpper, this.rightForearm)

      this.rightForearm.position.set(0.04, -0.36, 0.05)
      const rElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), this.secondaryMat)
      rElbow.rotation.x = Math.PI * 0.5
      const gauntlet = new THREE.Mesh(beveledPlate(0.68, 0.30, 0.32, 0.04), this.primaryMat)
      gauntlet.position.set(0.28, -0.02, 0)
      const bunkerFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), this.secondaryMat)
      bunkerFrame.rotation.z = -Math.PI * 0.5
      bunkerFrame.position.set(0.66, -0.02, 0)
      this.pileSpike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.56, 8), this.accentMat)
      this.pileSpike.rotation.z = -Math.PI * 0.5
      this.pileSpike.position.set(0.88, -0.02, 0)
      this.rightForearm.add(rElbow, gauntlet, bunkerFrame, this.pileSpike)
      this.torso.add(this.rightArm)

      // Left Arm (2-stage): Pauldron + Upper + Elbow + Angled Aegis Energy Shield.
      this.leftArm.position.set(0.02, 0.56, -0.48)
      const lPauldron = new THREE.Mesh(beveledPlate(0.46, 0.34, 0.40, 0.045), this.primaryMat)
      lPauldron.position.set(0, 0.10, -0.04)
      lPauldron.rotation.x = -0.14
      const lUpper = new THREE.Mesh(beveledPlate(0.24, 0.38, 0.22, 0.025), this.secondaryMat)
      lUpper.position.set(0.04, -0.18, -0.05)
      this.leftArm.add(lPauldron, lUpper, this.leftForearm)

      this.leftForearm.position.set(0.04, -0.35, -0.05)
      const lElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 8), this.secondaryMat)
      lElbow.rotation.x = Math.PI * 0.5
      const shield = new THREE.Mesh(beveledPlate(0.20, 0.90, 0.58, 0.035), this.primaryMat)
      shield.position.set(0.28, 0.04, -0.14)
      const shieldGlow = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.68, 0.12), this.accentMat)
      shieldGlow.position.set(0.29, 0.04, -0.14)
      this.leftForearm.add(lElbow, shield, shieldGlow)
      this.torso.add(this.leftArm)

      // 2-stage Hydraulic Legs.
      const buildVanguardLeg = (z: number, shinGroup: THREE.Group) => {
        const hip = new THREE.Group()
        hip.position.set(0, -0.06, z)
        const thigh = new THREE.Mesh(beveledPlate(0.32, 0.46, 0.28, 0.035), this.secondaryMat)
        thigh.position.set(0, -0.22, 0)
        shinGroup.position.set(0.02, -0.46, 0)
        const knee = new THREE.Mesh(beveledPlate(0.28, 0.18, 0.34, 0.025), this.accentMat)
        knee.position.set(0.08, 0.0, 0)
        const shin = new THREE.Mesh(beveledPlate(0.38, 0.48, 0.34, 0.04), this.primaryMat)
        shin.position.set(-0.02, -0.24, 0)
        const foot = new THREE.Mesh(beveledPlate(0.58, 0.18, 0.38, 0.03), this.primaryMat)
        foot.position.set(0.12, -0.46, 0)
        shinGroup.add(knee, shin, foot)
        hip.add(thigh, shinGroup)
        return hip
      }
      this.leftLeg = buildVanguardLeg(-0.22, this.leftShin)
      this.rightLeg = buildVanguardLeg(0.22, this.rightShin)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    } else {
      // ===== STRIKER (ST-02 疾风刃影) — Sleek Tapered Winged Assassin Mecha =====
      const waist = new THREE.Mesh(beveledPlate(0.44, 0.22, 0.36, 0.025), this.secondaryMat)
      this.pelvis.add(waist)

      this.torso.position.set(0, 0.15, 0)
      const chest = new THREE.Mesh(beveledPlate(0.68, 0.60, 0.50, 0.045), this.primaryMat)
      chest.position.y = 0.34
      chest.rotation.z = -0.14
      const vCore = new THREE.Mesh(beveledPlate(0.18, 0.30, 0.36, 0.02), this.reactorMat)
      vCore.position.set(0.32, 0.38, 0)
      vCore.rotation.z = -0.22
      this.torso.add(chest, vCore)

      // Multi-tier flared energy wing-thruster backpack.
      const buildWing = (signZ: number) => {
        const wg = new THREE.Group()
        wg.position.set(-0.34, 0.56, signZ * 0.22)
        const strut = new THREE.Mesh(beveledPlate(0.46, 0.10, 0.08, 0.015), this.secondaryMat)
        strut.position.set(-0.22, 0.16, signZ * 0.08)
        strut.rotation.z = 0.62
        const f1 = new THREE.Mesh(diamondBlade(1.08, 0.16, 0.03), this.accentMat)
        f1.position.set(-0.18, 0.22, signZ * 0.12)
        f1.rotation.set(signZ * 0.22, signZ * 0.35, 2.52)
        const f2 = new THREE.Mesh(diamondBlade(0.84, 0.13, 0.025), new THREE.MeshBasicMaterial({ color: 0xffffff }))
        f2.position.set(-0.14, 0.10, signZ * 0.16)
        f2.rotation.set(signZ * 0.16, signZ * 0.42, 2.78)
        wg.add(strut, f1, f2)
        return wg
      }
      this.wingLeft = buildWing(-1)
      this.wingRight = buildWing(1)
      this.torso.add(this.wingLeft, this.wingRight)

      // Sharp V-visor hunter helmet with swept antennae.
      this.head.position.set(0.08, 0.68, 0)
      const helm = new THREE.Mesh(beveledPlate(0.38, 0.28, 0.32, 0.04), this.primaryMat)
      helm.position.y = 0.14
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.28), this.accentMat)
      visor.position.set(0.16, 0.15, 0)
      const antGeo = diamondBlade(0.44, 0.06, 0.02)
      const antL = new THREE.Mesh(antGeo, this.accentMat)
      antL.position.set(-0.02, 0.26, -0.14)
      antL.rotation.z = 2.25
      const antR = antL.clone()
      antR.position.z = 0.14
      this.head.add(helm, visor, antL, antR)
      this.torso.add(this.head)

      // Twin 2-stage arms with tapered glowing Plasma Blades.
      const buildStrikerArm = (z: number, forearmGroup: THREE.Group) => {
        const sh = new THREE.Group()
        sh.position.set(0.04, 0.52, z)
        const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 6), this.primaryMat)
        pauldron.rotation.z = 0.38
        pauldron.position.set(-0.04, 0.08, Math.sign(z) * 0.05)
        const upper = new THREE.Mesh(beveledPlate(0.18, 0.38, 0.18, 0.02), this.secondaryMat)
        upper.position.set(0.04, -0.18, 0)
        forearmGroup.position.set(0.04, -0.35, 0)
        const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), this.secondaryMat)
        elbow.rotation.x = Math.PI * 0.5
        const forearm = new THREE.Mesh(beveledPlate(0.42, 0.16, 0.18, 0.022), this.primaryMat)
        forearm.position.set(0.20, 0, 0)
        const bladeOuter = new THREE.Mesh(
          diamondBlade(1.06, 0.11, 0.025),
          new THREE.MeshBasicMaterial({ color: this.accentColor, transparent: true, opacity: 0.88 }),
        )
        bladeOuter.position.set(0.36, 0, 0)
        const bladeCore = new THREE.Mesh(
          diamondBlade(0.92, 0.048, 0.032),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        )
        bladeCore.position.set(0.38, 0, 0)
        forearmGroup.add(elbow, forearm, bladeOuter, bladeCore)
        sh.add(pauldron, upper, forearmGroup)
        return sh
      }
      this.leftArm = buildStrikerArm(-0.36, this.leftForearm)
      this.rightArm = buildStrikerArm(0.36, this.rightForearm)
      this.torso.add(this.leftArm, this.rightArm)

      // 2-stage Agile Runner Legs.
      const buildStrikerLeg = (z: number, shinGroup: THREE.Group) => {
        const hip = new THREE.Group()
        hip.position.set(0, -0.04, z)
        const thigh = new THREE.Mesh(beveledPlate(0.24, 0.46, 0.22, 0.025), this.secondaryMat)
        thigh.position.set(0.02, -0.22, 0)
        shinGroup.position.set(0.02, -0.45, 0)
        const knee = new THREE.Mesh(beveledPlate(0.22, 0.14, 0.24, 0.02), this.accentMat)
        knee.position.set(0.08, 0.0, 0)
        const shin = new THREE.Mesh(beveledPlate(0.22, 0.50, 0.22, 0.025), this.primaryMat)
        shin.position.set(-0.04, -0.25, 0)
        const foot = new THREE.Mesh(beveledPlate(0.46, 0.14, 0.26, 0.02), this.primaryMat)
        foot.position.set(0.10, -0.48, 0)
        shinGroup.add(knee, shin, foot)
        hip.add(thigh, shinGroup)
        return hip
      }
      this.leftLeg = buildStrikerLeg(-0.18, this.leftShin)
      this.rightLeg = buildStrikerLeg(0.18, this.rightShin)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    }

    // Razor-sharp crescent weapon slash trail during active frames.
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: this.accentColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.slashArc = new THREE.Mesh(new THREE.RingGeometry(0.68, 1.06, 22, 1, -0.78, 1.56), this.slashArcMat)
    this.slashArc.position.set(0.55, 1.28, 0.42)
    this.slashArc.visible = false
    this.bodyRoot.add(this.slashArc)

    // Translucent hex-grid guard shield shown on block.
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
      new THREE.CylinderGeometry(0.66, 0.66, 1.62, 8, 4, true, -Math.PI * 0.34, Math.PI * 0.68),
      this.guardBubbleMat,
    )
    this.guardBubble.rotation.y = Math.PI * 0.5
    this.guardBubble.position.set(0.56, 1.05, 0)
    this.guardBubble.visible = false
    this.bodyRoot.add(this.guardBubble)

    // Soft radial contact shadow + subtle team neon underglow ring.
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(fighterId === 'vanguard' ? 2.15 : 1.85, fighterId === 'vanguard' ? 1.45 : 1.25),
      new THREE.MeshBasicMaterial({ map: createShadowTexture(), transparent: true, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI * 0.5
    this.shadow.position.y = 0.02

    this.groundGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: this.accentColor,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.groundGlow.rotation.x = -Math.PI * 0.5
    this.groundGlow.position.y = 0.025

    // Crisp 3D AABB Hurtbox / Hitbox debug overlays.
    this.hurtOverlay = makeBoxOverlay(0x00ff77, 0x55ffaa, 0.82)
    this.hitOverlay = makeBoxOverlay(0xff2950, 0xff758f, 0.92)
    this.debugRoot.add(this.hurtOverlay.group, this.hitOverlay.group)

    scene.add(this.root, this.shadow, this.groundGlow, this.debugRoot)
  }

  triggerLandingSquash(): void {
    this.landSquash = 1.0
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root, this.shadow, this.groundGlow, this.debugRoot)
  }

  update(snap: FighterSnapshot, spec: FighterSpec, time: number, hitboxesVisible: boolean, jitterX = 0, dt = 1 / 60): void {
    this.root.position.set(snap.x + jitterX, snap.y, 0)
    this.bodyRoot.rotation.y = snap.facing === 1 ? 0 : Math.PI

    // Soft shadow & team underglow respond to jump altitude.
    const heightScale = Math.max(0.35, 1 - snap.y * 0.2)
    this.shadow.position.set(snap.x, 0.02, 0)
    this.shadow.scale.setScalar(heightScale)
    ;(this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 * heightScale
    this.groundGlow.position.set(snap.x, 0.026, 0)
    this.groundGlow.scale.setScalar(0.95 + (1 - heightScale) * 0.35)
    ;(this.groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.24 * heightScale

    // Decay landing squash smoothly.
    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 7.5)
    const squashDip = this.landSquash * 0.16

    // Reset default neutral 2-stage pose.
    this.pelvis.position.set(0, 1.04 - squashDip, 0)
    this.pelvis.rotation.set(0, 0, 0)
    this.torso.rotation.set(0, 0, 0)
    this.head.rotation.set(0, 0, 0)
    this.leftArm.rotation.set(0, 0, 0.18)
    this.leftForearm.rotation.set(0, 0, 0.42)
    this.rightArm.rotation.set(0, 0, 0.22)
    this.rightForearm.rotation.set(0, 0, 0.52)
    this.leftLeg.rotation.set(0, 0, 0.10)
    this.leftShin.rotation.set(0, 0, -0.14)
    this.rightLeg.rotation.set(0, 0, -0.10)
    this.rightShin.rotation.set(0, 0, -0.12)
    if (this.pileSpike) this.pileSpike.position.x = 0.88
    this.slashArc.visible = false
    this.guardBubble.visible = false

    const t = time
    if (this.wingLeft && this.wingRight) {
      const flap = Math.sin(t * 4.5) * 0.06
      this.wingLeft.rotation.z = flap
      this.wingRight.rotation.z = -flap
    }

    switch (snap.state) {
      case 'idle': {
        const breath = Math.sin(t * 4.2 + (this.slot === 'p1' ? 0 : 1.7))
        this.pelvis.position.y = 1.04 - squashDip + breath * 0.042
        this.torso.rotation.y = 0.12 + breath * 0.04
        this.torso.rotation.z = -0.07 + breath * 0.025
        this.rightArm.rotation.z = 0.16 + breath * 0.06
        this.rightForearm.rotation.z = 0.62 - breath * 0.05
        this.leftArm.rotation.z = 0.34 - breath * 0.05
        this.leftForearm.rotation.z = 0.54
        this.leftLeg.rotation.z = 0.18
        this.leftShin.rotation.z = -0.22 - squashDip * 1.4
        this.rightLeg.rotation.z = -0.14
        this.rightShin.rotation.z = -0.16 - squashDip * 1.4
        break
      }
      case 'walk_f':
      case 'walk_b': {
        const dir = snap.state === 'walk_f' ? 1 : -1
        const g = Math.sin(t * 11.5 * dir)
        const g2 = Math.cos(t * 11.5 * dir)
        this.pelvis.position.y = 1.02 + Math.abs(g) * 0.055
        this.torso.rotation.y = g * 0.14
        this.torso.rotation.z = -0.16 * dir
        this.leftLeg.rotation.z = g * 0.44
        this.leftShin.rotation.z = -Math.max(0, -g2) * 0.48 - 0.12
        this.rightLeg.rotation.z = -g * 0.44
        this.rightShin.rotation.z = -Math.max(0, g2) * 0.48 - 0.12
        this.leftArm.rotation.z = -g * 0.28 + 0.34
        this.leftForearm.rotation.z = 0.58
        this.rightArm.rotation.z = g * 0.26 + 0.18
        this.rightForearm.rotation.z = 0.58
        break
      }
      case 'crouch': {
        this.pelvis.position.y = 0.62
        this.torso.rotation.z = -0.26
        this.torso.rotation.y = 0.16
        this.leftLeg.rotation.z = 0.78
        this.leftShin.rotation.z = -1.12
        this.rightLeg.rotation.z = -0.58
        this.rightShin.rotation.z = -0.82
        this.leftArm.rotation.z = 0.62
        this.leftForearm.rotation.z = 0.76
        this.rightArm.rotation.z = 0.48
        this.rightForearm.rotation.z = 0.68
        break
      }
      case 'jump': {
        const rising = snap.vy > 0
        this.torso.rotation.z = rising ? -0.18 : 0.14
        this.leftLeg.rotation.z = rising ? 0.62 : -0.26
        this.leftShin.rotation.z = rising ? -0.92 : -0.28
        this.rightLeg.rotation.z = rising ? -0.28 : 0.44
        this.rightShin.rotation.z = rising ? -0.55 : -0.45
        this.rightArm.rotation.z = 0.52
        this.rightForearm.rotation.z = 0.68
        this.leftArm.rotation.z = -0.22
        break
      }
      case 'dash_f': {
        this.pelvis.position.y = 0.88
        this.torso.rotation.z = -0.48
        this.torso.rotation.y = -0.18
        this.leftLeg.rotation.z = -0.68
        this.leftShin.rotation.z = -0.35
        this.rightLeg.rotation.z = 0.48
        this.rightShin.rotation.z = -0.65
        this.leftArm.rotation.z = -0.65
        this.rightArm.rotation.z = -0.48
        break
      }
      case 'dash_b': {
        this.pelvis.position.y = 0.94
        this.torso.rotation.z = 0.34
        this.leftLeg.rotation.z = 0.54
        this.leftShin.rotation.z = -0.48
        this.rightLeg.rotation.z = -0.42
        this.rightArm.rotation.z = 0.66
        this.rightForearm.rotation.z = 0.72
        break
      }
      case 'hitstun': {
        // Snap recoil at hit start, elastically recovering toward stance.
        const recoil = easeOutCubic(clamp01(snap.stunFrames / 16))
        this.pelvis.position.x = -0.14 * recoil
        this.pelvis.position.y = 1.00 - 0.08 * recoil
        this.torso.rotation.z = 0.46 * recoil + 0.08
        this.torso.rotation.y = -0.38 * recoil
        this.head.rotation.z = 0.36 * recoil
        this.rightArm.rotation.z = -0.62 * recoil
        this.leftArm.rotation.z = 0.68 * recoil
        break
      }
      case 'blockstun': {
        const push = easeOutCubic(clamp01(snap.stunFrames / 12))
        this.pelvis.position.x = -0.09 * push
        this.pelvis.position.y = snap.guardKind === 'crouch' ? 0.64 : 0.96
        this.torso.rotation.z = 0.16 * push
        this.leftArm.rotation.z = 0.95
        this.leftForearm.rotation.z = 0.85
        this.rightArm.rotation.z = 0.80
        this.rightForearm.rotation.z = 0.78
        this.guardBubble.visible = true
        this.guardBubble.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.08
        this.guardBubbleMat.opacity = 0.38 + Math.sin(t * 32) * 0.10
        break
      }
      case 'ko': {
        this.pelvis.position.y = 0.38
        this.pelvis.rotation.z = 1.42
        this.torso.rotation.z = 0.25
        this.leftArm.rotation.z = -0.68
        this.rightArm.rotation.z = 0.88
        break
      }
      case 'victory': {
        const bounce = Math.sin(t * 4.8) * 0.04
        this.pelvis.position.y = 1.08 + bounce
        this.torso.rotation.y = -0.22
        this.torso.rotation.z = 0.08
        this.rightArm.rotation.z = 2.25
        this.rightForearm.rotation.z = 0.18
        this.leftArm.rotation.z = -0.28
        break
      }
      case 'attack': {
        this.applyAttackPose(snap, spec)
        break
      }
    }

    if (snap.guardKind !== 'none' && snap.state !== 'blockstun') {
      this.guardBubble.visible = true
      this.guardBubble.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.06
      this.guardBubbleMat.opacity = 0.12
    }

    // Subtle warm-edge impact flash ONLY during first 2 frames (zero whiteout blowout!).
    const flashing = snap.hitFlashFrames >= 5
    this.primaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.primaryMat.emissiveIntensity = flashing ? 0.28 : 0.0
    this.secondaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.secondaryMat.emissiveIntensity = flashing ? 0.20 : 0.0

    this.hurtOverlay.sync(snap.hurtbox, hitboxesVisible)
    this.hitOverlay.sync(snap.hitbox, hitboxesVisible)
  }

  private applyAttackPose(snap: FighterSnapshot, spec: FighterSpec): void {
    const moveId = snap.moveId
    if (!moveId) return
    const move = spec.moves[moveId]
    const f = snap.moveFrame
    const pStart = clamp01(f / Math.max(1, move.startup))
    const pActive = clamp01((f - move.startup) / Math.max(1, move.active))
    const pRec = clamp01((f - move.startup - move.active) / Math.max(1, move.recovery))

    const p = snap.movePhase
    if (moveId === 'light') {
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.torso.rotation.y = lerp(0.12, -0.36, k)
        this.torso.rotation.z = lerp(-0.07, 0.16, k)
        this.rightArm.rotation.z = lerp(0.16, -0.35, k)
        this.rightForearm.rotation.z = lerp(0.62, 1.15, k)
      } else if (p === 'active') {
        const k = easeOutExpo(pActive)
        this.pelvis.position.x = lerp(0.05, 0.16, k)
        this.torso.rotation.y = lerp(-0.36, 0.42, k)
        this.torso.rotation.z = lerp(0.16, -0.26, k)
        this.rightArm.rotation.z = lerp(-0.35, 1.54, k)
        this.rightForearm.rotation.z = lerp(1.15, 0.08, k)
        if (this.pileSpike) this.pileSpike.position.x = lerp(0.88, 1.18, k)
        this.showSlash(0.76, 1.36, 0.85, 0.08, this.accentColor, 0.72)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.16, 0, k)
        this.torso.rotation.y = lerp(0.42, 0.12, k)
        this.torso.rotation.z = lerp(-0.26, -0.07, k)
        this.rightArm.rotation.z = lerp(1.54, 0.22, k)
        this.rightForearm.rotation.z = lerp(0.08, 0.58, k)
      }
    } else if (moveId === 'heavy') {
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.pelvis.position.x = lerp(0, -0.10, k)
        this.torso.rotation.y = lerp(0.12, -0.68, k)
        this.torso.rotation.z = lerp(-0.07, 0.34, k)
        this.rightArm.rotation.z = lerp(0.16, -0.95, k)
        this.rightForearm.rotation.z = lerp(0.62, 1.32, k)
      } else if (p === 'active') {
        const k = easeOutExpo(pActive)
        this.pelvis.position.x = lerp(-0.10, 0.24, k)
        this.torso.rotation.y = lerp(-0.68, 0.58, k)
        this.torso.rotation.z = lerp(0.34, -0.44, k)
        this.rightArm.rotation.z = lerp(-0.95, 1.66, k)
        this.rightForearm.rotation.z = lerp(1.32, 0.02, k)
        if (this.pileSpike) this.pileSpike.position.x = lerp(0.88, 1.32, k)
        this.showSlash(0.84, 1.30, 1.18, -0.14, 0xffd24a, 0.80)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.24, 0, k)
        this.torso.rotation.y = lerp(0.58, 0.12, k)
        this.torso.rotation.z = lerp(-0.44, -0.07, k)
        this.rightArm.rotation.z = lerp(1.66, 0.22, k)
        this.rightForearm.rotation.z = lerp(0.02, 0.58, k)
      }
    } else if (moveId === 'low') {
      this.pelvis.position.y = 0.54
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.torso.rotation.y = lerp(0.12, -0.35, k)
        this.rightLeg.rotation.z = lerp(-0.1, -0.58, k)
        this.rightShin.rotation.z = lerp(-0.12, -1.05, k)
      } else if (p === 'active') {
        const k = easeOutExpo(pActive)
        this.pelvis.position.x = lerp(0, 0.18, k)
        this.torso.rotation.y = lerp(-0.35, 0.36, k)
        this.torso.rotation.z = -0.30
        this.rightLeg.rotation.z = lerp(-0.58, 1.36, k)
        this.rightShin.rotation.z = lerp(-1.05, 0.0, k)
        this.leftLeg.rotation.z = -0.78
        this.leftShin.rotation.z = -0.95
        this.showSlash(0.88, 0.50, 1.02, -0.58, 0xff8a2b, 0.78)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.18, 0, k)
        this.rightLeg.rotation.z = lerp(1.36, 0.12, k)
      }
    } else if (moveId === 'overhead') {
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.rightArm.rotation.z = lerp(0.4, 2.48, k)
        this.rightForearm.rotation.z = lerp(0.5, 0.9, k)
        this.torso.rotation.z = lerp(0, 0.28, k)
      } else if (p === 'active') {
        const k = easeOutExpo(pActive)
        this.rightArm.rotation.z = lerp(2.48, 0.85, k)
        this.rightForearm.rotation.z = 0.08
        this.torso.rotation.z = -0.44
        this.showSlash(0.72, 0.86, 1.08, -0.82, 0xff62a8, 0.80)
      } else {
        this.rightArm.rotation.z = 0.45
      }
    } else if (moveId === 'special') {
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.pelvis.position.y = lerp(1.04, 0.82, k)
        this.torso.rotation.y = lerp(0, -0.78, k)
        this.torso.rotation.z = lerp(0, 0.42, k)
        this.rightArm.rotation.z = lerp(0.2, -1.24, k)
        this.leftArm.rotation.z = lerp(0.2, -0.98, k)
        this.showSlash(0.38, 1.24, 1.18, 0.0, this.accentColor, 0.48)
      } else if (p === 'active') {
        const k = easeOutExpo(pActive)
        this.pelvis.position.x = lerp(-0.12, 0.34, k)
        this.pelvis.position.y = 0.96
        this.torso.rotation.y = lerp(-0.78, 0.62, k)
        this.torso.rotation.z = -0.48
        this.rightArm.rotation.z = 1.66
        this.rightForearm.rotation.z = 0.02
        this.leftArm.rotation.z = 1.54
        this.leftForearm.rotation.z = 0.04
        if (this.pileSpike) this.pileSpike.position.x = 1.42
        this.showSlash(1.12, 1.24, 1.55, 0.0, this.accentColor, 0.82)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.34, 0, k)
        this.torso.rotation.y = lerp(0.62, 0.12, k)
        this.torso.rotation.z = lerp(-0.48, -0.07, k)
        this.rightArm.rotation.z = lerp(1.66, 0.22, k)
      }
    }
  }

  private showSlash(x: number, y: number, scale: number, rotZ: number, color: number, opacity: number): void {
    this.slashArc.visible = true
    this.slashArc.position.set(x, y, 0.44)
    this.slashArc.scale.setScalar(scale)
    this.slashArc.rotation.z = rotZ
    this.slashArcMat.color.setHex(color)
    this.slashArcMat.opacity = opacity
  }
}

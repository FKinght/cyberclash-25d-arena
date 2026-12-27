import * as THREE from 'three'
import type { AABB, FighterId, FighterSlot, FighterSpec, FighterSnapshot } from '../sim/types.js'
import { createArmorTexture, createHexShieldTexture, createShadowTexture, createSlashTexture } from './paint.js'

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// Sculpted non-rectangular trapezoidal armor plate (tapered mecha silhouette).
function polygonPlate(pts: Array<[number, number]>, depth: number, bevel = 0.03): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  pts.forEach(([x, y], i) => {
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  })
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

// Tapered octagonal/trapezoid silhouette helper.
function taperedChest(topW: number, botW: number, h: number, depth: number, skew = 0): THREE.ExtrudeGeometry {
  const tw = topW * 0.5
  const bw = botW * 0.5
  const hh = h * 0.5
  return polygonPlate(
    [
      [-bw, -hh],
      [bw, -hh],
      [tw + skew, hh * 0.65],
      [tw * 0.72 + skew, hh],
      [-tw * 0.72 + skew, hh],
      [-tw + skew, hh * 0.65],
    ],
    depth,
    0.04,
  )
}

// Curved angular mecha blade / katana geometry.
function katanaBlade(length: number, width: number, curve: number, depth = 0.022): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, -width * 0.45)
  s.lineTo(length * 0.5, -width * 0.35 + curve * 0.45)
  s.lineTo(length * 0.86, -width * 0.16 + curve * 0.9)
  s.lineTo(length, curve * 1.15)
  s.lineTo(length * 0.82, width * 0.32 + curve * 0.9)
  s.lineTo(length * 0.45, width * 0.45 + curve * 0.4)
  s.lineTo(0, width * 0.5)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: width * 0.1,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -depth * 0.5)
  return geo
}

// Tapered crescent arc geometry with UVs mapped cleanly to createSlashTexture().
function createCrescentArcGeo(innerR: number, outerR: number, startAngle: number, arc: number, segs = 22): THREE.BufferGeometry {
  const pos: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const a = startAngle + arc * u
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    pos.push(cos * innerR, sin * innerR, 0)
    uvs.push(u, 0)
    pos.push(cos * outerR, sin * outerR, 0)
    uvs.push(u, 1)
    if (i < segs) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function addCastShadow(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.castShadow = true
      obj.receiveShadow = false
    }
  })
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
      const t = 0.036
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
  private readonly frameMat: THREE.MeshStandardMaterial
  private readonly accentMat: THREE.MeshBasicMaterial
  private readonly reactorMat: THREE.MeshBasicMaterial
  private readonly slashArcMat: THREE.MeshBasicMaterial
  private readonly slashArc: THREE.Mesh
  private readonly guardBarrier: THREE.Mesh
  private readonly guardBarrierMat: THREE.MeshBasicMaterial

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
  private readonly flashEmissive = new THREE.Color(0xff9840)
  private landSquash = 0

  constructor(scene: THREE.Scene, slot: FighterSlot, fighterId: FighterId) {
    this.slot = slot
    this.fighterId = fighterId

    const isP1 = slot === 'p1'
    this.accentColor = isP1 ? 0x00e5ff : 0xff2e7e
    const accentHex = isP1 ? '#00e5ff' : '#ff2e7e'
    const primaryHex = fighterId === 'vanguard'
      ? (isP1 ? '#c2d5eb' : '#deb4cd')
      : (isP1 ? '#6e9fd6' : '#a783cb')
    const darkHex = '#1b2238'

    const armorTex = createArmorTexture(primaryHex, accentHex, darkHex, fighterId === 'vanguard' ? 11 : 73)
    this.primaryMat = new THREE.MeshStandardMaterial({
      map: armorTex,
      roughness: fighterId === 'vanguard' ? 0.28 : 0.22,
      metalness: 0.80,
      envMapIntensity: 1.35,
    })
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: fighterId === 'vanguard' ? 0x32456b : 0x42356b,
      roughness: 0.34,
      metalness: 0.84,
      envMapIntensity: 1.2,
    })
    // Exposed dark titanium inner mechanical frame material.
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e2436,
      roughness: 0.42,
      metalness: 0.90,
      envMapIntensity: 1.1,
    })
    this.accentMat = new THREE.MeshBasicMaterial({ color: this.accentColor })
    this.reactorMat = new THREE.MeshBasicMaterial({ color: isP1 ? 0x8efaff : 0xff94c4 })

    const hexTex = createHexShieldTexture()

    this.root.add(this.bodyRoot)
    this.bodyRoot.add(this.pelvis)
    this.pelvis.position.set(0, 1.04, 0)
    this.pelvis.add(this.torso)

    if (fighterId === 'vanguard') {
      // ===== VANGUARD (VG-01 重甲壁垒) — Angular Heavy Assault Mecha =====
      // Mechanical ribbed spine & armored pelvis skirt.
      const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.28, 8), this.frameMat)
      waistCore.position.y = 0.08
      const hipAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 10), this.frameMat)
      hipAxle.rotation.x = Math.PI * 0.5
      hipAxle.position.y = -0.05
      const skirtFront = new THREE.Mesh(
        polygonPlate([[-0.22, -0.18], [0.22, -0.18], [0.26, 0.12], [-0.26, 0.12]], 0.16, 0.025),
        this.primaryMat,
      )
      skirtFront.position.set(0.22, -0.08, 0)
      skirtFront.rotation.z = 0.24
      const skirtSideL = new THREE.Mesh(
        polygonPlate([[-0.18, -0.22], [0.20, -0.14], [0.18, 0.14], [-0.18, 0.14]], 0.14, 0.025),
        this.primaryMat,
      )
      skirtSideL.position.set(0, -0.08, -0.32)
      const skirtSideR = skirtSideL.clone()
      skirtSideR.position.z = 0.32
      this.pelvis.add(waistCore, hipAxle, skirtFront, skirtSideL, skirtSideR)

      // Broad V-tapered armored torso + glowing recessed Arc Reactor.
      this.torso.position.set(0, 0.18, 0)
      const chest = new THREE.Mesh(taperedChest(1.06, 0.68, 0.68, 0.72, 0.06), this.primaryMat)
      chest.position.y = 0.35
      const chestBezel = new THREE.Mesh(
        polygonPlate([[-0.20, -0.22], [0.26, -0.14], [0.30, 0.18], [-0.18, 0.22]], 0.60, 0.03),
        this.secondaryMat,
      )
      chestBezel.position.set(0.22, 0.38, 0)
      const coreFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.12, 8), this.frameMat)
      coreFrame.rotation.z = Math.PI * 0.5
      coreFrame.position.set(0.51, 0.38, 0)
      const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 8), this.reactorMat)
      coreGlow.rotation.z = Math.PI * 0.5
      coreGlow.position.set(0.52, 0.38, 0)
      this.torso.add(chest, chestBezel, coreFrame, coreGlow)

      // Angled dorsal shoulder thrusters / twin railgun packs.
      for (const sz of [-0.22, 0.22]) {
        const pod = new THREE.Mesh(
          polygonPlate([[-0.24, -0.30], [0.18, -0.24], [0.14, 0.34], [-0.28, 0.24]], 0.22, 0.028),
          this.secondaryMat,
        )
        pod.position.set(-0.44, 0.48, sz)
        pod.rotation.z = 0.18
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.16, 10), this.accentMat)
        vent.position.set(-0.56, 0.14, sz)
        vent.rotation.z = 0.28
        this.torso.add(pod, vent)
      }

      // Angular mecha visor helmet (forehead brow + recessed glowing optic bar + twin V-fin crest).
      this.head.position.set(0.08, 0.72, 0)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 8), this.frameMat)
      neck.position.y = 0.02
      const helm = new THREE.Mesh(
        polygonPlate([[-0.22, -0.14], [0.18, -0.14], [0.24, 0.06], [0.10, 0.19], [-0.18, 0.16]], 0.36, 0.03),
        this.primaryMat,
      )
      helm.position.y = 0.18
      const visorSlot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.30), this.frameMat)
      visorSlot.position.set(0.19, 0.17, 0)
      const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.055, 0.25), this.accentMat)
      visorGlow.position.set(0.21, 0.17, 0)
      const vFinL = new THREE.Mesh(katanaBlade(0.32, 0.055, 0.05, 0.02), this.accentMat)
      vFinL.position.set(0.12, 0.30, -0.06)
      vFinL.rotation.set(-0.25, 0.35, 1.38)
      const vFinR = vFinL.clone()
      vFinR.position.z = 0.06
      vFinR.rotation.set(0.25, -0.35, 1.38)
      this.head.add(neck, helm, visorSlot, visorGlow, vFinL, vFinR)
      this.torso.add(this.head)

      // Right Arm: Sculpted Pauldron + Exposed Joint + Industrial Pilebunker Lance.
      this.rightArm.position.set(0.06, 0.56, 0.48)
      const rJoint = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.frameMat)
      const rPauldron = new THREE.Mesh(
        polygonPlate([[-0.24, -0.10], [0.24, -0.10], [0.30, 0.12], [0.12, 0.26], [-0.22, 0.20]], 0.44, 0.035),
        this.primaryMat,
      )
      rPauldron.position.set(0, 0.12, 0.07)
      rPauldron.rotation.x = 0.18
      const rTrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.07), this.accentMat)
      rTrim.position.set(0.02, 0.28, 0.24)
      const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.38, 8), this.frameMat)
      rUpper.position.set(0.04, -0.18, 0.05)
      this.rightArm.add(rJoint, rPauldron, rTrim, rUpper, this.rightForearm)

      this.rightForearm.position.set(0.04, -0.36, 0.05)
      const rElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.26, 10), this.frameMat)
      rElbow.rotation.x = Math.PI * 0.5
      const gauntlet = new THREE.Mesh(
        polygonPlate([[-0.12, -0.14], [0.56, -0.12], [0.64, 0.08], [0.46, 0.16], [-0.10, 0.14]], 0.30, 0.035),
        this.primaryMat,
      )
      gauntlet.position.set(0.26, -0.02, 0)
      const coilRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), this.accentMat)
      coilRing.rotation.z = Math.PI * 0.5
      coilRing.position.set(0.64, -0.02, 0)
      this.pileSpike = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.62, 6), this.accentMat)
      this.pileSpike.rotation.z = -Math.PI * 0.5
      this.pileSpike.position.set(0.92, -0.02, 0)
      this.rightForearm.add(rElbow, gauntlet, coilRing, this.pileSpike)
      this.torso.add(this.rightArm)

      // Left Arm: Sculpted Kite-Shaped Aegis Energy Shield with glowing hex lattice panel.
      this.leftArm.position.set(0.02, 0.56, -0.48)
      const lJoint = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.frameMat)
      const lPauldron = new THREE.Mesh(
        polygonPlate([[-0.22, -0.10], [0.22, -0.10], [0.26, 0.14], [-0.18, 0.22]], 0.40, 0.032),
        this.primaryMat,
      )
      lPauldron.position.set(0, 0.11, -0.05)
      lPauldron.rotation.x = -0.18
      const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.10, 0.36, 8), this.frameMat)
      lUpper.position.set(0.04, -0.18, -0.05)
      this.leftArm.add(lJoint, lPauldron, lUpper, this.leftForearm)

      this.leftForearm.position.set(0.04, -0.35, -0.05)
      const lElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 10), this.frameMat)
      lElbow.rotation.x = Math.PI * 0.5
      // Angular kite-shield frame + glowing hex energy inlay.
      const shieldFrame = new THREE.Mesh(
        polygonPlate([[-0.26, -0.42], [0.0, -0.58], [0.26, -0.42], [0.30, 0.32], [0.0, 0.50], [-0.30, 0.32]], 0.12, 0.025),
        this.secondaryMat,
      )
      shieldFrame.rotation.y = Math.PI * 0.5
      shieldFrame.position.set(0.32, 0.02, -0.16)
      const shieldCore = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.78),
        new THREE.MeshBasicMaterial({
          map: hexTex,
          color: this.accentColor,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      shieldCore.rotation.y = Math.PI * 0.5
      shieldCore.position.set(0.39, 0.02, -0.16)
      this.leftForearm.add(lElbow, shieldFrame, shieldCore)
      this.torso.add(this.leftArm)

      // 2-stage Armored Legs with exposed hydraulic knees & articulated boots.
      const buildVanguardLeg = (z: number, shinGroup: THREE.Group) => {
        const hip = new THREE.Group()
        hip.position.set(0, -0.06, z)
        const thighArmor = new THREE.Mesh(
          polygonPlate([[-0.14, -0.22], [0.14, -0.22], [0.20, 0.22], [-0.18, 0.22]], 0.28, 0.03),
          this.secondaryMat,
        )
        thighArmor.position.set(0, -0.22, 0)
        shinGroup.position.set(0.02, -0.46, 0)
        const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.30, 10), this.frameMat)
        kneeJoint.rotation.x = Math.PI * 0.5
        const kneeFin = new THREE.Mesh(
          polygonPlate([[-0.08, -0.10], [0.12, -0.02], [0.06, 0.14], [-0.10, 0.08]], 0.28, 0.02),
          this.accentMat,
        )
        kneeFin.position.set(0.12, 0.02, 0)
        const shin = new THREE.Mesh(
          polygonPlate([[-0.20, -0.24], [0.16, -0.24], [0.22, 0.20], [-0.16, 0.22]], 0.32, 0.035),
          this.primaryMat,
        )
        shin.position.set(-0.02, -0.24, 0)
        const foot = new THREE.Mesh(
          polygonPlate([[-0.22, -0.08], [0.32, -0.08], [0.24, 0.08], [-0.18, 0.10]], 0.34, 0.025),
          this.primaryMat,
        )
        foot.position.set(0.08, -0.46, 0)
        shinGroup.add(kneeJoint, kneeFin, shin, foot)
        hip.add(thighArmor, shinGroup)
        return hip
      }
      this.leftLeg = buildVanguardLeg(-0.22, this.leftShin)
      this.rightLeg = buildVanguardLeg(0.22, this.rightShin)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    } else {
      // ===== STRIKER (ST-02 疾风刃影) — Sleek Winged Katana Assassin Mecha =====
      const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.26, 8), this.frameMat)
      waistCore.position.y = 0.06
      const hipAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 10), this.frameMat)
      hipAxle.rotation.x = Math.PI * 0.5
      hipAxle.position.y = -0.04
      this.pelvis.add(waistCore, hipAxle)

      this.torso.position.set(0, 0.16, 0)
      const chest = new THREE.Mesh(taperedChest(0.84, 0.44, 0.62, 0.52, 0.10), this.primaryMat)
      chest.position.y = 0.34
      chest.rotation.z = -0.14
      const vCore = new THREE.Mesh(
        polygonPlate([[-0.06, -0.16], [0.10, -0.10], [0.14, 0.16], [-0.04, 0.12]], 0.34, 0.015),
        this.reactorMat,
      )
      vCore.position.set(0.36, 0.39, 0)
      vCore.rotation.z = -0.22
      this.torso.add(chest, vCore)

      // Variable-geometry 3-tier swept neon energy wings.
      const buildWing = (signZ: number) => {
        const wg = new THREE.Group()
        wg.position.set(-0.30, 0.56, signZ * 0.20)
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.10), this.frameMat)
        mount.position.set(-0.18, 0.12, signZ * 0.06)
        mount.rotation.z = 0.55
        const f1 = new THREE.Mesh(katanaBlade(1.24, 0.15, 0.12, 0.02), this.accentMat)
        f1.position.set(-0.16, 0.22, signZ * 0.10)
        f1.rotation.set(signZ * 0.20, signZ * 0.32, 2.48)
        const f2 = new THREE.Mesh(katanaBlade(0.98, 0.12, 0.09, 0.018), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }))
        f2.position.set(-0.14, 0.10, signZ * 0.14)
        f2.rotation.set(signZ * 0.16, signZ * 0.38, 2.74)
        const f3 = new THREE.Mesh(katanaBlade(0.72, 0.09, 0.06, 0.015), this.accentMat)
        f3.position.set(-0.10, -0.02, signZ * 0.16)
        f3.rotation.set(signZ * 0.12, signZ * 0.44, 2.98)
        wg.add(mount, f1, f2, f3)
        return wg
      }
      this.wingLeft = buildWing(-1)
      this.wingRight = buildWing(1)
      this.torso.add(this.wingLeft, this.wingRight)

      // Predatory wedge hunter helmet with glowing V-visor & razor antennae.
      this.head.position.set(0.09, 0.68, 0)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.14, 8), this.frameMat)
      const helm = new THREE.Mesh(
        polygonPlate([[-0.22, -0.10], [0.22, -0.08], [0.24, 0.04], [0.02, 0.16], [-0.20, 0.12]], 0.28, 0.028),
        this.primaryMat,
      )
      helm.position.y = 0.14
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.26), this.accentMat)
      visor.position.set(0.16, 0.15, 0)
      const antL = new THREE.Mesh(katanaBlade(0.48, 0.05, 0.04, 0.016), this.accentMat)
      antL.position.set(-0.02, 0.24, -0.12)
      antL.rotation.z = 2.28
      const antR = antL.clone()
      antR.position.z = 0.12
      this.head.add(neck, helm, visor, antL, antR)
      this.torso.add(this.head)

      // Twin 2-stage arms with angular curved Plasma Katana Blades.
      const buildStrikerArm = (z: number, forearmGroup: THREE.Group) => {
        const sh = new THREE.Group()
        sh.position.set(0.04, 0.52, z)
        const sJoint = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), this.frameMat)
        const pauldron = new THREE.Mesh(
          polygonPlate([[-0.18, -0.08], [0.16, -0.06], [0.26, 0.16], [-0.14, 0.20]], 0.26, 0.025),
          this.primaryMat,
        )
        pauldron.rotation.z = 0.30
        pauldron.position.set(-0.02, 0.08, Math.sign(z) * 0.06)
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.36, 8), this.frameMat)
        upper.position.set(0.04, -0.18, 0)
        forearmGroup.position.set(0.04, -0.35, 0)
        const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.18, 10), this.frameMat)
        elbow.rotation.x = Math.PI * 0.5
        const forearm = new THREE.Mesh(
          polygonPlate([[-0.08, -0.08], [0.34, -0.07], [0.38, 0.07], [-0.08, 0.08]], 0.18, 0.02),
          this.primaryMat,
        )
        forearm.position.set(0.18, 0, 0)
        const bladeOuter = new THREE.Mesh(
          katanaBlade(1.18, 0.10, 0.10, 0.02),
          new THREE.MeshBasicMaterial({ color: this.accentColor, transparent: true, opacity: 0.88 }),
        )
        bladeOuter.position.set(0.32, 0, 0)
        const bladeCore = new THREE.Mesh(
          katanaBlade(1.04, 0.045, 0.08, 0.028),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        )
        bladeCore.position.set(0.34, 0, 0)
        forearmGroup.add(elbow, forearm, bladeOuter, bladeCore)
        sh.add(sJoint, pauldron, upper, forearmGroup)
        return sh
      }
      this.leftArm = buildStrikerArm(-0.36, this.leftForearm)
      this.rightArm = buildStrikerArm(0.36, this.rightForearm)
      this.torso.add(this.leftArm, this.rightArm)

      // Sleek athletic blade-runner legs with knee fins.
      const buildStrikerLeg = (z: number, shinGroup: THREE.Group) => {
        const hip = new THREE.Group()
        hip.position.set(0, -0.04, z)
        const thigh = new THREE.Mesh(
          polygonPlate([[-0.10, -0.22], [0.10, -0.22], [0.14, 0.22], [-0.12, 0.22]], 0.20, 0.025),
          this.secondaryMat,
        )
        thigh.position.set(0.02, -0.22, 0)
        shinGroup.position.set(0.02, -0.45, 0)
        const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 10), this.frameMat)
        kneeJoint.rotation.x = Math.PI * 0.5
        const kneeFin = new THREE.Mesh(katanaBlade(0.24, 0.08, 0.04, 0.02), this.accentMat)
        kneeFin.position.set(0.08, 0.02, 0)
        kneeFin.rotation.z = 0.35
        const shin = new THREE.Mesh(
          polygonPlate([[-0.12, -0.25], [0.10, -0.25], [0.14, 0.20], [-0.10, 0.24]], 0.20, 0.022),
          this.primaryMat,
        )
        shin.position.set(-0.04, -0.25, 0)
        const foot = new THREE.Mesh(
          polygonPlate([[-0.16, -0.06], [0.28, -0.06], [0.20, 0.07], [-0.12, 0.08]], 0.22, 0.02),
          this.primaryMat,
        )
        foot.position.set(0.08, -0.48, 0)
        shinGroup.add(kneeJoint, kneeFin, shin, foot)
        hip.add(thigh, shinGroup)
        return hip
      }
      this.leftLeg = buildStrikerLeg(-0.18, this.leftShin)
      this.rightLeg = buildStrikerLeg(0.18, this.rightShin)
      this.pelvis.add(this.leftLeg, this.rightLeg)
    }

    // Enable real cast shadows on all solid armor meshes!
    addCastShadow(this.bodyRoot)

    // Razor-sharp feathered crescent weapon slash trail.
    this.slashArcMat = new THREE.MeshBasicMaterial({
      map: createSlashTexture(),
      color: this.accentColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.slashArc = new THREE.Mesh(createCrescentArcGeo(0.56, 1.24, -1.05, 2.05, 24), this.slashArcMat)
    this.slashArc.position.set(0.58, 1.28, 0.44)
    this.slashArc.visible = false
    this.bodyRoot.add(this.slashArc)

    // Refined glowing hexagonal energy barrier dome for active guard / blockstun.
    this.guardBarrierMat = new THREE.MeshBasicMaterial({
      map: hexTex,
      color: 0x00efff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.guardBarrier = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.82), this.guardBarrierMat)
    this.guardBarrier.rotation.y = Math.PI * 0.22
    this.guardBarrier.position.set(0.68, 1.06, 0.22)
    this.guardBarrier.visible = false
    this.bodyRoot.add(this.guardBarrier)

    // Soft radial contact shadow supplement + subtle team ground ring.
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(fighterId === 'vanguard' ? 1.9 : 1.65, fighterId === 'vanguard' ? 1.25 : 1.1),
      new THREE.MeshBasicMaterial({ map: createShadowTexture(), transparent: true, opacity: 0.48, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI * 0.5
    this.shadow.position.y = 0.018

    this.groundGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.60, 28),
      new THREE.MeshBasicMaterial({
        color: this.accentColor,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.groundGlow.rotation.x = -Math.PI * 0.5
    this.groundGlow.position.y = 0.022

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

    const heightScale = Math.max(0.35, 1 - snap.y * 0.2)
    this.shadow.position.set(snap.x, 0.018, 0)
    this.shadow.scale.setScalar(heightScale)
    this.groundGlow.position.set(snap.x, 0.022, 0)
    this.groundGlow.scale.setScalar(0.95 + (1 - heightScale) * 0.35)
    ;(this.groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.22 * heightScale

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
    if (this.pileSpike) this.pileSpike.position.x = 0.92
    this.slashArc.visible = false
    this.guardBarrier.visible = false

    const t = time
    if (this.wingLeft && this.wingRight) {
      const flap = Math.sin(t * 4.5) * 0.06
      this.wingLeft.rotation.z = flap
      this.wingRight.rotation.z = -flap
    }

    switch (snap.state) {
      case 'idle': {
        const breath = Math.sin(t * 4.2 + (this.slot === 'p1' ? 0 : 1.7))
        this.pelvis.position.y = 1.04 - squashDip + breath * 0.04
        this.torso.rotation.y = 0.14 + breath * 0.04
        this.torso.rotation.z = -0.07 + breath * 0.02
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
        this.pelvis.position.x = -0.10 * push
        this.pelvis.position.y = snap.guardKind === 'crouch' ? 0.64 : 0.94
        this.torso.rotation.z = 0.16 * push
        this.leftArm.rotation.z = 1.02
        this.leftForearm.rotation.z = 0.92
        this.rightArm.rotation.z = 0.84
        this.rightForearm.rotation.z = 0.82
        this.guardBarrier.visible = true
        this.guardBarrier.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.08
        this.guardBarrier.scale.setScalar(snap.guardKind === 'crouch' ? 0.84 : 1.0)
        this.guardBarrierMat.opacity = 0.82 + Math.sin(t * 36) * 0.10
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

    // Active guard stance brace & translucent hex barrier whenever holding Guard/Back!
    if (snap.guardKind !== 'none' && snap.state !== 'blockstun') {
      this.leftArm.rotation.z = Math.max(this.leftArm.rotation.z, 0.92)
      this.leftForearm.rotation.z = Math.max(this.leftForearm.rotation.z, 0.84)
      this.rightArm.rotation.z = Math.max(this.rightArm.rotation.z, 0.74)
      this.guardBarrier.visible = true
      this.guardBarrier.position.y = snap.guardKind === 'crouch' ? 0.72 : 1.06
      this.guardBarrier.scale.setScalar(snap.guardKind === 'crouch' ? 0.82 : 0.96)
      this.guardBarrierMat.opacity = 0.42
    }

    // Restrained warm edge hit flash on first 2 frames ONLY (zero whiteout!).
    const flashing = snap.hitFlashFrames >= 5
    this.primaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.primaryMat.emissiveIntensity = flashing ? 0.22 : 0.0
    this.secondaryMat.emissive.copy(flashing ? this.flashEmissive : this.baseEmissive)
    this.secondaryMat.emissiveIntensity = flashing ? 0.16 : 0.0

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
        this.torso.rotation.y = lerp(0.14, -0.36, k)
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
        if (this.pileSpike) this.pileSpike.position.x = lerp(0.92, 1.24, k)
        this.showSlash(0.68, 1.34, 0.92, 0.08, this.accentColor, 0.85)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.16, 0, k)
        this.torso.rotation.y = lerp(0.42, 0.14, k)
        this.torso.rotation.z = lerp(-0.26, -0.07, k)
        this.rightArm.rotation.z = lerp(1.54, 0.22, k)
        this.rightForearm.rotation.z = lerp(0.08, 0.58, k)
      }
    } else if (moveId === 'heavy') {
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.pelvis.position.x = lerp(0, -0.10, k)
        this.torso.rotation.y = lerp(0.14, -0.68, k)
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
        if (this.pileSpike) this.pileSpike.position.x = lerp(0.92, 1.38, k)
        this.showSlash(0.80, 1.30, 1.24, -0.16, 0xffd24a, 0.90)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.24, 0, k)
        this.torso.rotation.y = lerp(0.58, 0.14, k)
        this.torso.rotation.z = lerp(-0.44, -0.07, k)
        this.rightArm.rotation.z = lerp(1.66, 0.22, k)
        this.rightForearm.rotation.z = lerp(0.02, 0.58, k)
      }
    } else if (moveId === 'low') {
      this.pelvis.position.y = 0.54
      if (p === 'startup') {
        const k = easeOutCubic(pStart)
        this.torso.rotation.y = lerp(0.14, -0.35, k)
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
        this.showSlash(0.84, 0.48, 1.05, -0.58, 0xff8a2b, 0.86)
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
        this.showSlash(0.70, 0.86, 1.12, -0.82, 0xff62a8, 0.90)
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
        this.showSlash(0.42, 1.24, 1.22, 0.0, this.accentColor, 0.52)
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
        if (this.pileSpike) this.pileSpike.position.x = 1.48
        this.showSlash(1.05, 1.24, 1.58, 0.0, this.accentColor, 0.92)
      } else {
        const k = easeOutCubic(pRec)
        this.pelvis.position.x = lerp(0.34, 0, k)
        this.torso.rotation.y = lerp(0.62, 0.14, k)
        this.torso.rotation.z = lerp(-0.48, -0.07, k)
        this.rightArm.rotation.z = lerp(1.66, 0.22, k)
      }
    }
  }

  private showSlash(x: number, y: number, scale: number, rotZ: number, color: number, opacity: number): void {
    this.slashArc.visible = true
    this.slashArc.position.set(x, y, 0.46)
    this.slashArc.scale.setScalar(scale)
    this.slashArc.rotation.z = rotZ
    this.slashArcMat.color.setHex(color)
    this.slashArcMat.opacity = opacity
  }
}

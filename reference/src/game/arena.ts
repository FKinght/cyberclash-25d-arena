import * as THREE from 'three'
import type { ArenaConfig } from '../sim/types.js'
import { createBillboardTexture, createDeckTexture, createSkylineTexture } from './paint.js'

export interface ArenaBuild {
  group: THREE.Group
  leftWallMat: THREE.MeshBasicMaterial
  rightWallMat: THREE.MeshBasicMaterial
  impactLight: THREE.PointLight
  searchlights: THREE.Group[]
  crowdBars: THREE.Mesh[]
  superBackdropMat: THREE.MeshBasicMaterial
  update(time: number, cornerWallHit: -1 | 0 | 1, superFlashActive: boolean): void
}

export function buildArena(scene: THREE.Scene, config: ArenaConfig): ArenaBuild {
  const group = new THREE.Group()
  scene.add(group)

  scene.background = new THREE.Color(0x161438)
  scene.fog = new THREE.FogExp2(0x1e1844, 0.015)

  // Three-point + dual-neon-rim lighting so both mechs pop vividly.
  const hemi = new THREE.HemisphereLight(0xaad4ff, 0x3b1f5c, 1.45)
  hemi.position.set(0, 18, 0)
  scene.add(hemi)

  const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.3)
  keyLight.position.set(5, 11, 10)
  scene.add(keyLight)

  const frontFill = new THREE.DirectionalLight(0xe4eeff, 1.45)
  frontFill.position.set(-2, 4.5, 12)
  scene.add(frontFill)

  const cyanRim = new THREE.DirectionalLight(0x00e5ff, 1.5)
  cyanRim.position.set(-10, 5, -3)
  scene.add(cyanRim)

  const magentaRim = new THREE.DirectionalLight(0xff4fa0, 1.5)
  magentaRim.position.set(10, 5, -3)
  scene.add(magentaRim)

  const impactLight = new THREE.PointLight(0xffcc55, 0, 11, 1.6)
  impactLight.position.set(0, 1.6, 1.2)
  scene.add(impactLight)

  // Panoramic curved twilight cyber-skyline backdrop.
  const skyTex = createSkylineTexture()
  const skyGeo = new THREE.PlaneGeometry(58, 28, 24, 1)
  const pos = skyGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setZ(i, -(x * x) * 0.012)
  }
  skyGeo.computeVertexNormals()
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }),
  )
  sky.position.set(0, 5.2, -16.5)
  group.add(sky)

  // Subtle super-flash dim backdrop layer behind fighters.
  const superBackdropMat = new THREE.MeshBasicMaterial({
    color: 0x09071a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const superBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), superBackdropMat)
  superBackdrop.position.set(0, 4.0, -3.2)
  group.add(superBackdrop)

  // Lower neon cyber grid horizon floor below the elevated platform.
  const subFloor = new THREE.GridHelper(64, 32, 0x00e5ff, 0x3b2278)
  subFloor.position.set(0, -1.65, -4)
  group.add(subFloor)

  // Main elevated armored fight deck (exact width frames ±arenaHalfWidth = ±7.2m).
  const deckW = config.arenaHalfWidth * 2 + 1.4
  const deckD = 6.6
  const deckTex = createDeckTexture()
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.34,
    metalness: 0.72,
    emissive: new THREE.Color(0x0b1630),
    emissiveIntensity: 0.55,
  })
  const deckSideMat = new THREE.MeshStandardMaterial({
    color: 0x1a2238,
    roughness: 0.45,
    metalness: 0.78,
  })
  const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.72, deckD), [
    deckSideMat,
    deckSideMat,
    deckTopMat,
    deckSideMat,
    deckSideMat,
    deckSideMat,
  ])
  deck.position.set(0, -0.36, 0)
  group.add(deck)

  // Under-deck glowing structural apron & neon side trims.
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(deckW - 1.0, 0.9, deckD - 1.2),
    new THREE.MeshStandardMaterial({ color: 0x11162a, roughness: 0.6, metalness: 0.8 }),
  )
  apron.position.set(0, -1.16, 0)
  group.add(apron)

  const frontTrimLeft = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.08, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
  )
  frontTrimLeft.position.set(-deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  group.add(frontTrimLeft)

  const frontTrimRight = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.08, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff2e7e }),
  )
  frontTrimRight.position.set(deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  group.add(frontTrimRight)

  // Exact Arena Wall Energy Pylons at x = ±7.2m (visualizing combat boundaries).
  const leftWallMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  })
  const rightWallMat = new THREE.MeshBasicMaterial({
    color: 0xff2e7e,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  })
  for (const side of [-1, 1] as const) {
    const x = side * (config.arenaHalfWidth + 0.12)
    const color = side < 0 ? 0x00e5ff : 0xff2e7e
    const wallMat = side < 0 ? leftWallMat : rightWallMat

    for (const z of [-2.4, 2.2]) {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 4.8, 0.36),
        new THREE.MeshStandardMaterial({ color: 0x222944, roughness: 0.35, metalness: 0.85 }),
      )
      pylon.position.set(x + side * 0.2, 2.4, z)
      group.add(pylon)

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 4.4, 0.14),
        new THREE.MeshBasicMaterial({ color }),
      )
      strip.position.set(x + side * 0.02, 2.4, z)
      group.add(strip)
    }

    // Translucent laser barrier bars connecting front & back pylons.
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 4.6), wallMat)
      bar.position.set(x, 0.75 + i * 0.95, -0.1)
      group.add(bar)
    }

    const wallField = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.2), wallMat)
    wallField.rotation.y = Math.PI * 0.5
    wallField.position.set(x, 2.1, -0.1)
    group.add(wallField)
  }

  // Twin monumental angled neon arena arches framing the combat stage.
  for (const z of [-3.6, -6.2]) {
    const archGroup = new THREE.Group()
    archGroup.position.set(0, 0, z)
    const archMat = new THREE.MeshStandardMaterial({ color: 0x1c213e, roughness: 0.38, metalness: 0.82 })
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 0.7), archMat)
    leftPillar.position.set(-8.6, 3.6, 0)
    leftPillar.rotation.z = -0.12
    archGroup.add(leftPillar)

    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 0.7), archMat)
    rightPillar.position.set(8.6, 3.6, 0)
    rightPillar.rotation.z = 0.12
    archGroup.add(rightPillar)

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.68, 0.75), archMat)
    topBeam.position.set(0, 7.35, 0)
    archGroup.add(topBeam)

    const neonLeft = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 7.2, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
    )
    neonLeft.position.set(-8.12, 3.6, 0.38)
    neonLeft.rotation.z = -0.12
    archGroup.add(neonLeft)

    const neonRight = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 7.2, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xff2e7e }),
    )
    neonRight.position.set(8.12, 3.6, 0.38)
    neonRight.rotation.z = 0.12
    archGroup.add(neonRight)

    const topNeon = new THREE.Mesh(
      new THREE.BoxGeometry(15.6, 0.12, 0.18),
      new THREE.MeshBasicMaterial({ color: z > -5 ? 0x8d72ff : 0x00e5ff }),
    )
    topNeon.position.set(0, 7.02, 0.38)
    archGroup.add(topNeon)
    group.add(archGroup)
  }

  // Holographic arena billboards flanking the background (framed neatly in 16:9).
  const b1 = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 2.25),
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture('CYBERCLASH', 'ARENA 07 // B2 EXPERT', '#00e5ff', 101),
      transparent: true,
      opacity: 0.86,
    }),
  )
  b1.position.set(-5.1, 4.55, -5.2)
  b1.rotation.y = 0.24
  group.add(b1)

  const b2 = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 2.25),
    new THREE.MeshBasicMaterial({
      map: createBillboardTexture('OVERDRIVE', 'SYNC // 60HZ LOCKED', '#ff2e7e', 202),
      transparent: true,
      opacity: 0.86,
    }),
  )
  b2.position.set(5.1, 4.55, -5.2)
  b2.rotation.y = -0.24
  group.add(b2)

  // Subtle animated neon equalizer tower bars along rear stage ledge.
  const crowdBars: THREE.Mesh[] = []
  for (let i = 0; i < 24; i++) {
    const t = i / 23
    const color = t < 0.5 ? 0x00e5ff : 0xff2e7e
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.0, 0.16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32 }),
    )
    bar.position.set((t - 0.5) * 14.0, 0.18, -3.35)
    crowdBars.push(bar)
    group.add(bar)
  }

  // Sweeping translucent volumetric searchlight cones.
  const searchlights: THREE.Group[] = []
  for (const [x, color] of [[-7.2, 0x00e5ff], [7.2, 0xff2e7e], [-2.8, 0x8f66ff], [2.8, 0xffc857]] as const) {
    const pivot = new THREE.Group()
    pivot.position.set(x, -0.5, -7.8)
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 15.5, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.085,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    )
    cone.position.y = 7.75
    cone.rotation.z = Math.PI
    pivot.add(cone)
    searchlights.push(pivot)
    group.add(pivot)
  }

  // Corner deck beacon pads.
  for (let i = -3; i <= 3; i++) {
    const padColor = i < 0 ? 0x00e5ff : i > 0 ? 0xff2e7e : 0xffffff
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.04, 0.22),
      new THREE.MeshBasicMaterial({ color: padColor }),
    )
    pad.position.set(i * 2.1, 0.015, -2.55)
    group.add(pad)
  }

  let leftPulse = 0
  let rightPulse = 0

  return {
    group,
    leftWallMat,
    rightWallMat,
    impactLight,
    searchlights,
    crowdBars,
    superBackdropMat,
    update(time, cornerWallHit, superFlashActive) {
      if (cornerWallHit === -1) leftPulse = 1
      if (cornerWallHit === 1) rightPulse = 1
      leftPulse = Math.max(0, leftPulse - 0.05)
      rightPulse = Math.max(0, rightPulse - 0.05)
      leftWallMat.opacity = 0.16 + Math.sin(time * 3.1) * 0.04 + leftPulse * 0.58
      rightWallMat.opacity = 0.16 + Math.sin(time * 3.1 + 1.5) * 0.04 + rightPulse * 0.58

      for (let i = 0; i < searchlights.length; i++) {
        const dir = i % 2 === 0 ? 1 : -1
        searchlights[i].rotation.z = dir * (0.28 + Math.sin(time * 0.55 + i * 1.4) * 0.22)
      }

      for (let i = 0; i < crowdBars.length; i++) {
        const wave = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.8 + i * 0.48))
        crowdBars[i].scale.y = 0.28 + wave * 0.72
        crowdBars[i].position.y = crowdBars[i].scale.y * 0.5 - 0.08
      }

      const targetDim = superFlashActive ? 0.62 : 0
      superBackdropMat.opacity += (targetDim - superBackdropMat.opacity) * 0.25
    },
  }
}

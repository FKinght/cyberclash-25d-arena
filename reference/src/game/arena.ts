import * as THREE from 'three'
import type { ArenaConfig } from '../sim/types.js'
import { createApronBannerTexture, createDeckTexture, createSkylineTexture, createTowerTexture, random } from './paint.js'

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

  scene.background = new THREE.Color(0x121232)
  scene.fog = new THREE.FogExp2(0x1a1540, 0.017)

  // Calibrated 3-point + dual-neon-rim lights complementing the offline PMREM studio environment.
  const hemi = new THREE.HemisphereLight(0x9fc8ff, 0x361b58, 0.95)
  hemi.position.set(0, 18, 0)
  scene.add(hemi)

  const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.0)
  keyLight.position.set(4.5, 11, 9.5)
  scene.add(keyLight)

  const frontFill = new THREE.DirectionalLight(0xdce8ff, 0.95)
  frontFill.position.set(-2, 4.5, 12)
  scene.add(frontFill)

  const cyanRim = new THREE.DirectionalLight(0x00e5ff, 1.55)
  cyanRim.position.set(-10, 5.5, -3)
  scene.add(cyanRim)

  const magentaRim = new THREE.DirectionalLight(0xff3c96, 1.55)
  magentaRim.position.set(10, 5.5, -3)
  scene.add(magentaRim)

  const impactLight = new THREE.PointLight(0xffc966, 0, 10, 1.8)
  impactLight.position.set(0, 1.6, 1.2)
  scene.add(impactLight)

  // Panoramic twilight sky backdrop (clean upper sky behind HP bars!).
  const skyTex = createSkylineTexture()
  const skyGeo = new THREE.PlaneGeometry(66, 30, 24, 1)
  const pos = skyGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setZ(i, -(x * x) * 0.01)
  }
  skyGeo.computeVertexNormals()
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }),
  )
  sky.position.set(0, 5.8, -19.5)
  group.add(sky)

  // Real 3D parallax megacity skyscraper clusters at staggered depths.
  const rand = random(715212)
  const towerTexCyan = createTowerTexture('#00e5ff', 31)
  const towerTexPink = createTowerTexture('#ff2e7e', 57)
  const towerTexViolet = createTowerTexture('#9a75ff', 83)
  const towerMats = [
    new THREE.MeshStandardMaterial({ map: towerTexCyan, roughness: 0.45, metalness: 0.55 }),
    new THREE.MeshStandardMaterial({ map: towerTexPink, roughness: 0.45, metalness: 0.55 }),
    new THREE.MeshStandardMaterial({ map: towerTexViolet, roughness: 0.45, metalness: 0.55 }),
  ]

  const towersGroup = new THREE.Group()
  for (let i = 0; i < 24; i++) {
    const x = -22 + i * 1.9 + (rand() - 0.5) * 0.7
    // Leave an atmospheric sightline corridor over the center retro sun.
    const centerFactor = Math.min(1, Math.abs(x) / 7.5)
    const isFar = i % 2 === 0
    const z = isFar ? -13.2 - rand() * 3.2 : -8.6 - rand() * 2.8
    const w = 1.45 + rand() * 1.65
    const d = 1.4 + rand() * 1.8
    const h = (isFar ? 4.2 + rand() * 8.0 : 2.6 + rand() * 5.2) * (0.48 + 0.58 * centerFactor)
    const mat = towerMats[i % towerMats.length]
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    tower.position.set(x, h * 0.5 - 2.6, z)
    towersGroup.add(tower)

    // Glowing neon roof rim cap.
    const rimColor = i % 3 === 0 ? 0x00e5ff : i % 3 === 1 ? 0xff2e7e : 0xa77dff
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.08),
      new THREE.MeshBasicMaterial({ color: rimColor }),
    )
    cap.position.set(x, h - 2.6, z)
    towersGroup.add(cap)

    // Occasional sleek communications spire.
    if (rand() > 0.52) {
      const spireH = 1.2 + rand() * 2.2
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.055, spireH, 6),
        new THREE.MeshBasicMaterial({ color: rimColor, transparent: true, opacity: 0.78 }),
      )
      spire.position.set(x + (rand() - 0.5) * w * 0.35, h - 2.6 + spireH * 0.5, z)
      towersGroup.add(spire)
    }
  }
  group.add(towersGroup)

  // Elevated 3D cyber sky-bridges spanning across the background for parallax depth.
  for (const [y, z, color] of [[2.1, -9.8, 0x00e5ff], [3.6, -13.8, 0xff2e7e]] as const) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(44, 0.22, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1a1e3c, roughness: 0.4, metalness: 0.78 }),
    )
    beam.position.set(0, y, z)
    group.add(beam)

    const neonRail = new THREE.Mesh(
      new THREE.BoxGeometry(44, 0.06, 0.62),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.68 }),
    )
    neonRail.position.set(0, y + 0.12, z)
    group.add(neonRail)
  }

  // Subtle super-flash background dim layer (never washes out the fighters).
  const superBackdropMat = new THREE.MeshBasicMaterial({
    color: 0x08061a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const superBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), superBackdropMat)
  superBackdrop.position.set(0, 4.0, -3.2)
  group.add(superBackdrop)

  // Lower cyber grid floor beneath the floating stage deck.
  const subFloor = new THREE.GridHelper(68, 34, 0x00e5ff, 0x3b2278)
  subFloor.position.set(0, -1.75, -5)
  group.add(subFloor)

  // Main elevated armored fight deck (exact width frames ±arenaHalfWidth = ±7.2m).
  const deckW = config.arenaHalfWidth * 2 + 1.4
  const deckD = 6.6
  const deckTex = createDeckTexture()
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.28,
    metalness: 0.78,
    envMapIntensity: 0.95,
  })
  const deckSideMat = new THREE.MeshStandardMaterial({
    color: 0x171f36,
    roughness: 0.42,
    metalness: 0.8,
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

  // Under-deck glowing apron with sleek low-profile stage title banner (below combat plane).
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(deckW - 1.0, 0.92, deckD - 1.2),
    new THREE.MeshStandardMaterial({ color: 0x10152a, roughness: 0.52, metalness: 0.82 }),
  )
  apron.position.set(0, -1.16, 0)
  group.add(apron)

  const apronBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 0.62),
    new THREE.MeshBasicMaterial({ map: createApronBannerTexture(), transparent: true, opacity: 0.9 }),
  )
  apronBanner.position.set(0, -0.36, deckD * 0.5 + 0.03)
  group.add(apronBanner)

  const frontTrimLeft = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.07, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
  )
  frontTrimLeft.position.set(-deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  group.add(frontTrimLeft)

  const frontTrimRight = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.07, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff2e7e }),
  )
  frontTrimRight.position.set(deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  group.add(frontTrimRight)

  // Exact Arena Wall Energy Pylons at x = ±7.2m.
  const leftWallMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  })
  const rightWallMat = new THREE.MeshBasicMaterial({
    color: 0xff2e7e,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  })
  for (const side of [-1, 1] as const) {
    const x = side * (config.arenaHalfWidth + 0.12)
    const color = side < 0 ? 0x00e5ff : 0xff2e7e
    const wallMat = side < 0 ? leftWallMat : rightWallMat

    for (const z of [-2.4, 2.2]) {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 4.6, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x222944, roughness: 0.34, metalness: 0.86 }),
      )
      pylon.position.set(x + side * 0.2, 2.3, z)
      group.add(pylon)

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 4.2, 0.14),
        new THREE.MeshBasicMaterial({ color }),
      )
      strip.position.set(x + side * 0.02, 2.3, z)
      group.add(strip)
    }

    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 4.6), wallMat)
      bar.position.set(x, 0.72 + i * 0.92, -0.1)
      group.add(bar)
    }

    const wallField = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.0), wallMat)
    wallField.rotation.y = Math.PI * 0.5
    wallField.position.set(x, 2.0, -0.1)
    group.add(wallField)
  }

  // Wide angled architectural neon arch framing the arena (clear of top HP bars!).
  const archMat = new THREE.MeshStandardMaterial({ color: 0x1a203b, roughness: 0.36, metalness: 0.84 })
  const archGroup = new THREE.Group()
  archGroup.position.set(0, 0, -5.8)
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.2, 0.65), archMat)
  leftPillar.position.set(-9.4, 3.9, 0)
  leftPillar.rotation.z = -0.14
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.2, 0.65), archMat)
  rightPillar.position.set(9.4, 3.9, 0)
  rightPillar.rotation.z = 0.14
  const neonLeft = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 7.6, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
  )
  neonLeft.position.set(-8.96, 3.8, 0.35)
  neonLeft.rotation.z = -0.14
  const neonRight = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 7.6, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff2e7e }),
  )
  neonRight.position.set(8.96, 3.8, 0.35)
  neonRight.rotation.z = 0.14
  archGroup.add(leftPillar, rightPillar, neonLeft, neonRight)
  group.add(archGroup)

  // Subtle low equalizer bars along rear deck ledge (kept subdued behind fighters).
  const crowdBars: THREE.Mesh[] = []
  for (let i = 0; i < 24; i++) {
    const t = i / 23
    const color = t < 0.5 ? 0x00e5ff : 0xff2e7e
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.72, 0.14),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24 }),
    )
    bar.position.set((t - 0.5) * 14.0, 0.16, -3.38)
    crowdBars.push(bar)
    group.add(bar)
  }

  // Soft volumetric searchlight cones sweeping the distant sky.
  const searchlights: THREE.Group[] = []
  for (const [x, color] of [[-7.6, 0x00e5ff], [7.6, 0xff2e7e], [-3.2, 0x8f66ff], [3.2, 0xffc857]] as const) {
    const pivot = new THREE.Group()
    pivot.position.set(x, -0.8, -10.5)
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 16, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    )
    cone.position.y = 8.0
    cone.rotation.z = Math.PI
    pivot.add(cone)
    searchlights.push(pivot)
    group.add(pivot)
  }

  // Subtle rear edge floor beacons.
  for (let i = -3; i <= 3; i++) {
    const padColor = i < 0 ? 0x00e5ff : i > 0 ? 0xff2e7e : 0xffffff
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.035, 0.18),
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
      leftWallMat.opacity = 0.14 + Math.sin(time * 3.1) * 0.04 + leftPulse * 0.56
      rightWallMat.opacity = 0.14 + Math.sin(time * 3.1 + 1.5) * 0.04 + rightPulse * 0.56

      for (let i = 0; i < searchlights.length; i++) {
        const dir = i % 2 === 0 ? 1 : -1
        searchlights[i].rotation.z = dir * (0.28 + Math.sin(time * 0.55 + i * 1.4) * 0.22)
      }

      for (let i = 0; i < crowdBars.length; i++) {
        const wave = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.8 + i * 0.48))
        crowdBars[i].scale.y = 0.24 + wave * 0.52
        crowdBars[i].position.y = crowdBars[i].scale.y * 0.36 - 0.04
      }

      const targetDim = superFlashActive ? 0.52 : 0
      superBackdropMat.opacity += (targetDim - superBackdropMat.opacity) * 0.25
    },
  }
}

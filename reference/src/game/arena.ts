import * as THREE from 'three'
import type { ArenaConfig } from '../sim/types.js'
import {
  createApronBannerTexture,
  createDeckRoughnessTexture,
  createDeckTexture,
  createSkylineTexture,
  createTowerTexture,
  random,
} from './paint.js'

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

  scene.background = new THREE.Color(0x111230)
  scene.fog = new THREE.FogExp2(0x19143d, 0.017)

  // Real shadow-casting key light + cool/warm rim separation.
  const hemi = new THREE.HemisphereLight(0x9fc8ff, 0x351c55, 0.82)
  hemi.position.set(0, 18, 0)
  scene.add(hemi)

  const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.25)
  keyLight.position.set(4.5, 11, 8.5)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.near = 2
  keyLight.shadow.camera.far = 30
  keyLight.shadow.camera.left = -9.5
  keyLight.shadow.camera.right = 9.5
  keyLight.shadow.camera.top = 6.5
  keyLight.shadow.camera.bottom = -2.5
  keyLight.shadow.bias = -0.0005
  keyLight.shadow.normalBias = 0.02
  scene.add(keyLight)

  const frontFill = new THREE.DirectionalLight(0xdce8ff, 0.72)
  frontFill.position.set(-2, 4.0, 12)
  scene.add(frontFill)

  const cyanRim = new THREE.DirectionalLight(0x00e5ff, 1.85)
  cyanRim.position.set(-10, 5.5, -3)
  scene.add(cyanRim)

  const warmRim = new THREE.DirectionalLight(0xff4088, 1.85)
  warmRim.position.set(10, 5.5, -3)
  scene.add(warmRim)

  const sunBackRim = new THREE.DirectionalLight(0xffb85c, 0.42)
  sunBackRim.position.set(0, 4.0, -10)
  scene.add(sunBackRim)

  const impactLight = new THREE.PointLight(0xffc966, 0, 10, 1.8)
  impactLight.position.set(0, 1.6, 1.2)
  scene.add(impactLight)

  // Clean panoramic twilight sky backdrop (top HUD zone is unobstructed).
  const skyTex = createSkylineTexture()
  const skyGeo = new THREE.PlaneGeometry(68, 32, 24, 1)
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
  sky.position.set(0, 5.8, -20.5)
  group.add(sky)

  // 3-tier stepped 3D parallax megacity skyline with penthouse setbacks.
  const rand = random(715212)
  const towerMats = [
    new THREE.MeshStandardMaterial({ map: createTowerTexture('#00e5ff', 31), roughness: 0.42, metalness: 0.62 }),
    new THREE.MeshStandardMaterial({ map: createTowerTexture('#ff2e7e', 57), roughness: 0.42, metalness: 0.62 }),
    new THREE.MeshStandardMaterial({ map: createTowerTexture('#9a75ff', 83), roughness: 0.42, metalness: 0.62 }),
  ]

  const towersGroup = new THREE.Group()
  for (let i = 0; i < 26; i++) {
    const x = -24 + i * 1.9 + (rand() - 0.5) * 0.65
    const centerFactor = Math.min(1, Math.abs(x) / 7.5)
    const isFar = i % 2 === 0
    const z = isFar ? -13.5 - rand() * 3.4 : -8.8 - rand() * 2.8
    const w = 1.45 + rand() * 1.55
    const d = 1.4 + rand() * 1.7
    const h = (isFar ? 4.4 + rand() * 7.8 : 2.8 + rand() * 5.0) * (0.48 + 0.56 * centerFactor)
    const mat = towerMats[i % towerMats.length]
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    base.position.set(x, h * 0.5 - 2.6, z)
    towersGroup.add(base)

    // Stepped setback penthouse tier.
    if (h > 3.6) {
      const topH = 0.8 + rand() * 1.2
      const topW = w * 0.68
      const topD = d * 0.68
      const crown = new THREE.Mesh(new THREE.BoxGeometry(topW, topH, topD), mat)
      crown.position.set(x, h - 2.6 + topH * 0.5, z)
      towersGroup.add(crown)
    }

    const rimColor = i % 3 === 0 ? 0x00e5ff : i % 3 === 1 ? 0xff2e7e : 0xa77dff
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.08),
      new THREE.MeshBasicMaterial({ color: rimColor }),
    )
    cap.position.set(x, h - 2.6, z)
    towersGroup.add(cap)

    if (rand() > 0.48) {
      const spireH = 1.2 + rand() * 2.2
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.055, spireH, 6),
        new THREE.MeshBasicMaterial({ color: rimColor, transparent: true, opacity: 0.78 }),
      )
      spire.position.set(x + (rand() - 0.5) * w * 0.3, h - 2.6 + spireH * 0.5, z)
      towersGroup.add(spire)
    }
  }
  group.add(towersGroup)

  // Elevated 3D cyber viaduct bridges + gliding distant neon traffic light-streaks.
  const trafficStreaks: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = []
  for (const [y, z, color] of [[2.05, -9.8, 0x00e5ff], [3.65, -13.9, 0xff2e7e]] as const) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.24, 0.58),
      new THREE.MeshStandardMaterial({ color: 0x1a1e3c, roughness: 0.38, metalness: 0.8 }),
    )
    beam.position.set(0, y, z)
    group.add(beam)

    const neonRail = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.06, 0.64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.68 }),
    )
    neonRail.position.set(0, y + 0.13, z)
    group.add(neonRail)

    for (let k = 0; k < 4; k++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(1.1 + rand() * 1.2, 0.055, 0.08),
        new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0xffffff : color, transparent: true, opacity: 0.85 }),
      )
      car.position.set(-18 + k * 12, y + 0.21, z + 0.25)
      group.add(car)
      trafficStreaks.push({ mesh: car, speed: (z > -12 ? 1 : -1) * (4.2 + rand() * 3.5), phase: -18 + k * 12 })
    }
  }

  // Subtle super-flash background dim layer.
  const superBackdropMat = new THREE.MeshBasicMaterial({
    color: 0x08061a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const superBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), superBackdropMat)
  superBackdrop.position.set(0, 4.0, -3.2)
  group.add(superBackdrop)

  // Deep lower canyon grid floor.
  const subFloor = new THREE.GridHelper(68, 34, 0x00e5ff, 0x3b2278)
  subFloor.position.set(0, -2.4, -5)
  group.add(subFloor)

  // Elevated sculpted viaduct combat deck with micro-reflective roughnessMap + real shadows!
  const deckW = config.arenaHalfWidth * 2 + 1.4
  const deckD = 6.6
  const deckTex = createDeckTexture()
  const deckRough = createDeckRoughnessTexture()
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughnessMap: deckRough,
    roughness: 0.85,
    metalness: 0.82,
    envMapIntensity: 1.28,
  })
  const deckSideMat = new THREE.MeshStandardMaterial({
    color: 0x161d34,
    roughness: 0.42,
    metalness: 0.84,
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
  deck.receiveShadow = true
  group.add(deck)

  // Under-deck structural viaduct trusses, diagonal piers & cooling vents.
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x11172b, roughness: 0.5, metalness: 0.86 })
  const apron = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.8, 0.96, deckD - 1.0), trussMat)
  apron.position.set(0, -1.2, 0)
  group.add(apron)

  for (const px of [-5.8, 0, 5.8]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.8, 3.8), trussMat)
    pier.position.set(px, -2.1, -0.3)
    group.add(pier)
  }

  for (let i = -3; i <= 3; i++) {
    const ventColor = i < 0 ? 0x00e5ff : i > 0 ? 0xff2e7e : 0xa77dff
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.14, 0.08),
      new THREE.MeshBasicMaterial({ color: ventColor, transparent: true, opacity: 0.72 }),
    )
    vent.position.set(i * 2.0, -0.88, deckD * 0.5 - 0.44)
    group.add(vent)
  }

  const apronBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 0.62),
    new THREE.MeshBasicMaterial({ map: createApronBannerTexture(), transparent: true, opacity: 0.92 }),
  )
  apronBanner.position.set(0, -0.36, deckD * 0.5 + 0.03)
  group.add(apronBanner)

  // Rear translucent safety barrier rail framing stage depth.
  const railGlass = new THREE.Mesh(
    new THREE.BoxGeometry(deckW - 0.6, 0.62, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x4ccfff, transparent: true, opacity: 0.12 }),
  )
  railGlass.position.set(0, 0.34, -3.16)
  const railTop = new THREE.Mesh(
    new THREE.BoxGeometry(deckW - 0.4, 0.06, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x2a3558, roughness: 0.35, metalness: 0.88 }),
  )
  railTop.position.set(0, 0.66, -3.16)
  group.add(railGlass, railTop)

  const frontTrimLeft = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.07, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
  )
  frontTrimLeft.position.set(-deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  const frontTrimRight = new THREE.Mesh(
    new THREE.BoxGeometry(deckW * 0.5, 0.07, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff2e7e }),
  )
  frontTrimRight.position.set(deckW * 0.25, -0.02, deckD * 0.5 + 0.02)
  group.add(frontTrimLeft, frontTrimRight)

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

  // Wide angled architectural neon arch framing the arena.
  const archMat = new THREE.MeshStandardMaterial({ color: 0x1a203b, roughness: 0.36, metalness: 0.84 })
  const archGroup = new THREE.Group()
  archGroup.position.set(0, 0, -5.8)
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.2, 0.65), archMat)
  leftPillar.position.set(-9.4, 3.9, 0)
  leftPillar.rotation.z = -0.14
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.2, 0.65), archMat)
  rightPillar.position.set(9.4, 3.9, 0)
  rightPillar.rotation.z = 0.14
  const neonLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 7.6, 0.14), new THREE.MeshBasicMaterial({ color: 0x00e5ff }))
  neonLeft.position.set(-8.96, 3.8, 0.35)
  neonLeft.rotation.z = -0.14
  const neonRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 7.6, 0.14), new THREE.MeshBasicMaterial({ color: 0xff2e7e }))
  neonRight.position.set(8.96, 3.8, 0.35)
  neonRight.rotation.z = 0.14
  archGroup.add(leftPillar, rightPillar, neonLeft, neonRight)
  group.add(archGroup)

  const crowdBars: THREE.Mesh[] = []
  for (let i = 0; i < 24; i++) {
    const t = i / 23
    const color = t < 0.5 ? 0x00e5ff : 0xff2e7e
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.72, 0.14),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22 }),
    )
    bar.position.set((t - 0.5) * 14.0, 0.16, -3.38)
    crowdBars.push(bar)
    group.add(bar)
  }

  const searchlights: THREE.Group[] = []
  for (const [x, color] of [[-7.6, 0x00e5ff], [7.6, 0xff2e7e], [-3.2, 0x8f66ff], [3.2, 0xffc857]] as const) {
    const pivot = new THREE.Group()
    pivot.position.set(x, -0.8, -10.5)
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 16, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.055,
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

      for (const tr of trafficStreaks) {
        let nx = ((time * tr.speed + tr.phase + 23) % 46) - 23
        if (nx < -23) nx += 46
        tr.mesh.position.x = nx
      }

      const targetDim = superFlashActive ? 0.50 : 0
      superBackdropMat.opacity += (targetDim - superBackdropMat.opacity) * 0.25
    },
  }
}

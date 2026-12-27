import * as THREE from 'three'
import arenaConfig from '../assets/arena-config.json'
import frameData from '../assets/frame-data.json'
import { createStubFighter, stepStub } from './sim/fighter.js'

const canvas = document.getElementById('arena') as HTMLCanvasElement
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x101428)

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 100)
camera.position.set(0, 3.0, 10.2)
camera.lookAt(0, 1.3, 0)

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.setSize(window.innerWidth, window.innerHeight, false)

const grid = new THREE.GridHelper(arenaConfig.arenaHalfWidth * 2 + 2, 16, 0x00e5ff, 0x263866)
scene.add(grid)

// Wall markers at exact arenaHalfWidth bounds.
for (const side of [-1, 1]) {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 3.4, 2.2),
    new THREE.MeshBasicMaterial({ color: side < 0 ? 0x00e5ff : 0xff2e7e, wireframe: true }),
  )
  wall.position.set(side * arenaConfig.arenaHalfWidth, 1.7, 0)
  scene.add(wall)
}

// Two static placeholder mech silhouettes loaded from shared assets.
const p1 = stepStub(createStubFighter('vanguard', -arenaConfig.spawnDistance * 0.5, 1, frameData.fighters.vanguard.maxHp))
const p2 = stepStub(createStubFighter('striker', arenaConfig.spawnDistance * 0.5, -1, frameData.fighters.striker.maxHp))

const boxGeo = new THREE.BoxGeometry(0.9, 2.0, 0.6)
const p1Mesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true }))
p1Mesh.position.set(p1.x, 1.0, 0)
const p2Mesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xff2e7e, wireframe: true }))
p2Mesh.position.set(p2.x, 1.0, 0)
scene.add(p1Mesh, p2Mesh)

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  renderer.render(scene, camera)
}

window.addEventListener('resize', resize)
resize()

// Starter intentionally omits: combat loop, frame-data execution, AABB collision,
// guard/combo/super rules, reactive AI, Web Audio, interactive menu, and __FIGHTER_DEBUG__.

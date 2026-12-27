import arenaConfig from '../assets/arena-config.json'
import frameData from '../assets/frame-data.json'
import { DT, Match } from './sim/match.js'
import type { ArenaConfig, FighterId, FrameDataSpec, InputState } from './sim/types.js'
import { Hud } from './game/hud.js'
import { Sound } from './game/sound.js'
import { View } from './game/view.js'
import './game/style.css'

const config = arenaConfig as ArenaConfig
const frames = frameData as FrameDataSpec

const STORAGE_KEY = 'cyberclash-25d.v1.stats'
function loadStats(): { matches: number; p1Wins: number; bestCombo: number } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { matches: 0, p1Wins: 0, bestCombo: 0 }
    const parsed = JSON.parse(raw)
    return {
      matches: Number(parsed.matches) || 0,
      p1Wins: Number(parsed.p1Wins) || 0,
      bestCombo: Number(parsed.bestCombo) || 0,
    }
  } catch {
    return { matches: 0, p1Wins: 0, bestCombo: 0 }
  }
}

function saveStats(stats: { matches: number; p1Wins: number; bestCombo: number }): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
  } catch {
    // Graceful fallback when localStorage is unavailable or blocked.
  }
}

const sessionStats = loadStats()
const match = new Match(config, frames, { p1Id: 'vanguard', p2Id: 'striker', aiForP2: true, seed: 15212 })
const view = new View(document.getElementById('arena') as HTMLCanvasElement, config, match.snapshot())
const hud = new Hud()
const sound = new Sound()

const down = new Set<string>()
const pressedBuffer = new Set<string>()
const controlCodes = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyZ', 'KeyX', 'KeyC',
  'Space', 'KeyH', 'KeyM', 'KeyQ', 'Escape', 'Enter',
])

let lastTime = performance.now()
let accumulator = 0
let recordedMatchOver = false

function syncPrefs(): void {
  hud.updatePreferences(sound.muted, view.high, view.hitboxesVisible)
  hud.updateSelection(match.p1Id, match.p2Id)
}

function startDuel(): void {
  sound.unlock()
  recordedMatchOver = false
  match.startMatch({ p1Id: match.p1Id, p2Id: match.p2Id, aiForP2: true })
  accumulator = 0
  lastTime = performance.now()
  down.clear()
  pressedBuffer.clear()
  syncPrefs()
}

function togglePause(): void {
  match.togglePause()
  down.clear()
  pressedBuffer.clear()
  accumulator = 0
  lastTime = performance.now()
}

function toggleMute(): void {
  sound.unlock()
  sound.toggle()
  syncPrefs()
}

function toggleQuality(): void {
  view.high = !view.high
  view.resize()
  syncPrefs()
}

function toggleHitboxes(): void {
  view.hitboxesVisible = !view.hitboxesVisible
  syncPrefs()
}

function bindButton(id: string, fn: () => void): void {
  const el = document.getElementById(id)!
  el.addEventListener('click', () => {
    el.blur()
    fn()
  })
}

bindButton('start', startDuel)
bindButton('again', startDuel)
bindButton('restart-pause', startDuel)
bindButton('resume', togglePause)
bindButton('back-menu', () => {
  match.returnToMenu()
  recordedMatchOver = false
  syncPrefs()
})
bindButton('sound-btn', toggleMute)
bindButton('quality-btn', toggleQuality)
bindButton('hitbox-badge', toggleHitboxes)

for (const id of ['vanguard', 'striker'] as FighterId[]) {
  bindButton(`select-p1-${id}`, () => {
    match.selectCharacters(id, match.p2Id)
    syncPrefs()
  })
  bindButton(`select-p2-${id}`, () => {
    match.selectCharacters(match.p1Id, id)
    syncPrefs()
  })
}

window.addEventListener('resize', () => view.resize())
window.addEventListener('keydown', e => {
  if (!controlCodes.has(e.code) || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
  e.preventDefault()
  if (e.repeat) return
  down.add(e.code)
  pressedBuffer.add(e.code)

  if (e.code === 'Enter' && (match.phase === 'menu' || match.phase === 'match_over')) {
    startDuel()
  } else if (e.code === 'Escape') {
    togglePause()
  } else if (e.code === 'KeyM') {
    toggleMute()
  } else if (e.code === 'KeyQ') {
    toggleQuality()
  } else if (e.code === 'KeyH') {
    toggleHitboxes()
  }
})
window.addEventListener('keyup', e => down.delete(e.code))
window.addEventListener('blur', () => {
  down.clear()
  pressedBuffer.clear()
  if (match.phase === 'fighting') match.setPaused(true)
})

function readInput(): InputState {
  const held = (a: string, b: string) => down.has(a) || down.has(b)
  const tap = (a: string, b: string) => pressedBuffer.has(a) || pressedBuffer.has(b)
  return {
    moveX: Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
    up: held('KeyW', 'ArrowUp'),
    down: held('KeyS', 'ArrowDown'),
    dash: tap('ShiftLeft', 'ShiftRight'),
    light: tap('KeyJ', 'KeyZ') || held('KeyJ', 'KeyZ'),
    heavy: tap('KeyK', 'KeyX') || held('KeyK', 'KeyX'),
    low: tap('KeyL', 'KeyC') || held('KeyL', 'KeyC'),
    special: tap('KeyU', 'Space') || held('KeyU', 'Space'),
  }
}

// Strictly read-only, frozen observation API (no setters, no teleport/HP mutators).
Object.defineProperty(window, '__FIGHTER_DEBUG__', {
  configurable: false,
  writable: false,
  value: Object.freeze({
    getState: () => Object.freeze({
      ...match.snapshot(),
      ...view.diagnostics(),
      muted: sound.muted,
      audio: sound.status,
    }),
  }),
})

syncPrefs()

function loop(now: number): void {
  requestAnimationFrame(loop)
  const dt = Math.max(0, Math.min(0.2, (now - lastTime) / 1000))
  lastTime = now
  accumulator += dt

  while (accumulator >= DT) {
    const input = readInput()
    match.step(input)
    pressedBuffer.clear()
    const events = match.consumeEvents()
    if (events.length > 0) {
      view.handleEvents(events)
      sound.handleEvents(events)
    }
    accumulator -= DT
  }

  const snap = match.snapshot()
  if (snap.phase === 'match_over' && !recordedMatchOver) {
    recordedMatchOver = true
    sessionStats.matches += 1
    if (snap.winnerSlot === 'p1') sessionStats.p1Wins += 1
    sessionStats.bestCombo = Math.max(sessionStats.bestCombo, snap.p1MaxCombo)
    saveStats(sessionStats)
  }

  view.render(snap, dt)
  hud.update(snap, dt)
}

requestAnimationFrame(loop)

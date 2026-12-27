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
const view = new View(document.getElementById('arena') as HTMLCanvasElement, config, frames, match.snapshot())
const hud = new Hud()
const sound = new Sound(config.arenaHalfWidth)

const down = new Set<string>()
// 6-frame (~100ms) input buffer so rapid combo presses during hitstop or move recovery are never swallowed!
type BufferedAction = 'dash' | 'light' | 'heavy' | 'low' | 'special'
const BUFFER_FRAMES = 6
const inputBuffer: Record<BufferedAction, number> = {
  dash: 0,
  light: 0,
  heavy: 0,
  low: 0,
  special: 0,
}

const controlCodes = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyZ', 'KeyX', 'KeyC',
  'KeyI', 'KeyE', 'Space', 'KeyH', 'KeyM', 'KeyQ', 'Escape', 'Enter',
])

let lastTime = performance.now()
let accumulator = 0
let recordedMatchOver = false

function clearBuffer(): void {
  inputBuffer.dash = 0
  inputBuffer.light = 0
  inputBuffer.heavy = 0
  inputBuffer.low = 0
  inputBuffer.special = 0
}

function syncPrefs(): void {
  hud.updatePreferences(sound.muted, view.high, view.hitboxesVisible)
  hud.updateSelection(match.p1Id, match.p2Id)
}

function startDuel(): void {
  sound.unlock()
  sound.playSelect()
  recordedMatchOver = false
  match.startMatch({ p1Id: match.p1Id, p2Id: match.p2Id, aiForP2: true })
  accumulator = 0
  lastTime = performance.now()
  down.clear()
  clearBuffer()
  syncPrefs()
}

function togglePause(): void {
  match.togglePause()
  down.clear()
  clearBuffer()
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
bindButton('resume', () => {
  sound.playSelect()
  togglePause()
})
bindButton('back-menu', () => {
  sound.playSelect()
  match.returnToMenu()
  recordedMatchOver = false
  syncPrefs()
})
bindButton('sound-btn', toggleMute)
bindButton('quality-btn', toggleQuality)
bindButton('hitbox-badge', toggleHitboxes)

for (const id of ['vanguard', 'striker'] as FighterId[]) {
  bindButton(`select-p1-${id}`, () => {
    sound.playSelect()
    match.selectCharacters(id, match.p2Id)
    syncPrefs()
  })
  bindButton(`select-p2-${id}`, () => {
    sound.playSelect()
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
  sound.unlock()
  down.add(e.code)

  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inputBuffer.dash = BUFFER_FRAMES
  if (e.code === 'KeyJ' || e.code === 'KeyZ') inputBuffer.light = BUFFER_FRAMES
  if (e.code === 'KeyK' || e.code === 'KeyX') inputBuffer.heavy = BUFFER_FRAMES
  if (e.code === 'KeyL' || e.code === 'KeyC') inputBuffer.low = BUFFER_FRAMES
  if (e.code === 'KeyU' || e.code === 'Space') inputBuffer.special = BUFFER_FRAMES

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
  clearBuffer()
  if (match.phase === 'fighting') match.setPaused(true)
})

function readInput(): InputState {
  const held = (a: string, b: string) => down.has(a) || down.has(b)
  return {
    moveX: Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
    up: held('KeyW', 'ArrowUp'),
    down: held('KeyS', 'ArrowDown'),
    dash: inputBuffer.dash > 0,
    light: inputBuffer.light > 0 || held('KeyJ', 'KeyZ'),
    heavy: inputBuffer.heavy > 0 || held('KeyK', 'KeyX'),
    low: inputBuffer.low > 0 || held('KeyL', 'KeyC'),
    special: inputBuffer.special > 0 || held('KeyU', 'Space'),
    guard: held('KeyI', 'KeyE'),
  }
}

function tickBufferAfterStep(prevState: string, prevMoveId: string | null, nextState: string, nextMoveId: string | null, frozen: boolean): void {
  // Consume the buffered trigger once a new action or cancel genuinely launches.
  if (nextState === 'attack' && (prevState !== 'attack' || prevMoveId !== nextMoveId) && nextMoveId) {
    if (nextMoveId === 'light') inputBuffer.light = 0
    if (nextMoveId === 'heavy') inputBuffer.heavy = 0
    if (nextMoveId === 'low') inputBuffer.low = 0
    if (nextMoveId === 'special') inputBuffer.special = 0
    if (nextMoveId === 'overhead') {
      inputBuffer.light = 0
      inputBuffer.heavy = 0
      inputBuffer.low = 0
    }
  }
  if ((nextState === 'dash_f' || nextState === 'dash_b') && prevState !== nextState) {
    inputBuffer.dash = 0
  }
  // Keep buffer alive during hitstop & super flash freezes!
  if (!frozen && !match.paused) {
    if (inputBuffer.dash > 0) inputBuffer.dash -= 1
    if (inputBuffer.light > 0) inputBuffer.light -= 1
    if (inputBuffer.heavy > 0) inputBuffer.heavy -= 1
    if (inputBuffer.low > 0) inputBuffer.low -= 1
    if (inputBuffer.special > 0) inputBuffer.special -= 1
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
    const prevState = match.p1.state
    const prevMoveId = match.p1.moveId
    const wasFrozen = match.hitstopFrames > 0 || match.superFlashFrames > 0
    const input = readInput()
    match.step(input)
    tickBufferAfterStep(prevState, prevMoveId, match.p1.state, match.p1.moveId, wasFrozen)
    const events = match.consumeEvents()
    if (events.length > 0) {
      view.handleEvents(events)
      hud.handleEvents(events)
      sound.handleEvents(events)
    }
    const landings = view.detectLandings(match.snapshot())
    for (const l of landings) sound.playLand(l.x)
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

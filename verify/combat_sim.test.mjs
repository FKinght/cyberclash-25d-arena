import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Match, neutralInput } from '../reference/dist-sim/match.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const arenaConfig = JSON.parse(readFileSync(join(root, 'assets/arena-config.json'), 'utf8'))
const frameData = JSON.parse(readFileSync(join(root, 'assets/frame-data.json'), 'utf8'))

const makeMatch = (opts = {}) => new Match(arenaConfig, frameData, { aiForP2: false, seed: 15212, ...opts })

function startFighting(match) {
  match.startMatch()
  for (let i = 0; i < arenaConfig.introFrames; i++) match.step(neutralInput(), neutralInput())
  assert.equal(match.phase, 'fighting')
}

function moveToDistance(match, targetDist) {
  let guard = 0
  while (Math.abs(match.p2.x - match.p1.x) > targetDist && guard < 180) {
    match.step({ ...neutralInput(), moveX: 1 }, { ...neutralInput(), moveX: -1 })
    guard++
  }
}

test('P01 shared arena-config and frame-data schema integrity', () => {
  assert.equal(arenaConfig.tickRate, 60)
  assert.equal(arenaConfig.roundsToWin, 2)
  assert.ok(arenaConfig.arenaHalfWidth >= 6 && arenaConfig.arenaHalfWidth <= 10)
  assert.deepEqual(Object.keys(frameData.fighters).sort(), ['striker', 'vanguard'])
  for (const spec of Object.values(frameData.fighters)) {
    assert.ok(spec.maxHp >= 800 && spec.maxHp <= 1300)
    assert.deepEqual(Object.keys(spec.moves).sort(), ['heavy', 'light', 'low', 'overhead', 'special'])
    for (const m of Object.values(spec.moves)) {
      assert.ok(m.startup > 0 && m.active > 0 && m.recovery > 0)
      assert.ok(m.damage > 0 && m.hitstun >= m.blockstun)
    }
  }
  assert.ok(frameData.fighters.vanguard.maxHp > frameData.fighters.striker.maxHp)
  assert.ok(frameData.fighters.striker.walkForwardSpeed > frameData.fighters.vanguard.walkForwardSpeed)
})

test('P02 exact startup/active/recovery frame counts for all moves', () => {
  for (const fighterId of ['vanguard', 'striker']) {
    const spec = frameData.fighters[fighterId]
    for (const moveId of ['light', 'heavy', 'low', 'special']) {
      const m = new Match(arenaConfig, frameData, { p1Id: fighterId, p2Id: 'striker', aiForP2: false })
      startFighting(m)
      if (moveId === 'special') m.p1.superMeter = 100
      const move = spec.moves[moveId]
      const trigger = { ...neutralInput(), [moveId]: true }
      const phases = []
      m.step(trigger, neutralInput())
      // Skip super flash freeze frames if special was activated.
      while (m.superFlashFrames > 0) m.step(neutralInput(), neutralInput())
      phases.push(m.p1.movePhase)
      const total = move.startup + move.active + move.recovery
      for (let f = 2; f <= total; f++) {
        m.step(neutralInput(), neutralInput())
        phases.push(m.p1.movePhase)
      }
      assert.equal(phases.filter(p => p === 'startup').length, move.startup, `${fighterId}.${moveId} startup`)
      assert.equal(phases.filter(p => p === 'active').length, move.active, `${fighterId}.${moveId} active`)
      assert.equal(phases.filter(p => p === 'recovery').length, move.recovery, `${fighterId}.${moveId} recovery`)
      m.step(neutralInput(), neutralInput())
      assert.equal(m.p1.state, 'idle', `${fighterId}.${moveId} returns to idle after recovery`)
    }
  }
})

test('P03 walk, crouch hurtbox compression, jump arc, dash burst and cooldown', () => {
  const m = makeMatch({ p1Id: 'striker', p2Id: 'vanguard' })
  startFighting(m)
  const startX = m.p1.x
  const standH = m.snapshot().p1.hurtbox.maxY - m.snapshot().p1.hurtbox.minY
  for (let i = 0; i < 15; i++) m.step({ ...neutralInput(), moveX: 1 }, neutralInput())
  assert.ok(m.p1.x > startX + 1.0, 'walk forward moves fighter right')

  m.step({ ...neutralInput(), down: true }, neutralInput())
  const crouchH = m.snapshot().p1.hurtbox.maxY - m.snapshot().p1.hurtbox.minY
  assert.ok(crouchH < standH * 0.72, 'crouch compresses hurtbox height')

  m.step({ ...neutralInput(), up: true }, neutralInput())
  assert.ok(m.p1.y > 0 && m.p1.vy > 0, 'jump launches fighter upward')
  let peakY = m.p1.y
  for (let i = 0; i < 65; i++) {
    m.step(neutralInput(), neutralInput())
    peakY = Math.max(peakY, m.p1.y)
  }
  assert.ok(peakY > 2.0 && m.p1.y === 0, 'jump arcs high and lands cleanly at y=0')

  const preDashX = m.p1.x
  m.step({ ...neutralInput(), moveX: 1, dash: true }, neutralInput())
  assert.equal(m.p1.state, 'dash_f')
  assert.ok(m.p1.dashCooldownFrames > 0)
  for (let i = 0; i < 10; i++) m.step(neutralInput(), neutralInput())
  assert.ok(m.p1.x > preDashX + 1.3, 'forward dash covers distance rapidly')
})

test('P04 arena wall clamping, pushbox separation, and jump-over auto-facing swap', () => {
  const m = makeMatch()
  startFighting(m)
  // Drive P1 hard to left wall.
  for (let i = 0; i < 200; i++) m.step({ ...neutralInput(), moveX: -1 }, neutralInput())
  assert.equal(m.p1.x, -arenaConfig.arenaHalfWidth)
  assert.equal(m.cornerWallHit, -1)

  // Reset cleanly and test jump-over facing swap.
  startFighting(m)
  moveToDistance(m, 1.3)
  assert.equal(m.p1.facing, 1)
  assert.equal(m.p2.facing, -1)
  // Jump P1 forward over P2.
  m.step({ ...neutralInput(), up: true, moveX: 1 }, neutralInput())
  for (let i = 0; i < 60; i++) m.step({ ...neutralInput(), moveX: 1 }, neutralInput())
  assert.ok(m.p1.x > m.p2.x, 'P1 crossed over to the right side of P2')
  m.step(neutralInput(), neutralInput())
  assert.equal(m.p1.facing, -1, 'P1 faces left after crossover')
  assert.equal(m.p2.facing, 1, 'P2 faces right after crossover')
})

test('P05 AABB hitbox/hurtbox collision hits on active frame and whiffs out of range', () => {
  const m = makeMatch()
  startFighting(m)
  const initialHp = m.p2.hp
  // Whiff test at spawn distance (5.4m).
  m.step({ ...neutralInput(), light: true }, neutralInput())
  for (let i = 0; i < 25; i++) m.step(neutralInput(), neutralInput())
  assert.equal(m.p2.hp, initialHp, 'attack whiffs when out of range')

  // Move into close range and confirm active frame lands exact damage.
  moveToDistance(m, 1.45)
  m.step({ ...neutralInput(), light: true }, neutralInput())
  let activeHitSeen = false
  for (let i = 0; i < 15; i++) {
    if (m.snapshot().p1.hitbox) activeHitSeen = true
    m.step(neutralInput(), neutralInput())
  }
  assert.ok(activeHitSeen, 'hitbox appears during active frames')
  assert.equal(m.p2.hp, initialHp - frameData.fighters.vanguard.moves.light.damage)
})

test('P06 standing guard blocks high/mid attacks with chip damage and blockstun', () => {
  const m = makeMatch()
  startFighting(m)
  moveToDistance(m, 1.45)
  const hpBefore = m.p2.hp
  // P2 holds right (away from P1) to stand-guard.
  m.step({ ...neutralInput(), heavy: true }, { ...neutralInput(), moveX: 1 })
  for (let i = 0; i < 25; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1 })
  const expectedChip = Math.round(frameData.fighters.vanguard.moves.heavy.damage * arenaConfig.chipDamageRatio)
  assert.equal(m.blocksLanded, 1)
  assert.equal(m.p2.hp, hpBefore - expectedChip)
  assert.equal(m.hitsLanded, 0)

  // Dedicated guard key blocks high/mid attacks while planted firmly.
  const mG = makeMatch()
  startFighting(mG)
  moveToDistance(mG, 1.45)
  mG.step({ ...neutralInput(), heavy: true }, { ...neutralInput(), guard: true })
  for (let i = 0; i < 25; i++) mG.step(neutralInput(), { ...neutralInput(), guard: true })
  assert.equal(mG.blocksLanded, 1, 'dedicated guard key blocks heavy mid strike')
  assert.equal(mG.hitsLanded, 0)
})

test('P07 low attack breaks standing guard and crouch guard blocks low attack', () => {
  const m1 = makeMatch()
  startFighting(m1)
  moveToDistance(m1, 1.45)
  m1.step({ ...neutralInput(), low: true }, { ...neutralInput(), moveX: 1 })
  for (let i = 0; i < 20; i++) m1.step(neutralInput(), { ...neutralInput(), moveX: 1 })
  assert.equal(m1.hitsLanded, 1, 'low attack breaks standing guard')
  assert.equal(m1.blocksLanded, 0)

  const m2 = makeMatch()
  startFighting(m2)
  moveToDistance(m2, 1.45)
  m2.step({ ...neutralInput(), low: true }, { ...neutralInput(), moveX: 1, down: true })
  for (let i = 0; i < 20; i++) m2.step(neutralInput(), { ...neutralInput(), moveX: 1, down: true })
  assert.equal(m2.blocksLanded, 1, 'crouch guard blocks low attack')
  assert.equal(m2.hitsLanded, 0)

  // Mid-blockstun switch from standing guard to crouch guard blocks follow-up low cancel.
  const m3 = makeMatch()
  startFighting(m3)
  moveToDistance(m3, 1.4)
  m3.step({ ...neutralInput(), light: true }, { ...neutralInput(), guard: true })
  let canceledLow = false
  for (let i = 0; i < 35; i++) {
    const p1In = m3.p1.moveHitRegistered && !canceledLow && m3.hitstopFrames === 0
      ? ((canceledLow = true), { ...neutralInput(), low: true })
      : neutralInput()
    const p2In = m3.blocksLanded >= 1
      ? { ...neutralInput(), guard: true, down: true }
      : { ...neutralInput(), guard: true }
    m3.step(p1In, p2In)
  }
  assert.ok(canceledLow, 'P1 canceled blocked light into low')
  assert.equal(m3.blocksLanded, 2, 'switching stand->crouch mid-blockstun blocks follow-up low')
  assert.equal(m3.hitsLanded, 0)
})

test('P08 aerial overhead breaks crouch guard and standing guard blocks overhead', () => {
  function runOverhead(defenderDown) {
    const m = makeMatch()
    startFighting(m)
    // Keep P2 backed near the right wall so standing walk-back does not leave jump-in range.
    for (let i = 0; i < 200; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1 })
    while (Math.abs(m.p2.x - m.p1.x) > 1.35) m.step({ ...neutralInput(), moveX: 1 }, neutralInput())
    m.step({ ...neutralInput(), up: true }, { ...neutralInput(), moveX: 1, down: defenderDown })
    for (let i = 0; i < 31; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1, down: defenderDown })
    m.step({ ...neutralInput(), light: true }, { ...neutralInput(), moveX: 1, down: defenderDown })
    for (let i = 0; i < 30; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1, down: defenderDown })
    return m
  }
  const vsCrouch = runOverhead(true)
  assert.equal(vsCrouch.hitsLanded, 1, 'aerial overhead breaks crouching guard')
  assert.equal(vsCrouch.blocksLanded, 0)

  const vsStand = runOverhead(false)
  assert.equal(vsStand.blocksLanded, 1, 'standing guard blocks aerial overhead')
  assert.equal(vsStand.hitsLanded, 0)
})

test('P09 hitstop freezes round timer and fighter positions cleanly', () => {
  const m = makeMatch()
  startFighting(m)
  moveToDistance(m, 1.4)
  m.step({ ...neutralInput(), heavy: true }, neutralInput())
  for (let i = 0; i < 25 && m.hitstopFrames === 0; i++) m.step(neutralInput(), neutralInput())
  assert.ok(m.hitstopFrames > 0, 'heavy hit triggers hitstop freeze')
  const frozenTimer = m.timerFrames
  const frozenP2X = m.p2.x
  m.step(neutralInput(), neutralInput())
  assert.equal(m.timerFrames, frozenTimer, 'round timer frozen during hitstop')
  assert.equal(m.p2.x, frozenP2X, 'position frozen during hitstop')
  while (m.hitstopFrames > 0) m.step(neutralInput(), neutralInput())
  m.step(neutralInput(), neutralInput())
  assert.ok(m.timerFrames < frozenTimer, 'timer resumes after hitstop')
})

test('P10 cancel-chain combo increments count and applies exact damage scaling', () => {
  const m = makeMatch({ p1Id: 'vanguard', p2Id: 'vanguard' })
  startFighting(m)
  moveToDistance(m, 1.35)
  const initialHp = m.p2.hp
  const lDmg = frameData.fighters.vanguard.moves.light.damage
  const hDmg = frameData.fighters.vanguard.moves.heavy.damage
  const expected = Math.round(lDmg * arenaConfig.comboScaling[0]) + Math.round(hDmg * arenaConfig.comboScaling[1])

  m.step({ ...neutralInput(), light: true }, neutralInput())
  let canceled = false
  for (let i = 0; i < 40; i++) {
    if (m.p1.moveHitRegistered && !canceled && m.hitstopFrames === 0) {
      m.step({ ...neutralInput(), heavy: true }, neutralInput())
      canceled = true
    } else {
      m.step(neutralInput(), neutralInput())
    }
  }
  assert.ok(canceled, 'light canceled into heavy')
  assert.equal(m.p1.maxComboReached, 2)
  assert.equal(m.p2.hp, initialHp - expected)
})

test('P11 corner pushback transfers recoil to attacker without wall clipping', () => {
  const m = makeMatch()
  startFighting(m)
  // Drive P2 all the way to the right wall, then walk only P1 into range.
  for (let i = 0; i < 200; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1 })
  while (Math.abs(m.p2.x - m.p1.x) > 1.35) m.step({ ...neutralInput(), moveX: 1 }, neutralInput())
  m.step({ ...neutralInput(), heavy: true }, neutralInput())
  let impactAttackerX = m.p1.x
  for (let i = 0; i < 35; i++) {
    const prevHits = m.hitsLanded
    m.step(neutralInput(), neutralInput())
    if (m.hitsLanded > prevHits) impactAttackerX = m.p1.x
  }
  assert.ok(m.p2.x <= arenaConfig.arenaHalfWidth, 'defender stays inside right wall')
  assert.ok(m.p1.x < impactAttackerX, 'attacker pushed back by corner recoil')
})

test('P12 super meter clamps to [0, 100] and blocks special below 100', () => {
  const m = makeMatch()
  startFighting(m)
  m.p1.superMeter = 99
  m.step({ ...neutralInput(), special: true }, neutralInput())
  assert.equal(m.supersUsed, 0)
  assert.notEqual(m.p1.moveId, 'special')
  // Spam light whiffs to verify meter caps strictly at 100.
  for (let i = 0; i < 25; i++) m.step({ ...neutralInput(), light: true }, neutralInput())
  assert.equal(m.p1.superMeter, 100)
})

test('P13 super overdrive spends 100 meter, triggers superFlash, and can chip-KO', () => {
  const m = makeMatch()
  startFighting(m)
  moveToDistance(m, 1.55)
  m.p1.superMeter = 100
  m.p2.hp = 15
  // P2 blocks, super chip should still KO!
  m.step({ ...neutralInput(), special: true }, { ...neutralInput(), moveX: 1 })
  assert.equal(m.p1.superMeter, 0)
  assert.equal(m.supersUsed, 1)
  assert.equal(m.superFlashFrames, arenaConfig.superFlashFrames)
  for (let i = 0; i < 60; i++) m.step(neutralInput(), { ...neutralInput(), moveX: 1 })
  assert.equal(m.p2.hp, 0)
  assert.equal(m.phase, 'round_over')
  assert.equal(m.p1Wins, 1)
})

test('P14 round intro locks inputs and round timeout picks higher HP ratio winner', () => {
  const m = makeMatch()
  m.startMatch()
  const sx = m.p1.x
  for (let i = 0; i < arenaConfig.introFrames - 1; i++) {
    m.step({ ...neutralInput(), moveX: 1, light: true }, neutralInput())
  }
  assert.equal(m.phase, 'round_intro')
  assert.equal(m.p1.x, sx, 'movement locked during intro')
  m.step(neutralInput(), neutralInput())
  assert.equal(m.phase, 'fighting')

  // Deal one light hit so P1 has higher HP ratio, then wait out timer.
  moveToDistance(m, 1.4)
  m.step({ ...neutralInput(), light: true }, neutralInput())
  for (let i = 0; i < 3650 && m.phase === 'fighting'; i++) m.step(neutralInput(), neutralInput())
  assert.equal(m.phase, 'round_over')
  assert.equal(m.roundHistory[0].reason, 'timeout')
  assert.equal(m.roundHistory[0].winner, 'p1')
})

test('P15 BO3 match completes at 2 wins and restarts cleanly', () => {
  const m = makeMatch()
  startFighting(m)
  for (let win = 0; win < 2; win++) {
    m.p2.hp = 10
    moveToDistance(m, 1.4)
    m.step({ ...neutralInput(), light: true }, neutralInput())
    while (m.phase === 'fighting' || m.phase === 'round_over') {
      m.step(neutralInput(), neutralInput())
    }
    if (win === 0) {
      assert.equal(m.phase, 'round_intro')
      for (let i = 0; i < arenaConfig.introFrames; i++) m.step(neutralInput(), neutralInput())
    }
  }
  assert.equal(m.phase, 'match_over')
  assert.equal(m.winnerSlot, 'p1')
  assert.equal(m.roundHistory.length, 2)

  m.startMatch()
  assert.equal(m.phase, 'round_intro')
  assert.equal(m.p1Wins, 0)
  assert.equal(m.p2Wins, 0)
  assert.equal(m.round, 1)
  assert.equal(m.p1.hp, m.p1.maxHp)
})

test('P16 pause freezes all match and fighter state while ignoring inputs', () => {
  const m = makeMatch()
  startFighting(m)
  m.togglePause()
  assert.equal(m.paused, true)
  const before = m.snapshot()
  for (let i = 0; i < 60; i++) m.step({ ...neutralInput(), moveX: 1, heavy: true }, neutralInput())
  assert.deepEqual(m.snapshot(), before)
  m.togglePause()
  m.step({ ...neutralInput(), moveX: 1 }, neutralInput())
  assert.ok(m.snapshot().p1.x > before.p1.x)
})

test('P17 reactive AI approaches, attacks, guards, and fires super at 100 meter', () => {
  const m = makeMatch({ aiForP2: true, seed: 4242 })
  startFighting(m)
  let p2Attacked = false
  let p2Blocked = false
  for (let i = 0; i < 600 && m.phase === 'fighting'; i++) {
    const p1In = i % 35 < 2 ? { ...neutralInput(), light: true } : { ...neutralInput(), moveX: i % 80 < 40 ? 1 : -1 }
    m.step(p1In)
    if (m.p2.state === 'attack') p2Attacked = true
    if (m.blocksLanded > 0) p2Blocked = true
  }
  assert.ok(p2Attacked, 'AI initiates attacks')
  assert.ok(p2Blocked || m.hitsLanded > 0, 'AI actively engages in combat')

  // Full meter AI should unleash Super when close.
  const m2 = makeMatch({ aiForP2: true, seed: 777 })
  startFighting(m2)
  moveToDistance(m2, 1.8)
  m2.p2.superMeter = 100
  for (let i = 0; i < 120 && m2.supersUsed === 0; i++) m2.step(neutralInput())
  assert.ok(m2.supersUsed >= 1, 'AI fires Super Overdrive when meter reaches 100')
})

test('P18 bit-exact determinism across two independent full match replays', () => {
  function runScripted() {
    const m = makeMatch({ aiForP2: true, seed: 20261227 })
    m.startMatch()
    for (let t = 0; t < 2400 && m.phase !== 'match_over'; t++) {
      const inp = {
        moveX: t % 60 < 36 ? 1 : t % 60 < 48 ? -1 : 0,
        up: t % 170 === 0,
        down: t % 95 >= 75 && t % 95 < 85,
        dash: t % 140 === 10,
        light: t % 28 === 0,
        heavy: t % 49 === 0,
        low: t % 63 === 0,
        special: m.p1.superMeter >= 100,
      }
      m.step(inp)
    }
    return m.snapshot()
  }
  assert.deepEqual(runScripted(), runScripted())
})

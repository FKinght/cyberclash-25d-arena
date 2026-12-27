import type {
  ActionState,
  ArenaConfig,
  CombatEvent,
  Facing,
  FighterId,
  FighterSlot,
  FighterSnapshot,
  FighterSpec,
  GuardKind,
  HitLevel,
  InputState,
  MoveId,
  MovePhase,
  MoveSpec,
} from './types.js'
import { computeHitbox, computeHurtbox } from './aabb.js'

export interface Fighter {
  slot: FighterSlot
  id: FighterId
  x: number
  y: number
  vx: number
  vy: number
  facing: Facing
  hp: number
  maxHp: number
  superMeter: number
  state: ActionState
  stateFrame: number
  moveId: MoveId | null
  movePhase: MovePhase
  moveFrame: number
  moveHitRegistered: boolean
  stunFrames: number
  hitFlashFrames: number
  dashCooldownFrames: number
  dashDir: Facing
  comboCount: number
  comboDamage: number
  comboScaling: number
  guardKind: GuardKind
  maxComboReached: number
}

export function createFighter(
  id: FighterId,
  spec: FighterSpec,
  slot: FighterSlot,
  x: number,
  facing: Facing,
  superMeter = 0,
): Fighter {
  return {
    slot,
    id,
    x,
    y: 0,
    vx: 0,
    vy: 0,
    facing,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    superMeter,
    state: 'idle',
    stateFrame: 0,
    moveId: null,
    movePhase: 'none',
    moveFrame: 0,
    moveHitRegistered: false,
    stunFrames: 0,
    hitFlashFrames: 0,
    dashCooldownFrames: 0,
    dashDir: facing,
    comboCount: 0,
    comboDamage: 0,
    comboScaling: 1,
    guardKind: 'none',
    maxComboReached: 0,
  }
}

export function canBlock(guardKind: GuardKind, hitLevel: HitLevel): boolean {
  if (guardKind === 'stand') {
    return hitLevel !== 'low'
  }
  if (guardKind === 'crouch') {
    return hitLevel !== 'overhead'
  }
  return false
}

export function getActiveMove(fighter: Fighter, spec: FighterSpec): MoveSpec | null {
  return fighter.moveId ? spec.moves[fighter.moveId] : null
}

function pickRequestedMove(fighter: Fighter, spec: FighterSpec, input: InputState): MoveId | null {
  const airborne = fighter.y > 0.001
  if (input.special && !airborne && fighter.superMeter >= spec.moves.special.meterCost) {
    return 'special'
  }
  if (airborne) {
    if (input.light || input.heavy || input.low) return 'overhead'
    return null
  }
  if (input.heavy) return 'heavy'
  if (input.low) return 'low'
  if (input.light) return 'light'
  return null
}

export function startMove(
  fighter: Fighter,
  spec: FighterSpec,
  moveId: MoveId,
  events: CombatEvent[],
): void {
  const move = spec.moves[moveId]
  fighter.state = 'attack'
  fighter.stateFrame = 0
  fighter.moveId = moveId
  fighter.moveFrame = 1
  fighter.movePhase = 'startup'
  fighter.moveHitRegistered = false
  fighter.guardKind = 'none'
  fighter.vx = fighter.facing * move.lungeSpeed
  if (move.meterCost > 0) {
    fighter.superMeter = Math.max(0, fighter.superMeter - move.meterCost)
    events.push({ type: 'super_activate', slot: fighter.slot, fighterId: fighter.id, x: fighter.x, y: fighter.y + 1.2 })
  }
  events.push({ type: 'swing', slot: fighter.slot, fighterId: fighter.id, moveId, x: fighter.x, y: fighter.y + 1.2 })
}

export function computeGuardIntent(fighter: Fighter, input: InputState): GuardKind {
  if (fighter.y > 0.001) return 'none'
  if (fighter.state === 'attack' || fighter.state === 'hitstun' || fighter.state === 'ko' || fighter.state === 'victory' || fighter.state === 'dash_f' || fighter.state === 'dash_b') {
    return 'none'
  }
  const holdingBack = fighter.facing === 1 ? input.moveX < -0.1 : input.moveX > 0.1
  if (!input.guard && !holdingBack) return 'none'
  return input.down ? 'crouch' : 'stand'
}

export function updateFighterState(
  fighter: Fighter,
  spec: FighterSpec,
  input: InputState,
  config: ArenaConfig,
  dt: number,
  events: CombatEvent[],
  attackerMeterGain: (gain: number) => void,
  opponentThreatening = false,
): { startedSuper: boolean } {
  let startedSuper = false
  fighter.stateFrame += 1
  if (fighter.hitFlashFrames > 0) fighter.hitFlashFrames -= 1
  if (fighter.dashCooldownFrames > 0) fighter.dashCooldownFrames -= 1

  if (fighter.state === 'ko' || fighter.state === 'victory') {
    fighter.guardKind = 'none'
    fighter.vx *= 0.84
    if (Math.abs(fighter.vx) < 0.05) fighter.vx = 0
    return { startedSuper }
  }

  // Handle hitstun / blockstun countdown and deceleration.
  if (fighter.state === 'hitstun' || fighter.state === 'blockstun') {
    fighter.stunFrames -= 1
    fighter.vx *= fighter.y > 0.001 ? 0.96 : 0.82
    if (Math.abs(fighter.vx) < 0.04) fighter.vx = 0
    if (fighter.state === 'blockstun') {
      // Allow switching between stand and crouch guard seamlessly mid-blockstring.
      const intent = computeGuardIntent(fighter, input)
      if (intent !== 'none') fighter.guardKind = intent
    } else {
      fighter.guardKind = 'none'
    }
    if (fighter.stunFrames <= 0 && fighter.y <= 0.001) {
      fighter.state = 'idle'
      fighter.stateFrame = 0
      fighter.guardKind = computeGuardIntent(fighter, input)
    }
  } else if (fighter.state === 'dash_f' || fighter.state === 'dash_b') {
    fighter.guardKind = 'none'
    const allowAttack = pickRequestedMove(fighter, spec, input)
    if (allowAttack && fighter.stateFrame >= 3) {
      startMove(fighter, spec, allowAttack, events)
      attackerMeterGain(config.meterGain.onWhiff)
      startedSuper = allowAttack === 'special'
    } else if (fighter.stateFrame >= spec.dashFrames) {
      fighter.state = 'idle'
      fighter.stateFrame = 0
      fighter.vx = 0
    } else {
      const progress = fighter.stateFrame / spec.dashFrames
      const factor = fighter.state === 'dash_f' ? 1.0 - progress * 0.35 : 0.82 * (1.0 - progress * 0.4)
      fighter.vx = fighter.dashDir * spec.dashSpeed * factor
    }
  } else if (fighter.state === 'attack') {
    fighter.guardKind = 'none'
    const move = getActiveMove(fighter, spec)!
    // Allow cancel chains on hit/block before advancing the current move frame.
    let canceled = false
    if (fighter.moveHitRegistered && move.cancelInto.length > 0) {
      const req = pickRequestedMove(fighter, spec, input)
      if (req && req !== move.id && move.cancelInto.includes(req)) {
        startMove(fighter, spec, req, events)
        if (req !== 'special') attackerMeterGain(config.meterGain.onWhiff)
        startedSuper = req === 'special'
        canceled = true
      }
    }

    if (!canceled) {
      const activeMove = getActiveMove(fighter, spec)!
      fighter.moveFrame += 1
      const total = activeMove.startup + activeMove.active + activeMove.recovery
      if (fighter.moveFrame <= activeMove.startup) {
        fighter.movePhase = 'startup'
        if (fighter.y <= 0.001) fighter.vx *= 0.88
      } else if (fighter.moveFrame <= activeMove.startup + activeMove.active) {
        fighter.movePhase = 'active'
        if (fighter.y <= 0.001) fighter.vx *= 0.78
      } else if (fighter.moveFrame <= total) {
        fighter.movePhase = 'recovery'
        if (fighter.y <= 0.001) fighter.vx *= 0.75
      } else {
        fighter.moveId = null
        fighter.movePhase = 'none'
        fighter.moveFrame = 0
        fighter.moveHitRegistered = false
        fighter.state = fighter.y > 0.001 ? 'jump' : input.down ? 'crouch' : 'idle'
        fighter.stateFrame = 0
        fighter.guardKind = computeGuardIntent(fighter, input)
      }
    }
  } else {
    // Neutral ground or air states: allow attack, jump, dash, crouch, walk.
    const requestedMove = pickRequestedMove(fighter, spec, input)
    if (requestedMove) {
      startMove(fighter, spec, requestedMove, events)
      if (requestedMove !== 'special') attackerMeterGain(config.meterGain.onWhiff)
      startedSuper = requestedMove === 'special'
    } else if (fighter.y <= 0.001) {
      if (input.dash && fighter.dashCooldownFrames <= 0) {
        const dir: Facing = input.moveX < -0.1 ? -1 : input.moveX > 0.1 ? 1 : fighter.facing
        const isForward = dir === fighter.facing
        fighter.state = isForward ? 'dash_f' : 'dash_b'
        fighter.stateFrame = 0
        fighter.dashDir = dir
        fighter.dashCooldownFrames = spec.dashCooldown
        fighter.vx = dir * spec.dashSpeed * (isForward ? 1.0 : 0.82)
        fighter.guardKind = 'none'
        events.push({ type: 'dash', slot: fighter.slot, direction: dir, x: fighter.x, y: fighter.y + 0.9 })
      } else if (input.up) {
        fighter.state = 'jump'
        fighter.stateFrame = 0
        fighter.vy = spec.jumpVelocity
        fighter.guardKind = 'none'
        const airDir = Math.sign(input.moveX)
        fighter.vx = airDir === 0
          ? 0
          : airDir * (airDir === fighter.facing ? spec.walkForwardSpeed : spec.walkBackwardSpeed)
        events.push({ type: 'jump', slot: fighter.slot, x: fighter.x, y: fighter.y })
      } else if (input.guard) {
        // Dedicated guard key plants feet firmly in braced stand or crouch shield stance.
        fighter.state = input.down ? 'crouch' : 'idle'
        fighter.vx = 0
        fighter.guardKind = input.down ? 'crouch' : 'stand'
      } else if (input.down) {
        fighter.state = 'crouch'
        fighter.vx = 0
        fighter.guardKind = computeGuardIntent(fighter, input)
      } else if (Math.abs(input.moveX) > 0.1) {
        const dir = Math.sign(input.moveX)
        const forward = dir === fighter.facing
        if (!forward && opponentThreatening) {
          // Proximity guard: brace behind shield instead of walking backward out of block.
          fighter.state = 'idle'
          fighter.vx = 0
          fighter.guardKind = 'stand'
        } else {
          fighter.state = forward ? 'walk_f' : 'walk_b'
          fighter.vx = dir * (forward ? spec.walkForwardSpeed : spec.walkBackwardSpeed)
          fighter.guardKind = forward ? 'none' : 'stand'
        }
      } else {
        fighter.state = 'idle'
        fighter.vx = 0
        fighter.guardKind = 'none'
      }
    } else {
      fighter.state = 'jump'
      fighter.guardKind = 'none'
    }
  }

  // Integrate velocity & gravity.
  fighter.x += fighter.vx * dt
  if (fighter.y > 0 || fighter.vy > 0) {
    fighter.y += fighter.vy * dt
    fighter.vy -= config.gravity * dt
    if (fighter.y <= 0) {
      fighter.y = 0
      fighter.vy = 0
      if (fighter.state === 'jump') {
        fighter.state = input.down ? 'crouch' : 'idle'
        fighter.stateFrame = 0
        fighter.vx = 0
        fighter.guardKind = computeGuardIntent(fighter, input)
      } else if (fighter.state === 'attack' && fighter.moveId === 'overhead') {
        // Landing cancels remaining aerial overhead recovery cleanly.
        fighter.moveId = null
        fighter.movePhase = 'none'
        fighter.moveFrame = 0
        fighter.moveHitRegistered = false
        fighter.state = input.down ? 'crouch' : 'idle'
        fighter.stateFrame = 0
        fighter.vx = 0
        fighter.guardKind = computeGuardIntent(fighter, input)
      }
    }
  }

  return { startedSuper }
}

export function snapshotFighter(fighter: Fighter, spec: FighterSpec): FighterSnapshot {
  const move = getActiveMove(fighter, spec)
  const hurtbox = computeHurtbox(fighter, spec)
  const hitbox = computeHitbox(fighter, move)
  return Object.freeze({
    slot: fighter.slot,
    id: fighter.id,
    name: spec.name,
    codename: spec.codename,
    x: Number(fighter.x.toFixed(4)),
    y: Number(fighter.y.toFixed(4)),
    vx: Number(fighter.vx.toFixed(4)),
    vy: Number(fighter.vy.toFixed(4)),
    facing: fighter.facing,
    hp: fighter.hp,
    maxHp: fighter.maxHp,
    superMeter: fighter.superMeter,
    state: fighter.state,
    stateFrame: fighter.stateFrame,
    moveId: fighter.moveId,
    movePhase: fighter.movePhase,
    moveFrame: fighter.moveFrame,
    moveHitRegistered: fighter.moveHitRegistered,
    stunFrames: fighter.stunFrames,
    hitFlashFrames: fighter.hitFlashFrames,
    dashCooldownFrames: fighter.dashCooldownFrames,
    comboCount: fighter.comboCount,
    comboDamage: fighter.comboDamage,
    comboScaling: Number(fighter.comboScaling.toFixed(3)),
    guardKind: fighter.guardKind,
    hurtbox: Object.freeze({ ...hurtbox }),
    hitbox: hitbox ? Object.freeze({ ...hitbox }) : null,
  })
}

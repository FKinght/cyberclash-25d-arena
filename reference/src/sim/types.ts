export type FighterId = 'vanguard' | 'striker'
export type FighterSlot = 'p1' | 'p2'
export type Facing = 1 | -1
export type HitLevel = 'high' | 'mid' | 'low' | 'overhead'
export type MoveId = 'light' | 'heavy' | 'low' | 'overhead' | 'special'
export type MovePhase = 'none' | 'startup' | 'active' | 'recovery'
export type GuardKind = 'none' | 'stand' | 'crouch'

export type ActionState =
  | 'idle'
  | 'walk_f'
  | 'walk_b'
  | 'crouch'
  | 'jump'
  | 'dash_f'
  | 'dash_b'
  | 'attack'
  | 'hitstun'
  | 'blockstun'
  | 'ko'
  | 'victory'

export type MatchPhase = 'menu' | 'round_intro' | 'fighting' | 'round_over' | 'match_over'

export interface BoxSpec {
  offsetX: number
  offsetY: number
  halfW: number
  halfH: number
}

export interface AABB {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export interface MoveSpec {
  id: MoveId
  label: string
  startup: number
  active: number
  recovery: number
  damage: number
  hitLevel: HitLevel
  hitstun: number
  blockstun: number
  hitstop: number
  knockback: number
  airKnockbackY: number
  meterCost: number
  lungeSpeed: number
  hitbox: BoxSpec
  cancelInto: MoveId[]
}

export interface FighterSpec {
  id: FighterId
  name: string
  codename: string
  title: string
  maxHp: number
  walkForwardSpeed: number
  walkBackwardSpeed: number
  dashSpeed: number
  dashFrames: number
  dashCooldown: number
  jumpVelocity: number
  hurtbox: {
    stand: BoxSpec
    crouch: BoxSpec
    air: BoxSpec
  }
  moves: Record<MoveId, MoveSpec>
}

export interface FrameDataSpec {
  version: number
  fighters: Record<FighterId, FighterSpec>
}

export interface ArenaConfig {
  version: number
  tickRate: number
  arenaHalfWidth: number
  spawnDistance: number
  pushboxMinSeparation: number
  gravity: number
  roundSeconds: number
  roundsToWin: number
  introFrames: number
  roundEndFrames: number
  maxSuperMeter: number
  superCost: number
  superFlashFrames: number
  meterGain: {
    onHit: number
    onHurt: number
    onBlock: number
    onWhiff: number
  }
  chipDamageRatio: number
  comboScaling: number[]
  camera: {
    minDist: number
    maxDist: number
    baseY: number
    lookY: number
    fov: number
    xClamp: number
  }
}

export interface InputState {
  moveX: number
  up: boolean
  down: boolean
  dash: boolean
  light: boolean
  heavy: boolean
  low: boolean
  special: boolean
  guard?: boolean
}

export type CombatEvent =
  | { type: 'round_start'; round: number }
  | { type: 'fight'; round: number }
  | { type: 'swing'; slot: FighterSlot; fighterId: FighterId; moveId: MoveId; x: number; y: number }
  | {
      type: 'hit'
      attacker: FighterSlot
      defender: FighterSlot
      moveId: MoveId
      damage: number
      comboCount: number
      x: number
      y: number
      isSuper: boolean
      isHeavy: boolean
    }
  | {
      type: 'block'
      attacker: FighterSlot
      defender: FighterSlot
      moveId: MoveId
      chipDamage: number
      x: number
      y: number
      isSuper: boolean
    }
  | { type: 'dash'; slot: FighterSlot; direction: 1 | -1; x: number; y: number }
  | { type: 'jump'; slot: FighterSlot; x: number; y: number }
  | { type: 'super_activate'; slot: FighterSlot; fighterId: FighterId; x: number; y: number }
  | { type: 'ko'; winner: FighterSlot | 'draw'; x: number; y: number }
  | { type: 'time_over'; winner: FighterSlot | 'draw' }
  | { type: 'match_over'; winner: FighterSlot | 'draw' }

export interface FighterSnapshot {
  slot: FighterSlot
  id: FighterId
  name: string
  codename: string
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
  comboCount: number
  comboDamage: number
  comboScaling: number
  guardKind: GuardKind
  hurtbox: AABB
  hitbox: AABB | null
}

export interface RoundRecord {
  round: number
  winner: FighterSlot | 'draw'
  reason: 'ko' | 'timeout'
  p1Hp: number
  p2Hp: number
  durationFrames: number
}

export interface MatchSnapshot {
  phase: MatchPhase
  paused: boolean
  round: number
  roundsToWin: number
  timerFrames: number
  timerSeconds: number
  ticks: number
  hitstopFrames: number
  superFlashFrames: number
  superFlashSlot: FighterSlot | null
  p1Wins: number
  p2Wins: number
  winnerSlot: FighterSlot | 'draw' | null
  maxCombo: number
  p1MaxCombo: number
  p2MaxCombo: number
  hitsLanded: number
  blocksLanded: number
  supersUsed: number
  p1: FighterSnapshot
  p2: FighterSnapshot
  roundHistory: RoundRecord[]
  cornerWallHit: -1 | 0 | 1
}

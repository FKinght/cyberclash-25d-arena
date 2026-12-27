import type {
  ArenaConfig,
  CombatEvent,
  FighterId,
  FighterSlot,
  FrameDataSpec,
  InputState,
  MatchPhase,
  MatchSnapshot,
  RoundRecord,
} from './types.js'
import { aabbIntersects, aabbOverlapCenter, computeHitbox, computeHurtbox } from './aabb.js'
import { canBlock, createFighter, getActiveMove, snapshotFighter, updateFighterState, type Fighter } from './fighter.js'
import { createRng, decideAiInput, type Rng } from './ai.js'

export const DT = 1 / 60

export function neutralInput(): InputState {
  return {
    moveX: 0,
    up: false,
    down: false,
    dash: false,
    light: false,
    heavy: false,
    low: false,
    special: false,
    guard: false,
  }
}

export interface MatchOptions {
  p1Id?: FighterId
  p2Id?: FighterId
  aiForP2?: boolean
  seed?: number
}

export class Match {
  readonly config: ArenaConfig
  readonly frameData: FrameDataSpec

  phase: MatchPhase = 'menu'
  paused = false
  round = 1
  timerFrames: number
  ticks = 0
  roundElapsedFrames = 0
  hitstopFrames = 0
  superFlashFrames = 0
  superFlashSlot: FighterSlot | null = null
  phaseFrames = 0
  p1Wins = 0
  p2Wins = 0
  winnerSlot: FighterSlot | 'draw' | null = null
  roundHistory: RoundRecord[] = []
  hitsLanded = 0
  blocksLanded = 0
  supersUsed = 0
  cornerWallHit: -1 | 0 | 1 = 0

  p1Id: FighterId
  p2Id: FighterId
  aiForP2: boolean
  seed: number
  p1!: Fighter
  p2!: Fighter
  events: CombatEvent[] = []
  private rng: Rng

  constructor(config: ArenaConfig, frameData: FrameDataSpec, options: MatchOptions = {}) {
    this.config = config
    this.frameData = frameData
    this.p1Id = options.p1Id ?? 'vanguard'
    this.p2Id = options.p2Id ?? 'striker'
    this.aiForP2 = options.aiForP2 ?? true
    this.seed = options.seed ?? 15212
    this.rng = createRng(this.seed)
    this.timerFrames = config.roundSeconds * config.tickRate
    this.spawnFighters(false)
  }

  private spawnFighters(preserveMeter: boolean): void {
    const halfSpawn = this.config.spawnDistance * 0.5
    const p1Meter = preserveMeter && this.p1 ? this.p1.superMeter : 0
    const p2Meter = preserveMeter && this.p2 ? this.p2.superMeter : 0
    this.p1 = createFighter(this.p1Id, this.frameData.fighters[this.p1Id], 'p1', -halfSpawn, 1, p1Meter)
    this.p2 = createFighter(this.p2Id, this.frameData.fighters[this.p2Id], 'p2', halfSpawn, -1, p2Meter)
    this.cornerWallHit = 0
  }

  selectCharacters(p1Id: FighterId, p2Id: FighterId): void {
    if (this.phase !== 'menu' && this.phase !== 'match_over') return
    this.p1Id = p1Id
    this.p2Id = p2Id
    this.spawnFighters(false)
  }

  startMatch(options?: { p1Id?: FighterId; p2Id?: FighterId; aiForP2?: boolean; seed?: number }): void {
    if (options?.p1Id) this.p1Id = options.p1Id
    if (options?.p2Id) this.p2Id = options.p2Id
    if (options?.aiForP2 !== undefined) this.aiForP2 = options.aiForP2
    if (options?.seed !== undefined) this.seed = options.seed
    this.rng = createRng(this.seed)
    this.paused = false
    this.round = 1
    this.p1Wins = 0
    this.p2Wins = 0
    this.winnerSlot = null
    this.roundHistory = []
    this.hitsLanded = 0
    this.blocksLanded = 0
    this.supersUsed = 0
    this.ticks = 0
    this.startRound(false)
  }

  returnToMenu(): void {
    this.paused = false
    this.phase = 'menu'
    this.round = 1
    this.p1Wins = 0
    this.p2Wins = 0
    this.winnerSlot = null
    this.roundHistory = []
    this.hitsLanded = 0
    this.blocksLanded = 0
    this.supersUsed = 0
    this.hitstopFrames = 0
    this.superFlashFrames = 0
    this.superFlashSlot = null
    this.timerFrames = this.config.roundSeconds * this.config.tickRate
    this.spawnFighters(false)
  }

  private startRound(preserveMeter: boolean): void {
    this.phase = 'round_intro'
    this.phaseFrames = this.config.introFrames
    this.roundElapsedFrames = 0
    this.timerFrames = this.config.roundSeconds * this.config.tickRate
    this.hitstopFrames = 0
    this.superFlashFrames = 0
    this.superFlashSlot = null
    this.spawnFighters(preserveMeter)
    this.events.push({ type: 'round_start', round: this.round })
  }

  togglePause(): boolean {
    if (this.phase === 'menu' || this.phase === 'match_over') return this.paused
    this.paused = !this.paused
    return this.paused
  }

  setPaused(next: boolean): void {
    if (this.phase === 'menu' || this.phase === 'match_over') return
    this.paused = next
  }

  consumeEvents(): CombatEvent[] {
    if (this.events.length === 0) return []
    const out = this.events
    this.events = []
    return out
  }

  private addMeter(fighter: Fighter, amount: number): void {
    fighter.superMeter = Math.min(this.config.maxSuperMeter, Math.max(0, fighter.superMeter + amount))
  }

  private getComboScaling(comboCount: number): number {
    const curve = this.config.comboScaling
    const idx = Math.max(0, Math.min(curve.length - 1, comboCount - 1))
    return curve[idx]
  }

  step(p1Input: InputState, p2Input?: InputState): void {
    if (this.paused || this.phase === 'menu' || this.phase === 'match_over') return

    this.ticks += 1

    if (this.phase === 'round_intro') {
      this.phaseFrames -= 1
      if (this.phaseFrames <= 0) {
        this.phase = 'fighting'
        this.events.push({ type: 'fight', round: this.round })
      }
      return
    }

    if (this.phase === 'round_over') {
      this.phaseFrames -= 1
      const p1Spec = this.frameData.fighters[this.p1Id]
      const p2Spec = this.frameData.fighters[this.p2Id]
      const idle = neutralInput()
      updateFighterState(this.p1, p1Spec, idle, this.config, DT, [], () => {})
      updateFighterState(this.p2, p2Spec, idle, this.config, DT, [], () => {})
      this.clampArenaWalls()
      if (this.phaseFrames <= 0) {
        if (this.p1Wins >= this.config.roundsToWin || this.p2Wins >= this.config.roundsToWin) {
          this.phase = 'match_over'
          this.winnerSlot = this.p1Wins >= this.config.roundsToWin ? 'p1' : 'p2'
          this.events.push({ type: 'match_over', winner: this.winnerSlot })
        } else {
          this.round += 1
          this.startRound(true)
        }
      }
      return
    }

    // Super flash cinematic freeze.
    if (this.superFlashFrames > 0) {
      this.superFlashFrames -= 1
      if (this.superFlashFrames === 0) this.superFlashSlot = null
      return
    }

    // Hitstop impact freeze.
    if (this.hitstopFrames > 0) {
      this.hitstopFrames -= 1
      return
    }

    this.roundElapsedFrames += 1
    if (this.timerFrames > 0) this.timerFrames -= 1

    const p1Spec = this.frameData.fighters[this.p1Id]
    const p2Spec = this.frameData.fighters[this.p2Id]
    const effectiveP2Input = p2Input ?? (this.aiForP2
      ? decideAiInput(this.p2, this.p1, p2Spec, p1Spec, this.rng)
      : neutralInput())

    // Update facing when grounded in neutral/crouch/walk states before moving.
    this.updateFacing(this.p1, this.p2)
    this.updateFacing(this.p2, this.p1)

    // Compute proximity guard threat window so holding Back braces behind shield.
    const distX = Math.abs(this.p2.x - this.p1.x)
    const p1Threatened = this.p2.state === 'attack' && distX <= 3.3
    const p2Threatened = this.p1.state === 'attack' && distX <= 3.3

    const p1Res = updateFighterState(
      this.p1,
      p1Spec,
      p1Input,
      this.config,
      DT,
      this.events,
      gain => this.addMeter(this.p1, gain),
      p1Threatened,
    )
    const p2Res = updateFighterState(
      this.p2,
      p2Spec,
      effectiveP2Input,
      this.config,
      DT,
      this.events,
      gain => this.addMeter(this.p2, gain),
      p2Threatened,
    )

    if (p1Res.startedSuper || p2Res.startedSuper) {
      this.supersUsed += (p1Res.startedSuper ? 1 : 0) + (p2Res.startedSuper ? 1 : 0)
      this.superFlashFrames = this.config.superFlashFrames
      this.superFlashSlot = p1Res.startedSuper ? 'p1' : 'p2'
      return
    }

    this.separatePushboxes()
    this.clampArenaWalls()
    this.resolveAttacks()

    // Reset combo counter once defender exits hitstun.
    if (this.p1.state !== 'hitstun' && this.p1.state !== 'ko') {
      this.p2.comboCount = 0
      this.p2.comboDamage = 0
      this.p2.comboScaling = 1
    }
    if (this.p2.state !== 'hitstun' && this.p2.state !== 'ko') {
      this.p1.comboCount = 0
      this.p1.comboDamage = 0
      this.p1.comboScaling = 1
    }

    // Check KO or round timeout.
    if (this.p1.hp <= 0 || this.p2.hp <= 0) {
      this.finishRound('ko')
    } else if (this.timerFrames <= 0) {
      this.finishRound('timeout')
    }
  }

  private updateFacing(self: Fighter, opponent: Fighter): void {
    if (self.y > 0.001) return
    if (self.state === 'idle' || self.state === 'walk_f' || self.state === 'walk_b' || self.state === 'crouch') {
      if (opponent.x > self.x + 0.02) self.facing = 1
      else if (opponent.x < self.x - 0.02) self.facing = -1
    }
  }

  private separatePushboxes(): void {
    const verticalOverlap = Math.abs(this.p1.y - this.p2.y) < 1.35
    if (!verticalOverlap) return
    const minSep = this.config.pushboxMinSeparation
    const dist = this.p2.x - this.p1.x
    const absDist = Math.abs(dist)
    if (absDist < minSep) {
      const push = (minSep - absDist) * 0.5
      const dir = dist >= 0 ? 1 : -1
      this.p1.x -= dir * push
      this.p2.x += dir * push
    }
  }

  private clampArenaWalls(): void {
    const limit = this.config.arenaHalfWidth
    this.cornerWallHit = 0
    if (this.p1.x < -limit) {
      this.p1.x = -limit
      this.cornerWallHit = -1
    } else if (this.p1.x > limit) {
      this.p1.x = limit
      this.cornerWallHit = 1
    }
    if (this.p2.x < -limit) {
      this.p2.x = -limit
      this.cornerWallHit = -1
    } else if (this.p2.x > limit) {
      this.p2.x = limit
      this.cornerWallHit = 1
    }
  }

  private resolveAttacks(): void {
    const p1Spec = this.frameData.fighters[this.p1Id]
    const p2Spec = this.frameData.fighters[this.p2Id]

    // Snapshot hit checks simultaneously before applying damage so trades work fairly.
    const p1Move = getActiveMove(this.p1, p1Spec)
    const p2Move = getActiveMove(this.p2, p2Spec)
    const p1Hitbox = this.p1.moveHitRegistered ? null : computeHitbox(this.p1, p1Move)
    const p2Hitbox = this.p2.moveHitRegistered ? null : computeHitbox(this.p2, p2Move)
    const p1Hurtbox = computeHurtbox(this.p1, p1Spec)
    const p2Hurtbox = computeHurtbox(this.p2, p2Spec)

    const p1Connects = Boolean(p1Hitbox && p1Move && aabbIntersects(p1Hitbox, p2Hurtbox))
    const p2Connects = Boolean(p2Hitbox && p2Move && aabbIntersects(p2Hitbox, p1Hurtbox))

    if (p1Connects && p1Hitbox && p1Move) {
      const contact = aabbOverlapCenter(p1Hitbox, p2Hurtbox)
      this.applyHit(this.p1, this.p2, p1Move, contact.x, contact.y)
    }
    if (p2Connects && p2Hitbox && p2Move) {
      const contact = aabbOverlapCenter(p2Hitbox, p1Hurtbox)
      this.applyHit(this.p2, this.p1, p2Move, contact.x, contact.y)
    }
  }

  private applyHit(
    attacker: Fighter,
    defender: Fighter,
    move: NonNullable<ReturnType<typeof getActiveMove>>,
    contactX: number,
    contactY: number,
  ): void {
    attacker.moveHitRegistered = true
    const isSuper = move.id === 'special'
    const isHeavy = move.id === 'heavy' || isSuper
    const blocked = canBlock(defender.guardKind, move.hitLevel)

    if (blocked) {
      const chip = Math.max(1, Math.round(move.damage * this.config.chipDamageRatio))
      const nextHp = defender.hp - chip
      defender.hp = isSuper ? Math.max(0, nextHp) : Math.max(1, nextHp)
      defender.state = 'blockstun'
      defender.stateFrame = 0
      defender.stunFrames = move.blockstun
      defender.hitFlashFrames = 4
      this.applyKnockback(attacker, defender, move.knockback * 0.65)
      this.addMeter(attacker, this.config.meterGain.onBlock)
      this.addMeter(defender, Math.round(this.config.meterGain.onBlock * 0.8))
      this.hitstopFrames = Math.max(this.hitstopFrames, Math.max(2, move.hitstop - 2))
      this.blocksLanded += 1
      this.events.push({
        type: 'block',
        attacker: attacker.slot,
        defender: defender.slot,
        moveId: move.id,
        chipDamage: chip,
        x: contactX,
        y: contactY,
        isSuper,
      })
      return
    }

    // Unblocked clean hit -> increment combo and apply exact combo scaling.
    attacker.comboCount = defender.state === 'hitstun' ? attacker.comboCount + 1 : 1
    attacker.maxComboReached = Math.max(attacker.maxComboReached, attacker.comboCount)
    const scaling = this.getComboScaling(attacker.comboCount)
    attacker.comboScaling = scaling
    const damage = Math.max(1, Math.round(move.damage * scaling))
    attacker.comboDamage += damage

    defender.hp = Math.max(0, defender.hp - damage)
    defender.state = 'hitstun'
    defender.stateFrame = 0
    defender.moveId = null
    defender.movePhase = 'none'
    defender.moveFrame = 0
    defender.moveHitRegistered = false
    defender.guardKind = 'none'
    defender.stunFrames = move.hitstun
    defender.hitFlashFrames = 7

    if (defender.y > 0.001 || isSuper) {
      defender.vy = Math.max(defender.vy, move.airKnockbackY)
      if (isSuper && defender.y <= 0.001) defender.y = 0.02
    }
    this.applyKnockback(attacker, defender, move.knockback)
    this.addMeter(attacker, isSuper ? 0 : this.config.meterGain.onHit)
    this.addMeter(defender, this.config.meterGain.onHurt)
    this.hitstopFrames = Math.max(this.hitstopFrames, move.hitstop)
    this.hitsLanded += 1
    this.events.push({
      type: 'hit',
      attacker: attacker.slot,
      defender: defender.slot,
      moveId: move.id,
      damage,
      comboCount: attacker.comboCount,
      x: contactX,
      y: contactY,
      isSuper,
      isHeavy,
    })
  }

  private applyKnockback(attacker: Fighter, defender: Fighter, speed: number): void {
    const pushDir = attacker.facing
    const limit = this.config.arenaHalfWidth
    defender.vx = pushDir * speed
    const atWall = (pushDir > 0 && defender.x >= limit - 0.12) || (pushDir < 0 && defender.x <= -limit + 0.12)
    if (atWall) {
      // Corner pushback transfers recoil to attacker so defender never clips outside arena.
      attacker.vx = -pushDir * speed * 0.85
      this.cornerWallHit = pushDir > 0 ? 1 : -1
    }
  }

  private finishRound(reason: 'ko' | 'timeout'): void {
    let winner: FighterSlot | 'draw'
    if (reason === 'ko') {
      if (this.p1.hp <= 0 && this.p2.hp <= 0) winner = 'draw'
      else winner = this.p1.hp > 0 ? 'p1' : 'p2'
    } else {
      const r1 = this.p1.hp / this.p1.maxHp
      const r2 = this.p2.hp / this.p2.maxHp
      if (Math.abs(r1 - r2) < 1e-6) winner = 'draw'
      else winner = r1 > r2 ? 'p1' : 'p2'
    }

    if (winner === 'p1') {
      this.p1Wins += 1
      this.p1.state = 'victory'
      if (reason === 'ko') this.p2.state = 'ko'
    } else if (winner === 'p2') {
      this.p2Wins += 1
      this.p2.state = 'victory'
      if (reason === 'ko') this.p1.state = 'ko'
    } else if (reason === 'ko') {
      this.p1.state = 'ko'
      this.p2.state = 'ko'
    }

    this.roundHistory.push({
      round: this.round,
      winner,
      reason,
      p1Hp: this.p1.hp,
      p2Hp: this.p2.hp,
      durationFrames: this.roundElapsedFrames,
    })

    this.phase = 'round_over'
    this.phaseFrames = this.config.roundEndFrames
    this.events.push(
      reason === 'ko'
        ? { type: 'ko', winner, x: (this.p1.x + this.p2.x) * 0.5, y: 1.2 }
        : { type: 'time_over', winner },
    )
  }

  snapshot(): MatchSnapshot {
    const p1Spec = this.frameData.fighters[this.p1Id]
    const p2Spec = this.frameData.fighters[this.p2Id]
    const p1Snap = snapshotFighter(this.p1, p1Spec)
    const p2Snap = snapshotFighter(this.p2, p2Spec)
    return Object.freeze({
      phase: this.phase,
      paused: this.paused,
      round: this.round,
      roundsToWin: this.config.roundsToWin,
      timerFrames: this.timerFrames,
      timerSeconds: Number((this.timerFrames / this.config.tickRate).toFixed(2)),
      ticks: this.ticks,
      hitstopFrames: this.hitstopFrames,
      superFlashFrames: this.superFlashFrames,
      superFlashSlot: this.superFlashSlot,
      p1Wins: this.p1Wins,
      p2Wins: this.p2Wins,
      winnerSlot: this.winnerSlot,
      maxCombo: Math.max(this.p1.maxComboReached, this.p2.maxComboReached),
      p1MaxCombo: this.p1.maxComboReached,
      p2MaxCombo: this.p2.maxComboReached,
      hitsLanded: this.hitsLanded,
      blocksLanded: this.blocksLanded,
      supersUsed: this.supersUsed,
      p1: p1Snap,
      p2: p2Snap,
      roundHistory: this.roundHistory.map(r => Object.freeze({ ...r })),
      cornerWallHit: this.cornerWallHit,
    })
  }
}

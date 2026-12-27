import type { FighterSpec, InputState } from './types.js'
import type { Fighter } from './fighter.js'

export interface Rng {
  next(): number
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
  }
}

export function decideAiInput(
  self: Fighter,
  opponent: Fighter,
  selfSpec: FighterSpec,
  oppSpec: FighterSpec,
  rng: Rng,
): InputState {
  const input: InputState = {
    moveX: 0,
    up: false,
    down: false,
    dash: false,
    light: false,
    heavy: false,
    low: false,
    special: false,
  }

  if (self.state === 'ko' || self.state === 'victory') return input

  const dx = Math.abs(opponent.x - self.x)
  const forward = self.facing
  const back = -self.facing

  // Cancel-chain offense when an attack already connected.
  if (self.state === 'attack' && self.moveHitRegistered && self.moveId) {
    const move = selfSpec.moves[self.moveId]
    if (self.superMeter >= selfSpec.moves.special.meterCost && move.cancelInto.includes('special')) {
      input.special = true
      return input
    }
    if (move.cancelInto.includes('heavy') && rng.next() < 0.65) {
      input.heavy = true
      return input
    }
    if (move.cancelInto.includes('low') && rng.next() < 0.35) {
      input.low = true
      return input
    }
    return input
  }

  // Reactive defense against close-range incoming attacks.
  if (opponent.state === 'attack' && (opponent.movePhase === 'startup' || opponent.movePhase === 'active') && dx <= 2.75) {
    const oppMove = opponent.moveId ? oppSpec.moves[opponent.moveId] : null
    if (oppMove && rng.next() < 0.42) {
      input.moveX = back
      if (oppMove.hitLevel === 'low') {
        input.down = true
      }
      return input
    }
  }

  // Super finisher opportunity when meter is full.
  if (self.y <= 0.001 && self.superMeter >= selfSpec.moves.special.meterCost && dx <= 2.65 && rng.next() < 0.14) {
    input.special = true
    return input
  }

  // Approach from long/mid distance.
  if (dx > 2.35) {
    input.moveX = forward
    if (dx > 4.2 && self.dashCooldownFrames <= 0 && rng.next() < 0.08) {
      input.dash = true
    } else if (dx > 2.8 && dx < 4.0 && self.y <= 0.001 && rng.next() < 0.015) {
      input.up = true
    }
    return input
  }

  // Airborne attack attempt.
  if (self.y > 0.001) {
    if (dx <= 2.15 && self.vy < 4.5 && rng.next() < 0.25) {
      input.heavy = true
    }
    return input
  }

  // Close-range offensive cadence & balanced footsie mixup (~48% light, ~32% heavy, ~20% low).
  if (dx <= 1.98) {
    const roll = rng.next()
    if (roll < 0.056) {
      input.light = true
    } else if (roll < 0.094) {
      input.heavy = true
    } else if (roll < 0.118) {
      input.low = true
    } else if (roll < 0.185) {
      input.moveX = back
    } else if (roll < 0.285) {
      input.moveX = forward
    } else if (roll < 0.34) {
      input.down = true
      input.moveX = back
    }
    return input
  }

  // Mid-range footsies (1.98..2.35).
  const footsie = rng.next()
  if (footsie < 0.62) {
    input.moveX = forward
  } else if (footsie < 0.80) {
    input.moveX = back
  } else if (footsie < 0.84) {
    input.low = true
  } else if (footsie < 0.87) {
    input.heavy = true
  }
  return input
}

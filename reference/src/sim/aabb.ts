import type { AABB, BoxSpec, FighterSpec, MoveSpec } from './types.js'
import type { Fighter } from './fighter.js'

function projectBox(x: number, y: number, facing: 1 | -1, box: BoxSpec): AABB {
  const centerX = x + box.offsetX * facing
  const centerY = y + box.offsetY
  return {
    minX: centerX - box.halfW,
    maxX: centerX + box.halfW,
    minY: centerY - box.halfH,
    maxY: centerY + box.halfH,
  }
}

export function computeHurtbox(fighter: Fighter, spec: FighterSpec): AABB {
  const box = fighter.y > 0.001
    ? spec.hurtbox.air
    : fighter.state === 'crouch' || fighter.guardKind === 'crouch' || (fighter.state === 'attack' && fighter.moveId === 'low')
      ? spec.hurtbox.crouch
      : spec.hurtbox.stand
  return projectBox(fighter.x, fighter.y, fighter.facing, box)
}

export function computeHitbox(fighter: Fighter, move: MoveSpec | null): AABB | null {
  if (!move || fighter.state !== 'attack' || fighter.movePhase !== 'active') {
    return null
  }
  return projectBox(fighter.x, fighter.y, fighter.facing, move.hitbox)
}

export function aabbIntersects(a: AABB, b: AABB): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY
}

export function aabbOverlapCenter(a: AABB, b: AABB): { x: number; y: number } {
  const minX = Math.max(a.minX, b.minX)
  const maxX = Math.min(a.maxX, b.maxX)
  const minY = Math.max(a.minY, b.minY)
  const maxY = Math.min(a.maxY, b.maxY)
  return {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
  }
}

export interface StubFighter {
  id: 'vanguard' | 'striker'
  x: number
  y: number
  hp: number
  facing: 1 | -1
}

// TODO R1–R12: Replace stub state with full 60Hz deterministic frame-data combat core.
export function createStubFighter(id: 'vanguard' | 'striker', x: number, facing: 1 | -1, hp: number): StubFighter {
  return { id, x, y: 0, hp, facing }
}

export function stepStub(fighter: StubFighter): StubFighter {
  return fighter
}

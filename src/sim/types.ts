export type PartType =
  | 'hand' | 'spring' | 'small' | 'large' | 'huge' | 'stacked' | 'belt'
  | 'spinner' | 'press' | 'hammer' | 'weight' | 'flywheel'
export type Style = 'speed' | 'load' | 'idle'
export type LevelKey = 'crank' | 'spinner' | 'press' | 'hammer' | 'belt'

export interface Part {
  id: number
  type: PartType
  x: number // centre cell; unused for belts
  y: number
  a?: number // belt ends
  b?: number
  wear: number // 0..1
  quirks: string[]
  seed: number // fixes every quirk this part can ever grow
  use: Record<Style, number> // since the last quirk
  quality: number // 0..1, from the Foundry
  lean?: Style
  cast?: boolean
  paid: number
  charge?: number // weights: 0..1
  falling?: boolean
  keepsake?: boolean
}

export interface GhostPiece { type: PartType; x: number; y: number; a?: number; b?: number }

export interface Run {
  money: number
  earned: number
  time: number
  parts: Part[] // on the grid, belts included
  tray: Part[]
  bought: Partial<Record<PartType, number>>
  owned: Partial<Record<LevelKey, number>> // highest level bought
  level: Partial<Record<LevelKey, number>> // level in use
  throttle: number
  ghost: GhostPiece[]
  wound: number // seconds of hand-cranking left
  lockedFor: number
}

export interface Batch {
  type: PartType
  t: number
  heat: number
  fuel: number // 0..1
  good: number // seconds spent in the right heat
  poured: number | null
  cooling: 'slow' | 'fast' | null
  seed: number
  touched: boolean
}

export interface Universe {
  run: Run
  melt: {
    slag: number; total: number; count: number
    nodes: string[]; branches: string[]; workshop: string[]; fastest: number | null
  }
  foundry: { batch: Batch | null; upgrades: string[]; made: number; best: number }
  archive: null
  observatory: null
  seam: null
  forget: null
  rewrite: null
  laws: { friction: number; gravity: number; time: number }
}

export interface Game {
  version: number
  savedAt: number
  nextId: number
  rng: number
  current: number
  universes: Universe[]
  split: null
  forever: { journal: string[]; secrets: string[]; tabs: string[]; goals: number; blueprints: GhostPiece[][] }
  settings: { sound: boolean; calm: boolean }
  stats: { played: number; offline: number; placed: number; moved: number; repaired: number; cranked: number; melts: { at: number; runTime: number; slag: number }[] }
}

export type GameEvent =
  | { kind: 'quirk'; part: Part; quirk: string; fresh: boolean }
  | { kind: 'goal'; text: string; reward: number }
  | { kind: 'secret' }
  | { kind: 'cast'; part: Part }

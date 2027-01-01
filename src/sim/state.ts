import type { Game, Part, PartType, Run, Universe } from './types'
import { PARTS } from '../content/parts'

export const VERSION = 1
export const newRun = (): Run => ({
  money: 20, earned: 0, time: 0, parts: [], tray: [], bought: {}, owned: {}, level: {}, throttle: 1, ghost: [], wound: 0, lockedFor: 0,
})
export const newUniverse = (): Universe => ({
  run: newRun(),
  melt: { slag: 0, total: 0, count: 0, nodes: [], branches: [], workshop: [], fastest: null },
  foundry: { batch: null, upgrades: [], made: 0, best: 0 },
  archive: null, observatory: null, seam: null, forget: null, rewrite: null,
  laws: { friction: 1, gravity: 1, time: 1 },
})
/** A fresh game. The seed makes two games differ, and one game repeatable. */
export function newGame(seed = 1): Game {
  const g: Game = {
    version: VERSION, savedAt: 0, nextId: 1, rng: seed >>> 0 || 1, current: 0, universes: [newUniverse()], split: null,
    forever: { journal: [], secrets: [], tabs: [], goals: 0, blueprints: [] },
    settings: { sound: false, calm: false },
    stats: { played: 0, offline: 0, placed: 0, moved: 0, repaired: 0, cranked: 0, melts: [] },
  }
  startRun(g)
  return g
}
/** Every run begins with a hand crank on the grid, so no reset can strand the player. */
export function startRun(g: Game) {
  const u = here(g)
  const { w, h } = gridSize(u), plan = u.run.ghost
  // Never sit on the outline of the last layout, unless it had a hand crank to stand in for.
  const old = plan.find(p => p.type === 'hand')
  const clear = (x: number, y: number) => !plan.some(p => p.type !== 'belt' && Math.abs(p.x - x) < (PARTS[p.type].size + 1) / 2 && Math.abs(p.y - y) < (PARTS[p.type].size + 1) / 2)
  let at = old ? { x: old.x, y: old.y } : { x: Math.floor(w / 2) - 2, y: Math.floor(h / 2) }
  if (!old && !clear(at.x, at.y)) for (let i = 0; i < w * h; i++) if (clear(i % w, Math.floor(i / w))) { at = { x: i % w, y: Math.floor(i / w) }; break }
  u.run.parts.push(makePart(g, 'hand', at.x, at.y, 0))
  u.run.bought.hand = 1
}
export const here = (g: Game) => g.universes[g.current]

export function random(g: Game): number {
  g.rng = (g.rng + 0x6d2b79f5) >>> 0
  return hash(g.rng)
}
export function hash(n: number): number {
  let t = Math.imul(n ^ (n >>> 15), 1 | n)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function makePart(g: Game, type: PartType, x: number, y: number, paid: number): Part {
  return { id: g.nextId++, type, x, y, wear: 0, quirks: [], seed: Math.floor(random(g) * 2 ** 31), use: { speed: 0, load: 0, idle: 0 }, quality: 0, paid }
}
export function gridSize(u: Universe) {
  const s = u.melt.workshop
  return s.includes('bench3') ? { w: 16, h: 12 } : s.includes('bench2') ? { w: 12, h: 9 } : s.includes('bench1') ? { w: 10, h: 7 } : { w: 8, h: 6 }
}

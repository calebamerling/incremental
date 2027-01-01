import type { Game, LevelKey, Part, PartType, Run, Universe } from './types'
import { BELT_REACH, LEVELS, PARTS } from '../content/parts'
import { gridSize, here, makePart } from './state'
import { evaluate, hasNode, type Train } from './machine'
import { repairCost, repaired } from './wear'

export type Result = { ok: true; part?: Part; note?: string } | { ok: false; why: string }
const no = (why: string): Result => ({ ok: false, why })
const yes: Result = { ok: true }

export function unlocked(u: Universe, t: PartType): boolean {
  const d = PARTS[t]
  if (d.node) return hasNode(u, d.node)
  if (d.workshop) return u.melt.workshop.includes(d.workshop)
  return !d.unlockAt || u.melt.count > 0 || u.run.earned >= d.unlockAt
}
const priceAt = (u: Universe, t: PartType, n: number) =>
  Math.ceil(PARTS[t].cost * Math.pow(PARTS[t].growth, Math.max(0, n)) * (PARTS[t].group === 'crank' && u.melt.branches.includes('mass') ? 1.5 : 1))
/** With no crank or no output at all, the basic one is free, so nobody can spend themselves into a corner. */
function rescue(u: Universe, t: PartType) {
  const all = [...u.run.parts, ...u.run.tray]
  return (t === 'hand' && !all.some(p => PARTS[p.type].group === 'crank')) || (t === 'spinner' && !all.some(p => PARTS[p.type].group === 'output'))
}
export const price = (u: Universe, t: PartType) => (rescue(u, t) ? 0 : priceAt(u, t, u.run.bought[t] ?? 0))
export const levelPrice = (u: Universe, k: LevelKey) => Math.ceil(LEVELS[k].cost * Math.pow(LEVELS[k].growth, u.run.owned[k] ?? 0))

export function cells(t: PartType, x: number, y: number) {
  const r = (PARTS[t].size - 1) / 2
  return { x0: x - r, x1: x + r, y0: y - r, y1: y + r }
}
export function fits(u: Universe, t: PartType, x: number, y: number, ignore?: number): boolean {
  const { w, h } = gridSize(u), c = cells(t, x, y)
  if (c.x0 < 0 || c.y0 < 0 || c.x1 >= w || c.y1 >= h) return false
  return u.run.parts.every(p => {
    if (p.type === 'belt' || p.id === ignore) return true
    const o = cells(p.type, p.x, p.y)
    return c.x1 < o.x0 || c.x0 > o.x1 || c.y1 < o.y0 || c.y0 > o.y1
  })
}
export const partAt = (u: Universe, x: number, y: number) => u.run.parts.find(p => {
  if (p.type === 'belt') return false
  const c = cells(p.type, p.x, p.y)
  return x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1
})
function lined(a: Part, b: Part) {
  return (a.x === b.x || a.y === b.y) && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= BELT_REACH
}
export function beltProblem(u: Universe, a: Part | undefined, b: Part | undefined): string | null {
  if (!a || !b || a.type === 'belt' || b.type === 'belt') return 'A belt joins two parts.'
  if (a === b) return 'Pick a second part for the belt.'
  if (a.x !== b.x && a.y !== b.y) return 'Belts only run along a row or column, from centre to centre.'
  if (!lined(a, b)) return `Belts reach ${BELT_REACH} squares at most.`
  if (u.run.parts.some(p => p.type === 'belt' && ((p.a === a.id && p.b === b.id) || (p.a === b.id && p.b === a.id)))) return 'Those two already share a belt.'
  return null
}

export interface Spot { x: number; y: number; a?: number; b?: number }
function spotProblem(u: Universe, t: PartType, s: Spot): string | null {
  if (t === 'belt') return beltProblem(u, u.run.parts.find(p => p.id === s.a), u.run.parts.find(p => p.id === s.b))
  return fits(u, t, s.x, s.y) ? null : 'That does not fit there.'
}

export function buyPart(g: Game, t: PartType, s: Spot): Result {
  const u = here(g), cost = price(u, t)
  if (!unlocked(u, t)) return no('Not unlocked yet.')
  const bad = spotProblem(u, t, s)
  if (bad) return no(bad)
  if (u.run.money < cost) return no('Not enough money.')
  const part = makePart(g, t, s.x, s.y, cost)
  if (t === 'belt') { part.a = s.a; part.b = s.b }
  u.run.money -= cost
  u.run.bought[t] = (u.run.bought[t] ?? 0) + 1
  u.run.parts.push(part)
  g.stats.placed++
  return { ok: true, part }
}
export function placeFromTray(g: Game, id: number, s: Spot): Result {
  const u = here(g), part = u.run.tray.find(p => p.id === id)
  if (!part) return no('That part is gone.')
  const bad = spotProblem(u, part.type, s)
  if (bad) return no(bad)
  Object.assign(part, { x: s.x, y: s.y, a: s.a, b: s.b })
  u.run.tray = u.run.tray.filter(p => p !== part)
  u.run.parts.push(part)
  g.stats.placed++
  return { ok: true, part }
}

const pristine = (p: Part) => p.wear < 0.05 && !p.quirks.length && !p.cast && !p.keepsake && p.paid > 0
function putAway(u: Universe, p: Part) {
  u.run.parts = u.run.parts.filter(o => o !== p)
  p.a = p.b = undefined
  if (pristine(p)) {
    const n = (u.run.bought[p.type] ?? 1) - 1
    u.run.bought[p.type] = n
    u.run.money += priceAt(u, p.type, n)
  } else u.run.tray.push(p)
}
/** Unworn parts are refunded in full. Worn, cast and kept parts go to the tray. */
export function removePart(g: Game, id: number): Result {
  const u = here(g), p = u.run.parts.find(o => o.id === id)
  if (!p) return no('That part is gone.')
  for (const b of u.run.parts.filter(o => o.type === 'belt' && (o.a === id || o.b === id))) putAway(u, b)
  const tray = !pristine(p)
  putAway(u, p)
  return { ok: true, part: p, note: tray ? 'Moved to the tray.' : 'Refunded in full.' }
}
export function movePart(g: Game, id: number, x: number, y: number): Result {
  const u = here(g), p = u.run.parts.find(o => o.id === id)
  if (!p || p.type === 'belt') return no('Belts move with their ends.')
  if (!fits(u, p.type, x, y, id)) return no('That does not fit there.')
  p.x = x; p.y = y
  let loose = 0
  for (const b of u.run.parts.filter(o => o.type === 'belt' && (o.a === id || o.b === id))) {
    const a = u.run.parts.find(o => o.id === b.a), c = u.run.parts.find(o => o.id === b.b)
    if (!a || !c || !lined(a, c)) { putAway(u, b); loose++ }
  }
  g.stats.moved++
  return { ok: true, part: p, note: loose ? 'A belt no longer lined up, so it came off.' : undefined }
}
export const sellPrice = (p: Part) => Math.floor(p.paid / 2)
export function sellFromTray(g: Game, id: number): Result {
  const u = here(g), p = u.run.tray.find(o => o.id === id)
  if (!p) return no('That part is gone.')
  u.run.tray = u.run.tray.filter(o => o !== p)
  u.run.money += sellPrice(p)
  if (!p.cast && !p.keepsake && p.paid > 0) u.run.bought[p.type] = Math.max(0, (u.run.bought[p.type] ?? 1) - 1)
  return yes
}
export function repair(g: Game, id: number): Result {
  const u = here(g), p = [...u.run.parts, ...u.run.tray].find(o => o.id === id)
  if (!p || p.wear === 0) return no('Nothing to repair.')
  const cost = repairCost(u, p)
  if (u.run.money < cost) return no('Not enough money.')
  u.run.money -= cost
  Object.assign(p, repaired(p))
  g.stats.repaired++
  return yes
}
export function buyLevel(g: Game, k: LevelKey): Result {
  const u = here(g), cost = levelPrice(u, k)
  if (u.run.money < cost) return no('Not enough money.')
  u.run.money -= cost
  u.run.owned[k] = (u.run.owned[k] ?? 0) + 1
  u.run.level[k] = u.run.owned[k]
  return yes
}
export function setLevel(u: Universe, k: LevelKey, lv: number) {
  u.run.level[k] = Math.max(0, Math.min(u.run.owned[k] ?? 0, lv))
}
export const WIND_MAX = 15
export function wind(g: Game) {
  const r = here(g).run
  r.wound = Math.min(WIND_MAX, r.wound + 3)
  g.stats.cranked++
}

/** Outline of the last layout */
export function ghostLeft(u: Universe) {
  return u.run.ghost.map((p, i) => ({ p, i })).filter(({ p }) => !ghostDone(u, p))
}
const atGhost = (u: Universe, i: number) => {
  const p = u.run.ghost[i]
  return p && u.run.parts.find(o => o.type === p.type && o.x === p.x && o.y === p.y)
}
function ghostDone(u: Universe, p: Run['ghost'][number]) {
  if (p.type !== 'belt') return u.run.parts.some(o => o.type === p.type && o.x === p.x && o.y === p.y)
  const a = atGhost(u, p.a!), b = atGhost(u, p.b!)
  return !!a && !!b && u.run.parts.some(o => o.type === 'belt' && ((o.a === a.id && o.b === b.id) || (o.a === b.id && o.b === a.id)))
}
export function rebuild(g: Game, i: number): Result {
  const u = here(g), p = u.run.ghost[i]
  if (!p || ghostDone(u, p)) return no('Already built.')
  const spot: Spot = { x: p.x, y: p.y }
  if (p.type === 'belt') {
    const a = atGhost(u, p.a!), b = atGhost(u, p.b!)
    if (!a || !b) return no('Build both ends of this belt first.')
    spot.a = a.id; spot.b = b.id
  }
  const spare = u.run.tray.find(o => o.type === p.type)
  return spare ? placeFromTray(g, spare.id, spot) : buyPart(g, p.type, spot)
}
export function rebuildAll(g: Game): number {
  let n = 0
  // Stop at the first piece that costs too much, so money goes into one finished machine at a time.
  for (const { i, p } of ghostLeft(here(g))) {
    const r = rebuild(g, i)
    if (r.ok) n++
    else if (here(g).run.money < price(here(g), p.type)) break
  }
  return n
}
/** The layout as a list of pieces: whole machines in turn, best value for money first. */
export function outline(u: Universe): Run['ghost'] {
  const value = (t: Train) => t.income / t.nodes.reduce((c, n) => c + PARTS[n.part.type].cost, 1)
  const parts = evaluate(u, { hand: true }).trains.sort((a, b) => value(b) - value(a))
    .flatMap(t => [...t.nodes.filter(n => n.part.type !== 'belt'), ...t.belts].map(n => n.part))
  const at = (id?: number) => parts.findIndex(p => p.id === id)
  return parts.map(p => (p.type === 'belt' ? { type: p.type, x: 0, y: 0, a: at(p.a), b: at(p.b) } : { type: p.type, x: p.x, y: p.y }))
}

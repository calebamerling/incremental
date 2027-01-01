import type { Game, GameEvent, Part, Style, Universe } from './types'
import { hasNode, sizeOf, type MNode } from './machine'
import { FOURTH_AT, QUIRKS, QUIRK_AT } from '../content/quirks'
import { PARTS, CRANK_STEP } from '../content/parts'
import { hash } from './state'

const WEAR_SPEED = 1 / 1500
const STYLES: Style[] = ['speed', 'load', 'idle']

/** Wear at which this part grows its next quirk, or null when it has all it can hold. */
export function nextAt(u: Universe, p: Part): number | null {
  const n = p.quirks.length
  return QUIRK_AT[n] ?? (n === 3 && hasNode(u, 'o4') ? FOURTH_AT : null)
}
export function styleOf(p: Part): Style {
  const score = (s: Style) => p.use[s] * (p.lean === s ? 1.6 : 1)
  return STYLES.reduce((a, b) => (score(b) > score(a) ? b : a))
}
/** The quirk this part will grow next if it is run this way. Fixed by its seed, so re-ageing cannot reroll it. */
export function quirkFor(p: Part, style: Style): string {
  const fits = (s: Style) => Object.keys(QUIRKS).filter(q => QUIRKS[q].style === s && QUIRKS[q].on(p.type) && !p.quirks.includes(q))
  let pool = fits(style)
  if (!pool.length) pool = STYLES.flatMap(fits)
  return pool[Math.floor(hash(p.seed + STYLES.indexOf(style) * 7919 + p.quirks.length * 104729) * pool.length)]
}
export function signOf(u: Universe, p: Part): string | null {
  const at = nextAt(u, p)
  return at !== null && p.wear > at - 0.1 ? QUIRKS[quirkFor(p, styleOf(p))].sign : null
}

export function wearRate(u: Universe, n: MNode): number {
  if (Math.abs(n.rpm) < 0.5) return 0
  const speed = Math.min(1.5, usedSpeed(n)), load = Math.min(1.5, n.torque / n.rated)
  const k = 1 + n.mods.wear + (hasNode(u, 'o2') ? 0.5 : 0) - (u.melt.branches.includes('precision') ? 0.35 : 0)
  return WEAR_SPEED * (0.35 + 0.4 * speed + 0.4 * load) * Math.max(0.1, k) * u.laws.time
}
const usedSpeed = (n: MNode) => Math.abs(n.rpm) * Math.max(1, sizeOf(n.part)) / 120

export function wearPart(g: Game, u: Universe, n: MNode, dt: number, holdQuirks: boolean, events: GameEvent[]): boolean {
  const p = n.part, rate = wearRate(u, n)
  if (rate === 0) return false
  const speed = usedSpeed(n), load = n.torque / n.rated
  if (speed < 0.45 && load < 0.45) p.use.idle += dt
  else { p.use.speed += dt * speed; p.use.load += dt * load * 1.1 }
  const at = nextAt(u, p)
  p.wear = Math.min(1, p.wear + rate * dt)
  if (at === null || p.wear < at) return false
  if (holdQuirks) { p.wear = at - 0.001; return false }
  const q = quirkFor(p, styleOf(p))
  p.quirks.push(q)
  p.use = { speed: 0, load: 0, idle: 0 }
  const fresh = !g.forever.journal.includes(q)
  if (fresh) g.forever.journal.push(q)
  events.push({ kind: 'quirk', part: p, quirk: q, fresh })
  return true
}

export function repairCost(u: Universe, p: Part): number {
  const k = (hasNode(u, 'p2') ? 0.5 : 1) * (u.melt.branches.includes('oddity') ? 1.5 : 1)
  return Math.ceil(PARTS[p.type].cost * 0.3 * Math.pow(CRANK_STEP * 1.25, u.run.owned.crank ?? 0) * k)
}
/** Takes off the newest quirk and the wear that made it. */
export function repaired(p: Part): Part {
  const quirks = p.quirks.slice(0, -1)
  return { ...p, quirks, wear: quirks.length ? QUIRK_AT[quirks.length - 1] : 0, use: { speed: 0, load: 0, idle: 0 } }
}

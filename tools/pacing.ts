/** Simulated players on the real rules. Usage: npm run pacing -- [hours] [seeds] */
import { buyLevel, buyPart, levelPrice, movePart, placeFromTray, price, rebuildAll, removePart, repair, setLevel, unlocked } from '../src/sim/actions'
import { evaluate, steadyRate } from '../src/sim/machine'
import { checkGoals, goOffline } from '../src/sim/live'
import { MELT_AT, buyNode, buyPermanent, keepSlots, melt, nodeProblem, slagFor } from '../src/sim/melt'
import { repairCost, wearPart } from '../src/sim/wear'
import { gridSize, here, newGame } from '../src/sim/state'
import { BRANCHES, WORKSHOP, type BranchKey } from '../src/content/tree'
import { LEVELS, PARTS } from '../src/content/parts'
import type { Game, GameEvent, LevelKey, PartType } from '../src/sim/types'

export interface Player { name: string; tries: number; every: number; repairs: number; branch: BranchKey; patience: number }
export const PLAYERS: Player[] = [
  { name: 'careful', tries: 160, every: 10, repairs: 0.5, branch: 'precision', patience: 90 },
  { name: 'casual', tries: 40, every: 20, repairs: 0.2, branch: 'precision', patience: 45 },
  { name: 'careless', tries: 10, every: 40, repairs: 0, branch: 'precision', patience: 0 },
]
type P = [PartType, number, number]
type Plan = { parts: P[]; belts: [number, number][] }
// Small machines a person would think of, as offsets. Cranks can be added to any of them later.
const plans = (out: PartType): Plan[] => [
  { parts: [['spring', 0, 0], [out, 1, 0]], belts: [] },
  { parts: [['large', 0, 0], ['spring', 4, 0], [out, 0, 2]], belts: [[0, 1]] },
  { parts: [['large', 0, 0], ['spring', 2, 0], [out, -3, 0]], belts: [[0, 2]] },
  { parts: [['large', 0, 0], ['spring', 0, 2], [out, 3, 0]], belts: [[0, 2]] },
  { parts: [['large', 0, 0], ['spring', -2, 0], ['small', 2, 2], ['large', 4, 2], [out, 4, 0]], belts: [[0, 4]] },
  { parts: [['large', 1, 1], ['spring', -1, 1], ['small', 1, 3], ['large', 3, 3], [out, 5, 3]], belts: [[0, 2], [3, 4]] },
]
const copy = (g: Game): Game => structuredClone(g)

function attempt(g: Game, rnd: () => number): (() => void) | null {
  const u = here(g), { w, h } = gridSize(u)
  const outs = (['spinner', 'press', 'hammer'] as PartType[]).filter(t => unlocked(u, t))
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const spot = () => ({ x: Math.floor(rnd() * w), y: Math.floor(rnd() * h) })
  const solid = u.run.parts.filter(p => p.type !== 'belt')
  const add = (g: Game, t: PartType, x: number, y: number, a?: number, b?: number) => {
    const spare = here(g).run.tray.find(p => p.type === t)
    const r = spare ? placeFromTray(g, spare.id, { x, y, a, b }) : buyPart(g, t, { x, y, a, b })
    if (!r.ok) throw new Error(r.why)
    return r.part!.id
  }
  const roll = rnd()
  if (roll < 0.2) { const k = pick(Object.keys(LEVELS) as LevelKey[]); return () => { if (!buyLevel(g, k).ok) throw new Error() } }
  if (roll < 0.25) { const k = pick(['spinner', 'press', 'hammer'] as LevelKey[]), lv = (u.run.level[k] ?? 0) + (rnd() < 0.5 ? 1 : -1); return lv < 0 || lv > (u.run.owned[k] ?? 0) ? null : () => setLevel(here(g), k, lv) }
  if (roll < 0.6) {
    const t = rnd() < 0.55 ? 'spring' : rnd() < 0.7 ? pick(outs) : pick((['small', 'large', 'flywheel', 'weight', 'huge'] as PartType[]).filter(t => unlocked(u, t)))
    const s = solid.length && rnd() < 0.85 ? beside(pick(solid), t) : spot()
    return () => { add(g, t, s.x, s.y) }
  }
  if (roll < 0.68 && solid.length) { const p = pick(solid), s = rnd() < 0.5 ? beside(pick(solid), p.type) : spot(); return () => { if (!movePart(g, p.id, s.x, s.y).ok) throw new Error() } }
  const plan = pick(plans(pick(outs))), at = spot(), turn = Math.floor(rnd() * 4), clear = solid.length > 2 && rnd() < 0.5
  const old = clear ? pick(evaluate(u).trains).nodes.map(n => n.part.id) : []
  return () => {
    for (const id of old) removePart(g, id)
    const ids = plan.parts.map(([t, x, y]) => { for (let i = 0; i < turn; i++) [x, y] = [-y, x]; return add(g, t, at.x + x, at.y + y) })
    for (const [a, b] of plan.belts) add(g, 'belt', 0, 0, ids[a], ids[b])
  }
  function beside(p: { type: PartType; x: number; y: number }, t: PartType) {
    const d = (PARTS[p.type].size + PARTS[t].size) / 2, [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]])
    return { x: p.x + dx * d, y: p.y + dy * d }
  }
}

/** One round of thinking. Returns whether something useful was done. */
function think(g: Game, pl: Player, rnd: () => number): 'did' | 'saving' | 'nothing' {
  const u = here(g), hand = !u.run.parts.some(p => p.type === 'spring')
  const now = steadyRate(u, hand)
  let best: Game | null = null, score = 0
  let want: Game | null = null, wantScore = 0
  for (let i = 0; i < pl.tries; i++) {
    const t = copy(g), rich = 1e15
    here(t).run.money += rich
    const act = attempt(t, rnd)
    if (!act) continue
    try { act() } catch { continue }
    here(t).run.money -= rich
    const gain = steadyRate(here(t), hand) - now
    const cost = Math.max(0, u.run.money - here(t).run.money)
    if (gain <= now * 0.005 + 1e-6) continue
    const s = gain / (cost + now * 10 + 5)
    if (here(t).run.money >= 0) { if (s > score) { best = t; score = s } }
    else if (-here(t).run.money < now * pl.patience && s > wantScore) { want = t; wantScore = s }
  }
  for (const p of u.run.parts) if (rnd() < pl.repairs && p.wear > 0.25 && repairCost(u, p) < u.run.money * 0.3) {
    const t = copy(g); repair(t, p.id)
    const gain = steadyRate(here(t), hand) - now
    if (gain > now * 0.01 && gain / (repairCost(u, p) + now * 10 + 5) > score) { best = t; score = gain / (repairCost(u, p) + now * 10 + 5) }
  }
  if (want && wantScore > score * 1.5) return 'saving'
  if (!best) return 'nothing'
  Object.assign(g, best)
  return 'did'
}

function spend(g: Game, pl: Player) {
  const u = here(g)
  for (let again = true; again;) {
    again = false
    const nodes = BRANCHES[pl.branch].nodes.filter(n => !u.melt.nodes.includes(n.id) && !nodeProblem(u, n))
    const shop = WORKSHOP.filter(n => !u.melt.workshop.includes(n.id) && n.cost <= u.melt.slag && !['shelf'].includes(n.id))
    const next = [...nodes.map(n => ({ n, f: () => buyNode(g, n) })), ...shop.map(n => ({ n, f: () => buyPermanent(g, n.id) }))].sort((a, b) => a.n.cost - b.n.cost)
    for (const c of next) if (c.f().ok) { again = true; break }
  }
}

export interface Report { melts: { h: number; open: number; run: number; slag: number }[]; quiet: number; slag: number; income: number; away: number; earnedOpen: number; earnedAway: number; log: string[] }
export function play(pl: Player, hours: number, seed: number, verbose = false): Report {
  const g = newGame(seed * 977)
  let s = seed * 31337 >>> 0
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
  const r: Report = { melts: [], quiet: 0, slag: 0, income: 0, away: 0, earnedOpen: 0, earnedAway: 0, log: [] }
  let clock = 0, open = 0, meltOpen = 0, quiet = 0
  const session = (mins: number) => {
    const end = clock + mins * 60
    quiet = 0
    while (clock < end) {
      const u = here(g), dt = pl.every, events: GameEvent[] = []
      const did = think(g, pl, rnd)
      const v = here(g), hand = v.run.parts.every(p => p.type !== 'spring')
      for (let t = 0; t < dt; t += 5) {
        const m = evaluate(v, { hand })
        v.run.money += m.income * 5; v.run.earned += m.income * 5; r.earnedOpen += m.income * 5
        for (const n of m.nodes) wearPart(g, v, n, 5, false, events)
        checkGoals(g, v, m, events)
      }
      v.run.time += dt; clock += dt; open += dt
      const busy = did === 'did' || events.length > 0
      quiet = busy ? 0 : quiet + dt
      r.quiet = Math.max(r.quiet, quiet)
      if (verbose && Math.round(clock) % 300 < dt) r.log.push(`${(clock / 60).toFixed(0)}m $${v.run.money.toFixed(0)} earned ${v.run.earned.toFixed(0)} rate ${steadyRate(v, hand).toFixed(1)} parts ${v.run.parts.length} lv ${JSON.stringify(v.run.level)}`)
      const slag = slagFor(v)
      if (slag > 0) {
        // Melt when waiting longer would earn Slag slower than this run has so far.
        const rate = steadyRate(v), later = slagFor(v, v.run.earned + rate * 600)
        if ((later - slag) / 600 < slag / (v.run.time + 300) * 0.9 || quiet >= 180 || v.run.time > 16 * 3600 || v.melt.count === 0 && v.run.earned > MELT_AT * 1.2) {
          const keep = [...v.run.parts].sort((a, b) => b.quirks.length - a.quirks.length).slice(0, keepSlots(v)).map(p => p.id)
          const runTime = v.run.time
          melt(g, keep); spend(g, pl); rebuildAll(g)
          r.melts.push({ h: clock / 3600, open: (open - meltOpen) / 60, run: runTime / 60, slag }); meltOpen = open
          quiet = 0
        }
      }
      rebuildAll(g)
      void u
    }
  }
  session(40)
  const visits = [3, 15, 19, 24] // hours after the first session, repeating daily
  for (let day = 0; clock < hours * 3600; day++) for (const v of visits) {
    const at = (day * 24 + v) * 3600
    if (at > hours * 3600) { clock = Infinity; break }
    if (at <= clock) continue
    r.earnedAway += goOffline(g, at - clock).earned
    clock = at
    session(10)
  }
  const u = here(g)
  r.slag = u.melt.total; r.income = steadyRate(u)
  return r
}
export { levelPrice, price }

// Each line of work is independent, so run-pacing.mjs spreads them over separate processes.
const [job, hoursArg, seedArg] = process.argv.slice(2)
if (job) {
  const [who, branch] = job.split(':')
  const r = play({ ...PLAYERS.find(p => p.name === who)!, ...(branch ? { branch: branch as BranchKey } : {}) }, Number(hoursArg), Number(seedArg), !!process.env.V)
  console.log(JSON.stringify({ job, seed: Number(seedArg), ...r }))
}

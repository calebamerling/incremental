import type { Game, Universe } from './types'
import { BRANCHES, BRANCH_PRICE, SECRET, WORKSHOP, FOUNDRY_UPGRADES, type BranchKey, type TreeNode } from '../content/tree'
import { here, newRun, startRun } from './state'
import { outline, type Result } from './actions'
import { evaluate, hasNode } from './machine'

export const MELT_AT = 14000
const no = (why: string): Result => ({ ok: false, why })

/** Worn, quirky machines melt into a little more Slag, up to half again. */
export const oddBonus = (u: Universe) => Math.min(0.5, 0.025 * u.run.parts.reduce((s, p) => s + p.quirks.length, 0))
export function slagFor(u: Universe, earned = u.run.earned): number {
  return earned < MELT_AT ? 0 : Math.floor(3 * Math.pow(earned / MELT_AT, 0.4) * (1 + oddBonus(u)))
}
export const keepSlots = (u: Universe) => 1 + (hasNode(u, 'o3') ? 1 : 0) + (u.melt.workshop.includes('shelf') ? 1 : 0)
export const meltSeen = (u: Universe) => u.melt.count > 0 || u.run.earned >= MELT_AT * 0.75
export const foundryOpen = (u: Universe) => u.melt.count >= 2

export function melt(g: Game, keep: number[]): Result {
  const u = here(g), slag = slagFor(u), old = u.run
  if (slag < 1) return no('Not enough made yet.')
  const all = [...old.parts, ...old.tray], ghost = outline(u)
  const kept = [...new Set(keep)].map(id => all.find(p => p.id === id)).filter(p => !!p).slice(0, keepSlots(u))
  u.melt.slag += slag; u.melt.total += slag; u.melt.count++
  u.melt.fastest = Math.min(u.melt.fastest ?? Infinity, old.time)
  g.stats.melts.push({ at: Math.round(g.stats.played + g.stats.offline), runTime: Math.round(old.time), slag })
  u.run = newRun()
  u.run.money += Math.min(2000, 15 * u.melt.total)
  u.run.ghost = old.parts.length ? ghost : old.ghost
  for (const p of kept) { p.a = p.b = undefined; p.keepsake = true; p.charge = 0; p.falling = false; u.run.tray.push(p) }
  startRun(g)
  return { ok: true }
}

/** True once carrying on earns Slag more slowly than a fresh run probably would. */
export function slowing(u: Universe): boolean {
  const now = slagFor(u)
  return now > 0 && (slagFor(u, u.run.earned + evaluate(u).income * 1800) - now) / 1800 < (0.6 * now) / (u.run.time + 300)
}

export const branchOf = (id: string) => (Object.keys(BRANCHES) as BranchKey[]).find(b => BRANCHES[b].nodes.some(n => n.id === id))
export function branchPrice(u: Universe, b: BranchKey): number {
  const at = u.melt.branches.indexOf(b)
  return BRANCH_PRICE[at >= 0 ? at : Math.min(2, u.melt.branches.length)]
}
export const nodeCost = (u: Universe, n: TreeNode) => (n.id === SECRET.id ? n.cost : n.cost * branchPrice(u, branchOf(n.id)!))
export function nodeProblem(u: Universe, n: TreeNode): string | null {
  if (hasNode(u, n.id)) return 'Owned'
  const b = branchOf(n.id)
  if (b) {
    const i = BRANCHES[b].nodes.indexOf(n)
    if (i > 0 && !hasNode(u, BRANCHES[b].nodes[i - 1].id)) return 'Buy the one before it first.'
    if (n.final && Object.values(BRANCHES).some(o => hasNode(u, o.nodes.at(-1)!.id))) return 'Only one final node can be active.'
  }
  return u.melt.slag < nodeCost(u, n) ? 'Not enough Slag.' : null
}
export function buyNode(g: Game, n: TreeNode): Result {
  const u = here(g)
  if (n.id === SECRET.id && !g.forever.secrets.includes(SECRET.id)) return no('Not found yet.')
  const bad = nodeProblem(u, n)
  if (bad) return no(bad)
  u.melt.slag -= nodeCost(u, n)
  const b = branchOf(n.id)
  if (b && !u.melt.branches.includes(b)) u.melt.branches.push(b)
  u.melt.nodes.push(n.id)
  return { ok: true }
}
export const RESPEC_TIME = 180
export const canRespec = (u: Universe) => u.melt.count > 0 && u.run.time < RESPEC_TIME && u.melt.nodes.length > 0
export function respec(g: Game): Result {
  const u = here(g)
  if (!canRespec(u)) return no('Refunds are free in the first three minutes after a Melt.')
  for (const id of u.melt.nodes) {
    const b = branchOf(id)
    u.melt.slag += nodeCost(u, b ? BRANCHES[b].nodes.find(n => n.id === id)! : SECRET)
  }
  u.melt.nodes = []; u.melt.branches = []
  u.run.throttle = 1
  return { ok: true }
}
export function buyPermanent(g: Game, id: string): Result {
  const u = here(g)
  const list = WORKSHOP.some(n => n.id === id) ? u.melt.workshop : u.foundry.upgrades
  const n = [...WORKSHOP, ...FOUNDRY_UPGRADES].find(o => o.id === id)
  if (!n || list.includes(id)) return no('Already owned.')
  if ((id === 'bench2' && !list.includes('bench1')) || (id === 'bench3' && !list.includes('bench2'))) return no('Buy the smaller bench first.')
  if (u.melt.slag < n.cost) return no('Not enough Slag.')
  u.melt.slag -= n.cost
  list.push(id)
  return { ok: true }
}
/** A driven machine that stays locked for a minute reveals the secret node. */
export function watchSecret(g: Game, dt: number): boolean {
  const u = here(g)
  if (g.forever.secrets.includes(SECRET.id)) return false
  const fighting = evaluate(u).trains.some(t => t.locked && t.cranks.some(c => c.torque > 0))
  u.run.lockedFor = fighting ? u.run.lockedFor + dt : 0
  if (u.run.lockedFor < 60) return false
  g.forever.secrets.push(SECRET.id)
  return true
}

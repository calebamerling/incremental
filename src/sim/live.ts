import type { Game, GameEvent, Universe } from './types'
import { evaluate, type Machine, type Train } from './machine'
import { here } from './state'
import { wearPart } from './wear'
import { runFoundry } from './foundry'
import { watchSecret } from './melt'
import { GOALS } from '../content/goals'

export const OFFLINE_HOURS = 8
const REFRESH = 1

/** Runs the current machine through time. Keeps how far each machine has spun up, which is not saved. */
export class Live {
  machine: Machine
  income = 0
  private spin = new Map<number, number>() // part id -> rpm right now
  private sinceCheck = 0
  constructor(public game: Game) { this.machine = evaluate(here(game)) }

  refresh() { this.machine = evaluate(here(this.game)) }
  rpm(id: number) { return this.spin.get(id) ?? 0 }

  tick(dt: number): GameEvent[] {
    const g = this.game, u = here(g), events: GameEvent[] = []
    const winding = u.run.wound > 0
    u.run.wound = Math.max(0, u.run.wound - dt)
    u.run.time += dt
    g.stats.played += dt
    this.sinceCheck += dt
    if (winding !== u.run.wound > 0) this.refresh()
    this.income = 0
    for (const t of this.machine.trains) this.income += this.turn(t, dt)
    u.run.money += this.income * dt
    u.run.earned += this.income * dt
    if (this.sinceCheck >= REFRESH) {
      for (const n of this.machine.nodes) wearPart(g, u, n, this.sinceCheck, false, events)
      if (watchSecret(g, this.sinceCheck)) events.push({ kind: 'secret' })
      this.refresh()
      checkGoals(g, u, this.machine, events)
      this.sinceCheck = 0
    }
    runFoundry(g, dt, events)
    return events
  }

  private turn(t: Train, dt: number): number {
    const phase = t.weights[0]?.part
    let target = t.speed, pay = t.income
    if (t.cycle && phase) {
      phase.falling ? (target = t.cycle.down, pay = t.cycle.downIncome) : (target = t.cycle.up, pay = 0)
      const time = phase.falling ? t.cycle.downTime : t.cycle.upTime
      const c = (phase.charge ?? 0) + (Number.isFinite(time) ? dt / time : 0) * (phase.falling ? -1 : 1)
      const turnOver = phase.falling ? c <= 0 : c >= 1
      const falling = turnOver ? !phase.falling : !!phase.falling
      for (const w of t.weights) { w.part.charge = Math.min(1, Math.max(0, c)); w.part.falling = falling }
      if (t.stalled) { target = phase.falling ? 0 : t.cycle.up; pay = 0 }
    }
    const first = t.nodes[0], now = Math.abs(this.spin.get(first.part.id) ?? 0) / Math.abs(first.ratio)
    const next = now + (target - now) * (1 - Math.exp(-dt / (0.5 + 0.25 * t.slowdown)))
    for (const n of t.nodes) this.spin.set(n.part.id, next * n.ratio)
    if (t.locked) return pay
    // Weighted machines are paid by the stroke, already averaged over real stroke times.
    return target > 0 ? pay * Math.min(1, next / target) ** 2 : 0
  }
}

export function checkGoals(g: Game, u: Universe, m: Machine, events: GameEvent[]) {
  const goal = GOALS[g.forever.goals]
  if (!goal || !goal.done(g, u, m)) return
  g.forever.goals++
  u.run.money += goal.reward
  events.push({ kind: 'goal', text: goal.text, reward: goal.reward })
}

export interface Away { seconds: number; counted: number; earned: number; cast: number; ready: number }
/** Time away: half rate, capped, and parts stop just short of their next quirk. */
export function goOffline(g: Game, seconds: number): Away {
  const u = here(g)
  const counted = Math.min(Math.max(0, seconds || 0), OFFLINE_HOURS * 3600)
  const away: Away = { seconds: Math.max(0, seconds || 0), counted, earned: 0, cast: 0, ready: 0 }
  if (counted <= 0) return away
  const events: GameEvent[] = []
  u.run.wound = 0
  let left = counted * (u.melt.workshop.includes('night') ? 0.65 : 0.5)
  while (left > 0) {
    const dt = Math.min(60, left), m = evaluate(u)
    left -= dt
    away.earned += m.income * dt
    for (const n of m.nodes) wearPart(g, u, n, dt, true, events)
  }
  u.run.money += away.earned
  u.run.earned += away.earned
  u.run.time += counted
  g.stats.offline += counted
  runFoundry(g, counted, events)
  away.cast = events.filter(e => e.kind === 'cast').length
  away.ready = u.run.parts.filter(p => [0.299, 0.599, 0.899, 0.999].some(v => Math.abs(p.wear - v) < 1e-6)).length
  return away
}

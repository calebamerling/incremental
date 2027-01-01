import type { Batch, Game, GameEvent, PartType, Universe } from './types'
import { hash, here, makePart, random } from './state'
import { price, unlocked, type Result } from './actions'
import { foundryOpen } from './melt'

export const BATCH_TIME = 480
export const HEAT_GOOD: [number, number] = [0.55, 0.75]
const HEATING = 0.6, POUR_FROM = 0.5, POUR_BY = 0.8
const no = (why: string): Result => ({ ok: false, why })

export const batchTime = (u: Universe) => BATCH_TIME * (u.foundry.upgrades.includes('bellows') ? 0.7 : 1)
export const castCost = (u: Universe, t: PartType) => Math.ceil(price(u, t) * 1.5)
export const canCast = (u: Universe, t: PartType) => t !== 'hand' && unlocked(u, t)
const peak = (b: Batch) => 0.56 + 0.18 * hash(b.seed)
/** How clean the metal is right now. Rises to a peak, then falls. */
export const purity = (b: Batch) => Math.max(0, 1 - Math.abs(b.t - peak(b)) / (b.t < peak(b) ? 0.2 : 0.1))
export const canPour = (b: Batch) => b.poured === null && b.t >= POUR_FROM

export function startBatch(g: Game, t: PartType): Result {
  const u = here(g), cost = castCost(u, t)
  if (!foundryOpen(u)) return no('The Foundry is not open yet.')
  if (u.foundry.batch) return no('A batch is already in the furnace.')
  if (!canCast(u, t)) return no('That cannot be cast.')
  if (u.run.money < cost) return no('Not enough money.')
  u.run.money -= cost
  u.foundry.batch = { type: t, t: 0, heat: 0.2, fuel: 0.5, good: 0, poured: null, cooling: null, seed: Math.floor(random(g) * 2 ** 31), touched: false }
  return { ok: true }
}
export function setFuel(b: Batch, v: number) { b.fuel = Math.min(1, Math.max(0, v)); b.touched = true }
export function pour(b: Batch): Result {
  if (!canPour(b)) return no('The metal is not ready.')
  b.poured = purity(b); b.touched = true
  return { ok: true }
}
export const quality = (b: Batch) => Math.min(1, 0.6 * Math.min(1, b.good / (HEATING * 0.85)) + 0.3 * (b.poured ?? 0) + (b.cooling ? 0.1 : 0))

/** t runs from 0 to 1 across the batch, so upgrades change the speed and not the difficulty. */
export function runFoundry(g: Game, dt: number, events: GameEvent[]) {
  const u = here(g), total = batchTime(u)
  while (dt > 0 && u.foundry.batch) {
    const b = u.foundry.batch, step = Math.min(dt, 1), d = step / total
    dt -= step
    if (b.poured === null) {
      const drift = 0.22 * Math.sin(b.t * 17 + b.seed % 7) + 0.08 * Math.sin(b.t * 53 + b.seed % 11)
      b.heat = Math.min(1, Math.max(0, b.heat + (b.fuel + drift - b.heat) * Math.min(1, d * 40)))
      if (b.t < HEATING && b.heat >= HEAT_GOOD[0] && b.heat <= HEAT_GOOD[1]) b.good += d
      if (b.t >= POUR_BY) b.poured = 0
    }
    b.t += d * (b.cooling === 'fast' && b.poured !== null ? 2 : 1)
    if (b.t < 1 - 1e-9) continue
    if (b.poured === null) b.poured = 0
    const q = quality(b)
    for (let i = 0; i < (u.foundry.upgrades.includes('twin') ? 2 : 1); i++) {
      const part = makePart(g, b.type, 0, 0, 0)
      part.cast = true; part.quality = q
      if (b.cooling) part.lean = b.cooling === 'fast' ? 'speed' : 'load'
      u.run.tray.push(part)
      events.push({ kind: 'cast', part })
    }
    u.foundry.made++
    u.foundry.best = Math.max(u.foundry.best, q)
    u.foundry.batch = null
  }
}

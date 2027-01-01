import { describe, expect, it } from 'vitest'
import { buyLevel, buyPart, ghostLeft, movePart, placeFromTray, price, rebuildAll, removePart, repair, sellFromTray, setLevel, wind } from '../src/sim/actions'
import { Live, goOffline } from '../src/sim/live'
import { MELT_AT, buyNode, buyPermanent, keepSlots, melt, nodeCost, nodeProblem, respec, slagFor } from '../src/sim/melt'
import { evaluate, steadyRate } from '../src/sim/machine'
import { nextAt, quirkFor, repaired, styleOf } from '../src/sim/wear'
import { pour, runFoundry, setFuel, startBatch, HEAT_GOOD, canPour, purity } from '../src/sim/foundry'
import { here, newGame } from '../src/sim/state'
import { BRANCHES, SECRET } from '../src/content/tree'
import { QUIRKS } from '../src/content/quirks'
import { PARTS } from '../src/content/parts'
import type { Game, PartType, Style } from '../src/sim/types'
import { bare, belt, put } from './helpers'

const run = (g: Game, s: number, dt = 0.1) => { const l = new Live(g), ev = []; for (let t = 0; t < s; t += dt) ev.push(...l.tick(dt)); return ev }
const earner = () => { const g = bare(); put(g, 'spring', 0, 0); put(g, 'spinner', 1, 0); return g }

describe('buying and moving', () => {
  it('can start from a new game with the money given', () => {
    const g = newGame(1), u = here(g), c = u.run.parts[0]
    expect(buyPart(g, 'spinner', { x: c.x + 1, y: c.y }).ok).toBe(true)
    wind(g); wind(g); run(g, 6)
    expect(u.run.earned).toBeGreaterThan(0)
  })
  it('refunds unworn parts in full and steps the price back', () => {
    const g = bare(), u = here(g); u.run.money = 1000
    buyPart(g, 'small', { x: 0, y: 0 })
    const r = buyPart(g, 'small', { x: 1, y: 0 }), before = price(u, 'small')
    removePart(g, r.ok ? r.part!.id : 0); buyPart(g, 'small', { x: 1, y: 0 })
    expect(price(u, 'small')).toBe(before)
    for (const p of [...u.run.parts]) removePart(g, p.id)
    expect(u.run.money).toBe(1000)
  })
  it('sends worn parts to the tray, and they can come back or be sold', () => {
    const g = bare(), u = here(g); u.run.money = 100
    const r = buyPart(g, 'large', { x: 2, y: 2 }); if (!r.ok) throw 0
    r.part!.wear = 0.4; r.part!.quirks = ['hums']
    removePart(g, r.part!.id)
    expect(u.run.tray).toHaveLength(1)
    expect(placeFromTray(g, r.part!.id, { x: 1, y: 1 }).ok).toBe(true)
    expect(u.run.parts[0].quirks).toEqual(['hums'])
    removePart(g, r.part!.id); sellFromTray(g, r.part!.id)
    expect(u.run.money).toBe(94); expect(price(u, 'large')).toBe(12)
  })
  it('rejects overlaps, edges and crooked belts', () => {
    const g = bare(); here(g).run.money = 1e6
    const a = put(g, 'large', 1, 1), b = put(g, 'small', 5, 3)
    expect(buyPart(g, 'small', { x: 2, y: 2 }).ok).toBe(false)
    expect(buyPart(g, 'large', { x: 0, y: 4 }).ok).toBe(false)
    expect(buyPart(g, 'belt', { x: 0, y: 0, a: a.id, b: b.id }).ok).toBe(false)
  })
  it('never loses a belt when its part moves out of line', () => {
    const g = bare(), a = put(g, 'small', 0, 0), b = put(g, 'small', 4, 0), c = belt(g, a, b, { wear: 0.2 })
    movePart(g, b.id, 5, 0); expect(here(g).run.parts).toContain(c)
    movePart(g, b.id, 5, 3); expect(here(g).run.parts).not.toContain(c); expect(here(g).run.tray).toContain(c)
  })
  it('lets levels be turned down after a bad upgrade', () => {
    const g = bare(), u = here(g); u.run.money = 1e6
    put(g, 'spring', 0, 0); put(g, 'press', 1, 0); const before = steadyRate(u)
    buyLevel(g, 'press'); buyLevel(g, 'press'); expect(steadyRate(u)).toBe(0)
    setLevel(u, 'press', 0); expect(steadyRate(u)).toBeCloseTo(before)
  })
})

describe('no dead ends', () => {
  it('gives a free spinner and crank to someone with no money and neither', () => {
    const g = bare(), u = here(g); u.run.money = 0; put(g, 'large', 2, 2)
    expect(buyPart(g, 'hand', { x: 4, y: 4 }).ok).toBe(true); expect(buyPart(g, 'spinner', { x: 5, y: 4 }).ok).toBe(true)
    expect(price(u, 'spinner')).toBeGreaterThan(0); expect(price(u, 'hand')).toBeGreaterThan(0)
    for (const p of [...u.run.parts]) removePart(g, p.id)
    expect(u.run.money).toBe(0)
  })
  it('starts a new run clear of the old outline', () => {
    const g = bare(), u = here(g); u.run.earned = MELT_AT * 2
    put(g, 'spring', 2, 3); put(g, 'large', 4, 3)
    melt(g, []); u.run.money = 1e6; rebuildAll(g)
    expect(ghostLeft(u)).toEqual([])
  })
  it('rebuilds one whole machine before starting the next', () => {
    const g = bare(), u = here(g); u.run.earned = MELT_AT * 2
    put(g, 'large', 5, 4); put(g, 'small', 7, 0); put(g, 'spring', 0, 0); put(g, 'spinner', 1, 0)
    melt(g, []); u.run.parts = []; u.run.money = 45; rebuildAll(g)
    expect(steadyRate(u)).toBeGreaterThan(0)
  })
})

describe('wear', () => {
  it('gives the first quirk within a few minutes and never more than three', () => {
    const g = earner(), ev = run(g, 60 * 45, 1)
    const first = ev.find(e => e.kind === 'quirk')
    expect(first).toBeTruthy()
    expect(Math.max(...here(g).run.parts.map(p => p.quirks.length))).toBe(3)
    expect(steadyRate(here(g))).toBeGreaterThan(0)
  })
  it('regrows the same quirk after a repair if run the same way', () => {
    const g = earner(), p = here(g).run.parts[0]
    while (!p.quirks.length) run(g, 10, 1)
    const q = p.quirks[0]; here(g).run.money = 1e6; repair(g, p.id)
    expect(p.quirks).toEqual([]); expect(p.wear).toBe(0)
    while (!p.quirks.length) run(g, 10, 1)
    expect(p.quirks[0]).toBe(q)
  })
  it('repairs remove only the newest quirk', () => {
    const p = put(bare(), 'small', 0, 0, { wear: 0.7, quirks: ['hums', 'slick'] })
    expect(repaired(p)).toMatchObject({ quirks: ['hums'], wear: 0.3 })
  })
  it('has a fitting quirk for every part, style and slot', () => {
    const u = here(bare())
    for (const type of Object.keys(PARTS) as PartType[]) for (const s of ['speed', 'load', 'idle'] as Style[]) for (let seed = 0; seed < 20; seed++) {
      const p = put(bare(), type, 0, 0, { seed: seed * 991 })
      while (nextAt(u, p) !== null) { const q = quirkFor(p, s); expect(QUIRKS[q], `${type} ${s}`).toBeTruthy(); expect(p.quirks).not.toContain(q); p.quirks.push(q) }
    }
  })
  it('reads speed, load and idling from how a part is run', () => {
    const fast = bare(); put(fast, 'spring', 0, 0); put(fast, 'small', 1, 0); run(fast, 20, 1)
    expect(styleOf(here(fast).run.parts[1])).toBe('speed')
    const hard = bare(); put(hard, 'spring', 0, 0); const p = put(hard, 'press', 1, 0); run(hard, 20, 1)
    expect(styleOf(p)).toBe('load')
  })
})

describe('time away', () => {
  it('earns half rate, stops at 8 hours, and holds quirks back', () => {
    const g = earner(), u = here(g), rate = steadyRate(u)
    const a = goOffline(g, 3600)
    expect(a.earned).toBeLessThanOrEqual(rate * 1800 + 1e-6); expect(a.earned).toBeGreaterThan(rate * 1800 * 0.7)
    goOffline(g, 1e9)
    expect(u.run.parts.every(p => p.quirks.length === 0 && p.wear < 0.3)).toBe(true)
    const b = goOffline(g, 1e9); expect(b.counted).toBe(8 * 3600)
  })
  it.each([-5000, 0, NaN])('ignores a clock that moved by %s', s => {
    const g = earner(), before = here(g).run.money
    expect(goOffline(g, s).earned).toBe(0); expect(here(g).run.money).toBe(before)
  })
  it('matches live play closely for a machine with weights', () => {
    const g = bare(); put(g, 'spring', 0, 0); put(g, 'press', 1, 0); put(g, 'weight', 0, 1); here(g).run.level.press = 3
    const rate = steadyRate(here(g)); run(g, 240, 0.05)
    expect(here(g).run.earned / 240).toBeGreaterThan(rate * 0.75); expect(here(g).run.earned / 240).toBeLessThan(rate * 1.15)
  })
})

describe('Melt', () => {
  const ready = () => { const g = newGame(3); here(g).run.earned = MELT_AT * 4; return g }
  it('needs enough earnings', () => { const g = newGame(3); expect(melt(g, []).ok).toBe(false) })
  it('keeps chosen parts with their quirks, up to the limit, and wipes the rest', () => {
    const g = ready(), u = here(g)
    const a = put(g, 'small', 0, 0, { wear: 0.5, quirks: ['hums'] }), b = put(g, 'small', 1, 0)
    u.run.owned.crank = 4
    melt(g, [a.id, a.id, b.id])
    expect(keepSlots(u)).toBe(1); expect(u.run.tray.map(p => p.id)).toEqual([a.id])
    expect(u.run.tray[0].quirks).toEqual(['hums'])
    expect(u.run.owned).toEqual({}); expect(u.melt.slag).toBeGreaterThan(0); expect(u.run.ghost.length).toBe(3)
  })
  it('can always start again, even from an empty grid with nothing kept', () => {
    const g = ready(), u = here(g); u.run.parts = []; u.run.money = 0
    expect(melt(g, []).ok).toBe(true)
    const c = u.run.parts.find(p => p.type === 'hand')!
    expect(buyPart(g, 'spinner', { x: c.x + 1, y: c.y }).ok).toBe(true)
    expect(steadyRate(u, true)).toBeGreaterThan(0)
  })
  it('rebuilds the old layout from its outline, belts too', () => {
    const g = ready(), u = here(g)
    const a = put(g, 'spring', 0, 0), b = put(g, 'small', 4, 0); belt(g, a, b); put(g, 'spinner', 5, 0)
    melt(g, []); const built = rebuildAll(g); expect(built).toBe(u.run.parts.length - 1)
    u.run.money = 1e6; rebuildAll(g)
    expect(evaluate(u).trains.some(t => t.belts.length === 1 && t.income > 0)).toBe(true)
  })
  it('charges more for extra branches, allows one final node, and refunds everything', () => {
    const g = ready(), u = here(g); melt(g, []); u.melt.slag = 1e6
    for (const n of BRANCHES.precision.nodes) expect(buyNode(g, n).ok).toBe(true)
    expect(nodeCost(u, BRANCHES.mass.nodes[0])).toBe(4)
    for (const n of BRANCHES.mass.nodes.slice(0, 5)) expect(buyNode(g, n).ok).toBe(true)
    expect(nodeProblem(u, BRANCHES.mass.nodes[5])).toMatch(/one final/)
    expect(nodeCost(u, BRANCHES.oddity.nodes[0])).toBe(12)
    respec(g); expect(u.melt.slag).toBe(1e6); expect(u.melt.nodes).toEqual([])
  })
  it('pays less than double for doubled earnings', () => {
    const u = here(ready()); expect(slagFor(u, MELT_AT * 20)).toBeLessThan(2 * slagFor(u, MELT_AT * 10))
  })
  it('reveals the secret after a minute of fighting gears, and only then sells it', () => {
    const g = bare(), a = put(g, 'spring', 0, 0), b = put(g, 'small', 1, 0); belt(g, a, b)
    here(g).melt.slag = 100; expect(buyNode(g, SECRET).ok).toBe(false)
    expect(run(g, 50, 1).some(e => e.kind === 'secret')).toBe(false)
    expect(run(g, 20, 1).some(e => e.kind === 'secret')).toBe(true)
    expect(g.forever.secrets).toEqual(['strain']); expect(buyNode(g, SECRET).ok).toBe(true)
    expect(steadyRate(here(g))).toBeGreaterThan(0)
  })
  it('sells benches in order', () => {
    const g = ready(); here(g).melt.slag = 100
    expect(buyPermanent(g, 'bench2').ok).toBe(false); expect(buyPermanent(g, 'bench1').ok).toBe(true); expect(buyPermanent(g, 'bench2').ok).toBe(true)
  })
})

describe('Foundry', () => {
  const open = (seed: number) => { const g = newGame(seed), u = here(g); u.melt.count = 2; u.run.money = 1e6; startBatch(g, 'large'); return g }
  const alone = (seed: number) => { const g = open(seed); runFoundry(g, 480, []); return here(g).run.tray[0].quality }
  const worked = (seed: number) => {
    const g = open(seed), f = here(g).foundry; let last = 0
    while (f.batch) {
      const b = f.batch, mid = (HEAT_GOOD[0] + HEAT_GOOD[1]) / 2
      if (Math.round(b.t * 480) % 10 === 0) setFuel(b, b.fuel + (mid - b.heat) * 0.6)
      if (canPour(b)) { const p = purity(b); if (p < last && p > 0.5) { pour(b); b.cooling = 'slow' } last = p }
      runFoundry(g, 1, [])
    }
    return here(g).run.tray[0]
  }
  it('stays shut until the second Melt', () => { const g = newGame(1); here(g).run.money = 1e6; expect(startBatch(g, 'large').ok).toBe(false) })
  it('rewards attention, and still finishes alone', () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
    const mean = (f: (s: number) => number) => seeds.reduce((s, v) => s + f(v), 0) / seeds.length
    const a = mean(alone), b = mean(s => worked(s).quality)
    expect(a).toBeLessThan(0.4); expect(b).toBeGreaterThan(0.75)
    expect(worked(1).lean).toBe('load')
  })
  it('makes cast parts better but bounded', () => {
    const g = earner(), base = steadyRate(here(g)); const p = here(g).run.parts[1]; p.cast = true; p.quality = 1
    expect(steadyRate(here(g))).toBeGreaterThan(base * 1.15); expect(steadyRate(here(g))).toBeLessThan(base * 1.4)
  })
})

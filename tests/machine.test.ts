import { describe, expect, it } from 'vitest'
import { evaluate, explain, speedPay, steadyRate } from '../src/sim/machine'
import { here } from '../src/sim/state'
import { bare, belt, put } from './helpers'

const rpm = (g: ReturnType<typeof bare>, id: number) => evaluate(here(g)).byId.get(id)!.rpm

describe('trains', () => {
  it('turns touching gears in opposite directions, three times slower on a large gear', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 2), l = put(g, 'large', 2, 2)
    expect(rpm(g, l.id)).toBeCloseTo(-rpm(g, c.id) / 3)
  })
  it('keeps the same speed across a belt', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 2), s = put(g, 'small', 5, 2)
    belt(g, c, s)
    expect(rpm(g, s.id)).toBeCloseTo(rpm(g, c.id))
  })
  it('stacks two gear changes through a belt', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 1), a = put(g, 'large', 2, 1), s = put(g, 'small', 2, 4), b = put(g, 'large', 4, 4)
    belt(g, a, s)
    expect(Math.abs(rpm(g, b.id))).toBeCloseTo(Math.abs(rpm(g, c.id)) / 9)
  })
  it('ignores the middle of a plain row of gears', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 2); put(g, 'large', 2, 2); const s = put(g, 'small', 4, 2)
    expect(rpm(g, s.id)).toBeCloseTo(rpm(g, c.id))
  })
  it('slows a belt three times from a stacked gear hub', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 2), k = put(g, 'stacked', 2, 2), s = put(g, 'small', 7, 2)
    belt(g, k, s)
    expect(Math.abs(rpm(g, s.id))).toBeCloseTo(Math.abs(rpm(g, c.id)) / 9)
  })
  it('does not join parts that only touch at a corner or off centre', () => {
    const g = bare()
    put(g, 'spring', 0, 1); put(g, 'large', 2, 2)
    expect(evaluate(here(g)).trains).toHaveLength(2)
  })
})

describe('force', () => {
  it('stalls a press whose force is too high, and says so', () => {
    const g = bare()
    put(g, 'spring', 0, 0); const p = put(g, 'press', 1, 0)
    here(g).run.level.press = 2
    const m = evaluate(here(g))
    expect(m.byId.get(p.id)!.rpm).toBe(0)
    expect(explain(here(g), m.trains[0]).text).toMatch(/press needs 14\.1 force and is getting 9\./)
  })
  it('runs that press through a large gear instead', () => {
    const g = bare()
    const c = put(g, 'spring', 0, 1), l = put(g, 'large', 2, 1), p = put(g, 'press', 5, 1)
    belt(g, l, p); here(g).run.level.press = 2
    expect(c && steadyRate(here(g))).toBeGreaterThan(0)
  })
  it('pays a spinner far more when geared up', () => {
    const a = bare(); put(a, 'spring', 0, 0); put(a, 'spinner', 1, 0)
    const b = bare(); const c = put(b, 'spring', 0, 4), l = put(b, 'large', 4, 4); put(b, 'spinner', 4, 2); belt(b, c, l)
    expect(steadyRate(here(b))).toBeGreaterThan(steadyRate(here(a)) * 2)
  })
  it('pays best inside the band and drops on both sides', () => {
    expect(speedPay(1, 0.1)).toBe(1)
    expect(speedPay(0.5, 0.1)).toBeLessThan(0.4)
    expect(speedPay(1.6, 0.1)).toBeCloseTo(0.5)
    expect(speedPay(0, 0.1)).toBe(0)
  })
  it('wastes force when a belt is overloaded, but still turns', () => {
    const g = bare()
    for (let i = 0; i < 3; i++) put(g, 'spring', i, 0)
    const c = here(g).run.parts[0], s = put(g, 'small', 7, 0); belt(g, c, s); put(g, 'press', 7, 1)
    const u = here(g); u.run.level.crank = 6; u.run.level.press = 9
    const m = evaluate(u)
    expect(m.trains[0].slipping).not.toBeNull()
  })
  it('adds the force of several cranks', () => {
    const g = bare(); put(g, 'spring', 0, 0); const p = put(g, 'press', 1, 0)
    const one = Math.abs(rpm(g, p.id)); put(g, 'spring', 2, 0)
    expect(Math.abs(rpm(g, p.id))).toBeGreaterThan(one)
  })
  it('does nothing with an unwound hand crank', () => {
    const g = bare(); put(g, 'hand', 0, 0); put(g, 'spinner', 1, 0)
    expect(steadyRate(here(g))).toBe(0)
    expect(steadyRate(here(g), true)).toBeGreaterThan(0)
  })
})

describe('loops', () => {
  it('locks a loop that fights itself', () => {
    const g = bare()
    const a = put(g, 'spring', 0, 0), b = put(g, 'small', 1, 0); belt(g, a, b)
    const m = evaluate(here(g))
    expect(m.trains[0].locked).not.toBeNull()
    expect(m.income).toBe(0)
  })
  it('lets a harmless loop turn', () => {
    const g = bare()
    put(g, 'spring', 0, 0); put(g, 'small', 1, 0); put(g, 'small', 0, 1); put(g, 'spinner', 1, 1)
    expect(evaluate(here(g)).trains[0].locked).toBeNull()
    expect(steadyRate(here(g))).toBeGreaterThan(0)
  })
  it.each(['tooth', 'backwards'])('grinds instead of locking when a quirk (%s) upsets a loop', q => {
    const g = bare()
    const a = put(g, 'spring', 0, 0); put(g, 'small', 1, 0); const b = put(g, 'small', 2, 0, { quirks: [q] }); put(g, 'spinner', 1, 1)
    belt(g, a, b)
    const t = evaluate(here(g)).trains[0]
    expect(t.locked).toBeNull(); expect(t.grinding).toBe(true); expect(t.income).toBeGreaterThan(0)
  })
  it('handles belts whose ends are missing', () => {
    const g = bare(); put(g, 'belt', 0, 0, { a: 98, b: 99 })
    expect(() => evaluate(here(g))).not.toThrow()
  })
})

describe('wear and weights', () => {
  it('never stops a part through wear alone', () => {
    const g = bare(); put(g, 'spring', 0, 0, { wear: 1 }); put(g, 'spinner', 1, 0, { wear: 1 })
    expect(steadyRate(here(g))).toBeGreaterThan(0)
  })
  it('lets a weight drive a press the crank cannot move', () => {
    const g = bare(); put(g, 'spring', 0, 0); put(g, 'press', 1, 0); here(g).run.level.press = 3
    expect(steadyRate(here(g))).toBe(0)
    put(g, 'weight', 0, 1)
    expect(steadyRate(here(g))).toBeGreaterThan(0)
  })
})

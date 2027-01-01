import { expect, it } from 'vitest'
import { SLOTS, backup, fromCode, load, loadBackup, save, toCode, type Store } from '../src/save/save'
import { here, newGame } from '../src/sim/state'
import { put } from './helpers'
import { readFileSync } from 'node:fs'

const store = (): Store & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) } }

it('round-trips through a code, spaces and line breaks included', () => {
  const g = newGame(5); put(g, 'large', 2, 2, { quirks: ['hums'], wear: 0.4 })
  expect(fromCode(toCode(g).replace(/(.{40})/g, '$1\n '))).toEqual(g)
})
it.each(['', 'hello', 'MACHINE1.', 'MACHINE1.!!!!', 'MACHINE1.' + btoa('abc|{}')])('refuses a bad code: %s', c => { expect(() => fromCode(c)).toThrow() })
it('refuses a code that was cut short or altered', () => {
  const c = toCode(newGame(5)); expect(() => fromCode(c.slice(0, -40))).toThrow()
  const i = Math.floor(c.length / 2); expect(() => fromCode(c.slice(0, i) + (c[i] === 'A' ? 'B' : 'A') + c.slice(i + 1))).toThrow()
})
it('falls back to the earlier save when the latest is damaged', () => {
  const s = store(), g = newGame(5)
  here(g).run.money = 1; save(s, g, 100); here(g).run.money = 2; save(s, g, 200)
  expect(here(load(s).game!).run.money).toBe(2)
  const latest = [SLOTS.a, SLOTS.b].find(k => s.m.get(k)!.includes('"savedAt":200'))!
  s.m.set(latest, s.m.get(latest)!.slice(0, 50))
  const r = load(s); expect(r.damaged).toBe(true); expect(here(r.game!).run.money).toBe(1)
})
it('keeps a backup from before a reset', () => { const s = store(); expect(loadBackup(s)).toBeNull(); backup(s, newGame(9)); expect(loadBackup(s)).toEqual(newGame(9)) })
it('still loads the first released save', () => { const g = fromCode(readFileSync('tests/fixtures/v1.txt', 'utf8')); expect(here(g).run.parts.length).toBeGreaterThan(0) })

import { expect, it } from 'vitest'
import { steadyRate } from '../src/sim/machine'
import { here } from '../src/sim/state'
import { QUIRKS } from '../src/content/quirks'
import { BRANCHES, type BranchKey } from '../src/content/tree'
import { bare, belt, put } from './helpers'

it.each(Object.keys(BRANCHES) as BranchKey[])('no quirk combination runs away in the %s branch', b => {
  const g = bare(), u = here(g)
  const c = put(g, 'spring', 0, 1), l = put(g, 'large', 2, 1), p = put(g, 'press', 6, 1)
  put(g, 'spring', 2, 3); put(g, 'press', 7, 1); put(g, 'spring', 6, 0); belt(g, l, p)
  if (b === 'mass') put(g, 'weight', 0, 2)
  u.melt.nodes = BRANCHES[b].nodes.map(n => n.id); u.melt.branches = [b]
  const plain = steadyRate(u)
  let best = plain, s = 1
  const rnd = (n: number) => { s = (s * 48271) % 2147483647; return s % n }
  // Climb from many random starts, changing one part's quirks at a time.
  for (let start = 0; start < 12; start++) {
    for (const q of u.run.parts) q.quirks = []
    let here_ = steadyRate(u)
    for (let i = 0; i < 400; i++) {
      const part = u.run.parts[rnd(u.run.parts.length)], old = part.quirks
      const pool = Object.keys(QUIRKS).filter(q => QUIRKS[q].on(part.type))
      part.quirks = [...new Set([0, 0, 0, 0].map(() => pool[rnd(pool.length)]))]
      const r = steadyRate(u)
      if (r >= here_) here_ = r; else part.quirks = old
    }
    best = Math.max(best, here_)
  }
  expect(c && plain).toBeGreaterThan(0)
  console.log(b, 'best combination is', (best / plain).toFixed(1), 'times a plain machine')
  expect(best / plain).toBeLessThan(8)
})

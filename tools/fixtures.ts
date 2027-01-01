/** Prints save codes for browser checks: a mid-run machine and a post-Melt game. */
import { toCode } from '../src/save/save'
import { buyPart } from '../src/sim/actions'
import { here, newGame } from '../src/sim/state'
import { melt } from '../src/sim/melt'
const mid = () => {
  const g = newGame(11), u = here(g); u.run.parts = []; u.run.money = 1e5; u.run.earned = 30000; g.forever.goals = 9; g.forever.journal = ['hums', 'deep', 'overeager', 'daydreams']
  const at = (t: Parameters<typeof buyPart>[1], x: number, y: number, more = {}) => { const r = buyPart(g, t, { x, y }); if (!r.ok) throw Error(t + r.why); return Object.assign(r.part!, more) }
  const l = at('large', 2, 1, { wear: 0.65, quirks: ['hums', 'daydreams'] }), c = at('spring', 0, 1, { wear: 0.35, quirks: ['overeager'] }); at('spring', 2, 3, { wear: 0.5, quirks: [] })
  const p = at('press', 5, 1, { wear: 0.4, quirks: ['deep'] }); at('press', 6, 1)
  buyPart(g, 'belt', { x: 0, y: 0, a: l.id, b: p.id })
  const k = at('spring', 0, 5), m = at('large', 5, 4); at('spinner', 7, 4); at('spinner', 3, 4, { wear: 0.22 }); const s = at('small', 0, 4); void s
  void c; void k; void m
  u.run.money = 4200; u.run.level = { crank: 2, press: 1 }; u.run.owned = { crank: 2, press: 2 }
  return g
}
const a = mid(), b = mid(); here(b).melt.count = 2; here(b).melt.total = 40; here(b).melt.slag = 40; melt(b, [here(b).run.parts[0].id]); here(b).run.money = 5000
console.log(JSON.stringify({ mid: toCode(a), late: toCode(b) }))

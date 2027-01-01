// npm run pacing -- [hours=48] [seeds=4] [players=careful,casual,careless]   add :oddity or :mass to a player to change branch
import { build } from 'esbuild'
import { execFile } from 'node:child_process'
import { availableParallelism } from 'node:os'
const out = 'node_modules/.cache/pacing.mjs'
await build({ entryPoints: ['tools/pacing.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' })
const [hours = '48', seeds = '4', who = 'careful,casual,careless'] = process.argv.slice(2)
const jobs = who.split(',').flatMap(w => Array.from({ length: +seeds }, (_, i) => [w, hours, String(i + 1)]))
const done = []
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
  for (let j; (j = jobs.shift());) await new Promise(ok => execFile('node', [out, ...j], { maxBuffer: 1e8 }, (e, so) => { e ? console.error(j.join(' '), e.message) : done.push(JSON.parse(so)); ok() }))
}))
const med = a => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)]
for (const w of who.split(',')) {
  const r = done.filter(d => d.job === w).sort((a, b) => a.seed - b.seed)
  console.log(`${w.padEnd(16)} first Melt ${r.map(x => x.melts[0]?.open.toFixed(0) ?? '-').join('/')}m | second ${r.map(x => x.melts[1]?.h.toFixed(1) ?? '-').join('/')}h | Melts ${r.map(x => x.melts.length).join('/')} | Slag ${r.map(x => x.slag).join('/')} (median ${med(r.map(x => x.slag))}) | longest quiet ${Math.max(...r.map(x => x.quiet / 60)).toFixed(1)}m | away ${(100 * med(r.map(x => x.earnedAway / (x.earnedAway + x.earnedOpen)))).toFixed(0)}% | last 3 ${r.map(x => x.melts.slice(-3).map(m => m.slag).join(',')).join(' ')}`)
  if (process.env.V) console.log(r[0].log.join('\n'))
}

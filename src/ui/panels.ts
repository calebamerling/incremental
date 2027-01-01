import type { Game, LevelKey, Part, PartType, Universe } from '../sim/types'
import { LEVELS, PARTS, PART_ORDER } from '../content/parts'
import { QUIRKS, QUIRK_AT } from '../content/quirks'
import { BRANCHES, FOUNDRY_UPGRADES, SECRET, WORKSHOP, type BranchKey, type TreeNode } from '../content/tree'
import { GOALS } from '../content/goals'
import { buyLevel, ghostLeft, levelPrice, price, sellPrice, setLevel, unlocked } from '../sim/actions'
import { beltGrip, explain, hasNode, steadyRate, temper } from '../sim/machine'
import { MELT_AT, branchPrice, canRespec, keepSlots, meltSeen, nodeCost, nodeProblem, oddBonus, slagFor, slowing, foundryOpen, RESPEC_TIME } from '../sim/melt'
import { nextAt, repairCost, repaired, signOf } from '../sim/wear'
import { HEAT_GOOD, batchTime, canCast, canPour, castCost, purity, quality } from '../sim/foundry'
import { here } from '../sim/state'
import type { Live } from '../sim/live'
import { btn, esc, num, span } from './html'

export type Tab = 'machine' | 'melt' | 'foundry' | 'journal' | 'menu'
export interface UI { tab: Tab; selected: number | null; placing: PartType | null; fromTray: number | null; speed: number; canUndo: boolean; message: string; repairing: boolean; castType: PartType; wipeAsk: boolean; storeBad: boolean }

const signed = (v: number) => (Math.abs(v) < 0.005 ? 'no change' : `${v > 0 ? '+' : '−'}${num(Math.abs(v))}/s`)
/** Income change from trying something on a copy. Hand cranks count as wound, so early previews mean something. */
export function preview(g: Game, act: (g: Game) => unknown): number | null {
  const t = structuredClone(g)
  here(t).run.money += 1e18
  const before = steadyRate(here(t), true)
  const r = act(t) as { ok?: boolean } | undefined
  return r && r.ok === false ? null : steadyRate(here(t), true) - before
}
export const previewText = (g: Game, act: (g: Game) => unknown) => { const d = preview(g, act); return d === null ? '' : signed(d) }

export function top(live: Live, ui: UI): string {
  const u = here(live.game)
  return `<span class="money num">${num(u.run.money)}</span><span class="num dim">${num(live.income)} a second</span>`
    + (ui.speed > 1 ? `<span class="rust">Speed ×${ui.speed}</span>` : '')
    + (u.melt.count ? `<span class="slag num">${num(u.melt.slag)} Slag</span>` : '')
}
export function tabs(g: Game, ui: UI): string {
  const u = here(g), list: [Tab, string][] = [['machine', 'Machine']]
  if (meltSeen(u)) list.push(['melt', slagFor(u) ? `Melt (+${slagFor(u)})` : 'Melt'])
  if (foundryOpen(u)) list.push(['foundry', u.foundry.batch ? canPour(u.foundry.batch) ? 'Foundry: ready to pour' : `Foundry ${Math.floor(u.foundry.batch.t * 100)}%` : 'Foundry'])
  list.push(['journal', `Journal ${g.forever.journal.length}/${Object.keys(QUIRKS).length}`], ['menu', 'Menu'])
  return list.map(([k, n]) => `<button data-act="tab" data-arg="${k}" data-k="tab:${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${n}</button>`).join('')
}

const levelKeys = (u: Universe) => (Object.keys(LEVELS) as LevelKey[]).filter(k => (k === 'crank' ? unlocked(u, 'spring') : unlocked(u, k)) && (k !== 'belt' || (u.run.owned.press ?? 0) > 0 || u.melt.count > 0))
export function shop(g: Game, ui: UI): string {
  const u = here(g), r = u.run
  const parts = PART_ORDER.filter(t => unlocked(u, t)).map(t => `<button class="part${r.money < price(u, t) ? ' short' : ''}" data-act="pick" data-arg="${t}" data-k="pick:${t}" aria-pressed="${ui.placing === t && !ui.fromTray}">
    <span>${PARTS[t].name}</span><span class="cost num">${price(u, t) ? num(price(u, t)) : 'free'}</span><small>${PARTS[t].about}</small></button>`).join('')
  const soon = PART_ORDER.find(t => !unlocked(u, t) && PARTS[t].unlockAt)
  const tray = r.tray.map(p => `<button class="part" data-act="tray" data-arg="${p.id}" data-k="tray:${p.id}" aria-pressed="${ui.fromTray === p.id}"><span>${PARTS[p.type].name}</span><span class="cost dim">${p.cast ? `cast ${Math.round(p.quality * 100)}%` : p.keepsake ? 'keepsake' : 'worn'}</span><small>${p.quirks.length ? p.quirks.map(q => QUIRKS[q].name).join(', ') : `${Math.round(p.wear * 100)}% worn`}</small></button>`).join('')
  const levels = levelKeys(u).map(k => {
    const own = r.owned[k] ?? 0, at = r.level[k] ?? 0, cost = levelPrice(u, k)
    return `<div class="level"><div>${LEVELS[k].name}</div><div class="dim" style="font-size:13px">${LEVELS[k].about}</div><div class="row">
      ${btn('down', '−', { arg: k, off: at <= 0, title: `Turn ${LEVELS[k].name} down` })}<span class="lv num">${at}${own > at ? ` of ${own}` : ''}</span>${btn('up', '+', { arg: k, off: at >= own, title: `Turn ${LEVELS[k].name} up` })}
      ${btn('level', `<span class="num">${num(cost)}</span> <span class="dim">${previewText(g, t => (setLevel(here(t), k, own), buyLevel(t, k)))}</span>`, { arg: k, cls: 'buy', off: r.money < cost, title: `Buy a level of ${LEVELS[k].name} for ${num(cost)}` })}</div></div>`
  }).join('')
  return (tray ? `<div class="group"><h3>Tray</h3><div class="parts">${tray}</div></div>` : '')
    + `<div class="group"><h3>Parts</h3><div class="parts">${parts}</div>${soon ? `<p class="dim">${PARTS[soon].name} unlocks once you have earned ${PARTS[soon].unlockAt}.</p>` : ''}</div>`
    + (levels ? `<div class="group"><h3>Upgrades</h3>${levels}</div>` : '')
}

export function bar(g: Game, ui: UI): string {
  const u = here(g), left = ghostLeft(u), out: string[] = []
  if (ui.placing) {
    out.push(`<span>${ui.message || (ui.placing === 'belt' ? 'Pick the first part for the belt.' : `Pick a square for the ${PARTS[ui.placing].name.toLowerCase()}.`)}</span>`, btn('cancel', 'Stop placing'))
    const p = u.run.tray.find(o => o.id === ui.fromTray)
    if (p) out.push(btn('repair', `Repair for ${num(repairCost(u, p))}`, { arg: p.id, off: !p.wear || u.run.money < repairCost(u, p) }), btn('sell', `Sell for ${num(sellPrice(p))}`, { arg: p.id }))
  } else {
    if (u.run.parts.some(p => p.type === 'hand')) out.push(btn('wind', `Wind the crank${u.run.wound > 0 ? ` (${Math.ceil(u.run.wound)}s)` : ''}`))
    if (left.length) out.push(btn('rebuild', 'Rebuild what I can afford'), btn('clearghost', 'Clear outline'))
    out.push(btn('undo', 'Undo', { off: !ui.canUndo }))
    if (hasNode(u, 'p3')) out.push(`<label style="flex:1;min-width:190px">Crank speed <span class="num">${Math.round(u.run.throttle * 100)}%</span><input type="range" min="50" max="100" step="0.5" value="${u.run.throttle * 100}" data-in="throttle" data-k="throttle"></label>`)
  }
  return out.join('')
}

export function info(live: Live, ui: UI): string {
  const g = live.game, u = here(g), goal = GOALS[g.forever.goals]
  let s = ''
  if (ui.storeBad) s += '<p class="rust">This browser is not letting the game save. Copy a save code from the Menu before you leave.</p>'
  if (goal) s += `<div class="goal"><h3>${goal.text}</h3><p class="dim">${goal.hint}</p>${goal.reward ? `<p>Pays ${num(goal.reward)}.</p>` : ''}</div>`
  const n = ui.selected === null ? undefined : live.machine.byId.get(ui.selected)
  if (!n) return s + '<p class="dim">Select a part to see how it is doing. Drag a part to move it. Right-click removes it.</p>'
  const p = n.part, d = PARTS[p.type], t = live.machine.trains.find(t => t.nodes.includes(n))
  s += `<h2>${d.name}</h2>`
  if (p.cast) s += `<p class="dim">Cast at ${Math.round(p.quality * 100)}% quality.</p>`
  if (t) { const e = explain(u, t); s += `<p class="${e.ok ? 'good' : 'rust'}">${e.text}</p>` }
  const rows: [string, string][] = [['Speed', `${num(Math.abs(n.rpm))} rpm`]]
  if (n.want) rows.push(['Ideal speed', `${n.want} rpm`], ['Force needed', num(n.need)], ['Earning', `${num(n.income)}/s`])
  else rows.push([d.group === 'belt' ? 'Force carried' : 'Force', num(n.torque)])
  if (d.group === 'belt') rows.push(['Grips up to', num(beltGrip(u, n))])
  rows.push(['Friction', `${(n.friction * 100).toFixed(1)}%`])
  if (t && t.nodes.length > 1) rows.push(['Whole machine', `${num(t.income)}/s`])
  s += `<dl class="num">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`
  s += `<div>Wear <span class="num">${Math.round(p.wear * 100)}%</span></div><div class="meter" aria-hidden="true"><i style="width:${p.wear * 100}%"></i>${[...QUIRK_AT].map(a => `<b style="left:${a * 100}%"></b>`).join('')}</div>`
  const sign = signOf(u, p)
  if (sign) s += `<p class="hand">${sign}</p>`
  else if (nextAt(u, p) !== null) s += `<p class="dim">Grows its next quirk at ${Math.round(nextAt(u, p)! * 100)}% wear.</p>`
  s += p.quirks.map(quirk).join('')
  const cost = repairCost(u, p)
  if (ui.repairing) {
    const change = previewText(g, t => { const q = here(t).run.parts.find(o => o.id === p.id)!; Object.assign(q, repaired(q)) })
    s += `<div class="goal"><p>Repairing costs ${num(cost)} and takes wear down to ${Math.round(repaired(p).wear * 100)}%.</p>${p.quirks.length ? `<p>It loses <span class="hand">${QUIRKS[p.quirks.at(-1)!].name}</span>.</p>` : ''}<p>Income: ${change}.</p><div class="acts">${btn('repair', 'Repair it', { arg: p.id, cls: 'main', off: u.run.money < cost })}${btn('norepair', 'Leave it')}</div></div>`
  } else s += `<div class="acts">${btn('askrepair', `Repair for ${num(cost)}…`, { off: !p.wear })}${btn('remove', 'Remove', { arg: p.id })}</div>`
  return s
}
export const quirk = (q: string) => `<div class="quirk"><div class="hand">${QUIRKS[q].name}</div><div>${QUIRKS[q].up}.</div><div class="dim">${QUIRKS[q].down}.</div></div>`

function node(u: Universe, n: TreeNode, act: string, cost: number, own: boolean, bad: string | null) {
  return `<button class="node${own ? ' own' : ''}${n.final ? ' final' : ''}" data-act="${act}" data-arg="${n.id}" data-k="${act}:${n.id}"${own || bad ? ' disabled' : ''}><span class="cost num">${own ? 'Owned' : `${cost} Slag`}</span>${n.name}<small>${n.about}${!own && bad && bad !== 'Not enough Slag.' && !bad.startsWith('Buy the one') ? ` ${bad}` : ''}</small></button>`
}
export function meltPage(g: Game): string {
  const u = here(g), gain = slagFor(u), m = u.melt
  const s = [`<h2>Melt</h2><p class="narrow">Melt the machine down for Slag, then build a better one. You keep up to ${keepSlots(u)} chosen part${keepSlots(u) > 1 ? 's' : ''}, and an outline of your layout stays on the paper.</p>`]
  s.push(gain ? `<p>This machine has earned ${num(u.run.earned)} and would melt into <strong>${gain} Slag</strong>${oddBonus(u) ? `, including ${Math.round(oddBonus(u) * 100)}% extra for its quirks` : ''}.${slowing(u) ? ' <span class="hand">It has slowed down. A fresh start would probably earn Slag faster.</span>' : ''}</p>${btn('askmelt', 'Melt the machine…', { cls: 'main' })}`
    : `<p>Earn ${num(MELT_AT)} in one run to melt it. So far: <span class="num">${num(u.run.earned)}</span>.</p>`)
  if (!m.count) return s.join('')
  s.push(`<p class="dim" style="margin-top:14px">Every Slag you have ever earned adds 2% to all pay: ${num(temper(u) * 100)}% so far.</p>`)
  s.push(`<div class="cols">${(Object.keys(BRANCHES) as BranchKey[]).map(b => {
    const d = BRANCHES[b], k = branchPrice(u, b), open = m.branches.includes(b)
    return `<div><h2>${d.name}</h2><p>${d.good}<br><span class="rust">${d.price}</span></p><p class="dim">${open ? (k > 1 ? `Costs ${k} times as much, as your ${k === 4 ? 'second' : 'third'} branch.` : 'Your first branch, at normal price.') : k > 1 ? `Would cost ${k} times as much as your first branch.` : 'Your first branch costs the normal price. A second costs 4 times as much, and a third 12 times.'}</p>${d.nodes.map(n => node(u, n, 'node', nodeCost(u, n), hasNode(u, n.id), nodeProblem(u, n))).join('')}</div>`
  }).join('')}</div>`)
  if (g.forever.secrets.includes(SECRET.id)) s.push(`<div class="narrow"><h3 class="hand">Something in the margins</h3>${node(u, SECRET, 'node', SECRET.cost, hasNode(u, SECRET.id), nodeProblem(u, SECRET))}</div>`)
  else if (m.count >= 3) s.push('<p class="hand">Someone has written in the margin: “What happens if you let them fight?”</p>')
  if (m.nodes.length) s.push(`<p>${btn('respec', 'Refund all branches', { off: !canRespec(u) })} <span class="dim">${canRespec(u) ? `Free for another ${span(RESPEC_TIME - u.run.time)}.` : 'Free for three minutes after each Melt.'}</span></p>`)
  s.push(`<h2 style="margin-top:30px">Workshop</h2><p>These stay yours and never count as a branch.</p><div class="cols">${[0, 1, 2].map(c => `<div>${WORKSHOP.filter((_, i) => i % 3 === c).map(n => node(u, n, 'perm', n.cost, m.workshop.includes(n.id), m.slag < n.cost ? 'Not enough Slag.' : (n.id === 'bench2' && !m.workshop.includes('bench1')) || (n.id === 'bench3' && !m.workshop.includes('bench2')) ? 'Needs the smaller bench first.' : null)).join('')}</div>`).join('')}</div>`)
  if (m.total >= 120) s.push('<p class="hand">Some of these lines look half erased. The rest of the page is not drawn yet.</p>')
  return s.join('')
}
export function foundryPage(g: Game, ui: UI): string {
  const u = here(g), b = u.foundry.batch
  let s = '<h2>Foundry</h2><p class="narrow">Cast parts that are better than bought ones. A batch finishes by itself, even while you are away. Tend it and it comes out better.</p><div class="cols"><div class="stack">'
  if (!b) {
    const types = PART_ORDER.filter(t => canCast(u, t)), t = types.includes(ui.castType) ? ui.castType : types[0]
    s += `<label>Cast a <select data-in="cast" data-k="cast">${types.map(o => `<option value="${o}"${o === t ? ' selected' : ''}>${PARTS[o].name}</option>`).join('')}</select></label><p class="dim">Takes ${span(batchTime(u))}.</p>${btn('cast', `Start for ${num(castCost(u, t))}`, { arg: t, cls: 'main', off: u.run.money < castCost(u, t) })}`
  } else {
    const good = b.heat >= HEAT_GOOD[0] && b.heat <= HEAT_GOOD[1], clean = purity(b)
    s += `<h3>${PARTS[b.type].name}</h3><div>Batch <span class="num">${Math.floor(b.t * 100)}%</span></div><div class="meter"><i style="width:${b.t * 100}%;background:var(--dim)"></i></div>`
    if (b.poured === null) {
      s += `<div>Heat: ${good ? '<span class="good">just right</span>' : b.heat < HEAT_GOOD[0] ? '<span class="rust">too cool</span>' : '<span class="rust">too hot</span>'}</div><div class="meter"><i class="zone" style="left:${HEAT_GOOD[0] * 100}%;width:${(HEAT_GOOD[1] - HEAT_GOOD[0]) * 100}%"></i><b class="pin" style="left:${b.heat * 100}%"></b></div>
        <label>Fuel <input type="range" min="0" max="100" value="${Math.round(b.fuel * 100)}" data-in="fuel" data-k="fuel"></label><p class="dim">Heat drifts. Nudge the fuel now and then to keep it in the marked zone until the batch is 60% done.</p>`
      s += canPour(b) ? `<div>Purity <span class="num">${Math.round(clean * 100)}%</span></div><div class="meter"><i style="width:${clean * 100}%;background:var(--chalk)"></i></div>${btn('pour', 'Pour now', { cls: 'main' })}<p class="dim">Purity climbs to a peak, then drops. Left alone, it pours itself late.</p>` : '<p class="dim">Ready to pour at 50%.</p>'
    } else {
      s += `<p>Poured at ${Math.round(b.poured * 100)}% purity. Now choose how it cools.</p><div class="acts">${btn('cool', 'Cool it fast', { arg: 'fast', pressed: b.cooling === 'fast' })}${btn('cool', 'Cool it slowly', { arg: 'slow', pressed: b.cooling === 'slow' })}</div><p class="dim">Fast cooling leans towards speed quirks. Slow cooling leans towards load quirks. Either beats leaving it.</p>`
    }
    s += `<p>Quality so far: <span class="num">${Math.round(quality(b) * 100)}%</span></p>`
  }
  s += `</div><div><h3>Upgrades</h3>${FOUNDRY_UPGRADES.map(n => node(u, n, 'perm', n.cost, u.foundry.upgrades.includes(n.id), u.melt.slag < n.cost ? 'Not enough Slag.' : null)).join('')}`
  if (u.foundry.made) s += `<p class="dim" style="margin-top:14px">${u.foundry.made} cast so far. Best quality: ${Math.round(u.foundry.best * 100)}%.</p>`
  return s + '</div></div>'
}
export function journalPage(g: Game): string {
  const names = { speed: ['Fast', 'Grown by parts that spin quickly.'], load: ['Loaded', 'Grown by parts that carry a lot of force.'], idle: ['Idle', 'Grown by parts that turn with little to do.'] } as const
  return `<h2>Journal</h2><p class="narrow">Every quirk you have seen. How a part is run decides what it can grow. Each part has its own answer, so repairing it and running it the same way gives the same quirk again.</p><div class="cols">${(['speed', 'load', 'idle'] as const).map(s => `<div><h2>${names[s][0]}</h2><p class="dim">${names[s][1]}</p>${Object.keys(QUIRKS).filter(q => QUIRKS[q].style === s).map(q => (g.forever.journal.includes(q) ? quirk(q) : '<div class="quirk" style="border-color:var(--edge)"><div class="dim">Not seen yet</div></div>')).join('')}</div>`).join('')}</div>`
}
export function menuPage(g: Game, ui: UI, backup: boolean): string {
  return `<div class="narrow stack"><h2>Menu</h2>
    <div class="acts">${btn('sound', `Sound: ${g.settings.sound ? 'on' : 'off'}`, { pressed: g.settings.sound })}${btn('calm', `Reduced motion: ${g.settings.calm ? 'on' : 'off'}`, { pressed: g.settings.calm })}</div>
    <h3>Your save</h3><p>The game saves itself in this browser. If you move or rename the game file, the browser may lose track of the save, so copy a code first. A code also moves your game to another device.</p>
    <div class="acts">${btn('copy', 'Copy save code')}${btn('file', 'Download save')}</div>
    <label>Paste a save code here to load it<textarea id="code" data-k="code" spellcheck="false"></textarea></label>
    <div class="acts">${btn('load', 'Load this code')}${btn('open', 'Load from a file')}${btn('restore', 'Go back to before the last Melt', { off: !backup })}</div>
    <h3>Playtest</h3><p>Copies numbers about your progress to send with your feedback. Nothing is sent by itself.</p><div class="acts">${btn('stats', 'Copy my stats')}</div>
    <h3>Controls</h3><p>Hold Shift while placing to place several. Space winds the crank. R repairs, Delete removes, Ctrl+Z undoes and Esc stops placing. Arrow keys and Enter work on the grid.</p>
    <h3>Start over</h3><div class="acts">${ui.wipeAsk ? `<span>This erases everything, including your journal.</span>${btn('wipe', 'Erase it all')}${btn('nowipe', 'Keep playing')}` : btn('askwipe', 'Erase this game…')}</div>
    <p class="dim">Layer 1 playtest, <button data-act="version" data-k="version" style="border:0;background:none;padding:0;min-height:0;color:inherit">version 0.1</button></p></div>`
}
export function meltDialog(g: Game, keep: number[]): string {
  const u = here(g), all = [...u.run.parts, ...u.run.tray].sort((a, b) => b.quirks.length - a.quirks.length || b.quality - a.quality || b.wear - a.wear), slots = keepSlots(u)
  const line = (p: Part) => `<button data-act="keep" data-arg="${p.id}" data-k="keep:${p.id}" aria-pressed="${keep.includes(p.id)}">${PARTS[p.type].name}${p.cast ? ` (cast ${Math.round(p.quality * 100)}%)` : ''}<small>${p.quirks.length ? esc(p.quirks.map(q => QUIRKS[q].name).join(', ')) : `${Math.round(p.wear * 100)}% worn`}</small></button>`
  return `<h2>Melt the machine?</h2><ul class="plain"><li><strong class="good">You gain</strong> ${slagFor(u)} Slag</li><li><strong>You keep</strong> your Slag upgrades, journal, unlocked parts, the Foundry and an outline of this layout</li><li><strong class="rust">You lose</strong> all money, upgrades bought with money, and every part you do not pick below</li></ul>
    <h3>Keep ${slots === 1 ? 'one part' : `up to ${slots} parts`} (${keep.length} of ${slots})</h3><div class="keeps">${all.map(line).join('')}</div>
    <div class="acts">${btn('domelt', 'Melt it', { cls: 'main' })}${btn('close', 'Not yet')}</div><p class="dim">A backup is saved first. You can go back to it from the Menu.</p>`
}

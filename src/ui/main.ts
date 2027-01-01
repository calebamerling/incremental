import type { Game, GameEvent, LevelKey, Part, PartType, Run } from '../sim/types'
import { PARTS } from '../content/parts'
import { QUIRKS } from '../content/quirks'
import { BRANCHES, SECRET, type BranchKey } from '../content/tree'
import { beltProblem, buyLevel, buyPart, fits, movePart, partAt, placeFromTray, price, rebuild, rebuildAll, ghostLeft, removePart, repair, sellFromTray, setLevel, wind, type Result, type Spot } from '../sim/actions'
import { Live, goOffline, type Away } from '../sim/live'
import { buyNode, buyPermanent, keepSlots, melt, respec, slagFor } from '../sim/melt'
import { pour, setFuel, startBatch } from '../sim/foundry'
import { gridSize, here, newGame } from '../sim/state'
import { backup, fromCode, load, loadBackup, save, toCode, wipe, type Store } from '../save/save'
import { draw, layout, type View } from './draw'
import { sound } from './sound'
import { num, paint, span } from './html'
import { bar, foundryPage, info, journalPage, meltDialog, meltPage, menuPage, previewText, shop, tabs, top, type Tab, type UI } from './panels'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('grid'), dialog = $<HTMLDialogElement>('dialog')

// --- starting up -----------------------------------------------------------
const ui: UI = { tab: 'machine', selected: null, placing: null, fromTray: null, speed: 1, canUndo: false, message: '', repairing: false, castType: 'large', wipeAsk: false, storeBad: false }
const memory = new Map<string, string>()
const store: Store = (() => {
  try { localStorage.setItem('incremental-machine.test', '1'); localStorage.removeItem('incremental-machine.test'); return localStorage } catch {
    ui.storeBad = true
    return { getItem: k => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: k => void memory.delete(k) }
  }
})()
const fresh = () => { const g = newGame(Date.now() & 0x7fffffff); g.settings.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; return g }
const found = load(store)
let live = new Live(found.game ?? fresh())
const game = () => live.game
const view: View = { selected: null, hover: null, cursor: null, placing: null, dragging: null, calm: false, melts: 0 }

function toast(text: string) {
  const d = document.createElement('div')
  d.textContent = text
  $('toasts').append(d)
  while ($('toasts').children.length > 3) $('toasts').firstElementChild!.remove()
  setTimeout(() => d.remove(), 5200)
}
if (found.damaged) toast(found.game ? 'The latest save was damaged, so the one before it was loaded.' : 'The save in this browser could not be read.')

// --- one window at a time --------------------------------------------------
const me = Math.random().toString(36).slice(2), OWNER = 'incremental-machine.open'
let paused = false
function claim() { paused = false; try { store.setItem(OWNER, me) } catch { /* reported by persist */ } }
claim()
addEventListener('storage', e => {
  if (e.key !== OWNER || !e.newValue || e.newValue === me || paused) return
  paused = true
  dialog.innerHTML = '<h2>Open in another window</h2><p>The game runs in one window at a time, so they cannot overwrite each other.</p><button class="main" data-act="takeover">Play here instead</button>'
  if (!dialog.open) dialog.showModal()
})

// --- saving ----------------------------------------------------------------
let dirty = 0
function persist() {
  if (paused) return
  try { save(store, game(), Date.now()); ui.storeBad = store !== localStorage } catch { ui.storeBad = true }
  dirty = 0
}
setInterval(persist, 15000)
addEventListener('visibilitychange', () => { if (document.hidden) persist() })
addEventListener('pagehide', persist)

function welcome(a: Away) {
  if (a.seconds < 60) return
  dialog.innerHTML = `<h2>While you were away</h2><p>You were gone ${span(a.seconds)}${a.counted < a.seconds - 1 ? ', and the machine ran for the first 8 hours' : ''}.</p><ul class="plain"><li>Earned <strong>${num(a.earned)}</strong></li>${a.cast ? `<li>The Foundry finished ${a.cast} part${a.cast > 1 ? 's' : ''}</li>` : ''}${a.ready ? `<li class="hand">${a.ready} part${a.ready > 1 ? 's are' : ' is'} about to change</li>` : ''}</ul><button class="main" data-act="close">Back to work</button>`
  if (!dialog.open) dialog.showModal()
}
function away(ms: number) { const a = goOffline(game(), ms / 1000); live.refresh(); welcome(a) }
if (found.game) { const gone = Date.now() - found.game.savedAt; if (gone > 5000) away(gone) }

function swap(g: Game) { live = new Live(g); history_ = []; ui.selected = ui.placing = ui.fromTray = null; ui.canUndo = false; ui.tab = 'machine'; persist() }

// --- undo ------------------------------------------------------------------
interface Snap { parts: Part[]; tray: Part[]; bought: Run['bought']; spent: number; nextId: number }
let history_: Snap[] = []
/** Runs a layout change and remembers how to take it back. Wear gained since then is kept. */
function change(act: () => Result): Result {
  const r = here(game()).run, money = r.money
  const s: Snap = { parts: structuredClone(r.parts), tray: structuredClone(r.tray), bought: { ...r.bought }, spent: 0, nextId: game().nextId }
  const out = act()
  if (out.ok) { s.spent = money - r.money; history_.push(s); if (history_.length > 40) history_.shift(); ui.canUndo = true; changed() }
  return out
}
function undo() {
  const s = history_.at(-1), r = here(game()).run
  if (!s) return
  if (r.money + s.spent < 0) { toast('You have already spent the money from that.'); return }
  history_.pop()
  const now = new Map([...r.parts, ...r.tray].map(p => [p.id, p]))
  const restore = (p: Part): Part => { const n = now.get(p.id); return n ? { ...n, x: p.x, y: p.y, a: p.a, b: p.b } : p }
  const known = new Set([...s.parts, ...s.tray].map(p => p.id))
  const cast = r.tray.filter(p => p.cast && !known.has(p.id))
  r.parts = s.parts.map(restore); r.tray = [...s.tray.map(restore), ...cast]; r.bought = s.bought; r.money += s.spent
  ui.canUndo = history_.length > 0
  if (ui.selected !== null && !r.parts.some(p => p.id === ui.selected)) ui.selected = null
  stopPlacing(); changed()
}
function changed() { live.refresh(); dirty ||= performance.now(); lastPanels = 0 }
function say(r: Result) { if (!r.ok) toast(r.why); else if (r.note) toast(r.note); return r.ok }

// --- placing ---------------------------------------------------------------
let beltFrom: number | null = null, lastSpot = ''
function pick(t: PartType | null, tray: number | null = null) {
  const again = ui.placing === t && ui.fromTray === tray
  stopPlacing()
  if (!again && t) { ui.placing = t; ui.fromTray = tray; ui.selected = null; ui.tab = 'machine' }
  lastPanels = 0
}
function stopPlacing() { ui.placing = null; ui.fromTray = null; beltFrom = null; ui.message = ''; view.placing = null; lastSpot = '' }
const put = (g: Game, s: Spot) => (ui.fromTray !== null ? placeFromTray(g, ui.fromTray, s) : buyPart(g, ui.placing!, s))

function aim() {
  const u = here(game()), t = ui.placing, at = view.hover ?? view.cursor
  if (!t) { view.placing = null; return }
  const from = u.run.parts.find(p => p.id === beltFrom) ?? null, key = `${t}/${ui.fromTray}/${beltFrom}/${at?.x}/${at?.y}/${u.run.parts.length}`
  if (key === lastSpot) return
  lastSpot = key
  let ok = false, label = '', spot: Spot | null = null
  if (t === 'belt') {
    const over = at && partAt(u, at.x, at.y)
    if (from && over && over !== from) { const bad = beltProblem(u, from, over); ok = !bad; label = bad ?? previewText(game(), g => put(g, { x: 0, y: 0, a: from.id, b: over.id })) }
  } else if (at) {
    spot = nudge(t, at.x, at.y); ok = fits(u, t, spot.x, spot.y)
    label = ok ? previewText(game(), g => put(g, spot!)) : ''
  }
  view.placing = { type: t, spot, ok, from, label }
}
/** Keeps big parts inside the grid when pointing near an edge. */
function nudge(t: PartType, x: number, y: number) {
  const { w, h } = gridSize(here(game())), r = (PARTS[t].size - 1) / 2
  return { x: Math.min(w - 1 - r, Math.max(r, x)), y: Math.min(h - 1 - r, Math.max(r, y)) }
}
function use(x: number, y: number, more = false) {
  const u = here(game()), over = partAt(u, x, y)
  if (!ui.placing) {
    if (over) { if (ui.selected !== over.id) ui.repairing = false; ui.selected = over.id; if (over.type === 'hand') crank(); lastPanels = 0; return }
    const b = u.run.parts.find(p => p.type === 'belt' && onBelt(p, x, y))
    if (b) { ui.selected = b.id; ui.repairing = false; lastPanels = 0; return }
    const g = ghostLeft(u).find(({ p }) => p.type !== 'belt' && Math.abs(p.x - x) < PARTS[p.type].size / 2 && Math.abs(p.y - y) < PARTS[p.type].size / 2)
    if (g) say(change(() => rebuild(game(), g.i))); else { ui.selected = null; lastPanels = 0 }
    return
  }
  let r: Result
  if (ui.placing === 'belt') {
    if (beltFrom === null) { if (!over) toast('A belt starts on a part.'); else { beltFrom = over.id; ui.message = 'Now pick the other end, in the same row or column.'; lastPanels = 0 } return }
    r = change(() => put(game(), { x: 0, y: 0, a: beltFrom!, b: over?.id }))
    beltFrom = null; ui.message = ''
  } else r = change(() => put(game(), nudge(ui.placing!, x, y)))
  lastSpot = ''
  if (!say(r)) return
  // Shift keeps placing the same kind while there is money for another.
  if (!more || ui.fromTray !== null || here(game()).run.money < price(here(game()), ui.placing)) stopPlacing()
}
function onBelt(b: Part, x: number, y: number) {
  const u = here(game()), a = u.run.parts.find(p => p.id === b.a), c = u.run.parts.find(p => p.id === b.b)
  return !!a && !!c && x >= Math.min(a.x, c.x) && x <= Math.max(a.x, c.x) && y >= Math.min(a.y, c.y) && y <= Math.max(a.y, c.y)
}
function crank() { if (!here(game()).run.parts.some(p => p.type === 'hand')) return; const was = here(game()).run.wound > 0; wind(game()); if (!was) live.refresh(); lastPanels = 0 }
function remove(id: number) { if (say(change(() => removePart(game(), id)))) { if (ui.selected === id) ui.selected = null; ui.repairing = false } }

// --- pointer and keyboard --------------------------------------------------
function cellAt(e: PointerEvent | MouseEvent) {
  const b = canvas.getBoundingClientRect(), { w, h } = gridSize(here(game())), f = layout(canvas, w, h)
  const x = Math.floor((e.clientX - b.left - f.ox) / f.cell), y = Math.floor((e.clientY - b.top - f.oy) / f.cell)
  return x >= 0 && y >= 0 && x < w && y < h ? { x, y } : null
}
let down: { x: number; y: number; part: Part | undefined; px: number; py: number } | null = null
canvas.addEventListener('pointerdown', e => {
  const c = cellAt(e)
  view.cursor = null
  if (e.button !== 0 || !c) { if (!c && e.button === 0 && !ui.placing) { ui.selected = null; lastPanels = 0 } return }
  canvas.setPointerCapture(e.pointerId)
  view.hover = c
  down = { ...c, part: ui.placing ? undefined : partAt(here(game()), c.x, c.y), px: e.clientX, py: e.clientY }
})
canvas.addEventListener('pointermove', e => {
  const c = cellAt(e)
  view.hover = c
  if (!down?.part) return
  const d = view.dragging
  if (!d && Math.hypot(e.clientX - down.px, e.clientY - down.py) < 8) return
  if (!c) return
  const p = down.part, n = nudge(p.type, p.x + c.x - down.x, p.y + c.y - down.y)
  if (d && d.x === n.x && d.y === n.y) return
  const ok = fits(here(game()), p.type, n.x, n.y, p.id)
  view.dragging = { part: p, ...n, ok, label: ok ? previewText(game(), g => movePart(g, p.id, n.x, n.y)) : '' }
})
canvas.addEventListener('pointerup', e => {
  const d = view.dragging, was = down, c = cellAt(e)
  view.dragging = null; down = null
  if (d) { if (d.x !== d.part.x || d.y !== d.part.y) say(change(() => movePart(game(), d.part.id, d.x, d.y))) } else if (was && c) use(c.x, c.y, e.shiftKey)
  if (e.pointerType === 'touch') view.hover = null
})
canvas.addEventListener('pointercancel', () => { view.dragging = null; down = null; view.hover = null })
canvas.addEventListener('pointerleave', () => { if (!down) view.hover = null })
canvas.addEventListener('contextmenu', e => {
  e.preventDefault()
  if (ui.placing) { stopPlacing(); lastPanels = 0; return }
  const c = cellAt(e), u = here(game()), p = c && (partAt(u, c.x, c.y) ?? u.run.parts.find(o => o.type === 'belt' && onBelt(o, c.x, c.y)))
  // A long press on a touch screen also lands here, so only a real right-click removes.
  if (p && (e as PointerEvent).pointerType !== 'touch') remove(p.id)
})
addEventListener('keydown', e => {
  const at = e.target as HTMLElement, onGrid = at === canvas, free = onGrid || at === document.body
  if (dialog.open || at instanceof HTMLTextAreaElement) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') { stopPlacing(); lastPanels = 0; return }
  if (!free || ui.tab !== 'machine') return
  if (e.key === ' ') { e.preventDefault(); crank() }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selected !== null) remove(ui.selected)
  else if (e.key.toLowerCase() === 'r' && ui.selected !== null) { ui.repairing = !ui.repairing; lastPanels = 0 }
  else if (onGrid && e.key.startsWith('Arrow')) {
    e.preventDefault()
    const { w, h } = gridSize(here(game())), c = view.cursor ?? { x: w >> 1, y: h >> 1 }, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]!
    view.cursor = { x: Math.min(w - 1, Math.max(0, c.x + d[0])), y: Math.min(h - 1, Math.max(0, c.y + d[1])) }; view.hover = null
  } else if (onGrid && e.key === 'Enter' && view.cursor) use(view.cursor.x, view.cursor.y, e.shiftKey)
})

// --- buttons ---------------------------------------------------------------
let keep: number[] = []
async function copy(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast(done) } catch {
    dialog.innerHTML = '<h2>Copy this</h2><p>The browser blocked copying, so select the text and copy it yourself.</p><textarea readonly></textarea><div class="acts"><button data-act="close" class="main">Done</button></div>'
    dialog.querySelector('textarea')!.value = text
    if (!dialog.open) dialog.showModal()
    dialog.querySelector('textarea')!.select()
  }
}
function loadText(text: string) {
  try { const g = fromCode(text); backup(store, game()); swap(g); toast('Save loaded. Your previous game is kept as the backup.') } catch (e) { toast((e as Error).message) }
}
function stats() {
  const g = game(), u = here(g)
  return JSON.stringify({ version: '0.1', open: span(g.stats.played), away: span(g.stats.offline), melts: g.stats.melts, run: { time: span(u.run.time), earned: Math.round(u.run.earned), income: +live.machine.income.toFixed(1), levels: u.run.level, parts: u.run.parts.map(p => `${p.type}${p.quirks.length ? `[${p.quirks}]` : ''}`) }, slag: u.melt.total, branches: u.melt.branches, nodes: u.melt.nodes, workshop: u.melt.workshop, foundry: { made: u.foundry.made, best: +u.foundry.best.toFixed(2), upgrades: u.foundry.upgrades }, journal: g.forever.journal.length, secret: g.forever.secrets.length > 0, goals: g.forever.goals, placed: g.stats.placed, moved: g.stats.moved, repaired: g.stats.repaired, cranked: g.stats.cranked }, null, 1)
}
let taps = 0
const acts: Record<string, (arg: string) => void> = {
  tab: a => { ui.tab = a as Tab; ui.wipeAsk = false; stopPlacing(); $('page').scrollTop = 0 },
  pick: a => pick(a as PartType),
  tray: a => { const p = here(game()).run.tray.find(p => p.id === +a); if (p) pick(p.type, p.id) },
  cancel: stopPlacing, wind: crank, undo,
  level: a => { if (say(buyLevel(game(), a as LevelKey))) changed() },
  up: a => { const u = here(game()), k = a as LevelKey; setLevel(u, k, (u.run.level[k] ?? 0) + 1); changed() },
  down: a => { const u = here(game()), k = a as LevelKey; setLevel(u, k, (u.run.level[k] ?? 0) - 1); changed() },
  askrepair: () => { ui.repairing = true }, norepair: () => { ui.repairing = false },
  repair: a => { if (say(repair(game(), +a))) { ui.repairing = false; changed() } },
  remove: a => remove(+a),
  sell: a => { if (say(change(() => sellFromTray(game(), +a)))) stopPlacing() },
  rebuild: () => { change(() => (rebuildAll(game()) ? { ok: true } : { ok: false, why: '' })).ok || toast('Nothing in the outline is affordable yet.') },
  clearghost: () => { here(game()).run.ghost = []; changed() },
  askmelt: () => { keep = []; dialog.innerHTML = meltDialog(game(), keep); dialog.showModal() },
  keep: a => {
    const id = +a, slots = keepSlots(here(game()))
    keep = keep.includes(id) ? keep.filter(k => k !== id) : [...keep, id].slice(-slots)
    const y = dialog.querySelector('.keeps')!.scrollTop
    dialog.innerHTML = meltDialog(game(), keep); dialog.querySelector('.keeps')!.scrollTop = y
    dialog.querySelector<HTMLElement>(`[data-k="keep:${id}"]`)?.focus({ preventScroll: true })
  },
  domelt: () => {
    try { backup(store, game()) } catch { ui.storeBad = true }
    const n = slagFor(here(game()))
    if (!say(melt(game(), keep))) return
    dialog.close(); history_ = []; ui.canUndo = false; ui.selected = null; live = new Live(game()); ui.tab = 'melt'; persist()
    toast(here(game()).melt.count === 2 ? `${n} Slag. The Foundry is open.` : `${n} Slag. Spend it, then start building.`)
  },
  close: () => dialog.close(),
  takeover: () => { claim(); const l = load(store); if (l.game) live = new Live(l.game); history_ = []; ui.canUndo = false; last = Date.now(); dialog.close() },
  node: a => { const n = a === SECRET.id ? SECRET : (Object.keys(BRANCHES) as BranchKey[]).flatMap(b => BRANCHES[b].nodes).find(n => n.id === a)!; if (say(buyNode(game(), n))) changed() },
  perm: a => { if (say(buyPermanent(game(), a))) { changed() } },
  respec: () => { if (say(respec(game()))) changed() },
  cast: a => { if (say(startBatch(game(), a as PartType))) changed() },
  pour: () => { const b = here(game()).foundry.batch; if (b && say(pour(b))) changed() },
  cool: a => { const b = here(game()).foundry.batch; if (b) { b.cooling = a as 'fast' | 'slow'; changed() } },
  sound: () => { game().settings.sound = !game().settings.sound; sound(live, game().settings.sound); changed() },
  calm: () => { game().settings.calm = !game().settings.calm; changed() },
  copy: () => { game().savedAt = Date.now(); void copy(toCode(game()), 'Save code copied.') },
  file: () => { game().savedAt = Date.now(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCode(game())], { type: 'text/plain' })); a.download = 'machine-save.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) },
  load: () => loadText($<HTMLTextAreaElement>('code').value),
  open: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,text/plain'; i.onchange = () => void i.files?.[0]?.text().then(loadText); i.click() },
  restore: () => { const g = loadBackup(store); if (!g) return; backup(store, game()); g.savedAt = Date.now(); swap(g); toast('Backup loaded. Use the same button to swap back.') },
  stats: () => void copy(stats(), 'Stats copied. Paste them with your feedback.'),
  askwipe: () => { ui.wipeAsk = true }, nowipe: () => { ui.wipeAsk = false },
  wipe: () => { ui.wipeAsk = false; wipe(store); swap(fresh()) },
  version: () => { if (++taps >= 5) { const s = [1, 5, 20, 100]; ui.speed = s[(s.indexOf(ui.speed) + 1) % s.length]; toast(ui.speed > 1 ? `Playtest speed ×${ui.speed}. Tap again to change it.` : 'Normal speed.') } },
}
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('[data-act]')
  if (!b || (b as HTMLButtonElement).disabled) return
  acts[b.dataset.act!]?.(b.dataset.arg ?? '')
  lastPanels = 0
  setTimeout(() => panels(true))
})
dialog.addEventListener('cancel', e => { if (paused) e.preventDefault() })
document.addEventListener('input', e => {
  const t = e.target as HTMLInputElement, u = here(game())
  if (t.dataset.in === 'throttle') { u.run.throttle = +t.value / 100; live.refresh() }
  if (t.dataset.in === 'fuel' && u.foundry.batch) setFuel(u.foundry.batch, +t.value / 100)
  if (t.dataset.in === 'cast') { ui.castType = t.value as PartType; lastPanels = 0 }
})

// --- running ---------------------------------------------------------------
function tell(ev: GameEvent[]) {
  for (const e of ev) {
    if (e.kind === 'quirk') toast(`A ${PARTS[e.part.type].name.toLowerCase()} changed: ${QUIRKS[e.quirk].name}. ${QUIRKS[e.quirk].up}.${e.fresh ? ' New in your journal.' : ''}`)
    else if (e.kind === 'goal') toast(`Done: ${e.text}.${e.reward ? ` +${num(e.reward)}` : ''}`)
    else if (e.kind === 'secret') toast('The locked gears have started to glow. Something new is written in the Melt tab.')
    else toast(`The Foundry finished a ${PARTS[e.part.type].name.toLowerCase()} at ${Math.round(e.part.quality * 100)}% quality. It is in your tray.`)
  }
}
let last = Date.now()
function step() {
  const now = Date.now(), ms = now - last
  last = now
  if (paused || ms <= 0) return
  // A hidden window still gets a tick at least once a minute. Anything longer means the computer slept.
  if (ms > 90000) { away(ms); return }
  let s = (ms / 1000) * ui.speed
  const size = Math.max(0.1, Math.min(1, s / 60)), ev: GameEvent[] = []
  while (s > 1e-9) { const d = Math.min(size, s); ev.push(...live.tick(d)); s -= d }
  tell(ev)
  if (dirty && performance.now() - dirty > 1000) persist()
}
setInterval(step, 50)

let lastPanels = 0
function panels(force = false) {
  const now = performance.now()
  if (!force && now - lastPanels < 250) return
  lastPanels = now
  const g = game()
  paint($('top'), top(live, ui)); paint($('tabs'), tabs(g, ui), force)
  const machine = ui.tab === 'machine'
  $('machine').hidden = !machine; $('page').hidden = machine
  if (machine) { paint($('shop'), shop(g, ui), force); paint($('bar'), bar(g, ui), force); paint($('info'), info(live, ui), force) }
  else paint($('page'), ui.tab === 'melt' ? meltPage(g) : ui.tab === 'foundry' ? foundryPage(g, ui) : ui.tab === 'journal' ? journalPage(g) : menuPage(g, ui, !!store.getItem('incremental-machine.before-reset')), force)
}
let frameAt = performance.now()
function frame(now: number) {
  const dt = Math.min(0.1, (now - frameAt) / 1000)
  frameAt = now
  panels()
  if (ui.tab === 'machine') {
    aim()
    view.selected = ui.selected; view.calm = game().settings.calm; view.melts = here(game()).melt.count
    draw(canvas, live, view, dt)
  }
  sound(live, game().settings.sound && !paused)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

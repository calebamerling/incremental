import type { Part, PartType } from '../sim/types'
import { PARTS } from '../content/parts'
import { QUIRKS } from '../content/quirks'
import { gridSize, hash, here } from '../sim/state'
import type { Live } from '../sim/live'
import type { Spot } from '../sim/actions'
import { ghostLeft } from '../sim/actions'

const INK = '#d5e6fb', DIM = '#6f93c0', RUST = '#f0a070', CHALK = '#ffdf8c', PAPER = '#10294a', FAINT = '#234573'
const HAND = '"Segoe Print","Bradley Hand","Chalkboard SE","Comic Neue",cursive'

export interface View {
  selected: number | null
  hover: { x: number; y: number } | null
  cursor: { x: number; y: number } | null
  placing: { type: PartType; spot: Spot | null; ok: boolean; from: Part | null; label: string } | null
  dragging: { part: Part; x: number; y: number; ok: boolean; label: string } | null
  calm: boolean
  melts: number
}
export interface Frame { cell: number; ox: number; oy: number }

export function layout(c: HTMLCanvasElement, w: number, h: number): Frame {
  const cell = Math.floor(Math.min((c.clientWidth - 20) / w, (c.clientHeight - 20) / h, 92))
  return { cell, ox: Math.round((c.clientWidth - cell * w) / 2), oy: Math.round((c.clientHeight - cell * h) / 2) }
}

const shapes = new Map<string, Path2D>()
/** A gear outline of radius size/2, in cells. Teeth wander as the part wears. */
function gear(size: number, wear: number, seed: number): Path2D {
  const bucket = Math.floor(wear * 6), key = `${size}/${bucket}/${bucket ? seed % 5 : 0}`
  const had = shapes.get(key)
  if (had) return had
  const n = size * 8, r = size / 2, tall = 0.055, p = new Path2D()
  for (let i = 0; i < n; i++) for (const [at, out] of [[-0.3, -1], [-0.16, 1], [0.16, 1], [0.3, -1]]) {
    const a = ((i + at) / n) * Math.PI * 2
    const rr = r + out * tall + (hash(i * 31 + out * 7 + (seed % 5) * 101 + 3) - 0.5) * 0.02 * bucket
    i || at !== -0.3 ? p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  p.closePath()
  shapes.set(key, p)
  return p
}

const turned = new Map<number, number>()
export function draw(c: HTMLCanvasElement, live: Live, v: View, dt: number): Frame {
  const u = here(live.game), { w, h } = gridSize(u), f = layout(c, w, h), { cell, ox, oy } = f
  const dpr = window.devicePixelRatio || 1, W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr)
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
  const x = c.getContext('2d')!
  x.setTransform(dpr, 0, 0, dpr, 0, 0)
  x.clearRect(0, 0, c.clientWidth, c.clientHeight)
  const px = (i: number) => ox + (i + 0.5) * cell, py = (i: number) => oy + (i + 0.5) * cell

  // paper
  if (v.melts) scorch(x, ox, oy, cell * w, cell * h, Math.min(1, v.melts / 8))
  x.strokeStyle = FAINT; x.lineWidth = 1
  x.beginPath()
  for (let i = 0; i <= w; i++) { x.moveTo(ox + i * cell + 0.5, oy); x.lineTo(ox + i * cell + 0.5, oy + h * cell) }
  for (let i = 0; i <= h; i++) { x.moveTo(ox, oy + i * cell + 0.5); x.lineTo(ox + w * cell, oy + i * cell + 0.5) }
  x.stroke()
  x.strokeStyle = DIM; x.lineWidth = 1.5; x.strokeRect(ox - 4.5, oy - 4.5, w * cell + 9, h * cell + 9)

  const body = (part: Pick<Part, 'type' | 'wear' | 'seed' | 'quirks'> & Partial<Part>, cx: number, cy: number, angle: number, color: string, alpha = 1) => {
    const size = PARTS[part.type].size
    x.save()
    x.globalAlpha = alpha
    x.translate(cx, cy); x.scale(cell, cell)
    x.lineWidth = 1.6 / cell; x.lineJoin = 'round'; x.strokeStyle = color; x.fillStyle = PAPER
    if (part.quirks.length) { // a second outline that does not quite agree with the first
      x.save(); x.rotate(-angle * 0.5 + 0.12); x.globalAlpha = alpha * 0.45; x.strokeStyle = CHALK
      x.beginPath(); x.ellipse(0.02, -0.01, size / 2 + 0.06, size / 2 - 0.01, 0.4, 0, 7); x.stroke(); x.restore()
    }
    x.save(); x.rotate(angle)
    const g = gear(size, part.wear, part.seed)
    x.fill(g); x.stroke(g)
    if (part.wear > 0.08) smudge(x, size, part.wear, part.seed)
    inside(x, part.type, size)
    x.restore()
    upright(x, part)
    x.restore()
  }

  // outline of the last layout
  for (const { p } of ghostLeft(u)) {
    x.save(); x.setLineDash([4, 4]); x.strokeStyle = DIM; x.lineWidth = 1; x.globalAlpha = 0.75
    if (p.type === 'belt') {
      const a = u.run.ghost[p.a!], b = u.run.ghost[p.b!]
      if (a && b) { x.beginPath(); x.moveTo(px(a.x), py(a.y)); x.lineTo(px(b.x), py(b.y)); x.stroke() }
    } else {
      const s = PARTS[p.type].size
      x.beginPath(); x.arc(px(p.x), py(p.y), (s / 2 - 0.08) * cell, 0, 7); x.stroke()
      if (cell > 34) { x.setLineDash([]); x.fillStyle = DIM; x.font = `${Math.min(12, cell * 0.2)}px sans-serif`; x.textAlign = 'center'; x.fillText(PARTS[p.type].name.split(' ')[0], px(p.x), py(p.y) + 4) }
    }
    x.restore()
  }

  for (const t of live.machine.trains) {
    const first = t.nodes[0], now = live.rpm(first.part.id) / first.ratio
    const top = Math.max(...t.nodes.map(n => Math.abs(now * n.ratio * Math.max(1, PARTS[n.part.type].size))), 1)
    const show = Math.min(0.5, 70 / top) // slow the whole machine evenly when it is too fast to follow
    const turn = (turned.get(first.part.id) ?? 0) + (v.calm ? 0 : now * show * (Math.PI / 30) * dt)
    turned.set(first.part.id, turn)
    const solid = t.nodes.filter(n => n.part.type !== 'belt')
    for (const n of solid) {
      if (v.dragging?.part.id === n.part.id) continue
      const teeth = PARTS[n.part.type].size * 8
      const shake = t.locked && !v.calm && t.cranks.some(k => k.torque > 0) ? Math.sin(performance.now() / 40 + n.part.id) * 0.025 : 0
      body(n.part, px(n.part.x), py(n.part.y), turn * n.ratio + (n.ratio < 0 ? Math.PI / teeth : 0) + shake, n.part.id === v.selected ? CHALK : INK)
    }
    for (const b of t.belts) {
      const a = live.machine.byId.get(b.part.a!)?.part, e = live.machine.byId.get(b.part.b!)?.part
      if (a && e) belt(x, px(a.x), py(a.y), px(e.x), py(e.y), cell * 0.15, a.type === 'stacked', e.type === 'stacked', turn * b.ratio * cell * 0.15, b.part, b.part.id === v.selected ? CHALK : t.slipping === b ? RUST : INK, t.slipping === b)
    }
    for (const n of solid) {
      if (n.need) badge(x, px(n.part.x), py(n.part.y), cell, n.inBand && !t.stalled ? 'ok' : t.locked ? 'lock' : Math.abs(n.rpm) < 0.5 ? 'stop' : Math.abs(n.rpm) < n.want ? 'slow' : 'fast')
      if (n.part.quirks.length && cell >= 30) {
        x.save(); x.translate(px(n.part.x), py(n.part.y) + (PARTS[n.part.type].size / 2) * cell - 2); x.rotate(-0.06)
        x.font = `${Math.max(10, Math.min(14, cell * 0.2))}px ${HAND}`; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = PAPER; x.fillStyle = CHALK
        const text = QUIRKS[n.part.quirks.at(-1)!].name + (n.part.quirks.length > 1 ? ` +${n.part.quirks.length - 1}` : '')
        x.strokeText(text, 0, 0); x.fillText(text, 0, 0); x.restore()
      }
    }
    if (t.locked) for (const n of t.locked) { x.strokeStyle = RUST; x.lineWidth = 3; x.setLineDash([6, 5]); x.strokeRect(px(n.part.x) - cell / 2, py(n.part.y) - cell / 2, cell, cell); x.setLineDash([]) }
  }

  const label = (text: string, cx: number, cy: number) => {
    if (!text) return
    x.font = '600 14px Bahnschrift, "DIN Alternate", sans-serif'; x.textAlign = 'center'
    const tw = x.measureText(text).width / 2 + 7, lx = Math.min(c.clientWidth - tw - 2, Math.max(tw + 2, cx)), ly = Math.max(14, cy)
    x.fillStyle = INK; x.fillRect(lx - tw, ly - 12, tw * 2, 22); x.fillStyle = PAPER; x.fillText(text, lx, ly + 4)
  }
  const box = (cx: number, cy: number, size: number, ok: boolean) => { x.strokeStyle = ok ? CHALK : RUST; x.lineWidth = 2; x.setLineDash(ok ? [] : [5, 4]); x.strokeRect(px(cx) - size * cell / 2, py(cy) - size * cell / 2, size * cell, size * cell); x.setLineDash([]) }
  const p = v.placing
  if (p) {
    if (p.type === 'belt') {
      if (p.from) box(p.from.x, p.from.y, PARTS[p.from.type].size, true)
      if (p.from && v.hover) { x.strokeStyle = p.ok ? CHALK : RUST; x.lineWidth = 2; x.setLineDash(p.ok ? [] : [5, 4]); x.beginPath(); x.moveTo(px(p.from.x), py(p.from.y)); x.lineTo(px(v.hover.x), py(v.hover.y)); x.stroke(); x.setLineDash([]); label(p.label, px(v.hover.x), py(v.hover.y) - cell * 0.75) }
    } else if (p.spot) {
      const s = PARTS[p.type].size
      body({ type: p.type, wear: 0, seed: 1, quirks: [] }, px(p.spot.x), py(p.spot.y), 0, p.ok ? CHALK : RUST, 0.75)
      box(p.spot.x, p.spot.y, s, p.ok); label(p.label, px(p.spot.x), py(p.spot.y) - (s / 2) * cell - 14)
    }
  }
  if (v.dragging) { const d = v.dragging, s = PARTS[d.part.type].size; body(d.part, px(d.x), py(d.y), 0, d.ok ? CHALK : RUST, 0.85); box(d.x, d.y, s, d.ok); label(d.label, px(d.x), py(d.y) - (s / 2) * cell - 14) }
  if (v.cursor) { x.strokeStyle = CHALK; x.lineWidth = 2; x.strokeRect(px(v.cursor.x) - cell / 2 + 3, py(v.cursor.y) - cell / 2 + 3, cell - 6, cell - 6) }
  return f
}

function smudge(x: CanvasRenderingContext2D, size: number, wear: number, seed: number) {
  x.save(); x.strokeStyle = RUST; x.lineCap = 'round'
  const n = Math.round(wear * 9 * Math.sqrt(size))
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i * 13) * 6.28, r = (size / 2) * (0.55 + 0.38 * hash(seed + i * 29))
    x.globalAlpha = 0.25 + 0.5 * hash(seed + i * 7); x.lineWidth = 0.02 + 0.05 * wear * hash(seed + i * 3)
    x.beginPath(); x.arc(0, 0, r, a, a + 0.15 + 0.5 * hash(seed + i * 41) / Math.sqrt(size)); x.stroke()
  }
  x.restore()
}
/** Details that turn with the part */
function inside(x: CanvasRenderingContext2D, t: PartType, size: number) {
  const ring = (r: number) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke() }
  const spokes = (n: number, a: number, b: number) => { x.beginPath(); for (let i = 0; i < n; i++) { const t = (i / n) * 6.2832; x.moveTo(Math.cos(t) * a, Math.sin(t) * a); x.lineTo(Math.cos(t) * b, Math.sin(t) * b) } x.stroke() }
  switch (t) {
    case 'hand': ring(0.07); x.beginPath(); x.moveTo(0, 0); x.lineTo(0.3, 0); x.stroke(); x.beginPath(); x.arc(0.3, 0, 0.075, 0, 7); x.fillStyle = CHALK; x.fill(); break
    case 'spring': x.beginPath(); for (let a = 0; a < 15; a += 0.25) x.lineTo(Math.cos(a) * a * 0.022, Math.sin(a) * a * 0.022); x.stroke(); break
    case 'small': ring(0.09); spokes(3, 0.09, 0.36); break
    case 'large': case 'huge': ring(0.16); ring(size / 2 - 0.25); spokes(size === 3 ? 5 : 7, 0.16, size / 2 - 0.25); break
    case 'stacked': ring(size / 2 - 0.22); spokes(4, 0.5, size / 2 - 0.22); x.stroke(gear(1, 0, 0)); ring(0.1); break
    case 'spinner': for (let i = 0; i < 3; i++) { x.rotate(2.0944); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(0.12, 0.28, 0.34, 0.1); x.quadraticCurveTo(0.2, 0.05, 0, 0); x.stroke() } break
    case 'flywheel': ring(0.36); x.lineWidth *= 3; ring(0.28); x.lineWidth /= 3; spokes(4, 0.05, 0.24); break
    default: ring(0.37)
  }
}
/** Details that stay upright */
function upright(x: CanvasRenderingContext2D, p: Partial<Part> & { type: PartType }) {
  const beat = p.type === 'weight' ? p.charge ?? 0 : 0
  x.fillStyle = PAPER
  if (p.type === 'press') { x.strokeRect(-0.2, -0.24, 0.4, 0.1); x.strokeRect(-0.05, -0.14, 0.1, 0.18); x.strokeRect(-0.16, 0.04, 0.32, 0.1); x.beginPath(); x.moveTo(-0.24, 0.23); x.lineTo(0.24, 0.23); x.stroke() }
  if (p.type === 'hammer') { x.strokeRect(-0.22, -0.2, 0.3, 0.17); x.beginPath(); x.moveTo(0.08, -0.12); x.lineTo(0.25, -0.12); x.moveTo(-0.07, -0.03); x.lineTo(-0.07, 0.22); x.moveTo(-0.24, 0.24); x.lineTo(0.2, 0.24); x.stroke() }
  if (p.type === 'weight') { const y = 0.2 - beat * 0.36; x.beginPath(); x.moveTo(0, -0.34); x.lineTo(0, y - 0.1); x.stroke(); x.fillStyle = p.falling ? CHALK : INK; x.fillRect(-0.14, y - 0.1, 0.28, 0.2) }
}
function belt(x: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, r: number, hubA: boolean, hubB: boolean, shift: number, p: Part, color: string, slips: boolean) {
  const a = Math.atan2(y2 - y1, x2 - x1), d = Math.hypot(x2 - x1, y2 - y1), ra = hubA ? r * 0.7 : r, rb = hubB ? r * 0.7 : r
  x.save(); x.translate(x1, y1); x.rotate(a)
  const path = new Path2D(); path.moveTo(0, -ra); path.lineTo(d, -rb); path.arc(d, 0, rb, -Math.PI / 2, Math.PI / 2); path.lineTo(0, ra); path.arc(0, 0, ra, Math.PI / 2, Math.PI * 1.5); path.closePath()
  x.strokeStyle = PAPER; x.lineWidth = 7; x.stroke(path)
  x.strokeStyle = color; x.lineWidth = 3.5; x.stroke(path)
  x.strokeStyle = p.wear > 0.3 ? RUST : PAPER; x.lineWidth = 1.5; x.setLineDash([3, 9]); x.lineDashOffset = -shift; x.stroke(path); x.setLineDash([])
  if (a > Math.PI / 2 || a < -Math.PI / 2) { x.translate(d, 0); x.rotate(Math.PI) }
  const note = slips ? 'slips!' : p.quirks.length ? QUIRKS[p.quirks.at(-1)!].name : ''
  if (note) { x.font = `13px ${HAND}`; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = PAPER; x.fillStyle = slips ? RUST : CHALK; x.strokeText(note, d / 2, -r - 5); x.fillText(note, d / 2, -r - 5) }
  x.restore()
}
/** Each state has its own shape as well as its own colour. */
function badge(x: CanvasRenderingContext2D, cx: number, cy: number, cell: number, s: 'ok' | 'slow' | 'fast' | 'stop' | 'lock') {
  const r = Math.max(6, cell * 0.13)
  x.save(); x.translate(cx + cell * 0.36, cy - cell * 0.36)
  x.fillStyle = s === 'ok' ? '#a5e6c0' : RUST; x.strokeStyle = PAPER; x.lineWidth = 2
  x.beginPath()
  if (s === 'ok') x.arc(0, 0, r, 0, 7)
  else if (s === 'slow') { x.moveTo(-r, -r * 0.7); x.lineTo(r, -r * 0.7); x.lineTo(0, r) }
  else if (s === 'fast') { x.moveTo(-r, r * 0.7); x.lineTo(r, r * 0.7); x.lineTo(0, -r) }
  else x.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7)
  x.closePath(); x.fill(); x.stroke()
  if (s === 'ok') { x.beginPath(); x.moveTo(-r * 0.45, 0); x.lineTo(-r * 0.1, r * 0.4); x.lineTo(r * 0.5, -r * 0.4); x.stroke() }
  x.restore()
}
function scorch(x: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number, k: number) {
  for (let i = 0; i < 10; i++) {
    const side = i % 4, t = hash(i * 77 + 5)
    const cx = side === 0 ? ox : side === 1 ? ox + w : ox + w * t, cy = side === 2 ? oy : side === 3 ? oy + h : oy + h * t
    const r = Math.min(w, h) * (0.12 + 0.2 * hash(i * 13 + 1)), g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, `rgba(20,12,10,${0.6 * k})`); g.addColorStop(0.7, `rgba(90,48,28,${0.3 * k})`); g.addColorStop(1, 'rgba(90,48,28,0)')
    x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
}

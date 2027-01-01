import type { LevelKey, Part, Universe } from './types'
import { CRANK_STEP, GRIP_STEP, NEED_STEP, PARTS, PAY_STEP } from '../content/parts'
import { LIMITS, QUIRKS, noMods, type Mods } from '../content/quirks'

export interface MNode {
  part: Part
  mods: Mods
  ratio: number // signed speed relative to the train's first part
  base: number // the same, ignoring quirks
  friction: number
  near: MNode[]
  parent: MNode | null
  rated: number
  // settled values
  rpm: number
  torque: number // force passing through this part
  income: number
  inBand: boolean
  need: number // outputs: force needed
  want: number
}
export interface Train {
  id: number
  nodes: MNode[]
  cranks: MNode[]
  outputs: MNode[]
  weights: MNode[]
  belts: MNode[]
  efficiency: number
  slowdown: number
  locked: [MNode, MNode] | null
  grinding: boolean
  speed: number // settled speed of the first part (signed ratios apply on top)
  slipping: MNode | null
  stalled: boolean
  income: number
  cycle: { up: number; down: number; upIncome: number; downIncome: number; upTime: number; downTime: number } | null
  spare: number // force left at standstill, at the first part
}
export interface Machine { nodes: MNode[]; trains: Train[]; byId: Map<number, MNode>; income: number; quirkCount: number }

export const WEIGHT_TURNS = 30
export const WEIGHT_DROP = 2.5
const GRIND = 0.15

export const hasNode = (u: Universe, id: string) => u.melt.nodes.includes(id)
export const levelOf = (u: Universe, k: LevelKey) => u.run.level[k] ?? 0
export const sizeOf = (p: Part) => PARTS[p.type].size

export function partMods(u: Universe, p: Part): Mods {
  const m = noMods()
  const k = 1 + (hasNode(u, 'o1') ? 0.25 : 0) - (u.melt.branches.includes('precision') ? 0.25 : 0)
  for (const q of p.quirks) addMods(m, QUIRKS[q]?.mods ?? {}, k)
  return m
}
function addMods(m: Mods, add: Partial<Mods>, k: number) {
  for (const key in add) m[key as keyof Mods] += add[key as keyof Mods]! * k
}

/** Speed of b relative to a, or null when they do not touch. */
export function meshRatio(a: Part, b: Part, ea: number, eb: number): number | null {
  const d = (sizeOf(a) + sizeOf(b)) / 2
  const touch = (a.x === b.x && Math.abs(a.y - b.y) === d) || (a.y === b.y && Math.abs(a.x - b.x) === d)
  return touch ? -ea / eb : null
}
const beltRatio = (a: Part, b: Part) => (a.type === 'stacked' ? 1 / 3 : 1) * (b.type === 'stacked' ? 3 : 1)

/** Every Slag ever earned adds a little pay for good, so each run starts stronger than the last. */
export const temper = (u: Universe) => 0.02 * u.melt.total
export const castBonus = (p: Part) => (p.cast ? 0.05 + 0.2 * p.quality : 0)

export function evaluate(u: Universe, opts: { hand?: boolean } = {}): Machine {
  const run = u.run
  const hand = opts.hand ?? run.wound > 0
  const nodes: MNode[] = run.parts.map(part => ({
    part, mods: partMods(u, part), ratio: 0, base: 0, friction: 0, near: [], parent: null, rated: 1,
    rpm: 0, torque: 0, income: 0, inBand: false, need: 0, want: PARTS[part.type].want ?? 0,
  }))
  const byId = new Map(nodes.map(n => [n.part.id, n]))
  const solid = nodes.filter(n => n.part.type !== 'belt')
  const edges = new Map<MNode, { to: MNode; r: number; base: number; belt?: MNode }[]>(nodes.map(n => [n, []]))
  const link = (a: MNode, b: MNode, r: number, base: number, belt?: MNode) => {
    edges.get(a)!.push({ to: b, r, base, belt })
    edges.get(b)!.push({ to: a, r: 1 / r, base: 1 / base, belt })
  }
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i], b = solid[j]
    const base = meshRatio(a.part, b.part, sizeOf(a.part), sizeOf(b.part))
    if (base === null) continue
    const r = base * (1 + a.mods.ratio) / (1 + b.mods.ratio) * flip(a.part) * flip(b.part)
    link(a, b, r, base)
    a.near.push(b); b.near.push(a)
  }
  for (const n of nodes) if (n.part.type === 'belt') {
    const a = byId.get(n.part.a!), b = byId.get(n.part.b!)
    if (!a || !b) continue
    const r = beltRatio(a.part, b.part)
    link(a, b, r, r, n)
    n.near.push(a, b); a.near.push(n); b.near.push(n)
  }
  spreadMods(u, nodes)

  const trains: Train[] = []
  const seen = new Set<MNode>()
  for (const first of solid) {
    if (seen.has(first)) continue
    first.ratio = first.base = 1
    seen.add(first)
    const t: Train = { id: first.part.id, nodes: [first], cranks: [], outputs: [], weights: [], belts: [], efficiency: 1, slowdown: 0, locked: null, grinding: false, speed: 0, slipping: null, stalled: false, income: 0, cycle: null, spare: 0 }
    for (let i = 0; i < t.nodes.length; i++) {
      const n = t.nodes[i]
      if (n.part.type === 'belt') continue
      for (const e of edges.get(n)!) {
        if (e.belt && !seen.has(e.belt)) {
          seen.add(e.belt)
          // The belt sits between the two parts, so the flow through it is the far side's.
          e.belt.ratio = n.ratio; e.belt.base = n.base; e.belt.parent = n
          t.nodes.push(e.belt); t.belts.push(e.belt)
        }
        if (!seen.has(e.to)) {
          seen.add(e.to)
          e.to.ratio = n.ratio * e.r; e.to.base = n.base * e.base
          e.to.parent = e.belt ?? n
          t.nodes.push(e.to)
        } else {
          const off = Math.abs(n.ratio * e.r / e.to.ratio - 1), baseOff = Math.abs(n.base * e.base / e.to.base - 1)
          if (baseOff > 1e-6) t.locked ??= [n, e.to]
          else if (off > 1e-6) t.grinding = true
        }
      }
    }
    trains.push(t)
  }
  for (const t of trains) settle(u, t, hand)
  let income = 0
  for (const t of trains) income += t.income
  return { nodes, trains, byId, income, quirkCount: run.parts.reduce((s, p) => s + p.quirks.length, 0) }
}
const flip = (p: Part) => (p.quirks.some(q => QUIRKS[q]?.flips) ? -1 : 1)

function spreadMods(u: Universe, nodes: MNode[]) {
  if (hasNode(u, 'o6')) {
    const extra = nodes.map(n => {
      const shared = new Set(n.near.map(o => o.part.quirks.at(-1)).filter((q): q is string => !!q && !n.part.quirks.includes(q)))
      return [...shared].filter(q => !QUIRKS[q].mods.ratio)
    })
    nodes.forEach((n, i) => { for (const q of extra[i]) addMods(n.mods, QUIRKS[q].mods, 0.5) })
  }
  // Read every outgoing bonus first, so nothing chains from part to part.
  const near = nodes.map(n => n.near.reduce((s, o) => ({ f: s.f + o.mods.nearFriction, w: s.w + o.mods.nearWear, p: s.p + o.mods.nearPay }), { f: 0, w: 0, p: 0 }))
  const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v))
  nodes.forEach((n, i) => {
    n.mods.friction += clamp(near[i].f, LIMITS.nearFriction)
    n.mods.wear += clamp(near[i].w, LIMITS.nearWear)
    if (PARTS[n.part.type].group === 'output') n.mods.pay += clamp(near[i].p, LIMITS.nearPay)
    for (const k in LIMITS) n.mods[k as keyof Mods] = clamp(n.mods[k as keyof Mods], LIMITS[k as keyof Mods])
  })
}

interface Force { drive: (rpm: number) => number; load: number }

function settle(u: Universe, t: Train, hand: boolean) {
  let rub = t.grinding ? GRIND : 0
  const trim = 1 - (hasNode(u, 'p1') ? 0.2 : 0) - (hasNode(u, 'p4') ? 0.25 : 0)
  const wornRub = u.melt.branches.includes('oddity') ? 1.4 : 1
  for (const n of t.nodes) {
    const def = PARTS[n.part.type]
    const g = def.group
    if (g === 'crank') t.cranks.push(n)
    else if (g === 'output') t.outputs.push(n)
    else if (n.part.type === 'weight') t.weights.push(n)
    n.friction = Math.max(0.003, (def.friction + 0.12 * n.part.wear * wornRub) * trim * (1 - 2 * castBonus(n.part)) + n.mods.friction) * u.laws.friction
    rub += n.friction
    t.slowdown += n.mods.slowdown + (n.part.type === 'flywheel' ? 4 : 0)
    n.rated = def.rated * (g === 'output' ? 1 : Math.pow(CRANK_STEP, levelOf(u, 'crank')))
    if (g === 'output') {
      const lv = levelOf(u, n.part.type as LevelKey)
      n.need = def.torque! * Math.pow(NEED_STEP, lv) * (1 + n.mods.need)
      n.rated = n.need
    }
  }
  t.efficiency = 1 / (1 + rub)
  if (t.locked) {
    const push = t.cranks.reduce((s, c) => s + (crankForce(u, c, hand)?.torque ?? 0), 0)
    for (const c of t.cranks) c.torque = crankForce(u, c, hand)?.torque ?? 0
    if (hasNode(u, 'strain')) t.income = push * 0.08 * Math.pow(PAY_STEP / NEED_STEP, levelOf(u, 'crank'))
    return
  }
  if (!t.weights.length) { t.income = solve(u, t, hand, null); return }

  // Weighted machines work in two strokes: outputs rest while weights rise, then everything runs as they fall.
  const spin = (phase: 'up' | 'down') => {
    const income = solve(u, t, hand, phase)
    const mean = t.weights.reduce((s, n) => s + Math.abs(n.rpm), 0) / t.weights.length / 60
    return { income, speed: t.speed, time: mean > 1e-9 ? WEIGHT_TURNS / (phase === 'down' ? WEIGHT_DROP : 1) / mean : Infinity }
  }
  const up = spin('up'), down = spin('down')
  const stuck = up.time === Infinity
  t.cycle = { up: up.speed, down: down.speed, upIncome: 0, downIncome: down.income, upTime: up.time, downTime: down.time }
  t.stalled = stuck || down.time === Infinity
  t.income = t.stalled ? 0 : down.income * down.time / (up.time + down.time)
}

function crankForce(u: Universe, n: MNode, hand: boolean) {
  const def = PARTS[n.part.type]
  if (n.part.type === 'hand' && !hand) return null
  const mass = u.melt.branches.includes('mass')
  const torque = def.torque! * Math.pow(CRANK_STEP, levelOf(u, 'crank')) * (1 + n.mods.torque + castBonus(n.part) + (hasNode(u, 'm1') ? 0.35 : 0) + (hasNode(u, 'm5') ? 0.4 : 0))
  const free = def.free! * (1 + n.mods.speed - (mass ? 0.1 : 0)) * (hasNode(u, 'p3') ? u.run.throttle : 1)
  return { torque, free }
}

export function beltGrip(u: Universe, n: MNode) {
  return PARTS.belt.torque! * Math.pow(GRIP_STEP, levelOf(u, 'belt')) * (1 + n.mods.grip + castBonus(n.part) + (hasNode(u, 'm5') ? 0.4 : 0))
}

/** Finds the steady speed where drive equals load, writes it to the nodes, and returns income per second. */
function solve(u: Universe, t: Train, hand: boolean, phase: 'up' | 'down' | null): number {
  const force = new Map<MNode, Force>()
  let top = 0
  for (const n of t.nodes) {
    const r = Math.abs(n.ratio)
    const f: Force = { drive: () => 0, load: 0 }
    const c = PARTS[n.part.type].group === 'crank' ? crankForce(u, n, hand) : null
    if (c) {
      f.drive = rpm => c.torque * (1 - rpm / c.free)
      top = Math.max(top, c.free / r)
    }
    if (n.need && phase !== 'up') f.load = n.need
    if (n.part.type === 'weight') {
      const dead = hasNode(u, 'm3')
      const lift = PARTS.weight.torque! * Math.pow(CRANK_STEP, levelOf(u, 'crank')) * u.laws.gravity * (1 + castBonus(n.part))
      if (phase === 'up') f.load = lift * (dead ? 1.3 : 1)
      else {
        f.drive = rpm => lift * WEIGHT_DROP * (dead ? 2 : 1) * (1 - rpm / 240)
        top = Math.max(top, 240 / r)
      }
    }
    force.set(n, f)
  }
  const flow = new Map<MNode, number>()
  const net = (w: number) => {
    let total = 0
    for (const n of t.nodes) {
      const r = Math.abs(n.ratio), f = force.get(n)!
      const v = r * (f.drive(r * w) * t.efficiency - f.load)
      flow.set(n, v); total += v
    }
    for (let i = t.nodes.length - 1; i > 0; i--) {
      const n = t.nodes[i]
      if (n.parent) flow.set(n.parent, flow.get(n.parent)! + flow.get(n)!)
    }
    let worst = 0
    t.slipping = null
    for (const b of t.belts) {
      const r = Math.abs(b.ratio), over = Math.abs(flow.get(b)!) - beltGrip(u, b) * r
      if (over > worst) { worst = over; t.slipping = b }
    }
    return total - worst
  }
  let w = 0
  t.spare = net(0)
  t.stalled = top > 0 && t.spare <= 0
  if (top > 0 && t.spare > 0) {
    let lo = 0, hi = top
    for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (net(mid) > 0) lo = mid; else hi = mid }
    w = lo
    net(w)
  }
  t.speed = w
  for (const n of t.nodes) n.torque = 0
  for (const n of t.nodes) {
    const r = Math.abs(n.ratio)
    n.rpm = w === 0 ? 0 : n.ratio * w
    const f = Math.abs(flow.get(n)!) / r
    const own = Math.abs(force.get(n)!.load - Math.max(0, force.get(n)!.drive(r * w)))
    n.torque = Math.max(n.torque, n.parent ? f : 0, own)
    if (n.parent) n.parent.torque = Math.max(n.parent.torque, Math.abs(flow.get(n)!) / Math.abs(n.parent.ratio))
  }
  return phase === 'up' ? rest(t) : pay(u, t, phase === 'down')
}
function rest(t: Train) { for (const n of t.outputs) { n.income = 0; n.inBand = false } return 0 }

function pay(u: Universe, t: Train, falling: boolean): number {
  let sum = 0
  const wheels = Math.min(3, t.nodes.filter(n => n.part.type === 'flywheel').length)
  const whole = Math.min(0.5, t.nodes.reduce((s, n) => s + n.mods.trainPay, 0))
  const cabinet = hasNode(u, 'o5') ? Math.min(0.4, 0.02 * u.run.parts.reduce((s, p) => s + p.quirks.length, 0)) : 0
  for (const n of t.outputs) {
    const type = n.part.type as 'spinner' | 'press' | 'hammer'
    const band = 0.1 + n.mods.band + 0.06 * wheels + (hasNode(u, 'p3') ? 0.04 : 0)
    const x = Math.abs(n.rpm) / n.want
    n.inBand = x >= 1 - band && x <= 1 + band
    const shape = speedPay(x, band)
    const bonus = 1 + temper(u) + n.mods.pay + castBonus(n.part) + whole + cabinet + (n.inBand && hasNode(u, 'p5') ? 0.35 : 0) + (type !== 'spinner' && hasNode(u, 'm4') ? 0.3 : 0)
    const special = (hasNode(u, 'p6') && Math.abs(x - 1) <= 0.05 ? 2 : 1) * (falling && hasNode(u, 'm6') ? 2.5 : 1)
    n.income = PARTS[type].pay! * Math.pow(PAY_STEP, levelOf(u, type)) * shape * bonus * special
    sum += n.income
  }
  return sum
}
export function speedPay(x: number, band: number) {
  if (x < 1 - band) return (x / (1 - band)) ** 2
  return x > 1 + band ? Math.max(0.1, 1 - (x - 1 - band)) : 1
}

/** Income per second once every machine has settled. Hand cranks count only while wound. */
export const steadyRate = (u: Universe, hand?: boolean) => evaluate(u, { hand }).income

/** One plain sentence on what is holding a train back. */
export function explain(u: Universe, t: Train): { ok: boolean; text: string } {
  const name = (n: MNode) => PARTS[n.part.type].name.toLowerCase()
  const num = (v: number) => (v >= 100 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, ''))
  if (t.locked) return { ok: false, text: `Locked. Two paths ask the ${name(t.locked[1])} to turn in different ways at once.` }
  if (!t.cranks.length) return { ok: false, text: 'Nothing is turning this. Connect a crank.' }
  if (t.cranks.every(c => c.part.type === 'hand') && u.run.wound <= 0 && t.speed === 0) return { ok: false, text: 'Waiting for you to wind the hand crank.' }
  if (t.weights.length && t.cycle?.upTime === Infinity) return { ok: false, text: 'The cranks are too weak to lift the weight.' }
  if (t.stalled) {
    if (t.slipping) return { ok: false, text: `Stalled. A belt is slipping: it grips ${num(beltGrip(u, t.slipping))} and is being asked for ${num(t.slipping.torque)}.` }
    const n = [...t.outputs].sort((a, b) => b.need * Math.abs(b.ratio) - a.need * Math.abs(a.ratio))[0]
    if (n) return { ok: false, text: `Stalled. The ${name(n)} needs ${num(n.need)} force and is getting ${num(Math.max(0, n.need + t.spare / Math.abs(n.ratio)))}.` }
    return { ok: false, text: 'Stalled. Too much load for these cranks.' }
  }
  if (!t.outputs.length) return { ok: false, text: 'Turning freely, but nothing here earns money.' }
  if (t.slipping) return { ok: false, text: `A belt is slipping and wasting force. It grips ${num(beltGrip(u, t.slipping))}.` }
  const off = t.outputs.filter(n => !n.inBand).sort((a, b) => a.income - b.income)[0]
  if (off) {
    const slow = Math.abs(off.rpm) < off.want
    return { ok: false, text: `The ${name(off)} is too ${slow ? 'slow' : 'fast'}: ${num(Math.abs(off.rpm))} rpm, and it wants ${off.want}.` }
  }
  if (t.grinding) return { ok: false, text: 'Running, but a quirk makes the gears grind against each other.' }
  return { ok: true, text: 'Running well. Every output is at its ideal speed.' }
}

import type { Game } from '../sim/types'
import { VERSION } from '../sim/state'
import { PARTS } from '../content/parts'
import { QUIRKS } from '../content/quirks'

/** Upgrades[n] turns a version n save into version n + 1. Never edit a released entry. */
const UPGRADES: Record<number, (s: any) => any> = {}
const PREFIX = 'MACHINE1.'

const checksum = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) }
export const pack = (g: Game) => { const body = JSON.stringify(g); return checksum(body) + '|' + body }

export function unpack(text: string): Game {
  const cut = text.indexOf('|'), body = text.slice(cut + 1)
  if (cut < 1 || checksum(body) !== text.slice(0, cut)) throw new Error('This save is damaged.')
  let s = JSON.parse(body)
  if (s.version > VERSION) throw new Error('This save is from a newer version of the game.')
  while (s.version < VERSION) { if (!UPGRADES[s.version]) throw new Error('This save is too old to read.'); s = UPGRADES[s.version](s); s.version++ }
  check(s)
  return s
}
function check(s: any): asserts s is Game {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  const u = s?.universes?.[s.current], r = u?.run
  const parts = r && Array.isArray(r.parts) && Array.isArray(r.tray) ? [...r.parts, ...r.tray] : null
  const ok = parts && num(r.money) && num(r.earned) && num(s.nextId) && u.melt && u.foundry && s.forever && s.settings
    && parts.every((p: any) => Object.hasOwn(PARTS, p?.type) && num(p.id) && num(p.wear) && num(p.seed) && Array.isArray(p.quirks) && p.quirks.every((q: string) => Object.hasOwn(QUIRKS, q)) && (p.type === 'belt' || (Number.isInteger(p.x) && Number.isInteger(p.y))))
  if (!ok) throw new Error('This is not a save from this game.')
}

const encode = (s: string) => btoa(Array.from(new TextEncoder().encode(s), c => String.fromCharCode(c)).join(''))
const decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)))
export const toCode = (g: Game) => PREFIX + encode(pack(g))
export function fromCode(code: string): Game {
  const c = code.replace(/\s+/g, '')
  if (!c.startsWith(PREFIX)) throw new Error('This is not a save from this game.')
  let text: string
  try { text = decode(c.slice(PREFIX.length)) } catch { throw new Error('This save code is incomplete.') }
  return unpack(text)
}

export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const KEY = 'incremental-machine'
export const SLOTS = { a: `${KEY}.a`, b: `${KEY}.b`, reset: `${KEY}.before-reset` }
const turn = `${KEY}.turn`
/** Writes to alternate slots, so a write cut short never costs more than one save. */
export function save(store: Store, g: Game, now: number) {
  g.savedAt = now
  const slot = store.getItem(turn) === 'a' ? 'b' : 'a'
  store.setItem(SLOTS[slot], pack(g))
  store.setItem(turn, slot)
}
export const backup = (store: Store, g: Game) => store.setItem(SLOTS.reset, pack(g))
export function load(store: Store): { game: Game | null; damaged: boolean } {
  let damaged = false, best: Game | null = null
  for (const k of [SLOTS.a, SLOTS.b]) {
    const text = store.getItem(k)
    if (!text) continue
    try { const g = unpack(text); if (!best || g.savedAt > best.savedAt) best = g } catch { damaged = true }
  }
  return { game: best, damaged }
}
export function loadBackup(store: Store): Game | null {
  try { return unpack(store.getItem(SLOTS.reset) ?? '') } catch { return null }
}
export function wipe(store: Store) { for (const k of [SLOTS.a, SLOTS.b, turn]) store.removeItem(k) }

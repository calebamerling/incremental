import { here, makePart, newGame } from '../src/sim/state'
import type { Game, Part, PartType } from '../src/sim/types'

export function bare(): Game { const g = newGame(7); here(g).run.parts = []; return g }
export function put(g: Game, type: PartType, x: number, y: number, more: Partial<Part> = {}): Part {
  const p = Object.assign(makePart(g, type, x, y, 0), more)
  here(g).run.parts.push(p)
  return p
}
export const belt = (g: Game, a: Part, b: Part, more: Partial<Part> = {}) => put(g, 'belt', 0, 0, { a: a.id, b: b.id, ...more })

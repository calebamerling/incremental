import type { LevelKey, PartType } from '../sim/types'

export interface PartDef {
  name: string
  size: number
  group: 'crank' | 'gear' | 'belt' | 'output' | 'store'
  cost: number
  growth: number
  friction: number
  rated: number // torque that counts as a heavy load at level 0
  about: string
  torque?: number // cranks: force when stalled. outputs: force needed. weights: force to lift
  free?: number // cranks: speed with no load
  want?: number // outputs: ideal speed
  pay?: number
  unlockAt?: number // run earnings needed in the first run
  workshop?: string
  node?: string
}

export const PARTS: Record<PartType, PartDef> = {
  hand: { name: 'Hand crank', size: 1, group: 'crank', cost: 5, growth: 3, friction: 0.02, rated: 8, torque: 10, free: 120, about: 'Turns while you wind it. Click it, or press Space.' },
  spring: { name: 'Spring crank', size: 1, group: 'crank', cost: 40, growth: 1.55, friction: 0.02, rated: 8, torque: 10, free: 120, unlockAt: 15, about: 'Turns by itself. The faster it spins, the less it pushes.' },
  small: { name: 'Small gear', size: 1, group: 'gear', cost: 4, growth: 1.15, friction: 0.02, rated: 9, about: 'Carries motion to whatever it touches.' },
  large: { name: 'Large gear', size: 3, group: 'gear', cost: 12, growth: 1.25, friction: 0.03, rated: 27, about: 'Three times slower and three times stronger than a small part touching it.' },
  huge: { name: 'Huge gear', size: 5, group: 'gear', cost: 400, growth: 1.5, friction: 0.04, rated: 45, node: 'm2', about: 'Five times slower and stronger than a small part touching it.' },
  stacked: { name: 'Stacked gear', size: 3, group: 'gear', cost: 250, growth: 1.4, friction: 0.035, rated: 27, workshop: 'stacked', about: 'A large gear with a small hub. A belt on its hub turns the other end three times slower.' },
  belt: { name: 'Belt', size: 0, group: 'belt', cost: 8, growth: 1.2, friction: 0.015, rated: 40, torque: 40, about: 'Joins two parts in the same row or column at the same speed. Slips if it carries too much.' },
  spinner: { name: 'Spinner', size: 1, group: 'output', cost: 10, growth: 1.9, friction: 0.02, rated: 2, torque: 1.5, want: 180, pay: 1, about: 'Earns money. Wants to spin fast, with little force.' },
  press: { name: 'Press', size: 1, group: 'output', cost: 90, growth: 1.9, friction: 0.02, rated: 12, torque: 9, want: 40, pay: 3, unlockAt: 60, about: 'Earns money. Wants medium speed and a firm push.' },
  hammer: { name: 'Hammer', size: 1, group: 'output', cost: 900, growth: 1.9, friction: 0.03, rated: 65, torque: 50, want: 12, pay: 11, workshop: 'hammer', about: 'Earns money. Slow, and needs enormous force.' },
  weight: { name: 'Weight', size: 1, group: 'store', cost: 300, growth: 1.6, friction: 0.025, rated: 8, torque: 6, workshop: 'weight', about: 'Uses force to rise, then falls and gives it back in one strong burst.' },
  flywheel: { name: 'Flywheel', size: 1, group: 'store', cost: 150, growth: 1.8, friction: 0.025, rated: 9, workshop: 'flywheel', about: 'Steadies its machine. Outputs accept a wider range of speeds.' },
}
export const PART_ORDER = Object.keys(PARTS) as PartType[]

/** Distance two belt ends may be apart, in cells. */
export const BELT_REACH = 8

export const LEVELS: Record<LevelKey, { name: string; cost: number; growth: number; about: string }> = {
  crank: { name: 'Stronger cranks', cost: 60, growth: 2.1, about: 'Cranks and weights push 30% harder per level.' },
  spinner: { name: 'Finer spinners', cost: 50, growth: 2.1, about: 'Pays 45% more per level, and needs 25% more force.' },
  press: { name: 'Heavier presses', cost: 200, growth: 2.1, about: 'Pays 45% more per level, and needs 25% more force.' },
  hammer: { name: 'Heavier hammers', cost: 2500, growth: 2.1, about: 'Pays 45% more per level, and needs 25% more force.' },
  belt: { name: 'Belt grip', cost: 80, growth: 2, about: 'Belts carry 35% more force per level before slipping.' },
}
export const CRANK_STEP = 1.3
export const NEED_STEP = 1.25
export const PAY_STEP = 1.45
export const GRIP_STEP = 1.35

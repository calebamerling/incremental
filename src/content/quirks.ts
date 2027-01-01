import type { PartType, Style } from '../sim/types'
import { PARTS } from './parts'

/** Every field adds to the same field on other quirks. Nothing multiplies. */
export interface Mods {
  torque: number; speed: number; friction: number; wear: number; pay: number; need: number
  band: number; grip: number; ratio: number; slowdown: number; trainPay: number
  nearFriction: number; nearWear: number; nearPay: number
}
export const noMods = (): Mods => ({ torque: 0, speed: 0, friction: 0, wear: 0, pay: 0, need: 0, band: 0, grip: 0, ratio: 0, slowdown: 0, trainPay: 0, nearFriction: 0, nearWear: 0, nearPay: 0 })

/** Ceilings on the total of each kind, per part. */
export const LIMITS: { [K in keyof Mods]: [number, number] } = {
  torque: [-0.5, 0.8], speed: [-0.5, 0.6], friction: [-0.1, 0.2], wear: [-0.7, 2], pay: [-0.5, 1], need: [-0.5, 1],
  band: [0, 0.35], grip: [-0.5, 1.2], ratio: [-0.2, 0.2], slowdown: [0, 8], trainPay: [0, 0.5],
  nearFriction: [-0.03, 0.05], nearWear: [-0.6, 1], nearPay: [0, 0.5],
}

export interface Quirk { name: string; style: Style; up: string; down: string; sign: string; on: (t: PartType) => boolean; mods: Partial<Mods>; flips?: boolean }
const group = (...g: string[]) => (t: PartType) => g.includes(PARTS[t].group)
const any = () => true

export const QUIRKS: Record<string, Quirk> = {
  overeager: { name: 'Overeager', style: 'speed', up: 'Turns 15% faster', down: 'Wears 40% faster', sign: 'It strains to go faster.', on: group('crank'), mods: { speed: 0.15, wear: 0.4 } },
  hums: { name: 'Hums', style: 'speed', up: 'Parts it touches rub less', down: 'Rubs a little more itself', sign: 'There is a faint note in the metal.', on: any, mods: { nearFriction: -0.01, friction: 0.01 } },
  slick: { name: 'Slick', style: 'speed', up: 'Rubs much less', down: 'Wears 30% faster, grips 15% less', sign: 'Its edges look polished.', on: any, mods: { friction: -0.03, wear: 0.3, grip: -0.15 } },
  hasty: { name: 'Hasty', style: 'speed', up: 'Pays 25% more', down: 'Needs 10% more force', sign: 'It keeps starting early.', on: group('output'), mods: { pay: 0.25, need: 0.1 } },
  whistles: { name: 'Whistles', style: 'speed', up: 'Outputs it touches pay 10% more', down: 'Rubs a little more', sign: 'Air whistles past it.', on: any, mods: { nearPay: 0.1, friction: 0.008 } },
  lightfoot: { name: 'Lightfoot', style: 'speed', up: 'Needs 20% less force', down: 'Pays 8% less', sign: 'It barely touches what it works on.', on: group('output'), mods: { need: -0.2, pay: -0.08 } },
  giddy: { name: 'Giddy', style: 'speed', up: 'Rubs less', down: 'Parts it touches wear 30% faster', sign: 'It shivers when it turns.', on: any, mods: { friction: -0.022, nearWear: 0.3 } },

  stubborn: { name: 'Stubborn', style: 'load', up: 'Pushes 25% harder', down: 'Turns 10% slower', sign: 'It has started to lean in.', on: group('crank'), mods: { torque: 0.25, speed: -0.1 } },
  memory: { name: 'Long memory', style: 'load', up: 'Keeps turning after the power stops', down: 'Slow to get going', sign: 'It carries on a moment too long.', on: any, mods: { slowdown: 3, band: 0.04 } },
  clenched: { name: 'Clenched', style: 'load', up: 'Grips 50% harder', down: 'Rubs a little more', sign: 'It has gone very tight.', on: group('belt'), mods: { grip: 0.5, friction: 0.01 } },
  bites: { name: 'Bites', style: 'load', up: 'Outputs it touches pay 15% more', down: 'Rubs more', sign: 'Its teeth look sharper.', on: group('gear', 'store'), mods: { nearPay: 0.15, friction: 0.018 } },
  deep: { name: 'Deep stroke', style: 'load', up: 'Pays 35% more', down: 'Needs 20% more force', sign: 'Each stroke goes further down.', on: group('output'), mods: { pay: 0.35, need: 0.2 } },
  calloused: { name: 'Calloused', style: 'load', up: 'Wears 50% slower', down: 'Rubs a little more', sign: 'The surface has thickened.', on: any, mods: { wear: -0.5, friction: 0.008 } },
  braced: { name: 'Braced', style: 'load', up: 'Parts it touches wear 30% slower', down: 'Wears 15% faster itself', sign: 'It seems to hold its neighbours up.', on: any, mods: { nearWear: -0.3, wear: 0.15 } },

  tooth: { name: 'Extra tooth', style: 'idle', up: 'Counts as 10% bigger', down: 'Its ratio is never quite right', sign: 'You count its teeth twice.', on: group('gear'), mods: { ratio: 0.1 } },
  backwards: { name: 'Backwards', style: 'idle', up: 'Parts it touches wear 40% slower', down: 'Turns the wrong way', sign: 'Its shadow turns the other way.', on: group('gear'), mods: { nearWear: -0.4 }, flips: true },
  daydreams: { name: 'Daydreams', style: 'idle', up: 'Its whole machine pays 5% more', down: 'Rubs more', sign: 'It is not quite paying attention.', on: any, mods: { trainPay: 0.05, friction: 0.015 } },
  dusk: { name: 'Dusk shift', style: 'idle', up: 'Happy at a much wider range of speeds', down: 'Pays 5% less', sign: 'It works best when nobody looks.', on: group('output'), mods: { band: 0.2, pay: -0.05 } },
  lazy: { name: 'Lazy', style: 'idle', up: 'Rubs much less', down: 'Slow to get going', sign: 'It leans on the others.', on: any, mods: { friction: -0.035, slowdown: 2 } },
  static: { name: 'Static', style: 'idle', up: 'Pushes and grips 12% harder', down: 'Parts it touches rub a little more', sign: 'Dust jumps towards it.', on: group('belt', 'crank'), mods: { torque: 0.12, grip: 0.25, nearFriction: 0.005 } },
}
export const QUIRK_AT = [0.3, 0.6, 0.9]
export const FOURTH_AT = 1

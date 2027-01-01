import type { Game, Universe } from '../sim/types'
import type { Machine } from '../sim/machine'
import { PARTS } from './parts'

export interface Goal { text: string; hint: string; reward: number; done: (g: Game, u: Universe, m: Machine) => boolean }
const has = (u: Universe, t: string) => u.run.parts.some(p => p.type === t)

export const GOALS: Goal[] = [
  { text: 'Place the spinner touching the hand crank', hint: 'Pick Spinner on the parts list, then click a square beside the crank.', reward: 5, done: (_g, _u, m) => m.trains.some(t => t.outputs.length > 0 && t.cranks.length > 0) },
  { text: 'Wind the crank and earn 5', hint: 'Click the hand crank a few times, or press Space.', reward: 20, done: (_g, u) => u.run.earned >= 5 },
  { text: 'Get a spinner up to its ideal speed', hint: 'Join the crank to a large gear with a belt, in the same row or column. Then touch a spinner to the middle of the gear\u2019s edge.', reward: 40, done: (_g, _u, m) => m.trains.some(t => t.outputs.some(n => n.part.type === 'spinner' && n.inBand)) },
  { text: 'Place a spring crank', hint: 'It turns by itself, so the machine earns while you think.', reward: 20, done: (_g, u) => has(u, 'spring') },
  { text: 'Earn from a press', hint: 'Touch a crank to a large gear, then run a belt from the gear to the press. That is slower, but three times stronger.', reward: 80, done: (_g, _u, m) => m.trains.some(t => t.outputs.some(n => n.part.type === 'press' && n.income > 0)) },
  { text: 'Buy an upgrade', hint: 'Heavier outputs pay more but need more force. You can turn levels back down.', reward: 100, done: (_g, u) => Object.values(u.run.owned).some(v => (v ?? 0) > 0) },
  { text: 'Earn 10 a second', hint: 'Select a part to see what is holding its machine back.', reward: 200, done: (_g, _u, m) => m.income >= 10 },
  { text: 'Wait for a part to grow a quirk', hint: 'How you run a part decides what it grows: fast, heavily loaded, or idling.', reward: 300, done: g => g.forever.journal.length > 0 },
  { text: 'Run a large gear, a press and a spinner together', hint: 'They can be separate machines on the same grid.', reward: 400, done: (_g, u, m) => has(u, 'large') && ['press', 'spinner'].every(k => m.nodes.some(n => n.part.type === k && n.income > 0)) },
  { text: 'Earn 60 a second', hint: 'Try moving things. Removing an unworn part refunds it in full.', reward: 1000, done: (_g, _u, m) => m.income >= 60 },
  { text: 'Melt the machine down', hint: 'Open the Melt tab. You choose what to keep.', reward: 0, done: (_g, u) => u.melt.count > 0 },
  { text: 'Find 5 different quirks', hint: 'The journal shows what you have found.', reward: 2000, done: g => g.forever.journal.length >= 5 },
  { text: 'Cast a part in the Foundry', hint: 'It opens after your second Melt.', reward: 5000, done: (_g, u) => u.foundry.made > 0 },
  { text: 'Run a hammer at its ideal speed', hint: 'It needs about nine times the force of a bare crank. Chain two large gears with a belt.', reward: 10000, done: (_g, _u, m) => m.nodes.some(n => n.part.type === 'hammer' && n.inBand) },
  { text: 'Find 12 different quirks', hint: 'Some only grow on parts with very little to do.', reward: 50000, done: g => g.forever.journal.length >= 12 },
]
export const partName = (t: keyof typeof PARTS) => PARTS[t].name

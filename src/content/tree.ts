export type BranchKey = 'precision' | 'oddity' | 'mass'
export interface TreeNode { id: string; name: string; cost: number; about: string; final?: boolean }
export const BRANCHES: Record<BranchKey, { name: string; good: string; price: string; nodes: TreeNode[] }> = {
  precision: {
    name: 'Precision', good: 'Clean, exact, well-kept machines.', price: 'Quirks grow 35% slower and are 25% weaker.',
    nodes: [
      { id: 'p1', name: 'Fine files', cost: 1, about: 'All parts rub 20% less.' },
      { id: 'p2', name: 'Steady hands', cost: 2, about: 'Repairs cost half as much.' },
      { id: 'p3', name: 'Governor', cost: 4, about: 'Adds a speed dial for your cranks, and outputs accept a slightly wider range.' },
      { id: 'p4', name: 'Polish', cost: 8, about: 'All parts rub another 25% less.' },
      { id: 'p5', name: 'Calibration', cost: 15, about: 'Outputs at their ideal speed pay 35% more.' },
      { id: 'p6', name: 'Perfect pitch', cost: 30, about: 'Outputs within 5% of their exact ideal speed pay double.', final: true },
    ],
  },
  oddity: {
    name: 'Oddity', good: 'Worn, strange, carefully arranged machines.', price: 'Worn parts rub 40% more, and repairs cost 50% more.',
    nodes: [
      { id: 'o1', name: 'Strange taste', cost: 1, about: 'Quirks are 25% stronger, good and bad.' },
      { id: 'o2', name: 'Long hours', cost: 2, about: 'Parts age 50% faster.' },
      { id: 'o3', name: 'Sentiment', cost: 4, about: 'Keep one more part through each Melt.' },
      { id: 'o4', name: 'Fourth oddity', cost: 8, about: 'Parts can grow a fourth quirk at full wear.' },
      { id: 'o5', name: 'Cabinet of wonders', cost: 15, about: 'Each quirk on the grid adds 2% pay, up to 40%.' },
      { id: 'o6', name: 'Contagion', cost: 30, about: 'Each part shares its newest quirk, at half strength, with parts it touches.', final: true },
    ],
  },
  mass: {
    name: 'Mass', good: 'Big, heavy machines that pay in bursts.', price: 'Cranks cost 50% more and turn 10% slower.',
    nodes: [
      { id: 'm1', name: 'Heavy hands', cost: 1, about: 'Cranks push 35% harder.' },
      { id: 'm2', name: 'Huge gears', cost: 2, about: 'Unlocks the huge gear.' },
      { id: 'm3', name: 'Dead weight', cost: 4, about: 'Weights store and release twice as much.' },
      { id: 'm4', name: 'Follow-through', cost: 8, about: 'Presses and hammers pay 30% more.' },
      { id: 'm5', name: 'Thick axles', cost: 15, about: 'Cranks push another 40% harder, and belts grip 40% more.' },
      { id: 'm6', name: 'Avalanche', cost: 30, about: 'While a weight is falling, its machine pays 2.5 times as much.', final: true },
    ],
  },
}
export const BRANCH_PRICE = [1, 4, 12]
export const SECRET: TreeNode = { id: 'strain', name: 'Strain engine', cost: 10, about: 'Gears locked in a fight with each other earn money from the strain.' }

/** Permanent purchases, outside the branches. */
export const WORKSHOP: TreeNode[] = [
  { id: 'bench1', name: 'Longer bench', cost: 1, about: 'The grid grows to 10 by 7.' },
  { id: 'hammer', name: 'Hammer', cost: 2, about: 'Unlocks the hammer, an output for slow, powerful machines.' },
  { id: 'flywheel', name: 'Flywheel', cost: 3, about: 'Unlocks the flywheel, which widens the speeds outputs accept.' },
  { id: 'weight', name: 'Weight', cost: 5, about: 'Unlocks the weight, which stores force and releases it in a burst.' },
  { id: 'bench2', name: 'Second bench', cost: 8, about: 'The grid grows to 12 by 9.' },
  { id: 'stacked', name: 'Stacked gear', cost: 12, about: 'Unlocks a large gear with a hub that slows belts down.' },
  { id: 'night', name: 'Night shift', cost: 18, about: 'Time away earns 65% instead of 50%.' },
  { id: 'bench3', name: 'Workshop floor', cost: 30, about: 'The grid grows to 16 by 12.' },
  { id: 'shelf', name: 'Mantelpiece', cost: 45, about: 'Keep one more part through each Melt.' },
]
export const FOUNDRY_UPGRADES: TreeNode[] = [
  { id: 'bellows', name: 'Bellows', cost: 5, about: 'Batches finish 30% sooner.' },
  { id: 'twin', name: 'Twin mould', cost: 15, about: 'Each batch makes two parts.' },
]

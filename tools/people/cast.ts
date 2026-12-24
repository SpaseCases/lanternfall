// The villagers the game draws: twelve bodies out of the look study, each in its rig group.
// Colours here are only for pictures; in the game skin, hair and cloth are dealt per villager
// (src/render/castLooks.ts).

import { roll, type Look } from './villager.ts';
import type { GroupName } from './rig.ts';
import type { WorkOutfit } from './workClothes.ts';
import { WORK_LOOKS } from '../../src/render/villagerLooks.ts';

export interface VillagerBody { name: string; group: GroupName; look: Look }

const V = (name: string, group: GroupName, look: Look): VillagerBody => ({ name, group, look });
export const VILLAGERS: VillagerBody[] = [
  V('farmer', 'men', roll(2, { woman: false, age: 1, outfit: 'farmer', hat: 'straw', beard: 'short', hairStyle: 'short', a: '#4f6b84', b: '#9c8c70' })),
  V('hooded', 'men', roll(5, { woman: false, age: 1, outfit: 'hooded', hat: 'hood', beard: 'full', a: '#757245', b: '#6a4c34' })),
  V('smith', 'men', roll(16, { woman: false, age: 1, outfit: 'smith', hat: 'none', hairStyle: 'crop', beard: 'full', skin: '#d6a27a', hair: '#2e2019', a: '#9c8c70', b: '#54402f', build: { woman: false, girth: 1.05, belly: 0.15, shoulders: 1, stoop: 0, weight: 0 } })),
  V('labourer', 'men', roll(3, { woman: false, age: 0, outfit: 'labourer', hat: 'none', hairStyle: 'curls', beard: 'none', skin: '#e4b794', hair: '#a3582c', a: '#a0583a', b: '#3f5468' })),
  V('trader', 'men', roll(18, { woman: false, age: 1, outfit: 'trader', hat: 'bycocket', beard: 'moustache', skin: '#d6a27a', hair: '#241914', a: '#6b7a80', b: '#8f3f2e' })),
  V('kirtle', 'women', roll(6, { woman: true, age: 1, outfit: 'kirtle', hat: 'kerchief', a: '#8f3f2e', b: '#b8944a', prop: 'basket' })),
  V('maid', 'women', roll(1, { woman: true, age: 0, outfit: 'maid', hat: 'none', hairStyle: 'tied', a: '#3f5468', b: '#8f3f2e' })),
  V('goodwife', 'women', roll(10, { woman: true, age: 1, outfit: 'goodwife', hat: 'veil', a: '#66703f', b: '#b8944a' })),
  V('crownbraid', 'women', roll(9, { woman: true, age: 1, outfit: 'kirtle', hat: 'crownbraid', hairStyle: 'tied', a: '#66703f', b: '#8f3f2e' })),
  V('widow', 'women', roll(4, { woman: true, age: 2, outfit: 'widow', hat: 'kerchief', skin: '#ecc4a6', a: '#54402f', b: '#4f6b84' })),
  V('loosehair', 'women', roll(12, { woman: true, age: 0, outfit: 'maid', hat: 'none', hairStyle: 'loose', skin: '#ecc4a6', hair: '#93451f', a: '#a5803a', b: '#47573f' })),
  V('elder', 'elder', roll(11, { woman: false, age: 2, outfit: 'elder', hat: 'none', hairStyle: 'balding', beard: 'long', skin: '#e0a888', a: '#7d776c', b: '#8f3f2e', prop: 'staff' })),
];

/** 9q: a man and a woman in each trade's clothes. The game deals them their own skin and hair; the
 *  cloth's dyes are the trade's (WORK_LOOKS in src/render/villagerLooks.ts). The seeds are the farmer's and the maid's: the folds of their skirts clear every movement. */
const W = (outfit: WorkOutfit, man: Partial<Look>, woman: Partial<Look>): VillagerBody[] => {
  const [a, b] = WORK_LOOKS.find((w) => w.name === outfit)!.cloth;
  return [
    V(`${outfit}-man`, 'men', roll(2, { woman: false, age: 1, outfit, a, b, ...man })),
    V(`${outfit}-woman`, 'women', roll(1, { woman: true, age: 1, outfit, a, b, hairStyle: 'tied', ...woman })),
  ];
};
export const WORKERS: VillagerBody[] = [
  ...W('hunter', { hat: 'hood', beard: 'short', skin: '#d6a27a', hair: '#5f4029' }, { hat: 'hood', hairStyle: 'bald' }),
  ...W('fisher', { hat: 'brim', hairStyle: 'short', beard: 'full', hair: '#a8a196' }, { hat: 'brim' }),
  ...W('smithy', { hat: 'cap', hairStyle: 'crop', beard: 'full', hair: '#2e2019' }, { hat: 'cap' }),
  ...W('miner', { hat: 'cap', hairStyle: 'crop', beard: 'stubble' }, { hat: 'cap' }),
  ...W('baker', { hat: 'puff', hairStyle: 'bald', beard: 'moustache', hair: '#7a5636' }, { hat: 'puff' }),
  ...W('priest', { hat: 'none', hairStyle: 'balding', beard: 'none' }, { hat: 'veil', hairStyle: 'bald' }),
  ...W('herder', { hat: 'straw', hairStyle: 'short', beard: 'short', hair: '#8f6a3c' }, { hat: 'straw' }),
];
/** Every villager body the game loads. */
export const ALL_VILLAGERS: VillagerBody[] = [...VILLAGERS, ...WORKERS];

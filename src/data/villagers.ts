// A villager's body and name, worked out from their id alone: the same villager always looks the same and is
// called the same. Read by the drawing (villagerLooks.ts) and by the sim's words (29: who was led away).

/** A steady random number (0 to 1) per villager and question, with no link between questions. */
export function unitRandom(id: number, salt: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export function weighted<T>(list: readonly T[], weight: (x: T) => number, u: number): T {
  let x = u * list.reduce((a, b) => a + weight(b), 0);
  for (const v of list) if ((x -= weight(v)) < 0) return v;
  return list[list.length - 1]!;
}

/** The villagers' bodies (public/units/villager-<name>.bin and -far.bin), and how often each is picked. */
export const VILLAGER_BODIES: { name: string; woman: boolean; old: boolean; weight: number; size: number }[] = [
  { name: 'farmer', woman: false, old: false, weight: 8, size: 0.99 },
  { name: 'hooded', woman: false, old: false, weight: 5, size: 0.99 },
  { name: 'smith', woman: false, old: false, weight: 3, size: 1.005 },
  { name: 'labourer', woman: false, old: false, weight: 7, size: 0.98 },
  { name: 'trader', woman: false, old: false, weight: 3, size: 0.99 },
  { name: 'kirtle', woman: true, old: false, weight: 6, size: 0.93 },
  { name: 'maid', woman: true, old: false, weight: 5, size: 0.92 },
  { name: 'goodwife', woman: true, old: false, weight: 5, size: 0.93 },
  { name: 'crownbraid', woman: true, old: false, weight: 5, size: 0.93 },
  { name: 'widow', woman: true, old: true, weight: 3, size: 0.915 },
  { name: 'loosehair', woman: true, old: false, weight: 4, size: 0.925 },
  { name: 'elder', woman: false, old: true, weight: 4, size: 0.97 },
];

/** The body villager `id` was born with (villagerLooks.ts dresses it). */
export const bodyOf = (id: number): (typeof VILLAGER_BODIES)[number] => weighted(VILLAGER_BODIES, (x) => x.weight, unitRandom(id, 7));

const MEN = ['Adam', 'Alan', 'Aldous', 'Bennet', 'Conrad', 'Edmund', 'Edric', 'Gerard', 'Gilbert', 'Godwin', 'Hamon', 'Harold', 'Hugh', 'Ivo', 'Jocelyn', 'Lambert', 'Miles', 'Osbert', 'Oswin', 'Piers', 'Ralph', 'Reynold', 'Roland', 'Simon', 'Tobias', 'Walter', 'Warin', 'Wystan'];
const WOMEN = ['Ada', 'Agnes', 'Alditha', 'Amice', 'Anna', 'Avice', 'Beatrice', 'Cecily', 'Clemence', 'Edith', 'Ela', 'Emma', 'Estrild', 'Godiva', 'Hawise', 'Hilda', 'Ida', 'Isolde', 'Joan', 'Mabel', 'Margery', 'Matilda', 'Muriel', 'Petronel', 'Rohese', 'Sabina', 'Sunniva', 'Ysolt'];
/** 29: what villager `id` is called. */
export function villagerName(id: number): string {
  const list = bodyOf(id).woman ? WOMEN : MEN;
  return list[Math.floor(unitRandom(id, 21) * list.length)]!;
}

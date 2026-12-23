// 9d: what the panel and the build ghost say of the deer and fish a hut lives off. No DOM, so tests can read it.

import type { Building, SimState } from '../sim/types.ts';
import { herdSize, herdsNear, jettyTurn, stockOf, waterAt, waterOf } from '../sim/wildlife.ts';

const herdWord = (n: number): string => (n === 1 ? 'one herd' : `${n} herds`);

/** Over the stock bar: "Deer in reach: 5 of 8 (one herd)", "Fish in the pond: 60 of 100" ('' for other buildings). */
export function stockSays(s: SimState, b: Building): string {
  const k = stockOf(s, b);
  if (!k) return '';
  // 9n: what the general left for them.
  const rack = b.rack > 0 ? `. Waiting on the ${b.kind === 'hunter' ? 'bench' : 'deck'}: ${b.rack}` : '';
  if (b.kind === 'hunter') return `Deer in reach: ${k.now} of ${k.cap} (${herdWord(herdsNear(s, b.x, b.y).length)})${rack}`;
  return `Fish in ${waterOf(s, b)?.pond ? 'the pond' : 'this stretch of river'}: ${k.now} of ${k.cap}${rack}`;
}

/** Under the ghost of a hut: what it would live off there. */
export function gameSays(s: SimState, kind: 'hunter' | 'fisher', x: number, y: number): string | null {
  if (kind === 'hunter') {
    const herds = herdsNear(s, x, y);
    return `Deer in reach: ${herds.reduce((n, i) => n + herdSize(s, i), 0)} (${herdWord(herds.length)})`;
  }
  const w = waterAt(s, x, y, jettyTurn(s, x, y));
  return w ? `${w.pond ? 'A pond' : 'The river'}: ${w.fish} fish` : null;
}

// M10a: the words of the orders: what each squad order, tactic and general's call does and needs. The army
// panel's buttons and the help both read them. No DOM.

import { SOLDIER, SQUAD_TYPES, TACTICS, type SquadType, type Tactic } from '../sim/config.ts';
import type { SquadOrder } from '../sim/types.ts';

export const TYPE_NAME: Record<SquadType, string> = { pike: 'Pikemen', knight: 'Knights', archer: 'Archers', cavalry: 'Cavalry' };
export const TYPE_TIP: Record<SquadType, string> = {
  pike: 'Cheap. Long reach, a deep line that holds the gap and stops horses; reach over a wall',
  knight: 'Heavy and costly: tough, hits hard, beats pikemen; best sent round the side of a fight',
  archer: 'Shoot from behind your line; run from foes up close, and horsemen ride them down',
  cavalry: 'Fast, with a hard first blow after a gallop; rides down archers, weak against pikes. Each needs a horse from the stable',
};
/** What recruiting one man takes. */
export const kitText = (t: SquadType): string =>
  [...(t === 'cavalry' ? ['1 horse'] : []), ...Object.entries(SOLDIER[t].kit).map(([r, n]) => `${n} ${n === 1 && r === 'weapons' ? 'weapon' : r}`)].join(', ');

export const ORDERS: { order: SquadOrder; label: string; tip: string }[] = [
  { order: 'hold', label: 'Hold', tip: 'Stay here, whatever happens in town, and fight only what comes near. Without it a squad goes to help where raiders attack, then walks back. Ends a tactic. Key Shift + H' },
  { order: 'move', label: 'Move', tip: 'Drag on the ground to lay their line, a dot for each man (or click to send them there). With a mouse, a right-drag does it at once' },
  { order: 'attack', label: 'Attack', tip: 'Click near raiders: march there and fight them, round the side if another squad holds them' },
  { order: 'walls', label: 'Walls', tip: 'Click a wall or a tower: man it. Archers in an archer tower shoot faster and further than villagers' },
  { order: 'gate', label: 'Gate', tip: 'Click a gate: stand inside it' },
  { order: 'camp', label: 'Camp', tip: 'Click a region with a bandit camp: clear it' },
];
/** 9v: each tactic's button and Shift + key. */
export const TACTIC_KEYS: Record<string, Tactic | 'hold' | undefined> = { KeyH: 'hold', KeyL: 'shields', KeyB: 'brace', KeyC: 'charge', KeyV: 'volley' };
export const TACTIC_BTNS: { tactic: Tactic; label: string; tip: string }[] = [
  { tactic: 'shields', label: 'Shield wall', tip: 'Knights lock shields: arrows from the front hardly hurt them, but they walk at half pace and hit softer. A move keeps the wall up; any other order ends it. Key Shift + L' },
  { tactic: 'brace', label: 'Brace', tip: 'Pikemen stand fast with their pikes down: deadly to horses that run onto them. They stay where they are until told otherwise. Key Shift + B' },
  { tactic: 'charge', label: 'Charge', tip: 'Click near raiders: knights and cavalry run straight in, and the first blow hits hard and throws men back. They need room for a run-up. Key Shift + C' },
  { tactic: 'volley', label: 'Volley', tip: 'Click a spot: archers shoot together, further than they can aim, at whoever stands in the ring. Best at a crowd. Until the next order they shoot at nothing else. Key Shift + V' },
];
/** The general's calls, by the action in binds.ts. */
export const GENERAL_ORDERS: { id: 'follow' | 'charge' | 'hold'; label: string; tip: string }[] = [
  { id: 'follow', label: 'Follow me', tip: 'Squads near the general fall in behind him' },
  { id: 'charge', label: 'Charge', tip: 'Squads near the general go for the raiders' },
  { id: 'hold', label: 'Hold', tip: 'Squads near the general stand where they are' },
];

/** Which squads can do a tactic. */
export const whoCan = (t: Tactic): string => SQUAD_TYPES.filter((s) => TACTICS[s].includes(t)).map((s) => TYPE_NAME[s].toLowerCase()).join(' or ');
export const orderTip = (o: (typeof ORDERS)[number]): string => `${o.label}\n${o.tip}\nCosts: nothing\nNeeds: a chosen squad`;
export const tacticTip = (o: (typeof TACTIC_BTNS)[number]): string => `${o.label}\n${o.tip}\nCosts: nothing\nNeeds: chosen ${whoCan(o.tactic)}`;

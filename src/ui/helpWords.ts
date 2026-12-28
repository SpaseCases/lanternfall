// M10a: what the help says, a short page a system (the owner's pick, 2026-12-24), with costs and needs and no
// damage or day figures. The numbers come from config.ts and the keys from the binds as they are now.
// Keep it in step with the hints (hintWords.ts). No DOM.

import { ACTIONS, key, type Action } from '../game/binds.ts';
import { GEAR, GREAT_SIEGE_YEAR, MERCS, SEAT, SQUAD_TYPES } from '../sim/config.ts';
import { seatName } from '../sim/seat.ts';
import { TOOL_NAMES } from '../data/tools.ts';
import { GENERAL_ORDERS, ORDERS, TACTIC_BTNS, TYPE_NAME, TYPE_TIP, kitText, whoCan } from './orderWords.ts';

/** A heading over its lines, or rows of name and what it does. */
export interface Part { head: string; lines?: string[]; rows?: [string, string][] }
export interface Topic { id: string; title: string; parts(pad: boolean): Part[] }

const k = (id: string): string => key(id) || '(no key)';
const price = (c: { wood?: number; stone?: number; gold?: number; iron?: number }): string =>
  [c.wood && `${c.wood} wood`, c.stone && `${c.stone} stone`, c.gold && `${c.gold} gold`, c.iron && `${c.iron} iron`].filter(Boolean).join(', ');
const keys = (which: (a: Action) => boolean): [string, string][] => ACTIONS.filter(which).map((a) => [a.name, k(a.id)]);

/** What the mouse or the trackpad does. */
export const ways = (pad: boolean): [string, string][] => pad
  ? [
      ['Move the view', `Slide two fingers, or ${k('up')} ${k('left')} ${k('down')} ${k('right')}`],
      ['Zoom', 'Pinch'],
      ['Turn the view', `${k('turnLeft')} and ${k('turnRight')}, or hold ${k('turnDrag')} and drag`],
      ['Choose squads', 'Click a soldier, or drag a box round them'],
      ['Send squads', `${k('order')}, then click. Drag to lay their line; click raiders to attack`],
      ['As the general', `Click or ${k('strike')} to strike, hold ${k('block')} to block`],
    ]
  : [
      ['Move the view', `${k('up')} ${k('left')} ${k('down')} ${k('right')} or the arrows`],
      ['Zoom', 'The wheel'],
      ['Turn the view', `Drag with the right button, or ${k('turnLeft')} and ${k('turnRight')}`],
      ['Choose squads', 'Click a soldier, or drag a box round them'],
      ['Send squads', 'Right-click. Right-drag to lay their line; right-click raiders to attack'],
      ['As the general', 'Left button strikes, right button blocks'],
    ];

export const TOPICS: readonly Topic[] = [
  {
    id: 'overhead', title: 'Controls: overhead',
    parts: (pad) => [
      { head: pad ? 'Trackpad' : 'Mouse', rows: ways(pad).slice(0, 5) },
      { head: 'Keys', rows: keys((a) => a.group === 'Both views' || a.group === 'Overhead') },
      { head: 'Building', lines: ['Pick a tool from the bar at the bottom, then click or drag on the ground. Esc puts it away. Each tool’s key is written on its button, and you can change any key under Controls.'] },
    ],
  },
  {
    id: 'general-keys', title: 'Controls: as the general',
    parts: (pad) => [
      { head: 'Looking and fighting', rows: [['Look around', pad ? 'Move on the trackpad' : 'Move the mouse'], ways(pad)[5]!] },
      { head: 'Keys', rows: keys((a) => a.group === 'Both views' || a.group === 'As the general') },
      { head: 'Fixed keys', lines: ['1 to 6 pick the sword, mace, axe, bow, crossbow or lance, if he has it. Esc lets go of the mouse.'] },
    ],
  },
  {
    id: 'town', title: 'Your town',
    parts: () => [
      { head: 'People', lines: [`Put a house by a road that leads to your main building: each has room for more villagers. Near such a road, a building lays the last piece itself. New people come while there is room and food. They take jobs at your workplaces; those with none build and haul. The Stores sheet sets how many to keep free.`] },
      { head: 'Raising your main building', lines: ['A higher level lets you hold more regions and build more. The button by the top bar raises it.'], rows: ([1, 2, 3] as const).map((l): [string, string] => [`To a ${seatName(l)}`, `${price(SEAT.raise[l])}, with ${SEAT.raise[l].people} people in the town`]) },
      { head: 'Looking after it', lines: ['Buildings wear down and burn. A builder’s hut repairs them, and a well helps put fires out.'] },
    ],
  },
  {
    id: 'food', title: 'Food',
    parts: () => [
      { head: 'Where it comes from', lines: ['A farmhouse tends the fields you drag round it. Gatherers, hunters and fishers find food in the wild. Coops, pigpens and byres keep animals.'] },
      { head: 'Keeping it', lines: ['Food spoils, some kinds much faster than others. Wheat and flour keep; a smokehouse makes meat and fish keep; a granary slows spoiling.', 'Fields rest in winter, so store enough in summer and autumn. Berries stay on the bush all year, but a picked one fruits again only in spring.'] },
    ],
  },
  {
    id: 'crafts', title: 'Wood, stone and trade',
    parts: () => [
      { head: 'Getting goods', lines: ['Woodcutters fell trees, a quarry digs stone and mines dig ore. A storehouse gives more room and a nearer place to drop things.'] },
      { head: 'Making things', lines: ['Workshops turn one good into another: hover over a workshop or a good to see what it takes.'] },
      { head: 'Trade', lines: ['A market sells cloth and copper wares to pedlars. A trading post brings caravans: buy and sell there, or leave standing orders.'] },
    ],
  },
  {
    id: 'mood', title: 'Happiness and taxes',
    parts: () => [
      { head: 'Happiness', lines: ['One score for the whole town, from food, water, a church, a tavern, safety and more. Click it in the top bar to see each part.', 'A happy town works faster and draws settlers; an unhappy one slows, and people may leave.'] },
      { head: 'Taxes', lines: ['Fed villagers pay gold each morning. Click your main building to set how much; higher taxes please people less.'] },
    ],
  },
  {
    id: 'land', title: 'Land',
    parts: () => [
      { head: 'Claiming a region', lines: [`A ${TOOL_NAMES.scoutpost.toLowerCase()} sends scouts to hidden regions. Clear a region’s bandit camp, then put an ${TOOL_NAMES.outpost.toLowerCase()} on it. Lose the outpost and you lose the region: its workplaces stop, and after a season they fall to ruin. Take it back with a new outpost and they start again; builders put ruins up for half the price.`, `You need a ${seatName(1)} or better to hold more than your home.`] },
    ],
  },
  {
    id: 'raids', title: 'Raids and walls',
    parts: () => [
      { head: 'Raids', lines: ['Raiders come by day or by night, from the first autumn on, and grow each year. A horn sounds before they arrive; click the warning to look.'] },
      { head: 'Defences', lines: ['Towers shoot while someone is up in them. Palisades and stone walls slow raiders, and gates shut when they come near. At night, light the ground or your archers will not see far.', `Stone walls and gatehouses need a ${seatName(SEAT.stoneWall)}.`] },
      { head: 'Warlords', lines: ['Warlords in the far valley may send word. Answer the card: pay, bargain or refuse.'] },
    ],
  },
  {
    id: 'army', title: 'The army',
    parts: () => [
      { head: 'Squads', lines: [`The ${seatName(1)} trains one small squad; barracks train more and bigger ones. Each soldier is a villager and takes kit from the stores.`], rows: SQUAD_TYPES.map((t): [string, string] => [TYPE_NAME[t], `${TYPE_TIP[t]}. ${kitText(t)} a man.`]) },
      { head: 'Hired soldiers', lines: ['They march in under their own crest and leave if you cannot pay.'], rows: SQUAD_TYPES.map((t): [string, string] => [TYPE_NAME[t], `${MERCS[t].men} men for ${MERCS[t].hire} gold, then ${MERCS[t].men * MERCS[t].keep} a morning`]) },
      { head: 'Orders', rows: ORDERS.map((o): [string, string] => [o.label, o.tip]) },
      { head: 'Tactics', rows: TACTIC_BTNS.map((o): [string, string] => [`${o.label} (${whoCan(o.tactic)})`, o.tip]) },
    ],
  },
  {
    id: 'general', title: 'The general',
    parts: () => [
      { head: 'Fighting in person', lines: [`Press ${k('general')} to see through the general’s eyes and fight beside your men; press it again to go back. The town carries on either way.`, `He steps out of your main building. Choose a squad first, or click a gate with soldiers by it, and he steps out there.`, `The compass at the top shows your main building, your squads and the nearest raiders anyone has seen; ${k('face')} turns him to them.`, 'If he falls he is taken captive: pay the ransom or win him back.'] },
      { head: 'Plunder', lines: ['Raiders kill the men they catch outdoors and tie up one or two of the women. When they leave unbeaten they lead those away and carry off up to half of a good, 10 to a man.', 'To free her, bring down the man who tied her up, break the band, or get the general or a soldier to her.', 'What gets away waits in a camp: point at it to see what it holds. Storm the camp to have it all back, or buy your people back.'] },
      { head: 'Warlords in person', lines: ['From the second year on each warlord leads one raid a year himself, and his men in the Great Siege. Look for the man with the banner, behind his men. When he goes down, part of his band runs.', 'If the general had a hand in it, he is yours: take a ransom, free him for a truce, or keep him in the dungeon under your manor. No raids of his come while you hold him, but after a season he starts working his way out. Let him escape, and his next raid is bigger.', 'Only taking his stronghold ends him for good.'] },
      { head: 'Calling your squads', rows: GENERAL_ORDERS.map((o): [string, string] => [`${o.label} (${k(o.id)})`, o.tip]) },
      { head: 'Gear', lines: ['Buy weapons at a smithy and a war horse at a stable.'], rows: Object.entries(GEAR).map(([item, g]): [string, string] => [item === 'horse' ? 'War horse' : item[0]!.toUpperCase() + item.slice(1), price(g)]) },
    ],
  },
  {
    id: 'winter', title: 'Winter and winning',
    parts: () => [
      { head: 'Winter', lines: ['A siege army camps outside and builds rams, ladders and towers. The town eats its stores and burns firewood.', 'From the third year some come in two camps, on two sides of the town. A scout post tells you which sides, a day ahead.', `By night the besiegers sleep by their fire. The general can creep in and hold ${k('use')} at an engine to burn it with his torch, one each trip. A guard sees him in the light, or close by in the dark: an eye below the crosshair opens as he is nearly seen.`] },
      { head: 'Winning and losing', lines: [`Hold out through the Great Siege, in the winter of year ${GREAT_SIEGE_YEAR}, to win. If your main building falls, the town is lost.`] },
    ],
  },
];

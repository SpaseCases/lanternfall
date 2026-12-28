// M10a: the words of the tooltips: what each build tool and good is, what it costs and what it needs. The
// numbers and recipes come from config.ts, so a balance change can't leave them stale. No DOM.

import { BUILDABLE, ENGINE, FIELD, FORGE, JOBS, LIGHT, PASTURE, RECIPES, ROAD, ROADLESS, SEAT, STONE_GRADE, UPGRADES, WALK, WEAVER, BUILDINGS, type BuildableKind, type BuildingKind, type JobKind, type Resource } from '../sim/config.ts';
import { costOf, lockedBy, seatLevel, seatName, stoneLocked } from '../sim/seat.ts';
import type { SimState } from '../sim/types.ts';
import { TOOL_NAMES, type Tool } from '../data/tools.ts';
import { key } from '../game/binds.ts';
import { toolWaitLine } from './waitWords.ts';

export const GOOD_NAME: Record<Resource, string> = { wood: 'Wood', stone: 'Stone', bread: 'Bread', veg: 'Vegetables', berries: 'Berries', meat: 'Meat', fish: 'Fish', smoked: 'Smoked food', eggs: 'Eggs', milk: 'Milk', hay: 'Hay', wool: 'Wool', flax: 'Flax', cloth: 'Cloth', wheat: 'Wheat', flour: 'Flour', barley: 'Barley', ale: 'Ale', ore: 'Iron ore', coal: 'Coal', copper: 'Copper ore', goldore: 'Gold ore', iron: 'Iron', steel: 'Steel', weapons: 'Weapons', steelarms: 'Steel weapons', wares: 'Copper wares', gold: 'Gold' };

const low = (r: Resource): string => GOOD_NAME[r].toLowerCase();
const list = (of: Partial<Record<Resource, number>>): string => Object.entries(of).map(([r, n]) => `${n} ${low(r as Resource)}`).join(' and ');
/** What one batch turns into what, from the recipes. */
const turns = (k: JobKind): string => `${list(RECIPES[k]!)} into ${JOBS[k].amount} ${low(JOBS[k].res)}`;

/** What each tool is. */
export const TOOL_SAYS: Record<Tool, string> = {
  house: 'Room for villagers; they pay a little gold each morning they eat',
  farm: 'Its workers tend the fields you drag round it in spring and summer and bring the harvest in autumn. Comes with a small field of vegetables',
  field: 'A field of vegetables near a farmhouse: food as soon as it is harvested, but it spoils',
  wheat: 'A field of wheat near a farmhouse: it keeps for years; a windmill and a bakery make bread of it. Click a field to change its crop',
  barley: 'A field of barley near a farmhouse: a brewery makes ale of it, for the tavern',
  flax: 'A field of flax near a farmhouse: a weaver makes cloth of it, which sells well',
  weaver: `Turns ${RECIPES.weaver!.wool} wool, or ${WEAVER.flax} flax, into ${JOBS.weaver.amount} cloth. Cloth is for selling: to the market's pedlars and the caravans`,
  market: 'Stalls open by themselves as the town has goods for them and pay gold each morning. Pedlars buy some spare cloth and copper wares. Safest inside the walls: raiders burn it, and it shuts in a raid',
  tradepost: 'Caravans call now and then. Click the post to buy and sell, or to give standing orders. Raiders rob a caravan on the road if no soldier is near it',
  well: 'Water for the homes round it; bakeries and breweries near it work faster, and a fire there is put out much sooner',
  church: 'Its priest serves the homes round it: people are happier',
  brewery: `Turns ${turns('brewery')}`,
  tavern: `Its keeper pours ale for the homes round it: people are happier`,
  morgue: 'Its worker brings in the dead after a fight and buries them in a graveyard. Bodies left near homes make people unhappy. In winter the ground is frozen',
  yard: 'Free ground for graves: one each for your own, a pit for raiders. Graves stay for good',
  gatherer: 'Picks the wild berry bushes near it, all year. A bush picked bare fruits again in spring',
  hunter: 'Its hunter shoots deer from the herds round it for meat. He leaves half a herd to grow back; click the hut to have him take all. A herd hunted below half moves to other woods',
  fisher: 'Catches fish. A pond holds more fish, a river fills up again sooner. Leaves half unless told to take all',
  smokehouse: `Turns ${turns('smokehouse')} (or fish): fresh they spoil in days, smoked they keep through the winter`,
  coop: 'Hens: eggs all year and a little meat. In winter they eat some grain or vegetables',
  pigpen: 'Pigs, for meat: fresh it spoils in days, a smokehouse makes it keep. In winter they eat grain or vegetables',
  byre: 'Its keepers tend the sheep and cow pastures you drag round it, cut hay in summer and slaughter what the hay will not feed',
  sheep: 'A pasture near a byre: wool each summer, and meat. In winter they eat hay from the stores',
  cow: 'A pasture near a byre: milk every day, and meat. In winter they eat hay from the stores',
  windmill: `Turns ${turns('windmill')}`,
  bakery: `Turns ${turns('bakery')}, only as much as is soon eaten: bread spoils fast, flour keeps`,
  granary: 'Holds more of each food, grain and ale, and halves what spoils of the fastest goods',
  woodcutter: 'Fells nearby trees and fetches logs your general left; stumps grow back in time',
  forester: 'Plants saplings on your free ground nearby, which grow into trees',
  builder: 'Repairs worn and damaged buildings near it, walls first, and puts fallen walls and towers up again. When free they build twice as fast',
  quarry: 'Digs stone until it runs out',
  mine: 'Digs a seam until it runs out: iron or coal in the ore hills, copper near home, gold far out. Far from home, put a storehouse beside it or they walk all day',
  storehouse: 'More room for every good, and a nearer place to drop it',
  smelter: `Turns ${turns('smelter')}; coal is burned in place of the wood when there is some to spare`,
  smithy: `Turns ${turns('smithy')}, or ${FORGE.arms.steel} steel and ${FORGE.arms.wood} wood into steel weapons. Click it to buy the general a mace, axe, crossbow or lance`,
  forge: `Turns ${turns('forge')}, which the smithy makes into steel weapons. Then pick a squad and arm it`,
  coppersmith: `Turns ${turns('coppersmith')}. Homes use them and are happier; the rest you can sell at a market or to a caravan`,
  mint: `Turns ${turns('mint')}. Gold ore lies only far from home`,
  wall: 'Drag a line of pointed logs; where it crosses a road it leaves a gate',
  stonewall: 'Drag a line of stone; drag over a palisade to build it up in stone',
  gate: 'Open in peace, shuts when raiders come near; on a gate, builds it up into a stone gatehouse. Click a gate to hold it open or shut',
  tower: 'Shoots raiders in range while someone is up in it. When raiders come, villagers leave their work and climb it; archers sent up shoot faster and further. At night only those close by or in light. Carries its own torch',
  stairtower: 'The way up onto a stone wall: stairs inside, a doorway onto each wall that meets it, a roof for archers. It shoots nothing: the men on it do',
  outpost: 'Claims the region next to your land; lose it and the region’s workplaces stop, and fall to ruin after a season',
  scoutpost: 'Sends villagers out to scout: click a hidden region to send one. Land must be scouted before you can claim it',
  stable: 'Sells horses for your cavalry and armours them. Click it to buy the general a war horse',
  barracks: 'Trains squads of soldiers from your villagers; soldiers eat more than villagers',
  lamp: 'Lights the ground round it at night so towers and archers can see raiders there; villagers put some up by themselves',
  torch: 'Click a wall to put a torch on it (or take it off); lights the ground round it at night',
  brazier: 'Click a wall or a tower to put a brazier on it (or take it off): a big fire that lights about as far as a tower shoots. Burns much firewood',
  enginetower: 'A wide stone tower for one engine, built empty: put a ballista or a catapult on it once it stands. Its crew climb ladders on the town side. In a wall it cuts the walk along the top in two',
  ballista: `Two villagers work it when raiders come: a bolt goes through a whole line of men and hurts rams most. ${ENGINE.ballista.ammo.wood ?? 1} wood a bolt. Click the tower to see its crew or take it down`,
  catapult: `Two villagers work it when raiders come: a stone comes down on a crowd, slowly but far, but not close by. ${ENGINE.catapult.ammo.stone ?? 1} stone a shot. Click the tower to see its crew or take it down`,
  road: 'Click where it starts, then where it goes: it finds the way, and goes on from there until a right-click or Esc. Buildings stand beside a road that leads to your main building; villagers walk faster on it',
  cobble: 'Click where it starts, then where it goes, or along a gravel road to pave it; villagers walk faster still',
  buildup: 'Drag a box over a street: every house in it is built up a step, as many as the stores pay for, those nearest your main building first. The price shows before you let go. People live on in them meanwhile',
  demolish: 'Half the cost back (all of it on an unfinished site; a road just goes). Point at a thing to see what comes back; a finished building takes a second click',
};

/** Every building's text: the keep isn't a tool. */
export const BUILDING_SAYS: Record<BuildingKind, string> = {
  ...TOOL_SAYS,
  keep: 'Your main building. Raise it (the button by the top bar) to hold more regions and unlock more to build. If it falls, the town is lost',
};

/** What has to be true of the place or the town first. */
const WHERE: Partial<Record<Tool, string>> = {
  farm: '', field: 'a farmhouse nearby', wheat: 'a farmhouse nearby', barley: 'a farmhouse nearby', flax: 'a farmhouse nearby',
  sheep: 'a byre nearby', cow: 'a byre nearby', yard: 'a morgue',
  fisher: 'the bank of a river or pond', quarry: 'stone on or beside it', mine: 'a seam on or beside it',
  outpost: 'a scouted region beside your land with its bandit camp cleared',
  ballista: 'an empty engine tower', catapult: 'an empty engine tower', torch: 'a wall', brazier: 'a wall or tower',
  gate: 'a wall to set it in',
};

/** The level of the main building a tool waits for, or 0. */
const levelFor = (t: Tool): number => {
  if (t === 'buildup') return UPGRADES.house![0]!.level;
  if (t === 'stonewall') return SEAT.stoneWall;
  if (t === 'sheep' || t === 'cow') return SEAT.unlock.byre;
  if (t === 'yard') return SEAT.unlock.morgue;
  return (BUILDABLE as readonly string[]).includes(t) ? SEAT.unlock[t as BuildableKind] : 0;
};

export function toolNeeds(t: Tool): string[] {
  const needs: string[] = [];
  const level = levelFor(t);
  if (level) needs.push(`a ${seatName(level)}`);
  if (WHERE[t]) needs.push(WHERE[t]!);
  if ((BUILDABLE as readonly string[]).includes(t) && !ROADLESS.has(t as BuildableKind)) needs.push(`a road to your main building beside it, or within ${ROAD.ownPiece} tiles`);
  return needs;
}

const wood = (c: { wood?: number; stone?: number; iron?: number }): string => [c.wood && `${c.wood} wood`, c.stone && `${c.stone} stone`, c.iron && `${c.iron} iron`].filter(Boolean).join(', ');

/** What a tool costs now, whatever level it waits for (outposts cost more each time). */
export function price(s: SimState, t: Tool): string {
  if (t === 'road') return 'free';
  if (t === 'cobble') return `${ROAD.cobbleStone} stone a tile`;
  if (t === 'field' || t === 'wheat' || t === 'barley' || t === 'flax') return `the first ${FIELD.free} tiles free, then 1–${FIELD.dear} wood a tile`;
  if (t === 'sheep' || t === 'cow') return `${PASTURE.fence} wood a tile of fence`;
  if (t === 'yard') return 'free';
  if (t === 'demolish') return '';
  if (t === 'buildup') return UPGRADES.house!.map((g) => `${wood(g)} a ${g.name.toLowerCase()}`).join('; ');
  if (t === 'ballista' || t === 'catapult') return wood(ENGINE[t].cost);
  if (t === 'torch') return `${LIGHT.wallTorch} wood`;
  if (t === 'brazier') return wood(LIGHT.brazier);
  if (t === 'stonewall') return `${STONE_GRADE.wall.stone} stone a tile`;
  // 7j: a lookout or log tower is wood only; one among stone walls is the stone tower.
  if (t === 'tower') return `${WALK.woodTower.wood} wood (by stone ${BUILDINGS.tower.wood} wood, ${BUILDINGS.tower.stone} stone)`;
  return wood(costOf(s, t as BuildableKind));
}

/** 7f: the cost line on a tool's button, or the level it waits for. */
export function toolCost(s: SimState, t: Tool): { text: string; locked: boolean } {
  const locked = t === 'stonewall' ? stoneLocked(s) : t === 'buildup' ? s.territory && seatLevel(s) < levelFor(t) : t === 'sheep' || t === 'cow' ? lockedBy(s, 'byre') !== null
    : t === 'yard' ? lockedBy(s, 'morgue') !== null : (BUILDABLE as readonly string[]).includes(t) && lockedBy(s, t as BuildableKind) !== null;
  if (locked) return { text: `needs a ${seatName(levelFor(t))}`, locked };
  if (t === 'field' || t === 'wheat' || t === 'barley' || t === 'flax') return { text: 'free, then 1–2 wood a tile', locked };
  if (t === 'sheep' || t === 'cow') return { text: 'a wood each 2 tiles of fence', locked };
  if (t === 'buildup') return { text: `${wood(UPGRADES.house![0]!)} a hut`, locked };
  return { text: price(s, t) || '\u00a0', locked };
}

/** A tool's tooltip: its name and key, what it is, what it costs and what it needs, a line each. */
export function toolTip(s: SimState, t: Tool): string {
  const k = key(`tool:${t}`);
  const cost = price(s, t);
  const needs = toolNeeds(t);
  return [`${TOOL_NAMES[t]}${k ? ` (${k})` : ''}`, TOOL_SAYS[t], cost && `Costs: ${cost}`, needs.length ? `Needs: ${needs.join(', ')}` : '', toolCost(s, t).locked ? '' : toolWaitLine(s, t)].filter(Boolean).join('\n');
}

// ---- Goods ----

/** What each good is for, and where it comes from (a workshop's recipe is added by `goodTip`). */
export const GOOD_SAYS: Record<Resource, { is: string; from: string }> = {
  wood: { is: 'Building, fuel and most workshops', from: 'woodcutters, from trees' },
  stone: { is: 'Stone walls, towers and the bigger buildings', from: 'a quarry' },
  gold: { is: 'Pays for hired soldiers, the general\'s gear and trade', from: 'taxes from fed homes, the market, caravans and the mint' },
  bread: { is: 'Food that spoils fast', from: 'the bakery' },
  veg: { is: 'Food as soon as it is harvested', from: 'vegetable fields' },
  berries: { is: 'Food that spoils fast', from: 'a gatherer\'s hut' },
  meat: { is: 'Food that spoils fast', from: 'hunters, pigs and pastures' },
  fish: { is: 'Food that spoils fast', from: 'a fishing hut' },
  smoked: { is: 'Food that keeps through the winter', from: 'the smokehouse' },
  eggs: { is: 'Food all year', from: 'a chicken coop' },
  milk: { is: 'Food that spoils fastest', from: 'cows' },
  hay: { is: 'Winter feed for sheep and cows', from: 'keepers, in summer' },
  wool: { is: 'Cloth at the weaver', from: 'sheep, each summer' },
  flax: { is: 'Cloth at the weaver', from: 'flax fields' },
  cloth: { is: 'Sold to pedlars and caravans', from: 'the weaver' },
  wheat: { is: 'Keeps for years; flour at the windmill', from: 'wheat fields' },
  flour: { is: 'Keeps; bread at the bakery', from: 'the windmill' },
  barley: { is: 'Ale at the brewery', from: 'barley fields' },
  ale: { is: 'Poured at the tavern to keep people happy', from: 'the brewery' },
  ore: { is: 'Iron at the smelter', from: 'a mine in the ore hills' },
  coal: { is: 'Burns in the smelter and the forge', from: 'a mine' },
  copper: { is: 'Copper wares at the coppersmith', from: 'a mine near home' },
  goldore: { is: 'Gold at the mint', from: 'a mine far from home' },
  iron: { is: 'Weapons, soldiers\' armour and the general\'s gear', from: 'the smelter' },
  steel: { is: 'Steel weapons at the smithy', from: 'the forge' },
  weapons: { is: 'Arms new soldiers', from: 'the smithy' },
  steelarms: { is: 'Makes a squad hit harder and last longer', from: 'the smithy, from steel' },
  wares: { is: 'Used by homes, and sold', from: 'the coppersmith' },
};
/** The workshop that makes a good from others, if one does. */
const MADE: Partial<Record<Resource, JobKind>> = { flour: 'windmill', bread: 'bakery', ale: 'brewery', smoked: 'smokehouse', iron: 'smelter', steel: 'forge', weapons: 'smithy', wares: 'coppersmith', cloth: 'weaver', gold: 'mint' };
export const goodTip = (r: Resource): string => {
  const g = GOOD_SAYS[r], k = MADE[r];
  return `${GOOD_NAME[r]}: ${g.is}. Comes from ${g.from}${k ? ` (${turns(k)})` : ''}.`;
};

/** The panels' own words. */
export const PANEL_SAYS = {
  clock: 'The time of day, the season and the year. Night hides raiders from your towers unless the ground is lit',
  seat: 'Your main building: its level limits how many regions you hold and what you can build. Raising it costs what the button says',
  land: 'Your land, and the region under the pointer with what it needs before you can claim it',
  stores: 'Everything in store. Storehouses add room',
  army: 'Raise and command squads. Each soldier is a villager and needs kit from the stores; hired companies cost gold',
  trade: 'Buy and sell with the caravan that is here, in lots',
  orders: 'Standing orders are filled by each caravan that calls',
  mood: 'How happy the town is, and what each part adds',
};

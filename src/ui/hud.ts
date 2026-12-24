// The HUD: resources, the clock and the next raid, game speed, the build
// bar, event messages and the lose screen. It reads the sim state and
// only writes the DOM when a text actually changes.

import { HOUSES } from '../data/houses.ts';
import type { NewTown } from '../game/newTown.ts';
import { shieldPicture } from './crestPicture.ts';
import { BUILDING_NAMES } from './repairWords.ts';
import { BUILDINGS, LIGHT, ENGINE, MOOD, ROAD, SEAT, WALK, STONE_GRADE, GRID, RESOURCES, type BuildableKind, type Forged, type Resource } from '../sim/config.ts';
import { costOf, lockedBy, raiseProblem, regionCap, regionsHeld, seatLevel, seatName, stoneLocked } from '../sim/seat.ts';
import { isFood } from '../sim/larder.ts';
import { foodFull, foodSays, foodTip, spoiledSays, spoiledTip } from './foodWords.ts';
import { keepOf } from '../sim/grid.ts';
import { capacity } from '../sim/stores.ts';
import { weatherSign } from './weatherWords.ts';
import { dayIndex, hourOf, isNight, seasonOf, yearOf } from '../sim/clock.ts';
import { housingCap } from '../sim/sim.ts';
import type { SimState } from '../sim/types.ts';
import { scoutBound, scoutProblem } from '../sim/scouts.ts';
import { claimProblem, frontierRegions, regionAt, valleyOf } from '../sim/territory.ts';
import { campWords } from './siegeWords.ts';
import { CORE, CREEK, FORD, POND, STEEP, WATER } from '../sim/landgen.ts';
import { TOOL_KEYS, TOOLS, type Tool } from '../game/buildTool.ts';
import { QUALITIES, type Quality } from '../render/quality.ts';
import { SCROLL_MODES, type ScrollMode } from '../game/wheel.ts';
import { raidLine, wonText } from './siegeWords.ts';

const NAMES: Record<Tool, string> = {
  ...BUILDING_NAMES,
  torch: 'Wall torch', brazier: 'Brazier', ballista: 'Ballista', catapult: 'Catapult', road: 'Gravel road', cobble: 'Cobblestone', field: 'Vegetable field', wheat: 'Wheat field', barley: 'Barley field', flax: 'Flax field', yard: 'Graveyard', sheep: 'Sheep pasture', cow: 'Cow pasture', demolish: 'Demolish',
};
const TIPS: Record<Tool, string> = {
  house: 'Room for 2 villagers; they pay a little gold each morning they eat',
  farm: '2 workers tend the fields you drag round it (up to 48 tiles, within 10 tiles) in spring and summer and bring the harvest in autumn. Comes with a 3×3 field of vegetables',
  field: 'Drag a field of vegetables near a farmhouse: food as soon as it is harvested, but it spoils. The first 9 tiles of a farm are free, then 1 wood each, past 24 tiles 2 wood',
  wheat: 'Drag a field of wheat near a farmhouse: it keeps for years; a windmill and a bakery make 2 bread of each. Click a field to change its crop',
  barley: 'Drag a field of barley near a farmhouse: a brewery makes 2 ale of each, for the tavern',
  flax: 'Drag a field of flax near a farmhouse: a weaver makes 2 cloth of 6, which sells well',
  weaver: '1 worker turns 2 wool, or 6 flax, into 2 cloth. Cloth is for selling: to the market\'s pedlars and the caravans',
  market: 'Stalls open by themselves as the town has goods for them (one for every 2 homes) and pay a gold each morning. Pedlars there buy some spare cloth and copper wares. Safest inside the walls: raiders burn it, and it shuts in a raid',
  tradepost: 'A caravan comes every 2 days or so. Click the post to buy and sell, or to give standing orders. Raiders rob a caravan on the road if no soldier is near it',
  well: 'Water for the homes within 10 tiles; bakeries and breweries there work faster, and a fire there is put out much sooner',
  church: 'Its priest serves the homes within 16 tiles: people are happier',
  brewery: '1 worker turns 8 barley into 16 ale',
  tavern: 'Its keeper pours ale for the homes within 13 tiles, 1 a day for every 5: people are happier',
  morgue: 'Its worker brings in the dead after a fight, 4 to a handcart, and buries them in a graveyard; it holds 30 until then. Bodies left near homes make people unhappy. In winter the ground is frozen',
  yard: 'Drag a graveyard on free ground: a grave each for your own, one pit for raiders. Each tile takes 2 graves. Graves stay for good',
  gatherer: '1 worker picks the wild berry bushes within 12 tiles from mid-summer to the end of autumn',
  hunter: '1 hunter shoots deer of the herds within 26 tiles, 12 meat each. He leaves half of a herd to grow back; click the hut to have him take all',
  fisher: 'Stands on the bank of a river or a pond; 1 fisher. A pond holds more fish, a river fills up again sooner. Leaves half unless told to take all',
  smokehouse: '1 worker smokes 10 meat or fish with 1 wood: fresh they spoil in days, smoked they keep through the winter',
  coop: '1 keeper and up to 12 hens: eggs all year, a little meat. In winter they eat some grain or vegetables',
  pigpen: '1 keeper and up to 8 pigs, for meat: fresh it spoils in days, a smokehouse makes it keep. In winter they eat grain or vegetables',
  byre: '2 keepers tend the sheep and cow pastures you drag round it (up to 96 tiles, within 12 tiles), cut hay in summer and slaughter what the hay will not feed',
  sheep: 'Drag a pasture near a byre: wool each summer, and meat. 3 tiles a sheep. In winter they eat hay from the stores',
  cow: 'Drag a pasture near a byre: milk every day, and meat. 6 tiles a cow. In winter they eat hay from the stores',
  windmill: '1 worker grinds wheat into flour',
  bakery: '2 workers bake 8 flour and 1 wood into 16 bread, only as much as is soon eaten: bread spoils fast, flour keeps',
  granary: 'Holds 300 more of each food, grain and ale, and halves what spoils of 300 in all, the fastest first',
  woodcutter: '2 workers fell nearby trees; stumps grow back in a year',
  forester: '2 workers plant saplings on your forest ground nearby; each is a tree after a season',
  builder: '2 builders repair worn and damaged buildings within 40 tiles, walls first, and put fallen walls and towers up again; free, they build twice as fast',
  quarry: 'Must sit on or beside stone; 2 workers dig it until it runs out',
  mine: 'Must sit on or beside a seam: iron or coal in the ore hills, copper near home, gold far out; 2 workers dig it until it runs out. Far from home, put a storehouse beside it or they walk all day',
  storehouse: '+250 room for every good, and a nearer place to drop it',
  smelter: '1 worker turns 4 iron ore and 2 wood into 2 iron; it burns 1 coal in place of the wood when there is some to spare',
  smithy: '1 worker turns 2 iron and 1 wood into weapons, or 1 steel and 1 wood into steel weapons. Click it to buy the general a mace, axe, bow, crossbow or lance',
  forge: '1 worker turns 2 iron and 2 coal into steel, which the smithy makes into steel weapons. Then pick a squad and arm it',
  coppersmith: '1 worker turns 3 copper ore and 1 wood into 2 copper wares. Homes use a few each day and are happier; the rest you can sell at a market or to a caravan',
  mint: '1 worker strikes 4 gold ore, with 1 wood, into 6 gold. Gold ore lies only far from home',
  wall: 'Drag a line of pointed logs (250 hp); a road it crosses leaves a gate',
  stonewall: 'Drag a line of stone (600 hp); drag over a palisade to build it up in stone',
  gate: 'Place on a wall: open in peace, shuts when raiders come near; on a gate, builds it up into a stone gatehouse. Click a gate to hold it open or shut',
  tower: 'Shoots raiders in range while someone is up in it. When raiders come two villagers leave their work and climb it; archers sent up (Walls) shoot faster and further. At night only those close by or in light. Carries its own torch',
  stairtower: 'The way up onto a stone wall: stairs inside, a doorway onto each wall that meets it, a roof for 6 archers. Place it on the wall or by itself. It shoots nothing: the men on it do',
  outpost: 'Claims a region next to your land once its bandit camp is cleared; lose it and you lose the region',
  scoutpost: 'Sends up to 2 villagers out at once to scout: click a hidden region to send one. Land must be scouted before you can claim it',
  stable: 'Sells horses for your cavalry, 15 gold each; holds 10. Armours a cavalry squad\'s horses. Click it to buy the general a war horse',
  barracks: 'Trains up to 2 squads of soldiers from your villagers; each soldier eats 2 food a day',
  lamp: 'Lights the ground round it at night so towers and archers can see raiders there; villagers put some up by themselves',
  torch: 'Click a wall to put a torch on it (or take it off); lights the ground round it at night',
  brazier: 'Click a wall or a tower to put a brazier on it (or take it off): a big fire that lights about as far as a tower shoots, so it can see raiders at night. Burns as much firewood as 5 lamps',
  enginetower: 'A wide stone tower for one engine, built empty: put a ballista or a catapult on it once it stands. Place it in a stone wall or by itself; its crew climb ladders on the town side. In a wall it cuts the walk along the top in two, so each side needs its own way up',
  ballista: 'Goes on an empty engine tower. Two villagers work it when raiders come: a bolt goes through a whole line of men and hurts rams most. 1 wood a bolt. Click the tower to see its crew or take it down',
  catapult: 'Goes on an empty engine tower. Two villagers work it when raiders come: a stone comes down on a crowd, slowly but far; nothing closer than 15 m. 1 stone a shot. Click the tower to see its crew or take it down',
  road: 'Drag a line; free; houses and other buildings have to stand beside a road; villagers walk faster on it',
  cobble: 'Drag a line, or drag over a gravel road to pave it; villagers walk faster still',
  demolish: 'Half the cost back (all of it on an unfinished site; a road just goes)',
};
const GOOD_NAME: Record<Resource, string> = { wood: 'Wood', stone: 'Stone', bread: 'Bread', veg: 'Vegetables', berries: 'Berries', meat: 'Meat', fish: 'Fish', smoked: 'Smoked food', eggs: 'Eggs', milk: 'Milk', hay: 'Hay', wool: 'Wool', flax: 'Flax', cloth: 'Cloth', wheat: 'Wheat', flour: 'Flour', barley: 'Barley', ale: 'Ale', ore: 'Iron ore', coal: 'Coal', copper: 'Copper ore', goldore: 'Gold ore', iron: 'Iron', steel: 'Steel', weapons: 'Weapons', steelarms: 'Steel weapons', wares: 'Copper wares', gold: 'Gold' };

export interface HudHandlers {
  pickTool(t: Tool | null): void;
  setSpeed(n: number): void;
  togglePause(): void;
  /** 9t: with town events in the new town, or without. */
  restart(townEvents: boolean): void;
  townEvents(): boolean;
  /** 9j: the town's noble house and crest, fixed for the whole game. */
  house(): NewTown;
  /** 8a: the Great Siege is won: carry on with this town. */
  playOn(): void;
  focusRaid(): void;
  /** Round 4: the settings menu's graphics quality. */
  setQuality(q: Quality): void;
  quality(): Quality;
  /** 7d: the controls and light settings (saved by the caller). */
  scrollMode(): ScrollMode;
  setScrollMode(m: ScrollMode): void;
  alwaysDay(): boolean;
  /** 7k: the Blood setting. */
  blood(): boolean;
  setBlood(on: boolean): void;
  setAlwaysDay(on: boolean): void;
  /** 9h: is the weather drawn? */
  weather(): boolean;
  setWeather(on: boolean): void;
  /** M5: how many villagers to keep free of jobs, for building and hauling. */
  /** 9c: open or shut the happiness panel. */
  openMood(): void;
  setReserve(n: number): void;
  /** 7f: raise the main building a level. */
  raise(): void;
}

export interface Hud {
  update(s: SimState, ui: { paused: boolean; speed: number; tool: Tool | null; problem?: string | null; hover?: [number, number] | null }): void;
  root: HTMLElement;
}

function div(cls: string, parent: HTMLElement, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  parent.appendChild(d);
  return d;
}

export function mountHud(root: HTMLElement, h: HudHandlers): Hud {
  // HUD buttons never take keyboard focus, so Space and the number keys
  // keep driving the game after a click (click events still fire).
  root.addEventListener(
    'mousedown',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button')) e.preventDefault();
    },
    true,
  );
  const top = div('hud-top', root);
  // The controls help sits under the goods bar, however many rows that wraps to.
  const left = div('hud-left', top);
  const res = div('panel res', left);
  // 7f: the main building's level, what it holds, and the button that raises it.
  const seat = div('panel seat', left);
  const seatText = document.createElement('span');
  const raiseBtn = document.createElement('button');
  raiseBtn.addEventListener('click', () => h.raise());
  // 9j: the town's arms; its house and bonus on hover.
  const { house, crest } = h.house();
  const arms = shieldPicture(crest, 26);
  arms.className = 'arms';
  arms.title = `${HOUSES[house].name}, ${HOUSES[house].ruler}. ${HOUSES[house].bonus}`;
  seat.append(arms, seatText, raiseBtn);
  // M6: your land, and the region under the mouse.
  const land = div('land', left);
  div('help', left, 'WASD / arrows / two fingers pan · right-drag, Q/E or Option + two fingers turn · wheel or pinch zoom · 1–9 0 T Y O B R X build · Esc put down · click a soldier or drag a box to pick squads, right-drag (or M, then drag) lays their line · N raiders · Space pause · - = speed');
  // M5: one cell per good (amount / room), then the villagers and the free-hands reserve.
  const goodCells = new Map<Resource, HTMLDivElement>();
  // 9b: food is one cell, split by kind, with what spoiled this morning beside it.
  const food = document.createElement('div');
  const spoiled = document.createElement('div');
  food.className = 'good food';
  spoiled.className = 'good spoiled';
  /** 9e: goods that get a cell once the town has had some, so a camp's bar stays short. */
  const LATER = new Set<Resource>(['coal', 'copper', 'goldore', 'steel', 'steelarms', 'wares', 'wool', 'flax', 'cloth']);
  for (const r of RESOURCES) {
    if (isFood(r)) {
      if (!food.parentElement) res.append(food, spoiled);
      continue;
    }
    const c = div(`good ${r}`, res);
    c.title = r === 'gold' ? 'Gold: taxes from fed houses, the market and caravans, and the mint' : `${GOOD_NAME[r]}: in store / room (storehouses add room)`;
    goodCells.set(r, c);
  }
  const people = div('good people', res);
  people.title = 'Villagers / room in houses (and the keep), and how many have no job';
  const mood = div('good mood', res);
  mood.title = 'How happy the town is, 0 to 100. Click to see why';
  mood.addEventListener('click', () => h.openMood());
  const reserveBox = div('good reserve', res);
  reserveBox.title = 'Villagers kept free of jobs, to build and haul';
  const resMinus = document.createElement('button');
  resMinus.textContent = '−';
  const reserveText = document.createElement('span');
  const resPlus = document.createElement('button');
  resPlus.textContent = '+';
  reserveBox.append('Free hands ', resMinus, reserveText, resPlus);
  let reserveNow = 0;
  resMinus.addEventListener('click', () => h.setReserve(Math.max(0, reserveNow - 1)));
  resPlus.addEventListener('click', () => h.setReserve(reserveNow + 1));
  const clock = div('panel clock', top);
  const sign = div('panel weather', top); // 9h
  const raid = div('panel raid', top);
  raid.addEventListener('click', () => h.focusRaid());
  const speed = div('panel speed', top);
  const speedBtns: HTMLButtonElement[] = [];
  for (const [label, n] of [['II', 0], ['1×', 1], ['2×', 2], ['3×', 3]] as const) {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = n === 0 ? 'Pause (Space)' : `Speed ${label} (- and =)`;
    b.addEventListener('click', () => (n === 0 ? h.togglePause() : h.setSpeed(n)));
    speed.appendChild(b);
    speedBtns.push(b);
  }

  // Round 4: a settings button beside the speed buttons opens a small menu (graphics quality).
  const gear = document.createElement('button');
  gear.textContent = '⚙';
  gear.title = 'Settings';
  gear.className = 'gear';
  speed.appendChild(gear);
  const menu = div('panel settings', root);
  menu.hidden = true;
  div('settings-title', menu, 'Graphics');
  const qRow = div('settings-row', menu);
  const qBtns = new Map<Quality, HTMLButtonElement>();
  const Q_LABEL: Record<Quality, string> = { low: 'Low', medium: 'Medium', high: 'High' };
  for (const q of QUALITIES) {
    const b = document.createElement('button');
    b.textContent = Q_LABEL[q];
    b.addEventListener('click', () => {
      h.setQuality(q);
      showQuality();
    });
    qRow.appendChild(b);
    qBtns.set(q, b);
  }
  const qNote = div('settings-note', menu);
  const Q_NOTE: Record<Quality, string> = {
    low: 'Fastest: no grass, flowers, ferns or forest floor; simpler trees that don\'t sway; fewer far trees and yard props.',
    medium: 'Less grass and fewer flowers than High.',
    high: 'Everything: full grass, flowers, ferns and the forest floor.',
  };
  // 7d: controls and light.
  div('settings-title', menu, 'Scrolling');
  const sRow = div('settings-row', menu);
  const sBtns = new Map<ScrollMode, HTMLButtonElement>();
  const S_LABEL: Record<ScrollMode, string> = { auto: 'Auto', pan: 'Pans', zoom: 'Zooms' };
  const S_TIP: Record<ScrollMode, string> = {
    auto: 'A mouse wheel zooms; on a trackpad two fingers pan, once it pinches or scrolls sideways',
    pan: 'Scrolling always pans the view (trackpad); pinch or Ctrl + wheel zooms',
    zoom: 'Scrolling always zooms (mouse wheel)',
  };
  for (const m of SCROLL_MODES) {
    const b = document.createElement('button');
    b.textContent = S_LABEL[m];
    b.title = S_TIP[m];
    b.addEventListener('click', () => {
      h.setScrollMode(m);
      showQuality();
    });
    sRow.appendChild(b);
    sBtns.set(m, b);
  }
  const dayRow = div('settings-row', menu);
  const day = document.createElement('button');
  day.title = 'Show daylight at every hour. Night still counts: raiders are harder to see, so towers and archers need light. The clock still shows the moon.';
  day.addEventListener('click', () => {
    h.setAlwaysDay(!h.alwaysDay());
    showQuality();
  });
  dayRow.appendChild(day);
  const skyBtn = document.createElement('button');
  skyBtn.title = 'Draw clouds, rain, storms and snow. Off, the sky stays clear, but the weather still counts: the sign by the clock tells you what it is.';
  skyBtn.addEventListener('click', () => {
    h.setWeather(!h.weather());
    showQuality();
  });
  dayRow.appendChild(skyBtn);
  const gore = document.createElement('button');
  gore.type = 'button';
  gore.title = 'Blood in the general\u2019s fights and under the fallen.';
  gore.addEventListener('click', () => {
    h.setBlood(!h.blood());
    showQuality();
  });
  dayRow.appendChild(gore);
  const showQuality = (): void => {
    const cur = h.quality();
    for (const [q, b] of qBtns) b.classList.toggle('on', q === cur);
    qNote.textContent = Q_NOTE[cur];
    for (const [m, b] of sBtns) b.classList.toggle('on', m === h.scrollMode());
    day.textContent = h.alwaysDay() ? 'Always daylight: on' : 'Always daylight: off';
    day.classList.toggle('on', h.alwaysDay());
    skyBtn.textContent = h.weather() ? 'Weather: on' : 'Weather: off';
    skyBtn.classList.toggle('on', h.weather());
    gore.textContent = h.blood() ? 'Blood: on' : 'Blood: off';
    gore.classList.toggle('on', h.blood());
  };
  gear.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    showQuality();
  });

  const bar = div('buildbar', root);
  // 7h: the bar wraps to more rows on a narrow window; what sits above it (style.css) moves up with it.
  new ResizeObserver(() => root.style.setProperty('--bar-h', `${bar.offsetHeight}px`)).observe(bar);
  const toolBtns = new Map<Tool, HTMLButtonElement>();
  const costCells = new Map<Tool, HTMLSpanElement>();
  TOOLS.forEach((t) => {
    const b = document.createElement('button');
    b.innerHTML = `<span class="key">${TOOL_KEYS[t].label}</span><span class="name">${NAMES[t]}</span><span class="cost">&nbsp;</span>`;
    b.title = TIPS[t];
    b.addEventListener('click', () => h.pickTool(t));
    bar.appendChild(b);
    toolBtns.set(t, b);
    costCells.set(t, b.querySelector('.cost')!);
  });
  /** 7f: a tool's cost now (outposts cost more each time), or the level it waits for. */
  const toolCost = (s: SimState, t: Tool): { text: string; locked: boolean } => {
    if (t === 'road') return { text: 'free', locked: false };
    if (t === 'cobble') return { text: `${ROAD.cobbleStone} stone a tile`, locked: false };
    if (t === 'field' || t === 'wheat' || t === 'barley' || t === 'flax') return { text: 'free, then 1–2 wood a tile', locked: false };
    if (t === 'sheep' || t === 'cow') { // 9p
      const need = lockedBy(s, 'byre');
      return need === null ? { text: 'a wood each 2 tiles of fence', locked: false } : { text: `needs a ${seatName(need)}`, locked: true };
    }
    if (t === 'yard') { // 9m
      const need = lockedBy(s, 'morgue');
      return need === null ? { text: 'free', locked: false } : { text: `needs a ${seatName(need)}`, locked: true };
    }
    if (t === 'demolish') return { text: '\u00a0', locked: false };
    if (t === 'ballista' || t === 'catapult') {
      const c = ENGINE[t].cost;
      return { text: [c.wood && `${c.wood} wood`, c.stone && `${c.stone} stone`, c.iron && `${c.iron} iron`].filter(Boolean).join(', '), locked: false };
    }
    if (t === 'torch') return { text: `${LIGHT.wallTorch} wood`, locked: false };
    if (t === 'brazier') return { text: `${LIGHT.brazier.wood} wood, ${LIGHT.brazier.stone} stone`, locked: false };
    // 7j: a lookout or log tower is wood only; one among stone walls is the stone tower.
    if (t === 'tower' && lockedBy(s, 'tower') === null) return { text: `${WALK.woodTower.wood} wood (by stone ${BUILDINGS.tower.wood}w ${BUILDINGS.tower.stone}s)`, locked: false };
    const need = t === 'stonewall' ? (stoneLocked(s) ? SEAT.stoneWall : null) : lockedBy(s, t as BuildableKind);
    if (need !== null) return { text: `needs a ${seatName(need)}`, locked: true };
    const c = t === 'stonewall' ? { wood: 0, stone: STONE_GRADE.wall.stone } : costOf(s, t as BuildableKind);
    return { text: [c.wood ? `${c.wood} wood` : '', c.stone ? `${c.stone} stone` : ''].filter(Boolean).join(', ') || '\u00a0', locked: false };
  };

  const why = div('build-why', root);
  const toasts = div('toasts', root);

  const over = div('over', root);
  over.hidden = true;
  const overTitle = div('over-title', over);
  const overText = div('over-text', over);
  const on = document.createElement('button');
  on.textContent = 'Play on';
  on.addEventListener('click', () => h.playOn());
  over.appendChild(on);
  const again = document.createElement('button');
  again.textContent = 'Start a new town';
  again.addEventListener('click', () => h.restart(events.checked));
  over.appendChild(again);
  // 9t: the new town's own choice, for good (M10's new-town screen takes it over).
  const eventsRow = document.createElement('label');
  const events = document.createElement('input');
  events.type = 'checkbox';
  events.checked = h.townEvents();
  eventsRow.append(events, 'Town events in the new town: a few choices a year');
  over.appendChild(eventsRow);

  const cache = new Map<HTMLElement, string>();
  const set = (el: HTMLElement, text: string): void => {
    if (cache.get(el) !== text) {
      cache.set(el, text);
      el.textContent = text;
    }
  };
  let seenSeq = 0;
  let lastState: SimState | null = null;

  return {
    root,
    update(s, ui) {
      if (s !== lastState) {
        lastState = s;
        seenSeq = s.eventSeq;
        toasts.replaceChildren();
      }
      let villagers = 0;
      let free = 0;
      for (const u of s.units) {
        if (u.kind !== 'villager') continue;
        villagers++;
        if (u.job < 0) free++;
      }
      set(food, foodSays(s));
      food.title = foodTip(s);
      food.classList.toggle('full', foodFull(s));
      const bad = spoiledSays(s);
      spoiled.hidden = !bad;
      if (bad) set(spoiled, bad), (spoiled.title = spoiledTip(s));
      for (const r of RESOURCES) {
        if (isFood(r)) continue;
        const cap = capacity(s, r);
        const cell = goodCells.get(r)!;
        if (LATER.has(r)) cell.hidden = s[r] < 1 && !(s.stats.forged[r as Forged] > 0);
        set(cell, cap === Infinity ? `${GOOD_NAME[r]} ${s[r]}` : `${GOOD_NAME[r]} ${s[r]}/${cap}`);
        cell.classList.toggle('full', s[r] >= cap);
      }
      set(people, `Villagers ${villagers}/${housingCap(s)} · ${free} free`);
      set(mood, `Happiness ${s.mood.score}`);
      mood.classList.toggle('low', s.mood.score < MOOD.low);
      mood.classList.toggle('high', s.mood.score > MOOD.high);
      reserveNow = s.reserve;
      set(reserveText, ` ${s.reserve} `);
      // 7f: the main building, and raising it.
      seat.hidden = !s.territory;
      if (s.territory) {
        const lv = seatLevel(s);
        const cap = regionCap(s);
        const k = keepOf(s);
        const raising = !!k && k.work > 0;
        set(seatText, `${seatName(lv)[0]!.toUpperCase()}${seatName(lv).slice(1)} · holds ${cap === Infinity ? 'every region' : `${regionsHeld(s)}/${cap} regions`} `);
        raiseBtn.hidden = lv >= 3 && !raising;
        if (!raiseBtn.hidden) {
          const c = SEAT.raise[Math.min(3, (k?.grade ?? 0) + (raising ? 0 : 1))]!;
          const price = [`${c.wood} wood`, `${c.stone} stone`, c.gold ? `${c.gold} gold` : ''].filter(Boolean).join(', ');
          const p = raiseProblem(s);
          set(raiseBtn, raising ? `Raising the ${seatName(k!.grade)}…` : `Raise to ${seatName(lv + 1)}: ${price}`);
          raiseBtn.disabled = p !== null;
          raiseBtn.title = p === null ? 'Builders put up the next level round this one; it keeps working meanwhile' : p === 'raising' ? 'Builders are at work on it' : `Not enough ${p}`;
        }
      }
      for (const [t, cell] of costCells) {
        const c = toolCost(s, t);
        set(cell, c.text);
        toolBtns.get(t)!.classList.toggle('locked', c.locked);
      }
      set(land, s.territory ? landLine(s, ui.hover ?? null) : '');
      land.hidden = !s.territory;
      set(why, ui.problem ?? '');
      why.hidden = !ui.problem;
      const hour = hourOf(s.tick);
      const hh = String(Math.floor(hour)).padStart(2, '0');
      const mm = String(Math.floor((hour % 1) * 60 / 10) * 10).padStart(2, '0');
      const season = seasonOf(s.tick);
      set(clock, `${isNight(s.tick) ? '☾' : '☀'} ${hh}:${mm} · Day ${dayIndex(s.tick) + 1} · ${season[0]!.toUpperCase()}${season.slice(1)} · Year ${yearOf(s.tick)}`);
      const sky = weatherSign(s);
      sign.hidden = !sky;
      if (sky) {
        set(sign, sky.text);
        if (sign.title !== sky.tip) sign.title = sky.tip;
      }
      const line = raidLine(s);
      set(raid, line.text);
      if (raid.title !== line.more) raid.title = line.more;
      raid.classList.toggle('on', line.on);
      speedBtns.forEach((b, i) => b.classList.toggle('on', i === 0 ? ui.paused : !ui.paused && ui.speed === i));
      for (const [t, b] of toolBtns) b.classList.toggle('on', ui.tool === t);

      for (const e of s.events) {
        if (e.seq <= seenSeq) continue;
        seenSeq = e.seq;
        if (e.type === 'villagerBorn') continue;
        const t = div(`toast ${e.type}`, toasts, e.msg);
        setTimeout(() => t.classList.add('fade'), 5000);
        setTimeout(() => t.remove(), 6000);
        while (toasts.children.length > 4) toasts.firstChild!.remove();
      }

      if (s.outcome === 'won' && over.hidden) {
        over.hidden = on.hidden = false;
        over.classList.add('won');
        set(overTitle, 'The Great Siege is broken');
        set(overText, wonText(s, dayIndex(s.tick) + 1));
      } else if (s.outcome === 'lost' && over.hidden) {
        over.hidden = false;
        on.hidden = true;
        over.classList.remove('won');
        const lv = keepOf(s) ? seatLevel(s) : 3;
        set(overTitle, `The ${s.territory ? seatName(lv) : 'keep'} has fallen`);
        set(overText, `Your town lasted ${dayIndex(s.tick) + 1} days and survived ${s.stats.raidsSurvived} raid${s.stats.raidsSurvived === 1 ? '' : 's'}. Raiders slain: ${s.stats.raidersKilled}.`);
      } else if (s.outcome === 'playing') over.hidden = true;
    },
  };
}

const KIND_NAME: Record<string, string> = { home: 'home', forest: 'forest', hills: 'stone hills', ore: 'ore hills', meadow: 'meadow', fields: 'open fields' };

/** M6: "Land 3/12 regions · 2 frontier", then the hovered region and what it needs. */
function landLine(s: SimState, hover: [number, number] | null): string {
  const claimed = s.regions.filter((r) => r.claimed).length;
  let out = `Land ${claimed}/${s.regions.length} regions · ${frontierRegions(s).length} frontier`;
  if (!hover) return out;
  const r = regionAt(s, hover[0], hover[1]);
  const v = valleyOf(s);
  const vr = v.regions[r];
  const st = s.regions[r];
  // 6c: the ground under the cursor (water, ford, mountain).
  const g = hover[0] >= 0 && hover[1] >= 0 && hover[0] < GRID && hover[1] < GRID ? v.flags[hover[1] * GRID + hover[0]]! : 0;
  const ground = g & FORD ? ' · a ford' : g & POND ? ' · a pond' : g & WATER ? ' · the river' : g & CORE ? ' · mountain' : g & STEEP ? ' · steep' : g & CREEK ? ' · a creek: walls only' : '';
  if (!vr || !st) return ground ? `${out}\nMountain` : out;
  if (!st.revealed) {
    const going = s.units.some((u) => u.kind === 'scout' && u.node === r);
    const scout = going ? 'a scout is on his way (click: call him back)' : scoutBound(s, r) ? 'waiting for a free scout (click: call it off)' : scoutProblem(s, r) ?? 'click to send a scout';
    return `${out}\nUnexplored land${ground}: ${scout[0]!.toLowerCase()}${scout.slice(1)}`;
  }
  let what: string;
  if (st.claimed) what = frontierRegions(s).includes(r) ? 'yours, frontier: raids come here' : 'yours, safe behind your land';
  else {
    const why = claimProblem(s, r);
    what = why === 'pending' ? 'outpost going up' : why === 'camp' ? campWords(s, r) : why === 'far' ? 'not next to your land' : 'ready: build an outpost (O)';
  }
  out += `\n${vr.name} (${KIND_NAME[vr.kind] ?? vr.kind}): ${what}${ground}`;
  return out;
}

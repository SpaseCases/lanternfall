// The HUD: resources, the clock and the next raid, game speed, the build
// bar, event messages and the lose screen. It reads the sim state and
// only writes the DOM when a text actually changes.

import { HOUSES } from '../data/houses.ts';
import type { NewTown } from '../game/newTown.ts';
import { shieldPicture } from './crestPicture.ts';
import { FOOD_KINDS, MOOD, SEAT, GRID, RESOURCES, type Forged, type Resource } from '../sim/config.ts';
import { raiseProblem, regionCap, regionsHeld, seatLevel, seatName } from '../sim/seat.ts';
import { foodFull, foodSays, foodTip, spoiledSays, spoiledTip } from './foodWords.ts';
import { GOOD_NAME, goodTip, PANEL_SAYS, toolCost, toolTip } from './tipWords.ts';
import { siteSays, toolWaits } from './waitWords.ts';
import { keepOf } from '../sim/grid.ts';
import { homeless, villagerCount } from '../sim/economy.ts';
import { capacity } from '../sim/stores.ts';
import { weatherSign } from './weatherWords.ts';
import { dayIndex } from '../sim/clock.ts';
import { counted } from './messageLog.ts';
import { mountMessageList } from './messageList.ts';
import { clockWords, keepAlarm } from './warnWords.ts';
import { housingCap } from '../sim/sim.ts';
import type { SimState } from '../sim/types.ts';
import { scoutBound, scoutProblem } from '../sim/scouts.ts';
import { daysLeft, stoppedIn } from '../sim/lostLand.ts';
import { claimProblem, frontierRegions, regionAt, valleyOf } from '../sim/territory.ts';
import { campWords } from './siegeWords.ts';
import { CORE, CREEK, FORD, POND, STEEP, WATER } from '../sim/landgen.ts';
import { TABS, tabOf, TOOL_NAMES, TOOLS, type Tool } from '../data/tools.ts';
import { bindsRev, key } from '../game/binds.ts';
import { foodDays, foodOf, isFood } from '../sim/larder.ts';
import { icon, type IconName } from './goodIcons.ts';
import { raidLine, wonText } from './siegeWords.ts';
import { openStory } from './storyBook.ts';


export interface HudHandlers {
  pickTool(t: Tool | null): void;
  setSpeed(n: number): void;
  togglePause(): void;
  /** M10: saves this town and goes to the list of towns. */
  leave(): void;
  /** 9j: the town's noble house and crest, fixed for the whole game. */
  house(): NewTown;
  /** 8a: the Great Siege is won: carry on with this town. */
  playOn(): void;
  focusRaid(): void;
  /** 24: the camera to the main building. */
  goHome(): void;
  /** M10: the pause menu. */
  openMenu(): void;
  /** 26: the camera to where a message happened (metres). */
  goTo(x: number, z: number): void;
  /** M5: how many villagers to keep free of jobs, for building and hauling. */
  /** 9c: open or shut the happiness panel. */
  openMood(): void;
  setReserve(n: number): void;
  /** 7f: raise the main building a level. */
  raise(): void;
}

export interface Hud {
  update(s: SimState, ui: { paused: boolean; speed: number; tool: Tool | null; problem?: string | null; calm?: boolean; hover?: [number, number] | null }): void;
  /** M10: a note of the page's own among the town's, for `seconds`. */
  say(msg: string, type?: string, seconds?: number): void;
  /** 24: shuts the stores' sheet; false if it wasn't open. */
  closeStores(): boolean;
  root: HTMLElement;
  /** The column under the goods, for the hints. */
  left: HTMLElement;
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
  // M10: the goods that matter all the time, with pictures; the rest are on the stores' sheet under them.
  const res = div('panel res', left);
  const cell = (n: IconName, title: string): { box: HTMLDivElement; n: HTMLElement; of: HTMLElement } => {
    const box = div(`good ${n}`, res);
    box.innerHTML = `${icon(n)}<span></span><small></small>`;
    box.title = title;
    return { box, n: box.querySelector('span')!, of: box.querySelector('small')! };
  };
  const wood = cell('wood', goodTip('wood'));
  const stone = cell('stone', goodTip('stone'));
  const foodCell = cell('food', '');
  const gold = cell('gold', goodTip('gold'));
  const people = cell('people', '');
  const noBed = document.createElement('b'); // 16: only while somebody has none
  noBed.className = 'homeless';
  people.box.append(noBed);
  const mood = cell('mood', 'How happy the town is, 0 to 100. Click to see why');
  mood.box.addEventListener('click', () => h.openMood());
  const more = document.createElement('button');
  more.textContent = 'Stores';
  more.title = 'Everything in store, and how many hands stay free';
  more.className = 'more';
  res.append(more);
  const storesAt = div('stores-at', left);
  const stores = div('panel stores', storesAt);
  stores.hidden = true;
  const openStores = (on: boolean): void => more.setAttribute('aria-pressed', String(!(stores.hidden = !on)));
  more.addEventListener('click', () => openStores(stores.hidden !== false));
  // 7f: the main building's level, what it holds, and the button that raises it.
  const seat = div('panel seat', left);
  const seatText = document.createElement('span');
  seatText.title = PANEL_SAYS.seat;
  const raiseBtn = document.createElement('button');
  raiseBtn.addEventListener('click', () => h.raise());
  // 9j: the town's arms; its house and bonus on hover.
  const { house, crest } = h.house();
  const arms = shieldPicture(crest, 26);
  arms.className = 'arms';
  arms.title = `${HOUSES[house].name}, ${HOUSES[house].ruler}. ${HOUSES[house].bonus}`;
  seat.append(arms, seatText, raiseBtn);
  seat.after(storesAt); // 16: the stores sheet hangs from this line
  // M6: your land, and the region under the mouse.
  const land = div('panel land', left);
  land.title = PANEL_SAYS.land;
  // 9b: the food by kind, with what spoiled this morning under it.
    const food = document.createElement('div');
  const spoiled = document.createElement('div');
  spoiled.className = 'spoiled';
  const grid = document.createElement('div');
  grid.className = 'grid';
  stores.append(food, spoiled, grid);
  // M5: a line for each good (amount / room).
  const goodCells = new Map<Resource, HTMLElement>();
  /** 9e: goods that get a line once the town has had some, so a camp's bar stays short. */
  const LATER = new Set<Resource>(['coal', 'copper', 'goldore', 'steel', 'steelarms', 'wares', 'wool', 'flax', 'cloth']);
  for (const r of RESOURCES) {
    if (isFood(r) || r === 'wood' || r === 'stone' || r === 'gold') continue;
    const line = div(r, grid);
    line.innerHTML = `<span>${GOOD_NAME[r]}</span><span></span>`;
    line.title = goodTip(r);
    goodCells.set(r, line.lastElementChild as HTMLElement);
  }
  stores.title = PANEL_SAYS.stores;
  const reserveBox = div('hands', stores);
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
  const right = div('hud-right', top);
  const clock = div('panel clock', right);
  const time = div('', clock);
  const signs = div('hud-row', right);
  const raid = div('panel raid', signs);
  const sign = div('panel weather', signs); // 9h
  raid.addEventListener('click', () => h.focusRaid());
  const speed = div('speed', clock);
  const speedBtns: HTMLButtonElement[] = [];
  for (const [label, n] of [['II', 0], ['1×', 1], ['2×', 2], ['3×', 3]] as const) {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => (n === 0 ? h.togglePause() : h.setSpeed(n)));
    speed.appendChild(b);
    speedBtns.push(b);
  }
  const news = mountMessageList(clock, clock, (x, z) => h.goTo(x, z)); // 26

  // 24: the main building is being hit: what's left of it, and a click goes there.
  const alarm = document.createElement('button');
  alarm.className = 'keep-alarm';
  alarm.hidden = true;
  alarm.title = 'Click to go there';
  alarm.setAttribute('role', 'alert');
  const alarmText = document.createElement('span');
  const alarmBar = document.createElement('b');
  alarm.append(alarmText, document.createElement('i'));
  alarm.lastElementChild!.append(alarmBar);
  alarm.addEventListener('click', () => h.goHome());
  root.append(alarm);

  // M10: the menu: settings, controls, saving and leaving.
  const menu = document.createElement('button');
  menu.textContent = 'Menu';
  menu.addEventListener('click', () => h.openMenu());
  speed.appendChild(menu);

  // M10: the build bar: a tab for each kind of tool, one row of tools at a time. 24: the rows lie on one another and
  // the shut ones still take their height (style.css), so the tabs above them never move.
  const bar = div('panel buildbar', root);
  // 7h: what sits above the bar (style.css) moves up with it. 7 px more than its height, since 16 set it higher.
  new ResizeObserver(() => root.style.setProperty('--bar-h', `${bar.offsetHeight && bar.offsetHeight + 7}px`)).observe(bar);
  const tabs = div('build-tabs', bar);
  const toolBtns = new Map<Tool, HTMLButtonElement>();
  const costCells = new Map<Tool, HTMLSpanElement>();
  const drawer = div('build-drawer', bar);
  let openTab = 0;
  const rows = TABS.map(({ name, tools }, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', () => showTab(openTab === i ? -1 : i)); // again: folded away
    tabs.append(b);
    const row = div('build-tools', drawer);
    for (const t of tools) {
      const c = document.createElement('button');
      c.innerHTML = `<span class="name"><span class="key"></span>${TOOL_NAMES[t]}</span><span class="cost">&nbsp;</span>`;
      c.addEventListener('click', () => h.pickTool(t));
      row.append(c);
      toolBtns.set(t, c);
      costCells.set(t, c.querySelector('.cost')!);
    }
    return { b, row };
  });
  const demolish = document.createElement('button');
  demolish.className = 'demolish';
  demolish.textContent = TOOL_NAMES.demolish;
  demolish.addEventListener('click', () => h.pickTool('demolish'));
  tabs.append(demolish);
  toolBtns.set('demolish', demolish);
  const showTab = (i: number): void => {
    openTab = i;
    rows.forEach(({ b, row }, k) => (b.setAttribute('aria-expanded', String(k === i)), row.classList.toggle('shut', k !== i)));
    drawer.hidden = i < 0;
  };
  showTab(0);
  /** The keys on the buttons, written again when the player changes one. */
  let keysAt = -1;
  const writeKeys = (): void => {
    if (keysAt === bindsRev()) return;
    keysAt = bindsRev();
    for (const t of TOOLS) {
      const k = key(`tool:${t}`);
      const at = toolBtns.get(t)!.querySelector('.key');
      if (at) at.textContent = k;
    }
    speedBtns.forEach((b, i) => (b.title = i === 0 ? `Pause (${key('pause')})` : `Speed ${i}× (${key('slower')} and ${key('faster')})`));
    menu.title = `Settings, controls, save and leave (Esc)`;
  };
  let lastTool: Tool | null = null;

  const slips = div('toasts', root);
  const toasts = div('toast-list', slips);
  const why = div('build-why', slips); // under the toasts, never on them (16)
  /** 26: each slip's words, count and timers: the same words again count up on it. */
  const up = new Map<HTMLElement, { key: string; count: number; timers: ReturnType<typeof setTimeout>[] }>();
  const say = (msg: string, type = '', seconds = 5): void => {
    const key = `${type}|${msg}`;
    for (const t of up.keys()) if (!t.isConnected) up.delete(t);
    const had = [...up].find(([, v]) => v.key === key);
    const t = had ? had[0] : div(`toast ${type}`, toasts);
    const v = had ? had[1] : { key, count: 0, timers: [] };
    up.set(t, v);
    v.timers.forEach(clearTimeout);
    t.textContent = counted(msg, ++v.count);
    t.classList.remove('fade');
    v.timers = [setTimeout(() => t.classList.add('fade'), seconds * 1000), setTimeout(() => t.remove(), seconds * 1000 + 1000)];
    while (toasts.children.length > 4) toasts.firstChild!.remove();
  };

  const over = div('over', root);
  over.hidden = true;
  const overBox = div('sheet', over);
  const overTitle = div('over-title', overBox);
  const overText = div('over-text', overBox);
  const tale = document.createElement('button'); // 35
  tale.textContent = 'Read the town’s story';
  tale.addEventListener('click', () => lastState && openStory(lastState, h.house(), () => tale.focus()));
  overBox.appendChild(tale);
  const on = document.createElement('button');
  on.textContent = 'Play on';
  on.addEventListener('click', () => h.playOn());
  overBox.appendChild(on);
  const again = document.createElement('button');
  again.textContent = 'Your towns';
  again.addEventListener('click', () => h.leave());
  overBox.appendChild(again);

  const cache = new Map<HTMLElement, string>();
  const set = (el: HTMLElement, text: string): void => {
    if (cache.get(el) !== text) {
      cache.set(el, text);
      el.textContent = text;
    }
  };
  let seenSeq = 0;
  let lastState: SimState | null = null;
  let lastAsked = '';
  let lastWrite = -1000;

  return {
    root,
    left,
    say,
    closeStores: () => (!stores.hidden && (openStores(false), true)) || news.close(),
    update(s, ui) {
      // 13: ten times a second, and at once when something was picked, paused or pointed at.
      const now = performance.now(), asked = `${ui.paused}|${ui.speed}|${ui.tool}|${ui.problem}|${ui.calm}|${ui.hover}|${s.outcome}|${s.eventSeq}`;
      if (s === lastState && asked === lastAsked && now - lastWrite < 100) return;
      lastAsked = asked;
      lastWrite = now;
      if (s !== lastState) {
        if (lastState) toasts.replaceChildren();
        lastState = s;
        seenSeq = s.eventSeq;
        news.clear();
        for (const e of s.events) news.add(e); // 26: what a loaded town still remembers
      }
      writeKeys();
      let villagers = 0;
      let free = 0;
      for (const u of s.units) {
        if (u.kind !== 'villager') continue;
        villagers++;
        if (u.job < 0) free++;
      }
      const all = foodOf(s);
      const days = foodDays(s);
      set(foodCell.n, `${Math.floor(all)}`);
      set(foodCell.of, `${days} ${days === 1 ? 'day' : 'days'}`);
      const bad = spoiledSays(s);
      const tip = `Food\nWhat your people eat; some kinds spoil much faster than others\n${foodSays(s)}${bad ? `. ${bad}` : ''}`;
      if (foodCell.box.title !== tip) foodCell.box.title = tip;
      foodCell.box.classList.toggle('full', foodFull(s) || days < 2);
      for (const [c, r] of [[wood, 'wood'], [stone, 'stone']] as const) {
        set(c.n, `${s[r]}`);
        set(c.of, `/${capacity(s, r)}`);
        c.box.classList.toggle('full', s[r] >= capacity(s, r));
      }
      set(gold.n, `${s.gold}`);
      set(people.n, `${villagers}`);
      set(people.of, `/${housingCap(s)} · ${free} free`);
      const out = homeless(s);
      noBed.hidden = out === 0;
      set(noBed, `${out} homeless`);
      const beds = `People\nVillagers, and the beds in your houses and the main building. Free: no job, so they build and haul${out ? `\n${out === 1 ? '1 has' : `${out} have`} no bed: build a house, or click one to build it up` : ''}`;
      if (people.box.title !== beds) people.box.title = beds;
      set(mood.n, `${s.mood.score}`);
      mood.box.classList.toggle('low', s.mood.score < MOOD.low);
      mood.box.classList.toggle('high', s.mood.score > MOOD.high);
      if (!stores.hidden) {
        set(food, foodSays(s));
        const kinds = `${foodTip(s)}\n${FOOD_KINDS.map(goodTip).join('\n')}`;
        if (food.title !== kinds) food.title = kinds;
        spoiled.hidden = !bad;
        if (bad) set(spoiled, bad), (spoiled.title = spoiledTip(s));
        for (const [r, c] of goodCells) {
          const cap = capacity(s, r);
          if (LATER.has(r)) c.parentElement!.hidden = s[r] < 1 && !(s.stats.forged[r as Forged] > 0);
          set(c, cap === Infinity ? `${s[r]}` : `${s[r]}/${cap}`);
          c.parentElement!.classList.toggle('full', s[r] >= cap);
        }
      }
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
          const price = [`${c.wood} wood`, `${c.stone} stone`, c.gold ? `${c.gold} gold` : '', `${c.people} people`].filter(Boolean).join(', ');
          const p = raiseProblem(s);
          set(raiseBtn, raising ? `Raising the ${seatName(k!.grade)}…` : `Raise to ${seatName(lv + 1)}: ${price}`);
          raiseBtn.disabled = p !== null;
          raiseBtn.title = p === null ? 'Builders put up the next level round this one; it keeps working meanwhile' : p === 'raising' ? 'Builders are at work on it' : p === 'people' ? `A ${seatName(lv + 1)} needs ${c.people} people in the town, and you have ${villagerCount(s)}: build houses and keep them fed` : `Not enough ${p}`;
        }
      }
      for (const [t, cell] of costCells) {
        const c = toolCost(s, t);
        set(cell, c.text);
        toolBtns.get(t)!.classList.toggle('locked', c.locked);
        toolBtns.get(t)!.classList.toggle('waits', !c.locked && toolWaits(s, t) !== null); // 18
      }
      for (const [t, b] of toolBtns) {
        const tip = toolTip(s, t);
        if (b.title !== tip) b.title = tip;
      }
      set(land, s.territory ? landLine(s, ui.hover ?? null) : '');
      land.hidden = !s.territory;
      set(why, ui.problem ?? '');
      why.hidden = !ui.problem;
      why.classList.toggle('calm', !!ui.calm);
      const words = clockWords(s.tick);
      set(time, `${words.hour} · ${words.date}`);
      const when = `${words.winter}\n${PANEL_SAYS.clock}`;
      if (time.title !== when) time.title = when;
      const hit = s.outcome === 'playing' ? keepAlarm(s) : null;
      alarm.hidden = !hit;
      if (hit) {
        set(alarmText, hit.text);
        const wide = `${Math.round(hit.share * 100)}%`;
        if (alarmBar.style.width !== wide) alarmBar.style.width = wide;
      }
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
      if (ui.tool !== lastTool) {
        lastTool = ui.tool;
        for (const [t, b] of toolBtns) b.classList.toggle('on', ui.tool === t);
        if (ui.tool && tabOf(ui.tool) >= 0) showTab(tabOf(ui.tool)); // picked with its key
      }

      for (const e of s.events) {
        if (e.seq <= seenSeq) continue;
        seenSeq = e.seq;
        news.add(e);
        if (e.type === 'villagerBorn' || e.type === 'keepHit') continue; // (24: the red banner says the second)
        say(e.msg, e.type, e.type === 'winter' ? 12 : 5);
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
    // 28: what stands still there, and for how long.
    const still = stoppedIn(s, r).length;
    const days = Math.ceil(daysLeft(s, r));
    if (still) what = `lost, ${still} ${still === 1 ? 'workplace stands' : 'workplaces stand'} still${days ? `, ${still === 1 ? 'a ruin' : 'ruins'} in ${days} ${days === 1 ? 'day' : 'days'}` : ''} · ${what}`;
  }
  const site = siteSays(s, hover); // 18
  out += `\n${vr.name} (${KIND_NAME[vr.kind] ?? vr.kind}): ${what}${ground}${site ? `\n${site}` : ''}`;
  return out;
}

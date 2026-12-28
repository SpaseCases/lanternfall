// 7c: the gate panel; 7p: a panel for every building. Click one (no tool picked) to see what
// condition it's in, whether a builder is coming, and to have it repaired first; a gate can be held
// open or shut here too (owner, 2026-12-19). Click rubble to see what it takes to rebuild it, or
// to clear it away. 25: a workplace says how many work there, with − and + for a number of your own.

import { isLost } from '../sim/lostLand.ts';
import type { Grazer } from '../sim/config.ts';
import { BUILDING_SAYS, TOOL_SAYS } from './tipWords.ts';
import { herdingOf, herdSays, keeperSays, pastureSays } from './herdWords.ts';
import { morgueSays, yardSays } from './burialWords.ts';
import { servesSays, taxLabel } from './moodWords.ts';
import { canGrow, grandProblem, GRAND_SAY } from '../sim/grand.ts';
import { prisoners } from '../sim/chiefs.ts';
import { AREA, CROPS, GEAR, GRAND, LORD_IDS, LORDS, TAXES, WEAR, type Crop, type GearItem, type LordId } from '../sim/config.ts';
import { gearProblem, GEAR_NAMES, owns } from '../sim/gear.ts';
import { condition } from '../sim/repairs.ts';
import { cutOff } from '../sim/roadWay.ts';
import { stockOf } from '../sim/wildlife.ts';
import { stockSays } from './gameWords.ts';
import type { Building, Field, Graveyard, Pasture, Ruin, SimState } from '../sim/types.ts';
import { tradeSays } from './tradeWords.ts';
import { CROP_NAME, cropFixed, fieldSays } from './foodWords.ts';
import { canFirst, conditionSays, crewSays, hutSays, low, nameOf, repairSays, ruinSays } from './repairWords.ts';
import { nextStep, stepProblem, stepSays } from '../sim/upgrades.ts';
import { betterSays, homeSays } from './upgradeWords.ts';
import { roomFor } from '../sim/engines.ts';
import { farmWarning, hasWork, pressed, shortSays, workersSay } from './workWords.ts';

/** What the panel is about: a building by its id, the rubble at a place, (9b) a field, (9m) a graveyard or (9p) a pasture. */
export type Picked = { id: number } | { field: number } | { yard: number } | { pasture: number } | { x: number; y: number } | null;

export interface BuildingPanel {
  update(s: SimState, picked: Picked): void;
}

const HOLDS: { hold: number; label: string; tip: string }[] = [
  { hold: 0, label: 'By itself', tip: 'Open in peace, shut while raiders are near' },
  { hold: 1, label: 'Hold open', tip: 'Stays open, raiders or not' },
  { hold: 2, label: 'Hold shut', tip: 'Stays shut; villagers go round' },
];

/** 17: said of a building whose road was cut. */
export const CUT_SAYS = 'Its road does not reach the main building. It still works, but nothing new can go on that road until it is joined up again.';

/** 8b: what the smithy and the stable sell the general, and what each is for. */
const GEAR_TIPS: Record<GearItem, string> = {
  mace: 'One hand, with the shield. Slower than the sword; staggers a man longest',
  axe: 'Both hands: the widest, hardest swing. No shield; not from the saddle',
  crossbow: 'One flat, heavy bolt, then three seconds to load it again. On foot only',
  lance: 'For the saddle: hold to lower it. The faster the horse, the harder it strikes',
  horse: 'His own horse: E to get on and off. It waits at the keep’s door when he comes out',
};

export function mountBuildingPanel(root: HTMLElement, h: { setHold: (id: number, hold: number) => void; setFirst: (id: number, on: boolean) => void; buyGear: (item: GearItem) => void; clear: (x: number, y: number) => void; setCrop: (id: number, crop: Crop) => void; setTakeAll: (id: number, on: boolean) => void; setTax: (level: number) => void; /** 25: `set` false: back to automatic. */ setWorkers: (id: number, n: number, set: boolean) => void; enlarge: (x: number, y: number) => void; /** 34: a prisoner's page. */ visit: (lord: LordId) => void; close: () => void }): BuildingPanel {
  const panel = document.createElement('div');
  panel.className = 'panel gate-panel';
  panel.hidden = true;
  root.appendChild(panel);
  const title = document.createElement('div');
  title.className = 'army-title';
  const line = document.createElement('div');
  const bar = document.createElement('div');
  bar.className = 'cond';
  const fill = document.createElement('div');
  bar.appendChild(fill);
  const who = document.createElement('div');
  who.className = 'army-note';
  const row = document.createElement('div');
  row.className = 'army-orders';
  // 8b: the general's gear, at the smithy and the stable.
  const gearNote = document.createElement('div');
  gearNote.className = 'army-note';
  gearNote.textContent = 'For the general:';
  const gearRow = document.createElement('div');
  gearRow.className = 'army-orders gear-row';
  const gear = (Object.keys(GEAR) as GearItem[]).map((item) => {
    const el = document.createElement('button');
    el.addEventListener('click', () => h.buyGear(item));
    gearRow.appendChild(el);
    return { item, el };
  });
  // 9d: the stock of deer or fish a hut lives off.
  const stockLine = document.createElement('div');
  const stockBar = document.createElement('div');
  stockBar.className = 'cond';
  const stockFill = document.createElement('div');
  stockBar.appendChild(stockFill);
  // 25: its workers.
  const workRow = document.createElement('div');
  workRow.className = 'army-orders work-row';
  const workBtn = (label: string, act: () => void): HTMLButtonElement => {
    const el = document.createElement('button');
    el.textContent = label;
    el.addEventListener('click', act);
    return el;
  };
  const fewer = workBtn('−', () => b && h.setWorkers(b.id, pressed(b, -1), true));
  const workText = document.createElement('span');
  const more = workBtn('+', () => b && h.setWorkers(b.id, pressed(b, 1), true));
  const auto = workBtn('Automatic', () => b && h.setWorkers(b.id, roomFor(b), false));
  auto.title = 'Filled by itself, food first. Numbers you set anywhere are filled before the rest';
  workRow.append(fewer, workText, more, auto);
  const workNote = document.createElement('div');
  workNote.className = 'army-note';
  panel.append(title, line, bar, workRow, workNote, stockLine, stockBar, who, gearNote, gearRow, row);
  let b: Building | undefined;
  let ruin: Ruin | undefined;
  let field: Field | undefined;
  let yard: Graveyard | undefined;
  let pasture: Pasture | undefined;
  const button = (label: string, tip: string, act: () => void): HTMLButtonElement => {
    const el = document.createElement('button');
    el.textContent = label;
    el.title = tip;
    el.addEventListener('click', act);
    row.appendChild(el);
    return el;
  };
  const holds = HOLDS.map(({ hold, label, tip }) => button(label, tip, () => b && h.setHold(b.id, hold)));
  const first = button('Repair this first', 'Two builders see to it before anything else; click again to let it wait its turn', () => b && h.setFirst(b.id, !b.first));
  const clear = button('Clear the rubble', 'Nobody rebuilds it then', () => ruin && h.clear(ruin.x, ruin.y));
  // 9b: a field's crop, and taking the field up.
  const crops = CROPS.map((crop) => ({ crop, el: button(CROP_NAME[crop], '', () => field && h.setCrop(field.id, crop)) }));
  // 9d: how far a hunting or fishing hut may go.
  const takes = [false, true].map((on) => ({ on, el: button(on ? 'Take all' : 'Leave half', on ? 'Takes the last one: an emptied stock needs about a year to come back' : 'Stops at half the stock, which grows back fastest from there', () => b && h.setTakeAll(b.id, on)) }));
  // 9c: taxes, at the main building.
  const taxes = TAXES.map((_, level) => button(taxLabel(level), ['No taxes: people are happiest', 'A gold from each fed villager every morning', 'Twice the gold; people grumble'][level]!, () => h.setTax(level)));
  // 34: the warlords in the dungeon under it.
  const cells = LORD_IDS.map((lord) => ({ lord, el: button('', 'Ransom, free or just look', () => h.visit(lord)) }));
  // 9c: a church or tavern into the grand one.
  const grow = button('', '', () => b && h.enlarge(b.x, b.y));
  const better = button('', '', () => b && h.enlarge(b.x, b.y)); // 9g
  const takeUp = button('Take up the field', 'Half the wood its fence cost comes back', () => field && h.clear(field.x, field.y));
  const unYard = button('Take up the graveyard', 'Only while nobody lies in it', () => yard && h.clear(yard.x, yard.y)); // 9m
  const unPasture = button('Take up the pasture', 'Half the wood its fence cost comes back; the herd is lost', () => pasture && h.clear(pasture.x, pasture.y)); // 9p
  button('Close', '', h.close);
  let last = '';
  const sells = (): boolean => !!b && b.work === 0 && (b.kind === 'smithy' || b.kind === 'stable');
  return {
    update(s, picked) {
      b = picked && 'id' in picked ? s.buildings.find((o) => o.id === picked.id) : undefined;
      ruin = picked && 'x' in picked ? s.ruins.find((o) => o.x === picked.x && o.y === picked.y) : undefined;
      field = picked && 'field' in picked ? s.fields.find((o) => o.id === picked.field) : undefined;
      yard = picked && 'yard' in picked ? s.yards.find((o) => o.id === picked.yard) : undefined;
      pasture = picked && 'pasture' in picked ? s.pastures.find((o) => o.id === picked.pasture) : undefined;
      const seat = b?.kind === 'keep';
      let text = ['', '', ''];
      if (field) text = fieldSays(s, field);
      else if (pasture) text = pastureSays(s, pasture);
      else if (yard) text = yardSays(s, yard);
      else if (b) {
        const gate = b.kind === 'gate' && b.work === 0 ? `${b.open ? 'Open' : 'Shut'} · ` : '';
        text = [nameOf(s, b), gate + conditionSays(b), [b.kind === 'builder' ? hutSays(s, b) : '', seat ? 'Taxes, for each fed villager a day:' : '', b.work === 0 ? servesSays(s, b) : '', b.kind === 'tower' && b.work === 0 ? crewSays(s, b) : '', b.kind === 'house' && b.work === 0 ? homeSays(s, b) : '', morgueSays(s, b), keeperSays(s, b), tradeSays(s, b), cutOff(s, b) ? CUT_SAYS : '', b.note, repairSays(s, b)].filter(Boolean).join(' ')];
      } else if (ruin) text = [`${ruin.left ? 'Ruined' : ruin.burnt ? 'Burnt' : 'Fallen'} ${low(nameOf(s, ruin))}`, ruin.left ? 'Left to ruin when the land was lost: half the price to put up again.' : ruin.burnt ? 'Only the shell is left: half the price to put up again.' : 'Raiders walk right through here.', ruinSays(s, ruin)];
      const game = b && b.work === 0 ? stockOf(s, b) : null;
      const herd = pasture ? herdingOf(s, pasture) : b?.flock ? herdingOf(s, b) : null; // 9p
      const stock = game ?? (herd && { now: herd.f.n, cap: herd.room });
      const work = b && hasWork(b) ? [workersSay(b), [shortSays(s, b), farmWarning(s, b)].filter(Boolean).join(' ')] : null; // 25
      const pc = b && b.work === 0 ? Math.round(condition(b) * 100) : -1;
      const key = b || ruin || field || yard || pasture ? [...text, ...(work ?? []), b?.set, b?.staff, yard?.id, pasture?.id, field?.id, field?.crop, field && cropFixed(s, field), pc, seat && s.tax, seat && prisoners(s).map((w) => `${w.id}${w.dungeon}${w.signs}`).join(), b && canGrow(b.kind) && grandProblem(s, b), stepProblem(s, b), b?.grade, b?.id, b?.takeAll, stock?.now, stock?.cap, b?.first, b?.hold, b && canFirst(b), ...(sells() ? gear.map(({ item }) => gearProblem(s, item)) : [])].join('|') : '';
      if (key === last) return;
      last = key;
      panel.hidden = !b && !ruin && !field && !yard && !pasture;
      if (panel.hidden) return;
      [title.textContent, line.textContent, who.textContent] = text as [string, string, string];
      title.title = b ? BUILDING_SAYS[b.kind] : field ? TOOL_SAYS[field.crop === 'veg' ? 'field' : field.crop] : pasture ? TOOL_SAYS[pasture.flock.kind as Grazer] : yard ? TOOL_SAYS.yard : '';
      who.hidden = !text[2];
      bar.hidden = pc < 0;
      fill.style.width = `${pc}%`;
      fill.className = pc < WEAR.floor * 100 ? 'bad' : pc < WEAR.slowBelow * 100 ? 'worn' : '';
      workRow.hidden = !work;
      workNote.hidden = !work?.[1];
      if (b && work) {
        [workText.textContent, workNote.textContent] = work as [string, string];
        fewer.disabled = b.set && b.staff === 0;
        more.disabled = b.set && b.staff >= roomFor(b);
        fewer.title = `Set it to ${pressed(b, -1)}`;
        more.title = `Set it to ${pressed(b, 1)}`;
        auto.classList.toggle('on', !b.set);
      }
      stockLine.hidden = stockBar.hidden = !stock;
      if (stock) {
        stockLine.textContent = herd ? herdSays(herd) : stockSays(s, b!);
        const share = stock.cap ? Math.round((stock.now / stock.cap) * 100) : 0;
        stockFill.style.width = `${share}%`;
        stockFill.className = share < 25 ? 'bad' : share < 50 ? 'worn' : '';
      }
      for (const { on, el } of takes) {
        el.hidden = !game;
        el.classList.toggle('on', b?.takeAll === on);
      }
      holds.forEach((el, i) => {
        el.hidden = b?.kind !== 'gate';
        el.classList.toggle('on', HOLDS[i]!.hold === b?.hold);
      });
      first.hidden = !b || !canFirst(b) || isLost(s, b);
      first.classList.toggle('on', !!b?.first);
      gearNote.hidden = gearRow.hidden = !sells();
      if (sells())
        for (const { item, el } of gear) {
          const { at, gold, iron } = GEAR[item], has = owns(s.general, item), why = gearProblem(s, item), name = GEAR_NAMES[item];
          el.hidden = at !== b!.kind;
          el.disabled = why !== null;
          el.classList.toggle('on', has);
          el.textContent = `${name[0]!.toUpperCase()}${name.slice(1)} · ${has ? 'his' : `${gold} gold${iron ? `, ${iron} iron` : ''}`}`;
          el.title = has || !why ? GEAR_TIPS[item] : `${GEAR_TIPS[item]}. ${why}`;
        }
      taxes.forEach((el, level) => {
        el.hidden = !seat;
        el.classList.toggle('on', s.tax === level);
      });
      for (const { lord, el } of cells) {
        const w = seat ? prisoners(s).find((o) => o.id === lord) : undefined;
        el.hidden = !w;
        if (w) el.textContent = `${w.dungeon ? 'The dungeon' : 'Tied up'}: ${LORDS[lord].name}${w.signs === 2 ? ' (bars loose)' : w.signs ? ' (scratches)' : ''}`;
      }
      grow.hidden = !b || !canGrow(b.kind) || b.grade === 1 || b.work > 0;
      if (b && canGrow(b.kind) && !grow.hidden) {
        const g = GRAND[b.kind];
        const why = grandProblem(s, b);
        grow.disabled = why !== null;
        grow.textContent = `Build a ${low(g.name)}: ${g.wood} wood, ${g.stone} stone`;
        grow.title = why ? GRAND_SAY[why] : `Serves ${g.area} tiles round it, not ${AREA[b.kind]}. It is closed while the builders work`;
      }
      const step = b && b.work === 0 && b.up === 0 ? nextStep(b) : null;
      better.hidden = !step;
      if (b && step) {
        const why = stepProblem(s, b);
        better.disabled = why !== null;
        better.textContent = `Build it up: ${low(step.name)}, ${step.wood} wood, ${step.stone} stone`;
        better.title = why && why !== 'none' ? stepSays(b, why) : `${betterSays(b)}. It carries on while the builders work`;
      }
      unYard.hidden = !yard || yard.graves + yard.pit > 0;
      takeUp.hidden = !field;
      unPasture.hidden = !pasture;
      for (const { crop, el } of crops) {
        el.hidden = !field;
        if (!field) continue;
        el.classList.toggle('on', field.crop === crop);
        el.disabled = field.crop !== crop && cropFixed(s, field);
        el.title = field.crop === crop ? 'What grows here now' : el.disabled ? 'Bring the harvest in first' : field.grown > 0 ? 'What is growing now is dug in' : '';
      }
      clear.hidden = !ruin;
      clear.textContent = ruin?.burnt && !ruin.left ? 'Clear the shell' : 'Clear the rubble';
    },
  };
}

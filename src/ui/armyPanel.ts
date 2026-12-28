// M7: the army panel. Raise squads at a finished barracks (9l: one small one at the hall; mercenaries for gold), see each squad's men
// and state, and give orders. Hold acts at once; the other orders wait for a
// click on the ground (orders.ts does the click). Writes the DOM only on change.
// 7d: several squads may be chosen (Shift + click a card adds one); orders go to all of
// them, men and disband only to one.
// 9v: tactics in a row of their own: only those some chosen squad's men can do, and only to those squads.

import { CAVALRY, HORSE, MERCS, SQUAD, SQUAD_TYPES, TACTICS, type SquadType, type Tactic } from '../sim/config.ts';
import { bardProblem, mostMen, steelProblem } from '../sim/army.ts';
import { COMPANIES, companyOf, hireProblem, payOf } from '../sim/mercs.ts';
import { seatLevel } from '../sim/seat.ts';
import { horseProblem, horseRoom } from '../sim/stable.ts';
import { canDo } from '../sim/tactics.ts';
import { key } from '../game/binds.ts';
import type { SimState, Squad, SquadCall, SquadOrder } from '../sim/types.ts';
import { squadsFree } from '../sim/upgrades.ts';
import { shieldPicture } from './crestPicture.ts';
import { ORDERS, TACTIC_BTNS, TYPE_NAME, TYPE_TIP, kitText, orderTip, tacticTip } from './orderWords.ts';
import { PANEL_SAYS } from './tipWords.ts';
export { TACTIC_KEYS } from './orderWords.ts';

export interface ArmyHandlers {
  recruit(type: SquadType, size: number): void;
  /** 9l: a company of mercenaries, for gold. */
  hire(type: SquadType): void;
  /** For the chosen squads: hold is sent at once; the others start a ground click (Move: a drag lays the line). */
  order(order: SquadCall): void;
  resize(squad: number, size: number): void;
  disband(squad: number): void;
  /** 7h: buy up to n horses for the stables; armour a cavalry squad's horses. */
  buyHorses(n: number): void;
  bard(squad: number): void;
  /** 9e */
  steel(squad: number): void;
  /** A card clicked: choose that squad (again: none), or with Shift add or take it away. */
  select(squad: number | null, add: boolean): void;
  /** 24: a card double-clicked: the camera goes to that squad. */
  look(squad: number): void;
}

export interface ArmyPanel {
  update(s: SimState, ui: { selected: readonly number[]; pending: SquadCall | null }): void;
}

/** 9v: is the squad at this tactic now? */
const doing = (q: Squad, t: Tactic): boolean => (t === 'charge' ? q.order === 'charge' : q.stance === t);
const STANCE_NAME = { shields: 'shield wall', brace: 'braced', volley: 'volley' } as const;
const STATE_NAME = { ready: '', fighting: 'fighting', broken: 'running!', rally: 'rallying' } as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  parent.appendChild(e);
  return e;
}

export function mountArmyPanel(root: HTMLElement, h: ArmyHandlers): ArmyPanel {
  const panel = el('div', 'panel army', root);
  panel.hidden = true;
  el('div', 'army-title', panel, 'Army').title = PANEL_SAYS.army;
  const raise = el('div', 'army-raise', panel);
  let size: number = SQUAD.defaultSize;
  const sizeRow = el('div', 'army-row', raise);
  sizeRow.append('Squad of ');
  const minus = el('button', '', sizeRow, '−');
  const sizeText = el('span', '', sizeRow);
  const plus = el('button', '', sizeRow, '+');
  minus.addEventListener('click', () => (size = Math.max(SQUAD.size[0], size - 2)));
  plus.addEventListener('click', () => (size = Math.min(SQUAD.size[1], size + 2)));
  const typeRow = el('div', 'army-row', raise);
  for (const t of SQUAD_TYPES) {
    const b = el('button', '', typeRow, `Raise ${TYPE_NAME[t]}`);
    b.title = `Raise ${TYPE_NAME[t]}\n${TYPE_TIP[t]}\nCosts: ${kitText(t)} a man\nNeeds: the hall or a barracks, and free villagers`;
    b.addEventListener('click', () => h.recruit(t, size));
  }
  // 9l: the companies for hire, once there's a hall: each with its own crest, its price and its pay.
  const hireBox = document.createElement('details');
  hireBox.className = 'army-hire';
  const hireHead = el('summary', '', hireBox, 'Mercenaries, for gold');
  hireHead.title = 'Hired soldiers under their own crest. They march in, feed themselves, and leave the first morning you cannot pay them';
  panel.appendChild(hireBox);
  const hires = SQUAD_TYPES.map((t) => {
    const b = el('button', '', hireBox);
    b.append(shieldPicture(COMPANIES[t].crest, 24));
    const says = el('span', '', b);
    b.addEventListener('click', () => h.hire(t));
    return { t, b, says };
  });
  // 7h: the stables' horses, once there's a stable.
  const horseRow = el('div', 'army-row', panel);
  const horseText = el('span', '', horseRow);
  const buys = [1, 5].map((n) => {
    const b = el('button', '', horseRow, `Buy ${n}`);
    b.addEventListener('click', () => h.buyHorses(n));
    return b;
  });
  const note = el('div', 'army-note', panel);
  const list = el('div', 'army-list', panel);
  const orders = el('div', 'army-orders', panel);
  const orderBtns = new Map<SquadOrder, HTMLButtonElement>();
  /** The one chosen squad (men, disband), or null when none or several are chosen. */
  let selected: number | null = null;
  let chosen: number[] = [];
  for (const o of ORDERS) {
    const b = el('button', '', orders, o.label);
    b.title = orderTip(o);
    b.addEventListener('click', () => chosen.length > 0 && h.order(o.order));
    orderBtns.set(o.order, b);
  }
  const tactics = el('div', 'army-orders army-tactics', panel);
  const tacticBtns = new Map<Tactic, HTMLButtonElement>();
  for (const o of TACTIC_BTNS) {
    const b = el('button', '', tactics, o.label);
    b.title = tacticTip(o);
    b.addEventListener('click', () => chosen.length > 0 && h.order(o.tactic));
    tacticBtns.set(o.tactic, b);
  }
  const manage = el('div', 'army-row', panel);
  const fewer = el('button', '', manage, '− men');
  const more = el('button', '', manage, '+ men');
  const home = el('button', '', manage, 'Disband');
  fewer.title = 'Fewer men wanted (the extra go home first)';
  more.title = 'More men wanted: the barracks trains them from free villagers';
  const armour = el('button', '', manage, 'Armour horses');
  armour.addEventListener('click', () => selected !== null && h.bard(selected));
  const steel = el('button', '', manage, 'Arm with steel');
  steel.addEventListener('click', () => selected !== null && h.steel(selected));
  let want = 0;
  fewer.addEventListener('click', () => selected !== null && h.resize(selected, want - 1));
  more.addEventListener('click', () => selected !== null && h.resize(selected, want + 1));
  home.addEventListener('click', () => {
    if (selected !== null) h.disband(selected);
    h.select(null, false);
  });

  const cards = new Map<number, HTMLButtonElement>();
  const cache = new Map<HTMLElement, string>();
  const set = (e: HTMLElement, text: string): void => {
    if (cache.get(e) !== text) {
      cache.set(e, text);
      e.textContent = text;
    }
  };

  let beat = 0, had: { s: SimState; selected: readonly number[]; pending: SquadCall | null } | null = null;
  return {
    update(s, ui) {
      // 13b: every fourth frame is enough, unless something was picked.
      if (beat++ % 4 && had && had.s === s && had.selected === ui.selected && had.pending === ui.pending) return;
      had = { s, selected: ui.selected, pending: ui.pending };
      const stalls = horseRoom(s);
      const hall = seatLevel(s) >= 1;
      panel.hidden = !hall && !s.squads.length && !stalls;
      if (panel.hidden) return;
      horseRow.hidden = !stalls;
      set(horseText, `Horses ${s.horses}/${stalls} `);
      const no = horseProblem(s);
      for (const b of buys) {
        b.disabled = no !== null;
        b.title = no ?? `${HORSE.gold} gold each. Every horseman needs one`;
      }
      const free = squadsFree(s);
      raise.hidden = !free.barracks && !free.hall;
      const small = !free.barracks; // the hall's own squad has a fixed size
      set(sizeText, ` ${small ? SQUAD.hall : size} `);
      minus.hidden = plus.hidden = small;
      sizeRow.title = small ? 'The hall trains one squad of this size. A barracks trains more and bigger ones' : '';
      hireBox.hidden = !hall;
      for (const { t, b, says } of hires) {
        const m = MERCS[t], q = companyOf(s, t), why = hireProblem(s, t);
        b.disabled = why !== null;
        set(says, `${COMPANIES[t].name} · ${m.men} ${TYPE_NAME[t].toLowerCase()}\n${q ? `Hired: ${payOf(s, q)} gold a morning` : `${m.hire} gold, then ${m.men * m.keep} a morning`}`);
        b.title = `${why ? `${why} ` : ''}${TYPE_TIP[t]}`;
      }
      const many = ui.selected.length > 1 ? `${ui.selected.length} squads chosen · drag with Move${key('order') ? ` (${key('order')})` : ''} to lay their line` : '';
      set(note, ui.pending === 'move' ? 'Drag on the ground to lay their line, or click to send them · Esc cancels' : ui.pending === 'volley' ? 'Click where the volley should land · Esc cancels' : ui.pending ? 'Click the ground for the order · Esc cancels' : many || (!raise.hidden ? '' : !hall ? 'The hall trains your first squad: raise the camp first' : s.buildings.some((b) => b.kind === 'barracks' && b.work === 0) ? 'Barracks full: enlarge one (click it) or build another to raise more squads' : 'The hall trains one squad: a barracks trains more'));
      note.hidden = !note.textContent;

      const men = new Map<number, number>();
      for (const u of s.units) if (u.kind === 'soldier' && u.hp > 0) men.set(u.squad, (men.get(u.squad) ?? 0) + 1);
      const seen = new Set<number>();
      for (const q of s.squads) {
        if (q.side) continue; // an enemy's
        seen.add(q.id);
        let c = cards.get(q.id);
        if (!c) {
          c = el('button', 'army-card', list);
          c.title = 'Click to choose this squad, double-click to go to it; Shift + click chooses several';
          const id = q.id;
          c.addEventListener('click', (e) => h.select(id, e.shiftKey));
          c.addEventListener('dblclick', () => h.look(id));
          cards.set(q.id, c);
        }
        const st = STATE_NAME[q.state];
        const what = q.stance && q.state !== 'broken' && q.state !== 'rally' ? STANCE_NAME[q.stance] : q.state === 'ready' ? q.order : st;
        set(c, `${q.name}${q.steel ? ' ⚔' : ''}  ${men.get(q.id) ?? 0}/${q.want}  ${q.out ? 'defending the town' : q.stay && what === 'hold' ? 'holding here' : what === 'hold' ? 'on guard' : what}`);
        c.classList.toggle('on', ui.selected.includes(q.id));
        c.classList.toggle('bad', q.state === 'broken');
      }
      for (const [id, c] of cards)
        if (!seen.has(id)) {
          c.remove();
          cards.delete(id);
        }
      chosen = ui.selected.filter((id) => seen.has(id));
      selected = chosen.length === 1 ? chosen[0]! : null;
      const qs = s.squads.filter((o) => chosen.includes(o.id));
      orders.hidden = !qs.length;
      const can = new Set(qs.flatMap((o) => TACTICS[o.type]));
      tactics.hidden = !can.size;
      for (const [t, b] of tacticBtns) {
        const able = qs.filter((o) => canDo(o.type, t));
        b.hidden = !can.has(t);
        b.classList.toggle('on', ui.pending ? ui.pending === t : able.length > 0 && able.every((o) => doing(o, t)));
        b.disabled = able.every((o) => o.state === 'broken');
      }
      manage.hidden = selected === null;
      if (qs.length) {
        const all = qs.every((o) => o.state === 'broken');
        for (const [o, b] of orderBtns) {
          b.classList.toggle('on', ui.pending ? ui.pending === o : qs.every((x) => x.order === o && (o !== 'hold' || x.stance === '')));
          b.disabled = all || (o === 'camp' && !s.territory);
        }
      }
      const q = qs.length === 1 ? qs[0]! : undefined;
      if (q) {
        want = q.want;
        fewer.hidden = more.hidden = steel.hidden = q.hired;
        set(home, q.hired ? 'Send away' : 'Disband');
        home.title = q.hired ? 'They leave, and can be hired again in a few days' : 'Send them home: they become villagers again and their kit goes back to the stores';
        armour.hidden = q.type !== 'cavalry' || q.hired;
        if (!armour.hidden) {
          const why = bardProblem(s, q);
          armour.disabled = why !== null;
          set(armour, q.barded ? 'Horses armoured' : `Armour horses: ${CAVALRY.bardIron * (men.get(q.id) ?? 0)} iron`);
          armour.title = why ?? `More health for each rider. Costs ${CAVALRY.bardIron} iron a rider, and men who join later pay it too`;
        }
        const no = steelProblem(s, q);
        steel.disabled = no !== null;
        set(steel, q.steel ? 'Armed with steel' : `Arm with steel: ${men.get(q.id) ?? 0} steel weapons`);
        steel.title = no ?? 'They hit harder and last longer. Costs a steel weapon a man; the old weapons go back to the stores, and men who join later need steel weapons too';
        fewer.disabled = q.want <= SQUAD.size[0];
        more.disabled = q.want >= mostMen(s, q);
      }
    },
  };
}

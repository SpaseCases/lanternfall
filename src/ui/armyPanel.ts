// M7: the army panel. Raise squads at a finished barracks (9l: one small one at the hall; mercenaries for gold), see each squad's men
// and state, and give orders. Hold acts at once; the other orders wait for a
// click on the ground (orders.ts does the click). Writes the DOM only on change.
// 7d: several squads may be chosen (Shift + click a card adds one); orders go to all of
// them, men and disband only to one.
// 9v: tactics in a row of their own: only those some chosen squad's men can do, and only to those squads.

import { CAVALRY, HORSE, MERCS, SOLDIER, SQUAD, SQUAD_TYPES, STEEL, TACTICS, type SquadType, type Tactic } from '../sim/config.ts';
import { bardProblem, mostMen, steelProblem } from '../sim/army.ts';
import { COMPANIES, companyOf, hireProblem, payOf } from '../sim/mercs.ts';
import { seatLevel } from '../sim/seat.ts';
import { horseProblem, horseRoom } from '../sim/stable.ts';
import { canDo } from '../sim/tactics.ts';
import { key } from '../game/binds.ts';
import type { SimState, Squad, SquadCall, SquadOrder } from '../sim/types.ts';
import { squadsFree } from '../sim/upgrades.ts';
import { shieldPicture } from './crestPicture.ts';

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
}

export interface ArmyPanel {
  update(s: SimState, ui: { selected: readonly number[]; pending: SquadCall | null }): void;
}

const TYPE_NAME: Record<SquadType, string> = { pike: 'Pikemen', knight: 'Knights', archer: 'Archers', cavalry: 'Cavalry' };
const TYPE_TIP: Record<SquadType, string> = {
  pike: 'Cheap. Long reach, a deep line that holds the gap and stops horses; reach over a wall',
  knight: 'Heavy and costly: tough, hits hard, beats pikemen; best sent round the side of a fight',
  archer: 'Shoot from behind your line; run from foes up close, and horsemen ride them down',
  cavalry: 'Fast, with a hard first blow after a gallop; rides down archers, weak against pikes. Each needs a horse from the stable',
};
const ORDERS: { order: SquadOrder; label: string; tip: string }[] = [
  { order: 'hold', label: 'Hold', tip: 'Stay here, whatever happens in town, and fight only what comes near. Without it a squad goes to help where raiders attack, then walks back. Ends a tactic. Key Shift + H' },
  { order: 'move', label: 'Move', tip: 'Drag on the ground to lay their line, a dot for each man (or click to send them there). With a mouse, a right-drag does it at once' },
  { order: 'attack', label: 'Attack', tip: 'Click near raiders: march there and fight them, round the side if another squad holds them' },
  { order: 'walls', label: 'Walls', tip: 'Click a wall or a tower: man it. Archers in an archer tower shoot faster and further than villagers' },
  { order: 'gate', label: 'Gate', tip: 'Click a gate: stand inside it' },
  { order: 'camp', label: 'Camp', tip: 'Click a region with a bandit camp: clear it' },
];
/** 9v: each tactic's button and Shift + key. */
export const TACTIC_KEYS: Record<string, Tactic | 'hold' | undefined> = { KeyH: 'hold', KeyL: 'shields', KeyB: 'brace', KeyC: 'charge', KeyV: 'volley' };
const TACTIC_BTNS: { tactic: Tactic; label: string; tip: string }[] = [
  { tactic: 'shields', label: 'Shield wall', tip: 'Knights lock shields: arrows from the front hardly hurt them, but they walk at half pace and hit softer. A move keeps the wall up; any other order ends it. Key Shift + L' },
  { tactic: 'brace', label: 'Brace', tip: 'Pikemen plant their pikes: much stronger against horses, weaker against men on foot, and they keep to their places until the next order. Standing still, they do it by themselves when horsemen ride at them. Key Shift + B' },
  { tactic: 'charge', label: 'Charge', tip: 'Click near raiders: knights and cavalry run straight in, and the first blow hits hard and throws men back. They need room for a run-up. Key Shift + C' },
  { tactic: 'volley', label: 'Volley', tip: 'Click a spot: archers shoot together, further than they can aim, at whoever stands in the ring. Best at a crowd. Until the next order they shoot at nothing else. Key Shift + V' },
];
/** 9v: is the squad at this tactic now? */
const doing = (q: Squad, t: Tactic): boolean => (t === 'charge' ? q.order === 'charge' : q.stance === t);
const STANCE_NAME = { shields: 'shield wall', brace: 'braced', volley: 'volley' } as const;
const STATE_NAME = { ready: '', fighting: 'fighting', broken: 'running!', rally: 'rallying' } as const;

const kitText = (t: SquadType): string =>
  [...(t === 'cavalry' ? ['1 horse'] : []), ...Object.entries(SOLDIER[t].kit).map(([r, n]) => `${n} ${r}`)].join(', ');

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
  el('div', 'army-title', panel, 'Army');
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
    b.title = `${TYPE_TIP[t]}. Each man is a villager and takes ${kitText(t)}.`;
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
    b.title = o.tip;
    b.addEventListener('click', () => chosen.length > 0 && h.order(o.order));
    orderBtns.set(o.order, b);
  }
  const tactics = el('div', 'army-orders army-tactics', panel);
  const tacticBtns = new Map<Tactic, HTMLButtonElement>();
  for (const o of TACTIC_BTNS) {
    const b = el('button', '', tactics, o.label);
    b.title = o.tip;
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

  return {
    update(s, ui) {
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
          const id = q.id;
          c.addEventListener('click', (e) => h.select(id, e.shiftKey));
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
          armour.title = why ?? `${CAVALRY.bardHp} more health for each rider; men who join later pay ${CAVALRY.bardIron} iron too`;
        }
        const no = steelProblem(s, q);
        steel.disabled = no !== null;
        set(steel, q.steel ? 'Armed with steel' : `Arm with steel: ${men.get(q.id) ?? 0} steel weapons`);
        steel.title = no ?? `Hit ${Math.round((STEEL.damage - 1) * 100)}% harder and last ${Math.round((STEEL.hp - 1) * 100)}% longer. Their old weapons go back to the stores; men who join later need steel weapons too`;
        fewer.disabled = q.want <= SQUAD.size[0];
        more.disabled = q.want >= mostMen(s, q);
      }
    },
  };
}

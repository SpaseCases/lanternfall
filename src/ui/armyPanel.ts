// M7: the army panel. Raise squads at a finished barracks, see each squad's men
// and state, and give orders. Hold acts at once; the other orders wait for a
// click on the ground (orders.ts does the click). Writes the DOM only on change.
// 7d: several squads may be chosen (Shift + click a card adds one); orders go to all of
// them, men and disband only to one.

import { SOLDIER, SQUAD, SQUAD_TYPES, type SquadType } from '../sim/config.ts';
import type { SimState, SquadOrder } from '../sim/types.ts';

export interface ArmyHandlers {
  recruit(type: SquadType, size: number): void;
  /** For the chosen squads: hold is sent at once; the others start a ground click (Move: a drag lays the line). */
  order(order: SquadOrder): void;
  resize(squad: number, size: number): void;
  disband(squad: number): void;
  /** A card clicked: choose that squad (again: none), or with Shift add or take it away. */
  select(squad: number | null, add: boolean): void;
}

export interface ArmyPanel {
  update(s: SimState, ui: { selected: readonly number[]; pending: SquadOrder | null }): void;
}

const TYPE_NAME: Record<SquadType, string> = { pike: 'Pikemen', knight: 'Knights', archer: 'Archers', cavalry: 'Cavalry' };
const TYPE_TIP: Record<SquadType, string> = {
  pike: 'Cheap. Long reach, a deep line that holds the gap and stops horses; reach over a wall',
  knight: 'Heavy and costly: tough, hits hard, beats pikemen; best sent round the side of a fight',
  archer: 'Shoot from behind your line; run from foes up close, and horsemen ride them down',
  cavalry: 'Fast, with a hard first blow after a gallop; rides down archers, weak against pikes. Each needs a horse from the stable',
};
const ORDERS: { order: SquadOrder; label: string; tip: string }[] = [
  { order: 'hold', label: 'Hold', tip: 'Stand where they are and fight what comes near' },
  { order: 'move', label: 'Move', tip: 'Drag on the ground to lay their line, a dot for each man (or click to send them there). With a mouse, a right-drag does it at once. Key M' },
  { order: 'charge', label: 'Charge', tip: 'Click near raiders: march there and attack, round the side if another squad holds them' },
  { order: 'walls', label: 'Walls', tip: 'Click a wall: man it and strike over it' },
  { order: 'gate', label: 'Gate', tip: 'Click a gate: stand inside it' },
  { order: 'camp', label: 'Camp', tip: 'Click a region with a bandit camp: clear it' },
];
const STATE_NAME = { ready: '', fighting: 'fighting', broken: 'running!', rally: 'rallying' } as const;

const kitText = (t: SquadType): string =>
  Object.entries(SOLDIER[t].kit)
    .map(([r, n]) => `${n} ${r}`)
    .join(', ');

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
  const manage = el('div', 'army-row', panel);
  const fewer = el('button', '', manage, '− men');
  const more = el('button', '', manage, '+ men');
  const home = el('button', '', manage, 'Disband');
  fewer.title = 'Fewer men wanted (the extra go home first)';
  more.title = 'More men wanted: the barracks trains them from free villagers';
  home.title = 'Send them home: they become villagers again and their kit goes back to the stores';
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
      const barracks = s.buildings.filter((b) => b.kind === 'barracks');
      const done = barracks.filter((b) => b.work === 0);
      panel.hidden = !done.length && !s.squads.length;
      if (panel.hidden) return;
      set(sizeText, ` ${size} `);
      const room = done.length * SQUAD.perBarracks - s.squads.filter((q) => q.barracks >= 0).length;
      raise.hidden = room <= 0;
      const many = ui.selected.length > 1 ? `${ui.selected.length} squads chosen · right-drag (or Move) lays their line` : '';
      set(note, ui.pending === 'move' ? 'Drag on the ground to lay their line, or click to send them · Esc cancels' : ui.pending ? 'Click the ground for the order · Esc cancels' : many || (room <= 0 && done.length ? 'Barracks full: build another to raise more squads' : ''));
      note.hidden = !note.textContent;

      const men = new Map<number, number>();
      for (const u of s.units) if (u.kind === 'soldier' && u.hp > 0) men.set(u.squad, (men.get(u.squad) ?? 0) + 1);
      const seen = new Set<number>();
      for (const q of s.squads) {
        seen.add(q.id);
        let c = cards.get(q.id);
        if (!c) {
          c = el('button', 'army-card', list);
          const id = q.id;
          c.addEventListener('click', (e) => h.select(id, e.shiftKey));
          cards.set(q.id, c);
        }
        const st = STATE_NAME[q.state];
        const what = q.state === 'ready' ? q.order : st;
        set(c, `${q.name}  ${men.get(q.id) ?? 0}/${q.want}  ${what}`);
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
      manage.hidden = selected === null;
      if (qs.length) {
        const all = qs.every((o) => o.state === 'broken');
        for (const [o, b] of orderBtns) {
          b.classList.toggle('on', ui.pending ? ui.pending === o : qs.every((x) => x.order === o));
          b.disabled = all || (o === 'camp' && !s.territory);
        }
      }
      const q = qs.length === 1 ? qs[0]! : undefined;
      if (q) {
        want = q.want;
        fewer.disabled = q.want <= SQUAD.size[0];
        more.disabled = q.want >= SQUAD.size[1];
      }
    },
  };
}

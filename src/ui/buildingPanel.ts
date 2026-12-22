// 7c: the gate panel; 7p: a panel for every building. Click one (no tool picked) to see what
// condition it's in, whether a builder is coming, and to have it repaired first; a gate can be held
// open or shut here too (owner, 2026-12-19). Click rubble to see what it takes to rebuild it, or
// to clear it away.

import { WEAR } from '../sim/config.ts';
import { condition } from '../sim/repairs.ts';
import type { Building, Ruin, SimState } from '../sim/types.ts';
import { canFirst, conditionSays, hutSays, low, nameOf, repairSays, ruinSays } from './repairWords.ts';

/** What the panel is about: a building by its id, or the rubble at a place. */
export type Picked = { id: number } | { x: number; y: number } | null;

export interface BuildingPanel {
  update(s: SimState, picked: Picked): void;
}

const HOLDS: { hold: number; label: string; tip: string }[] = [
  { hold: 0, label: 'By itself', tip: 'Open in peace, shut while raiders are near' },
  { hold: 1, label: 'Hold open', tip: 'Stays open, raiders or not' },
  { hold: 2, label: 'Hold shut', tip: 'Stays shut; villagers go round' },
];

export function mountBuildingPanel(root: HTMLElement, h: { setHold: (id: number, hold: number) => void; setFirst: (id: number, on: boolean) => void; clear: (x: number, y: number) => void; close: () => void }): BuildingPanel {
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
  panel.append(title, line, bar, who, row);
  let b: Building | undefined;
  let ruin: Ruin | undefined;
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
  button('Close', '', h.close);
  let last = '';
  return {
    update(s, picked) {
      b = picked && 'id' in picked ? s.buildings.find((o) => o.id === picked.id) : undefined;
      ruin = picked && 'x' in picked ? s.ruins.find((o) => o.x === picked.x && o.y === picked.y) : undefined;
      let text = ['', '', ''];
      if (b) {
        const gate = b.kind === 'gate' && b.work === 0 ? `${b.open ? 'Open' : 'Shut'} · ` : '';
        text = [nameOf(s, b), gate + conditionSays(b), [b.kind === 'builder' ? hutSays(s, b) : '', repairSays(s, b)].filter(Boolean).join(' ')];
      } else if (ruin) text = [`${ruin.burnt ? 'Burnt' : 'Fallen'} ${low(nameOf(s, ruin))}`, ruin.burnt ? 'Only the shell is left: half the price to put up again.' : 'Raiders walk right through here.', ruinSays(s, ruin)];
      const pc = b && b.work === 0 ? Math.round(condition(b) * 100) : -1;
      const key = b || ruin ? [...text, pc, b?.id, b?.first, b?.hold, b && canFirst(b)].join('|') : '';
      if (key === last) return;
      last = key;
      panel.hidden = !b && !ruin;
      if (panel.hidden) return;
      [title.textContent, line.textContent, who.textContent] = text as [string, string, string];
      who.hidden = !text[2];
      bar.hidden = pc < 0;
      fill.style.width = `${pc}%`;
      fill.className = pc < WEAR.floor * 100 ? 'bad' : pc < WEAR.slowBelow * 100 ? 'worn' : '';
      holds.forEach((el, i) => {
        el.hidden = b?.kind !== 'gate';
        el.classList.toggle('on', HOLDS[i]!.hold === b?.hold);
      });
      first.hidden = !b || !canFirst(b);
      first.classList.toggle('on', !!b?.first);
      clear.hidden = !ruin;
      clear.textContent = ruin?.burnt ? 'Clear the shell' : 'Clear the rubble';
    },
  };
}

// 7c: the gate panel. Click a gate (no tool picked) to see whether it stands open or shut and
// to hold it open, hold it shut, or leave it to open and shut by itself (owner, 2026-12-19:
// gates are open in peace and shut themselves when raiders come near; a button holds one).

import type { SimState } from '../sim/types.ts';
import { maxHp } from '../sim/walls.ts';

export interface GatePanel {
  update(s: SimState, gate: number | null): void;
}

const HOLDS: { hold: number; label: string; tip: string }[] = [
  { hold: 0, label: 'By itself', tip: 'Open in peace, shut while raiders are near' },
  { hold: 1, label: 'Hold open', tip: 'Stays open, raiders or not' },
  { hold: 2, label: 'Hold shut', tip: 'Stays shut; villagers go round' },
];

export function mountGatePanel(root: HTMLElement, setHold: (id: number, hold: number) => void, close: () => void): GatePanel {
  const panel = document.createElement('div');
  panel.className = 'panel gate-panel';
  panel.hidden = true;
  root.appendChild(panel);
  const title = document.createElement('div');
  title.className = 'army-title';
  panel.appendChild(title);
  const line = document.createElement('div');
  panel.appendChild(line);
  const row = document.createElement('div');
  row.className = 'army-orders';
  panel.appendChild(row);
  let id: number | null = null;
  const btns = HOLDS.map(({ hold, label, tip }) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = tip;
    b.addEventListener('click', () => {
      if (id !== null) setHold(id, hold);
    });
    row.appendChild(b);
    return b;
  });
  const x = document.createElement('button');
  x.textContent = 'Close';
  x.addEventListener('click', close);
  row.appendChild(x);
  let last = '';
  return {
    update(s, gate) {
      const b = gate === null ? undefined : s.buildings.find((o) => o.id === gate && o.kind === 'gate');
      id = b ? b.id : null;
      const key = b ? `${b.id}|${b.open}|${b.hold}|${b.grade}|${Math.ceil((b.hp / maxHp(b)) * 10)}|${b.work > 0}` : '';
      if (key === last) return;
      last = key;
      panel.hidden = !b;
      if (!b) return;
      title.textContent = b.grade === 1 ? 'Gatehouse' : 'Gate';
      const hp = `${Math.round(b.hp)}/${maxHp(b)} hp`;
      line.textContent = b.work > 0 ? `Being built · ${hp}` : `${b.open ? 'Open' : 'Shut'} · ${hp}`;
      btns.forEach((btn, i) => btn.classList.toggle('on', HOLDS[i]!.hold === b.hold));
    },
  };
}

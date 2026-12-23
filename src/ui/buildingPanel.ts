// 7c: the gate panel; 7p: a panel for every building. Click one (no tool picked) to see what
// condition it's in, whether a builder is coming, and to have it repaired first; a gate can be held
// open or shut here too (owner, 2026-12-19). Click rubble to see what it takes to rebuild it, or
// to clear it away.

import { GEAR, WEAR, type GearItem } from '../sim/config.ts';
import { gearProblem, GEAR_NAMES, owns } from '../sim/gear.ts';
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

/** 8b: what the smithy and the stable sell the general, and what each is for. */
const GEAR_TIPS: Record<GearItem, string> = {
  mace: 'One hand, with the shield. Slower than the sword; staggers a man longest',
  axe: 'Both hands: the widest, hardest swing. No shield; not from the saddle',
  bow: 'Hold to draw, let go to loose. From the saddle too',
  crossbow: 'One flat, heavy bolt, then three seconds to load it again. On foot only',
  lance: 'For the saddle: hold to lower it. The faster the horse, the harder it strikes',
  horse: 'His own horse: E to get on and off. It waits at the keep’s door when he comes out',
};

export function mountBuildingPanel(root: HTMLElement, h: { setHold: (id: number, hold: number) => void; setFirst: (id: number, on: boolean) => void; buyGear: (item: GearItem) => void; clear: (x: number, y: number) => void; close: () => void }): BuildingPanel {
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
  panel.append(title, line, bar, who, gearNote, gearRow, row);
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
  const sells = (): boolean => !!b && b.work === 0 && (b.kind === 'smithy' || b.kind === 'stable');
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
      const key = b || ruin ? [...text, pc, b?.id, b?.first, b?.hold, b && canFirst(b), ...(sells() ? gear.map(({ item }) => gearProblem(s, item)) : [])].join('|') : '';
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
      clear.hidden = !ruin;
      clear.textContent = ruin?.burnt ? 'Clear the shell' : 'Clear the rubble';
    },
  };
}

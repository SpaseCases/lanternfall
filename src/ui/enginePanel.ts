// 7n: the engine panel. Click a tower that carries a ballista or a catapult (no tool picked) to see
// how it's doing, give its crew other work, or take it down for half its cost.

import { ENGINE } from '../sim/config.ts';
import { crewUp } from '../sim/engines.ts';
import type { Building, SimState } from '../sim/types.ts';

export interface EnginePanel {
  update(s: SimState, tower: number | null): void;
}

/** What it's doing, in a few words. */
export function engineSays(s: SimState, b: Building): string {
  const e = b.engine!;
  if (b.note) return b.note;
  if (b.staff === 0) return 'Nobody works it.';
  if (b.workers.length < ENGINE.crew) return `Needs ${ENGINE.crew} villagers, has ${b.workers.length}.`;
  const up = crewUp(s, b);
  if (up < ENGINE.crew) return s.raids.some((r) => !r.done) ? `Its crew are on their way (${up} of ${ENGINE.crew} up).` : `Quiet. ${ENGINE.crew} villagers climb up when raiders come.`;
  if (e.release > 0 || (!e.loaded && e.load === 0)) return 'Loosed.';
  return e.loaded ? (e.target >= 0 ? 'Loaded, taking aim.' : 'Loaded, looking for a mark.') : 'Being loaded.';
}

export function mountEnginePanel(root: HTMLElement, setStaff: (id: number, n: number) => void, takeDown: (x: number, y: number) => void, close: () => void): EnginePanel {
  const panel = document.createElement('div');
  panel.className = 'panel gate-panel';
  panel.hidden = true;
  root.appendChild(panel);
  const title = document.createElement('div');
  title.className = 'army-title';
  const line = document.createElement('div');
  const facts = document.createElement('div');
  const row = document.createElement('div');
  row.className = 'army-orders';
  panel.append(title, line, facts, row);
  let tower: Building | null = null;
  const button = (tip: string, act: (b: Building) => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.title = tip;
    b.addEventListener('click', () => {
      if (tower) act(tower);
    });
    row.appendChild(b);
    return b;
  };
  const crew = button('Its two villagers do nothing else all year; without them it stands idle', (b) => setStaff(b.id, b.staff ? 0 : ENGINE.crew));
  const down = button('Half its cost back', (b) => takeDown(b.x, b.y));
  down.textContent = 'Take it down';
  const x = document.createElement('button');
  x.textContent = 'Close';
  x.addEventListener('click', close);
  row.appendChild(x);
  let last = '';
  return {
    update(s, id) {
      const b = id === null ? undefined : s.buildings.find((o) => o.id === id && o.engine);
      tower = b ?? null;
      const says = b ? engineSays(s, b) : '';
      const key = b ? `${b.id}|${b.engine!.kind}|${says}|${b.staff}` : '';
      if (key === last) return;
      last = key;
      panel.hidden = !b;
      if (!b) return;
      const kind = b.engine!.kind;
      const def = ENGINE[kind];
      title.textContent = kind === 'ballista' ? 'Ballista' : 'Catapult';
      line.textContent = says;
      facts.textContent = `Reaches ${def.range} m, nothing closer than ${def.min} m. ${kind === 'ballista' ? '1 wood a bolt' : '1 stone a shot'}.`;
      crew.textContent = b.staff ? 'Send its crew off' : 'Give it a crew';
    },
  };
}

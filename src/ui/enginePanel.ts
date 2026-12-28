// 7n: the engine panel. Click an engine tower (no tool picked): an empty one offers a ballista or a
// catapult; one that has its engine says how it's doing, and lets you give its crew other work or take
// it down for half its cost (then the other can go up).

import { TOOL_SAYS } from './tipWords.ts';
import { ENGINE, type EngineKind } from '../sim/config.ts';
import { crewUp, ENGINE_SAY, engineFireProblem, engineProblem } from '../sim/engines.ts';
import type { Building, SimState } from '../sim/types.ts';

export interface EnginePanel {
  update(s: SimState, tower: number | null): void;
}

const NAME: Record<EngineKind, string> = { ballista: 'Ballista', catapult: 'Catapult' };

/** What it's doing, in a few words. */
export function engineSays(s: SimState, b: Building): string {
  const e = b.engine!;
  if (b.note) return b.note;
  if (b.staff === 0) return 'Nobody works it.';
  if (b.workers.length < ENGINE.crew) return `Needs ${ENGINE.crew} villagers, has ${b.workers.length}.`;
  const up = crewUp(s, b);
  if (up < ENGINE.crew) return s.raids.some((r) => !r.done && r.near) ? `Its crew are on their way (${up} of ${ENGINE.crew} up).` : `Quiet. ${ENGINE.crew} villagers climb up when raiders come.`;
  if (e.release > 0 || (!e.loaded && e.load === 0)) return 'Loosed.';
  return e.loaded ? (e.target >= 0 ? 'Loaded, taking aim.' : 'Loaded, looking for a mark.') : 'Being loaded.';
}

export function mountEnginePanel(root: HTMLElement, setStaff: (id: number, n: number) => void, putOn: (kind: EngineKind | null, x: number, y: number) => void, close: () => void, setFire: (x: number, y: number, on: boolean) => void): EnginePanel {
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
  const add = (['ballista', 'catapult'] as const).map((kind) => {
    const c = ENGINE[kind].cost;
    const b = button('', (o) => putOn(kind, o.x, o.y));
    b.textContent = `${NAME[kind]}: ${[c.wood && `${c.wood} wood`, c.stone && `${c.stone} stone`, c.iron && `${c.iron} iron`].filter(Boolean).join(', ')}`;
    return { kind, b };
  });
  const crew = button('Its two villagers hold no other job all year (they build and haul between raids); without them it stands idle', (b) => setStaff(b.id, b.staff ? 0 : ENGINE.crew));
  const c = ENGINE.fire.cost;
  const fire = button('', (b) => setFire(b.x, b.y, !b.engine?.lit)); // 7r
  const down = button('Half its cost back', (b) => putOn(null, b.x, b.y));
  down.textContent = 'Take it down';
  const x = document.createElement('button');
  x.textContent = 'Close';
  x.addEventListener('click', close);
  row.appendChild(x);
  let last = '';
  return {
    update(s, id) {
      const b = id === null ? undefined : s.buildings.find((o) => o.id === id && o.kind === 'enginetower');
      tower = b ?? null;
      const says = b?.engine ? engineSays(s, b) : '';
      const cant = b && !b.engine ? add.map((a) => engineProblem(s, a.kind, b.x, b.y)) : [];
      const key = b ? `${b.id}|${b.engine?.kind}|${says}|${b.staff}|${cant}|${b.engine?.lit}|${b.engine && engineFireProblem(s, b.x, b.y)}` : '';
      if (key === last) return;
      last = key;
      panel.hidden = !b;
      if (!b) return;
      add.forEach((a, i) => {
        a.b.hidden = !!b.engine;
        a.b.disabled = !!cant[i];
        a.b.title = cant[i] ? ENGINE_SAY[cant[i]!] : 'Put it on this tower';
      });
      crew.hidden = down.hidden = fire.hidden = !b.engine;
      if (!b.engine) {
        title.textContent = 'Engine tower';
        title.title = TOOL_SAYS.enginetower;
        line.textContent = 'Empty. Put an engine on it:';
        facts.textContent = 'A ballista shoots through a line of men and hurts rams most. A catapult throws at crowds.';
        return;
      }
      const kind = b.engine.kind;
      const why = b.engine.lit ? null : engineFireProblem(s, b.x, b.y);
      fire.disabled = why !== null;
      fire.textContent = b.engine.lit ? 'Go back to plain shots' : `${kind === 'ballista' ? 'Burning bolts' : 'Burning pitch'}: ${c.wood} wood, ${c.iron} iron, ${c.gold} gold`;
      fire.title = why === 'locked' ? 'Needs a keep' : why === 'goods' ? "The stores don't have that" : b.engine.lit ? 'Nothing back; they cost the same again' : kind === 'ballista' ? 'Twice the harm to rams' : 'Burns on where it lands, rams most; it can set woods and houses alight';
      const def = ENGINE[kind];
      title.textContent = NAME[kind];
      title.title = TOOL_SAYS[kind];
      line.textContent = says;
      facts.textContent = `Reaches ${def.range} m, nothing closer than ${def.min} m. ${kind === 'ballista' ? (b.engine.lit ? '2 wood a burning bolt' : '1 wood a bolt') : b.engine.lit ? '1 stone and 1 wood a burning shot' : '1 stone a shot'}.`;
      crew.textContent = b.staff ? 'Send its crew off' : 'Give it a crew';
    },
  };
}

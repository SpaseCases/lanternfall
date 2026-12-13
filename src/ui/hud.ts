// The HUD: resources, the clock and the next raid, game speed, the build
// bar, event messages and the lose screen. It reads the sim state and
// only writes the DOM when a text actually changes.

import { BUILDINGS, DAY_TICKS, TICK_HZ } from '../sim/config.ts';
import { dayIndex, hourOf, isNight, seasonOf, yearOf } from '../sim/clock.ts';
import { ticksToNextRaid } from '../sim/raids.ts';
import { housingCap } from '../sim/sim.ts';
import type { SimState } from '../sim/types.ts';
import { TOOLS, type Tool } from '../game/buildTool.ts';

const NAMES: Record<Tool, string> = {
  house: 'House', woodcutter: 'Woodcutter', quarry: 'Quarry', wall: 'Wall', gate: 'Gate', tower: 'Archer tower', demolish: 'Demolish',
};
const TIPS: Record<Tool, string> = {
  house: '+2 villagers',
  woodcutter: '2 workers bring wood',
  quarry: '2 workers bring stone',
  wall: 'Drag a line',
  gate: 'Place on a wall; villagers pass, raiders don\'t',
  tower: 'Shoots raiders in range',
  demolish: 'Half the cost back',
};

export interface HudHandlers {
  pickTool(t: Tool | null): void;
  setSpeed(n: number): void;
  togglePause(): void;
  restart(): void;
  focusRaid(): void;
}

export interface Hud {
  update(s: SimState, ui: { paused: boolean; speed: number; tool: Tool | null }): void;
  root: HTMLElement;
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
  const res = div('panel res', top);
  const clock = div('panel clock', top);
  const raid = div('panel raid', top);
  raid.title = 'Click to look at the raiders';
  raid.addEventListener('click', () => h.focusRaid());
  const speed = div('panel speed', top);
  const speedBtns: HTMLButtonElement[] = [];
  for (const [label, n] of [['II', 0], ['1×', 1], ['2×', 2], ['3×', 3]] as const) {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = n === 0 ? 'Pause (Space)' : `Speed ${label} (- and =)`;
    b.addEventListener('click', () => (n === 0 ? h.togglePause() : h.setSpeed(n)));
    speed.appendChild(b);
    speedBtns.push(b);
  }

  const bar = div('buildbar', root);
  const toolBtns = new Map<Tool, HTMLButtonElement>();
  TOOLS.forEach((t, i) => {
    const b = document.createElement('button');
    const def = t === 'demolish' ? null : BUILDINGS[t];
    const cost = def ? [def.wood ? `${def.wood} wood` : '', def.stone ? `${def.stone} stone` : ''].filter(Boolean).join(', ') : '';
    b.innerHTML = `<span class="key">${i + 1}</span><span class="name">${NAMES[t]}</span><span class="cost">${cost || '&nbsp;'}</span>`;
    b.title = TIPS[t];
    b.addEventListener('click', () => h.pickTool(t));
    bar.appendChild(b);
    toolBtns.set(t, b);
  });

  const toasts = div('toasts', root);
  div('help', root, 'WASD / arrows pan · right-drag or Q/E turn · wheel zoom · 1–7 build · Esc put down · Space pause · - = speed');

  const over = div('over', root);
  over.hidden = true;
  const overTitle = div('over-title', over);
  const overText = div('over-text', over);
  const again = document.createElement('button');
  again.textContent = 'Start a new town';
  again.addEventListener('click', () => h.restart());
  over.appendChild(again);

  const cache = new Map<HTMLElement, string>();
  const set = (el: HTMLElement, text: string): void => {
    if (cache.get(el) !== text) {
      cache.set(el, text);
      el.textContent = text;
    }
  };
  let seenSeq = 0;
  let lastState: SimState | null = null;

  return {
    root,
    update(s, ui) {
      if (s !== lastState) {
        lastState = s;
        seenSeq = s.eventSeq;
        toasts.replaceChildren();
      }
      const villagers = s.units.filter((u) => u.kind === 'villager').length;
      set(res, `Wood ${s.wood}   Stone ${s.stone}   Villagers ${villagers}/${housingCap(s)}`);
      const hour = hourOf(s.tick);
      const hh = String(Math.floor(hour)).padStart(2, '0');
      const mm = String(Math.floor((hour % 1) * 60 / 10) * 10).padStart(2, '0');
      const season = seasonOf(s.tick);
      set(clock, `${isNight(s.tick) ? '☾' : '☀'} ${hh}:${mm} · Day ${dayIndex(s.tick) + 1} · ${season[0]!.toUpperCase()}${season.slice(1)} · Year ${yearOf(s.tick)}`);
      const live = s.raids.filter((r) => !r.done);
      if (live.length) {
        const left = live.reduce((a, r) => a + r.alive, 0);
        set(raid, `RAID! ${left} raider${left === 1 ? '' : 's'} left`);
        raid.classList.add('on');
      } else {
        const t = ticksToNextRaid(s);
        const secs = Math.ceil(t / TICK_HZ);
        const days = t / DAY_TICKS;
        set(raid, days > 1 ? `Next raid in ${days.toFixed(1)} days` : `Next raid in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
        raid.classList.remove('on');
      }
      speedBtns.forEach((b, i) => b.classList.toggle('on', i === 0 ? ui.paused : !ui.paused && ui.speed === i));
      for (const [t, b] of toolBtns) b.classList.toggle('on', ui.tool === t);

      for (const e of s.events) {
        if (e.seq <= seenSeq) continue;
        seenSeq = e.seq;
        if (e.type === 'villagerBorn') continue;
        const t = div(`toast ${e.type}`, toasts, e.msg);
        setTimeout(() => t.classList.add('fade'), 5000);
        setTimeout(() => t.remove(), 6000);
        while (toasts.children.length > 4) toasts.firstChild!.remove();
      }

      if (s.outcome === 'lost' && over.hidden) {
        over.hidden = false;
        set(overTitle, 'The keep has fallen');
        set(overText, `Your town lasted ${dayIndex(s.tick) + 1} days and survived ${s.stats.raidsSurvived} raid${s.stats.raidsSurvived === 1 ? '' : 's'}. Raiders slain: ${s.stats.raidersKilled}.`);
      } else if (s.outcome === 'playing') over.hidden = true;
    },
  };
}

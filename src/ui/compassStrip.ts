// 30: the compass at the top of the general's view: an inked paper strip, half the horizon wide, with the points of
// the compass, the keep, his squads and the nearest band anybody has seen, with its distance. A band behind him waits
// at the end of the strip he should turn to. Where the marks are is worked out a few times a second (raidBands
// compares raiders in pairs); the strip itself turns every frame.

import { bearingTo, compassMarks, facingOf, HALF, metresSay, offBy, onStrip, type Mark } from '../game/compass.ts';
import type { SimState } from '../sim/types.ts';

const AGAIN = 250; // ms
const STEP = 15; // degrees between the strip's lines
const NAMES: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
/** A letter or line this near a mark (degrees) gives way to it. */
const CLEAR = 7;
const PICTURES: Record<Mark['kind'], string> = {
  keep: '<svg viewBox="-11 -2 22 22"><path d="M-9 18V0H-5V4H-2V0H2V4H5V0H9V18H3V11H-3V18Z" fill="#2f5d8a" stroke="#21160c" stroke-width="1.4"/></svg>',
  squad: '<svg viewBox="-11 -2 22 22"><path d="M-6 19V0" stroke="#21160c" stroke-width="2.4"/><path d="M-5 1L9 6L-5 11Z" fill="#3d6f2a" stroke="#21160c" stroke-width="1.4"/></svg>',
  band: '<svg viewBox="-12 -12 24 24" stroke-linecap="round"><path d="M-8 -8L8 8M8 -8L-8 8" stroke="#21160c" stroke-width="6.5"/><path d="M-8 -8L8 8M8 -8L-8 8" stroke="#b3261e" stroke-width="3.6"/></svg>',
};
type Kind = Mark['kind'];

export interface Compass { update(s: SimState, x: number, z: number, yaw: number): void }

export function mountCompass(root: HTMLElement): Compass {
  const el = document.createElement('div');
  el.className = 'compass';
  el.innerHTML = '<div class="strip"></div><i class="now"></i>';
  root.append(el);
  const strip = el.firstElementChild!;
  const put = (cls: string, inside: string): HTMLElement => {
    const d = document.createElement('div');
    d.className = `at ${cls}`;
    d.innerHTML = inside;
    strip.append(d);
    return d;
  };
  const lines = Array.from({ length: 360 / STEP }, (_, i) => {
    const deg = i * STEP;
    const name = NAMES[deg];
    return { deg, el: put(name ? (name.length === 1 ? 'point' : 'point half') : 'line', `<span>${name ?? ''}</span>`), was: '' };
  });
  const pool: { kind: Kind; el: HTMLElement; far: HTMLElement; was: string; said: string }[] = [];
  let marks: Mark[] = [];
  let next = 0;
  const move = (o: { el: HTMLElement; was: string }, at: number | null, edge = 0): void => {
    const now = at === null ? '' : `${(at * 100).toFixed(2)}|${edge}`;
    if (o.was === now) return;
    o.was = now;
    o.el.style.display = at === null ? 'none' : 'block';
    if (at === null) return;
    o.el.style.transform = `translateX(${(at * 100).toFixed(2)}%)`;
    o.el.dataset.edge = String(edge);
  };
  for (const l of lines) l.el.style.display = 'none';

  return {
    update(s, x, z, yaw) {
      const now = performance.now();
      if (now >= next) {
        next = now + AGAIN;
        marks = compassMarks(s, x, z);
      }
      const facing = facingOf(yaw);
      const shown: number[] = [];
      marks.forEach((m, i) => {
        let p = pool[i];
        if (!p || p.kind !== m.kind) {
          p?.el.remove();
          const box = put(`mark ${m.kind}`, `<span>${PICTURES[m.kind]}<b></b></span>`);
          p = pool[i] = { kind: m.kind, el: box, far: box.querySelector('b')!, was: 'new', said: '' };
        }
        const off = offBy(bearingTo(x, z, m.x, m.z), facing);
        const { at, edge } = onStrip(off);
        // Only the raiders wait at the strip's end; the rest go off it.
        const on = !edge || m.kind === 'band';
        move(p, on ? at : null, edge);
        if (on) shown.push(edge ? edge * (HALF - CLEAR + 1) : off); // at an end it stands a little inside it
        const say = m.kind === 'band' ? metresSay(Math.hypot(m.x - x, m.z - z)) : '';
        if (p.said !== say) p.far.textContent = p.said = say;
      });
      for (const p of pool.splice(marks.length)) p.el.remove();
      for (const l of lines) {
        const off = offBy(l.deg, facing);
        const { at, edge } = onStrip(off);
        move(l, edge || shown.some((o) => Math.abs(o - off) < CLEAR) ? null : at);
      }
    },
  };
}

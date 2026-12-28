// 35: what the town's story is told from (src/ui/storyWords.ts), counted as it happens: its worst night, what became of each
// warlord, and what the general did. sim.ts calls stepStory once a tick; the places where something is lost call `toll`.
// Nothing in the game reads it back. Pure: no DOM, no clock.

import { isNight } from './clock.ts';
import { LORD_IDS, type LordId } from './config.ts';
import { keepOf } from './grid.ts';
import type { Building, Raid, SimState, Story, StoryLord, StoryNight } from './types.ts';

export const freshStory = (): Story => ({
  now: null, worst: null, last: -1, won: -1,
  lords: LORD_IDS.map((id) => ({ id, came: 0, taken: 0, ransomed: 0, freed: 0, escaped: 0, at: -1 })),
  general: { fights: 0, fell: 0 },
});

export const lordStory = (s: SimState, id: LordId): StoryLord => s.story.lords.find((l) => l.id === id)!;

/** How bad it was: people before soldiers before houses before walls. */
export const harm = (n: StoryNight): number =>
  (n.people + n.taken) * 3 + n.soldiers * 2 + n.buildings * 2 + (n.gate >= 0 ? 3 : 0) + n.walls * 0.5 + (n.fell ? 5 : 0);

/** Something is lost while raiders are about. The first loss gives the night its hour. */
export function toll(s: SimState, what: 'people' | 'taken' | 'soldiers'): void {
  const n = s.story.now;
  if (!n) return;
  n[what]++;
  struck(s, n);
}
/** A building is lost, to a blow or to fire. */
export function tollBuilding(s: SimState, b: Building, burnt: boolean): void {
  const n = s.story.now;
  if (!n) return;
  struck(s, n);
  if (b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower' || b.kind === 'stairtower' || b.kind === 'enginetower') {
    n.walls++;
    if (b.kind === 'gate' && n.gate < 0) n.gate = sideOf(s, b);
  } else {
    n.buildings++;
    if (burnt) n.burnt++;
  }
}
function struck(s: SimState, n: StoryNight): void {
  if (n.hit) return;
  n.hit = true;
  n.tick = s.tick;
  n.night = isNight(s.tick);
}
/** Which side of the main building it stands on, as EDGES counts them. */
function sideOf(s: SimState, b: Building): number {
  const k = keepOf(s);
  if (!k) return 0;
  const [dx, dy] = [b.x - k.x, b.y - k.y];
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
}

/** Bands that are here at the same time make one night: it is over when the last of them is. */
function arrive(s: SimState, r: Raid): void {
  s.story.last = r.id;
  const n = (s.story.now ??= {
    tick: s.tick, night: isNight(s.tick), hit: false, lord: '', edge: r.edge, size: 0, band: 0, siege: 0, great: false,
    people: 0, taken: 0, soldiers: 0, buildings: 0, burnt: 0, walls: 0, gate: -1, kills: 0 - s.general.kills, fell: false,
  });
  // It is called after its biggest band.
  if (r.size > n.band) {
    n.band = r.size;
    n.lord = r.lord;
    n.edge = r.edge;
  }
  n.size += r.size;
  n.siege = Math.max(n.siege, r.siege);
  n.great ||= r.great;
  const hosts = new Set([r.lord, ...r.hosts.map((h) => h.lord)]);
  for (const l of s.story.lords) if (hosts.has(l.id)) l.came++;
}

/** Once a tick, after the raids and the fallen. */
export function stepStory(s: SimState): void {
  const st = s.story;
  for (const r of s.raids) if (r.id > st.last) arrive(s, r);
  const n = st.now;
  if (!n) return;
  if (s.general.captive && !n.fell && s.general.captive.since >= n.tick) {
    n.fell = true;
    st.general.fell++;
  }
  if (s.outcome === 'lost' || s.raids.some((r) => !r.done)) return; // The night the town falls stays open: the last page tells it.
  n.kills += s.general.kills;
  if (n.kills > 0) st.general.fights++;
  if (n.great && s.outcome === 'won') st.won = s.tick;
  if (!st.worst || harm(n) > harm(st.worst) || (harm(n) === harm(st.worst) && n.size > st.worst.size)) st.worst = n;
  st.now = null;
}

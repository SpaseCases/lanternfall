// 9u: the marks over the food out on the land: a picture on a round scrap of paper, with a bar
// round it that runs down as the spot does (owner). Marks of a kind that would crowd each other are one. Shown close in; from far away only those a food hut being placed
// or picked lives off. One that would lie under a panel is left out.

import './reach.css';
import * as THREE from 'three';
import type { SimState } from '../sim/types.ts';
import { groundAt } from '../render/city/terrain.ts';
import { foodSpots, type FoodKind, type FoodSpot } from './foodSpots.ts';
import { SCRAP, SCRAP_INK } from './paper.ts';

/** Zoomed out further than this (m), the tags go. */
export const TAGS_TO = 95;
/** How high over the ground a mark's foot hangs (m): just over a bush or a deer. A water's mark lies on it, by its middle. */
const OVER: Record<FoodKind, number> = { berries: 1.3, deer: 2.1, fish: 0.4 };
/** The bar's colour from this share left up. */
const BAR = [[0.5, '#7f9440'], [0.25, '#d8932f'], [0, '#b9432c']] as const;
const RING = 'http://www.w3.org/2000/svg';
/** A mark's width (px; reach.css has it too). */
const SIZE = 46;
/** Marks of a kind nearer than this on the screen (px) become one. */
const MERGE = 72;
/** The spots are counted this often (ms); they are placed on the screen every frame. */
const COUNT_EVERY = 200;

const INK = '#1d130c';
const icon = (inside: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${inside}</g></svg>`)}`;
const ICON: Record<FoodKind, string> = {
  berries: icon('<path d="M16 11C13 4 6 4 3 8c4 5 9 5 13 3ZM16 11c2-7 9-8 13-4-3 5-8 6-13 4Z" fill="#6f9440"/><circle cx="10" cy="18" r="5.5" fill="#c23a4e"/><circle cx="21" cy="17" r="5.5" fill="#c23a4e"/><circle cx="16" cy="24.500" r="5.5" fill="#d8566a"/>'),
  deer: icon('<path d="M12 12C5 11 4 6 5 2M8 9 3 8M20 12c7-1 8-6 7-10M24 9l5-1" fill="none"/><path d="M11 12 4 13l5 5 2 8 5 4 5-4 2-8 5-5-7-1-5-2Z" fill="#b0713c"/><path d="m13 25 3 4 3-4-3-1Z" fill="#1d130c"/><path d="M12.500 18v1M19.500 18v1" fill="none"/>'),
  fish: icon('<path d="M22 16 30 9v14Z" fill="#3f7f96"/><path d="M2 16C7 7 18 7 24 16 18 25 7 25 2 16Z" fill="#6fb0c4"/><path d="M13 10c3 4 3 8 0 12" fill="none"/><circle cx="7.500" cy="14.500" r="1" fill="#1d130c"/>'),
};

export interface TagView {
  camera: THREE.PerspectiveCamera;
  /** The zoom and the point looked at (m). */
  dist: number;
  x: number;
  z: number;
  hidden: boolean;
  /** The spots a food hut being placed or picked lives off (their keys), or null without one. */
  food: ReadonlySet<string> | null;
}

/** What lies on the screen: the HUD's own panels, not the empty rows and columns that hold them. */
const panelsIn = (e: Element): Element[] => [...e.children].flatMap((c) => (c.matches('.hud-top, .hud-left, .hud-right, .hud-row, .side-panels') ? panelsIn(c) : [c]));

interface Mark {
  e: HTMLElement;
  bar: SVGCircleElement;
  left: number;
  cls: string;
}

export function mountStockTags(root: HTMLElement): { update(s: SimState, v: TagView): void } {
  const box = document.createElement('div');
  box.className = 'stock-tags';
  root.prepend(box);
  const marks = new Map<string, Mark>();
  let spots: FoodSpot[] = [];
  let panels: DOMRect[] = [];
  let counted = -Infinity, w = 0, h = 0;
  let of: SimState | null = null;
  const p = new THREE.Vector3();

  const picture = (src: string, cls: string): HTMLImageElement => {
    const i = document.createElement('img');
    i.src = src;
    i.className = cls;
    i.alt = '';
    return i;
  };
  const ring = (r: number, colour: string, width: number): SVGCircleElement => {
    const c = document.createElementNS(RING, 'circle');
    for (const [k, val] of Object.entries({ cx: 44, cy: 44, r, fill: 'none', stroke: colour, 'stroke-width': width, pathLength: 100 })) c.setAttribute(k, String(val));
    return c;
  };
  const markOf = (spot: FoodSpot): Mark => {
    let t = marks.get(spot.key);
    if (t) return t;
    const e = document.createElement('div');
    const svg = document.createElementNS(RING, 'svg');
    svg.setAttribute('viewBox', '0 0 88 88');
    const bar = ring(33, BAR[0][1], 9);
    bar.setAttribute('transform', 'rotate(-90 44 44)');
    svg.append(ring(33, '#c9ac74', 9), bar);
    const pic = picture(ICON[spot.kind], 'pic');
    pic.alt = spot.kind;
    e.append(picture(SCRAP, 'scrap'), svg, picture(SCRAP_INK, 'scrap'), pic);
    box.appendChild(e);
    t = { e, bar, left: -1, cls: '' };
    marks.set(spot.key, t);
    return t;
  };

  // 13b: a browser that has never painted a mark's ring stops everything for 0.1 s at the first one (it did as a pan
  // began): one is painted while the game loads, too faint to see.
  const first = markOf({ key: 'first', kind: 'berries' } as FoodSpot);
  marks.delete('first');
  first.e.className = 'stock-tag';
  first.bar.setAttribute('stroke-dasharray', '60 100');
  const early = document.createElement('div');
  early.className = 'stock-tags';
  early.style.opacity = '0.01';
  early.append(first.e);
  root.prepend(early);
  setTimeout(() => early.remove(), 4000);

  return {
    update(s, v) {
      const show = !v.hidden && (v.dist <= TAGS_TO || !!v.food?.size);
      box.hidden = !show;
      if (!show) return;
      const now = performance.now();
      if (s !== of || now - counted > COUNT_EVERY) {
        spots = foodSpots(s);
        panels = panelsIn(root).filter((c) => c !== box).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
        [w, h] = [box.clientWidth, box.clientHeight]; // (13b: not asked every frame: the browser lays the page out anew to answer)
        counted = now;
        of = s;
      }
      const shown: { spot: FoodSpot; mine: boolean; x: number; y: number; left: number; full: number }[] = [];
      const R = SIZE / 2;
      v.camera.updateMatrixWorld();
      for (const spot of spots) {
        const mine = !!v.food?.has(spot.key);
        if (!mine) {
          if (v.dist > TAGS_TO) continue;
          if ((spot.x - v.x) ** 2 + (spot.z - v.z) ** 2 > (v.dist * 1.6 + 20) ** 2) continue;
        }
        p.set(spot.x, groundAt(spot.x, spot.z) + OVER[spot.kind], spot.z).project(v.camera);
        if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
        const x = ((p.x + 1) / 2) * w;
        const y = ((1 - p.y) / 2) * h - (spot.kind === 'fish' ? 0 : SIZE / 2);
        if (panels.some((r) => x > r.left - R && x < r.right + R && y > r.top - R && y < r.bottom + R)) continue;
        const by = shown.find((o) => o.spot.kind === spot.kind && o.mine === mine && (o.x - x) ** 2 + (o.y - y) ** 2 < MERGE ** 2);
        if (by) (by.left += spot.left), (by.full += spot.full);
        else shown.push({ spot, mine, x, y, left: spot.left, full: spot.full });
      }
      const live = new Set<string>();
      for (const o of shown) {
        const { spot, mine, x, y } = o;
        live.add(spot.key);
        const t = markOf(spot);
        const left = o.full ? Math.min(1, o.left / o.full) : 0;
        if (left !== t.left) {
          t.left = left;
          t.bar.setAttribute('stroke-dasharray', `${(left * 100).toFixed(1)} 100`);
          t.bar.setAttribute('stroke', BAR.find(([from]) => left >= from)![1]);
          t.bar.style.display = left ? '' : 'none';
        }
        const cls = `stock-tag${mine ? ' mine' : v.food ? ' apart' : ''}${o.left ? '' : ' none'}`;
        if (cls !== t.cls) t.e.className = t.cls = cls;
        t.e.style.transform = `translate(${(x - R).toFixed(1)}px, ${(y - R).toFixed(1)}px)`;
      }
      for (const [key, t] of marks) {
        if (live.has(key)) continue;
        t.e.remove();
        marks.delete(key);
      }
    },
  };
}

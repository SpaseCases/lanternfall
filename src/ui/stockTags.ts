// 9u: the paper tags over the food out on the land: a picture and how much is left, over the spot
// itself. Shown close in; from far away only those a food hut being placed or picked lives off.

import './reach.css';
import * as THREE from 'three';
import type { SimState } from '../sim/types.ts';
import { groundAt } from '../render/city/terrain.ts';
import { foodSpots, type FoodKind, type FoodSpot } from './foodSpots.ts';
import { PALE, slip } from './paper.ts';

/** Zoomed out further than this (m), the tags go. */
export const TAGS_TO = 95;
/** How high over the ground a tag's foot hangs (m). */
const OVER: Record<FoodKind, number> = { berries: 1.6, deer: 2.6, fish: 1.6 };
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

export function mountStockTags(root: HTMLElement): { update(s: SimState, v: TagView): void } {
  const box = document.createElement('div');
  box.className = 'stock-tags';
  box.style.setProperty('--tag', slip(76, 38, PALE));
  root.prepend(box);
  const tags = new Map<string, { e: HTMLElement; n: HTMLElement; says: string; cls: string }>();
  let spots: FoodSpot[] = [];
  let counted = -Infinity;
  let of: SimState | null = null;
  const p = new THREE.Vector3();

  const tagOf = (spot: FoodSpot): { e: HTMLElement; n: HTMLElement; says: string; cls: string } => {
    let t = tags.get(spot.key);
    if (t) return t;
    const e = document.createElement('div');
    const pic = document.createElement('img');
    pic.src = ICON[spot.kind];
    pic.alt = spot.kind;
    const n = document.createElement('span');
    e.append(pic, n);
    box.appendChild(e);
    t = { e, n, says: '', cls: '' };
    tags.set(spot.key, t);
    return t;
  };

  return {
    update(s, v) {
      const show = !v.hidden && (v.dist <= TAGS_TO || !!v.food?.size);
      box.hidden = !show;
      if (!show) return;
      const now = performance.now();
      if (s !== of || now - counted > COUNT_EVERY) {
        spots = foodSpots(s);
        counted = now;
        of = s;
      }
      const live = new Set<string>();
      const [w, h] = [box.clientWidth, box.clientHeight];
      v.camera.updateMatrixWorld();
      for (const spot of spots) {
        const mine = !!v.food?.has(spot.key);
        if (!mine) {
          if (v.dist > TAGS_TO) continue;
          if (!spot.ripe) continue; // no berries to count until summer, unless a hut asks
          if ((spot.x - v.x) ** 2 + (spot.z - v.z) ** 2 > (v.dist * 1.6 + 20) ** 2) continue;
        }
        p.set(spot.x, groundAt(spot.x, spot.z) + OVER[spot.kind], spot.z).project(v.camera);
        if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
        live.add(spot.key);
        const t = tagOf(spot);
        const says = spot.ripe ? String(spot.left) : 'in summer';
        if (says !== t.says) t.n.textContent = t.says = says;
        const cls = `stock-tag${mine ? ' mine' : v.food ? ' apart' : ''}${spot.left ? '' : ' none'}`;
        if (cls !== t.cls) t.e.className = t.cls = cls;
        t.e.style.transform = `translate(${(((p.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - p.y) / 2) * h).toFixed(1)}px) translate(-50%, -100%)`;
      }
      for (const [key, t] of tags) {
        if (live.has(key)) continue;
        t.e.remove();
        tags.delete(key);
      }
    },
  };
}

// 8a: how a siege army pitches its camp: four ways to lay it out (an arc behind the fire, a ring round it,
// rows of war tents, clans round fires of their own), each with its own kinds of tent, gear and colours, so
// no two winters look the same. Pure: `free` says where there's open ground.

import type { LordId } from '../sim/config.ts';
import { rng } from './city/kit.ts';
import type { SiegePiece } from './siegeModels.ts';

export type CampPiece = Extract<SiegePiece, `tent${string}` | 'rack' | 'stores' | 'spit' | 'totem' | 'stakes' | 'seats' | 'cart' | 'standard'>;
/** `tint` multiplies the piece's colours. */
export interface CampItem { piece: CampPiece; x: number; z: number; yaw: number; size: number; tint: number }
export interface CampPlan { layout: CampLayout; items: CampItem[]; fires: { x: number; z: number; size: number }[]; /** 8c: each warlord's banner, among his part of the tents. */ banners: { lord: LordId; x: number; z: number; yaw: number }[] }
export const CAMP_LAYOUTS = ['arc', 'ring', 'rows', 'clans'] as const;
export type CampLayout = (typeof CAMP_LAYOUTS)[number];

/** The ground each piece needs round its middle (m). */
const ROOM: Record<CampPiece, number> = { tentA: 1.4, tentB: 1.2, tentC: 1.9, tentD: 1.6, tentE: 2.2, tentF: 1.7, rack: 1.1, stores: 1.0, spit: 1.2, totem: 0.6, stakes: 1.3, seats: 1.0, cart: 1.6, standard: 0.4 };
/** The tents of each kind of camp, the commonest first. */
const TENTS: Record<CampLayout, readonly CampPiece[]> = {
  arc: ['tentA', 'tentB', 'tentA', 'tentD'], ring: ['tentF', 'tentD', 'tentF', 'tentB'], rows: ['tentE', 'tentE', 'tentA'], clans: ['tentD', 'tentA', 'tentF', 'tentB', 'tentE'],
};
/** Weathered cloths: brown, ash, rust, moss, bleached. */
const TINTS = [[0xffffff, 0xe6d6c4, 0xcdbfb0], [0xd6dae2, 0xb9bec8, 0xf0f0f0], [0xf2c4a6, 0xffe6d2, 0xd8a68c], [0xd2dcb8, 0xf0f2da, 0xb4bf9c], [0xffffff, 0xf6ecd8, 0xc8b8a4]] as const;

/** 31: how a man lies in the camp: his feet to the fire, never quite straight. */
export const bedYaw = (raid: { gx: number; gz: number }, u: { id: number; x: number; z: number }): number =>
  Math.atan2(raid.gx - u.x, raid.gz - u.z) + (((u.id * 7919) % 100) / 100 - 0.5) * 0.7;

/** `pick`: which winter it is and whose town, so the layouts take turns; `toTown`: the way to the town; `free(x, z, r)`: open ground. */
export function campPlan(o: { pick: number; x: number; z: number; toTown: number; men: number; /** 8c: the warlords who came. */ hosts?: readonly LordId[]; free: (x: number, z: number, r: number) => boolean }): CampPlan {
  const layout = CAMP_LAYOUTS[o.pick % CAMP_LAYOUTS.length]!;
  const r = rng(9000 + o.pick * 37);
  const tints = TINTS[Math.floor(r() * TINTS.length)]!;
  const kinds = TENTS[layout];
  const items: CampItem[] = [];
  const fires = [{ x: o.x, z: o.z, size: 1.35 }];
  const want = Math.min(14, Math.max(4, Math.round(o.men / 3.6)));
  const first = 4.5 + Math.sqrt(o.men) * 0.8;
  /** `a`: from straight behind the fire (0), round it; `d`: metres from it. */
  const spot = (a: number, d: number): [number, number] => [o.x + Math.sin(o.toTown + Math.PI + a) * d, o.z + Math.cos(o.toTown + Math.PI + a) * d];
  const put = (piece: CampPiece, x: number, z: number, yaw: number, size = 1): boolean => {
    const R = ROOM[piece] * size;
    if (!o.free(x, z, R) || items.some((i) => Math.hypot(i.x - x, i.z - z) < R + ROOM[i.piece] * i.size) || fires.some((f) => Math.hypot(f.x - x, f.z - z) < R + 1.1)) return false;
    items.push({ piece, x, z, yaw, size, tint: piece.startsWith('tent') ? tints[Math.floor(r() * tints.length)]! : 0xffffff });
    return true;
  };
  const face = (x: number, z: number, fx = o.x, fz = o.z): number => Math.atan2(fx - x, fz - z) + (r() - 0.5) * 0.3;
  let tents = 0;
  const tent = (x: number, z: number, yaw: number): void => {
    if (tents < want && put(tents === 0 ? 'tentC' : kinds[Math.floor(r() * kinds.length)]!, x, z, yaw, tents === 0 ? 1.1 : 0.9 + r() * 0.25)) tents++;
  };
  if (layout === 'arc') {
    for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 9; i++) {
      const [x, z] = spot((i % 2 ? 1 : -1) * Math.ceil(i / 2) * (0.44 - ring * 0.04) + (ring % 2) * 0.18, first + ring * 3.8 + r() * 0.9);
      tent(x, z, face(x, z));
    }
  } else if (layout === 'ring') {
    // All round, but for the way out toward the town, which has stakes across it.
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 13; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42;
      if (Math.abs(a) > 2.5) continue;
      const [x, z] = spot(a, first + 1 + ring * 4.4 + r() * 0.4);
      tent(x, z, face(x, z));
    }
  } else if (layout === 'rows') {
    // Streets of long tents behind the fire, all facing the town.
    const [bx, bz] = [Math.sin(o.toTown), Math.cos(o.toTown)];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) {
      const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4.9 + (row === 0 ? 0 : (row % 2) * 2.4);
      const back = first + 0.5 + row * 5.2;
      tent(o.x - bx * back + bz * side, o.z - bz * back - bx * side, o.toTown + (r() - 0.5) * 0.08);
    }
  } else {
    // Three clans, each round a fire of its own.
    const [cx, cz] = spot(0.05, first + 0.5);
    tent(cx, cz, face(cx, cz));
    for (const a of [-1.25, 1.25, 0.1]) {
      const [fx, fz] = spot(a, first + 6);
      if (!o.free(fx, fz, 1)) continue;
      fires.push({ x: fx, z: fz, size: 0.85 });
      const turn = r() * 6;
      for (let i = 0; i < 6; i++) {
        const b = turn + i * 1.05;
        const d = 3.5 + r() * 0.5;
        if (r() < 0.85) tent(fx + Math.sin(b) * d, fz + Math.cos(b) * d, face(fx + Math.sin(b) * d, fz + Math.cos(b) * d, fx, fz));
      }
    }
  }
  // Gear: some by the fire, some among the tents; which of it, and where, changes from camp to camp.
  const near = (piece: CampPiece, n: number, d0: number, d1: number, yaw?: (x: number, z: number) => number): void => {
    for (let k = 0, left = n; k < 14 && left > 0; k++) {
      const [x, z] = spot((r() - 0.5) * 4.6, d0 + r() * (d1 - d0));
      if (put(piece, x, z, yaw ? yaw(x, z) : face(x, z))) left--;
    }
  };
  const some = (p: number): boolean => r() < p;
  near('seats', 1 + Math.floor(r() * 2), 2.6, 3.2);
  if (layout === 'ring' || some(0.45)) near('totem', 1, 3.2, first);
  if (some(0.7)) near('spit', 1, 3.2, first + 1);
  near('rack', 1 + Math.floor(o.men / 24), 4, first + 6);
  near('stores', 1 + Math.floor(o.men / 26), 5, first + 8);
  if (layout === 'rows' || some(0.5)) near('cart', 1 + (o.men > 30 ? 1 : 0), first, first + 9, () => r() * 6);
  near('standard', layout === 'rows' ? 3 : 1, 3.5, first + 4, () => o.toTown);
  // Stakes toward the town.
  if (layout === 'ring' || layout === 'rows' || some(0.35)) for (let i = 0; i < (layout === 'ring' ? 6 : 4); i++) {
    const a = Math.PI + (i - (layout === 'ring' ? 2.5 : 1.5)) * 0.29;
    const [x, z] = spot(a, first + 4.5);
    put('stakes', x, z, o.toTown + Math.PI + a);
  }
  // 8c: the tents go to the warlords in slices, left to right; each one's banner stands by a tent of his, as near the middle of them as there's room.
  const banners: CampPlan['banners'] = [];
  const hosts = o.hosts ?? [];
  const from = (i: { x: number; z: number }): number => { const a = Math.atan2(i.x - o.x, i.z - o.z) - o.toTown - Math.PI; return Math.atan2(Math.sin(a), Math.cos(a)); };
  const beds = items.filter((i) => i.piece.startsWith('tent')).sort((a, b) => from(a) - from(b));
  const R = 0.35;
  hosts.forEach((lord, k) => {
    const mine = beds.slice(Math.floor((k * beds.length) / hosts.length), Math.floor(((k + 1) * beds.length) / hosts.length));
    const [mx, mz] = mine.length ? [mine.reduce((n, i) => n + i.x, 0) / mine.length, mine.reduce((n, i) => n + i.z, 0) / mine.length] : spot((k - (hosts.length - 1) / 2) * 0.9, first + 3);
    for (let i = 0; i < 160; i++) {
      const [a, d] = [i * 2.4, 0.12 * i];
      const [x, z] = [mx + Math.sin(a) * d, mz + Math.cos(a) * d];
      if (!o.free(x, z, R) || items.some((q) => Math.hypot(q.x - x, q.z - z) < R + ROOM[q.piece] * q.size) || fires.some((f) => Math.hypot(f.x - x, f.z - z) < R + 1.1) || banners.some((b) => Math.hypot(b.x - x, b.z - z) < 3)) continue;
      banners.push({ lord, x, z, yaw: o.toTown });
      break;
    }
  });
  return { layout, items, fires, banners };
}

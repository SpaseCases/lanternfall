// One weapon, shield, quiver or arrow of the army on its own, upright at the origin: for the picture
// sheets (tools/army-preview.ts) and the model checks (tools/asset-shot.ts gear:<id>).

import { hex, plain, slot, type Frame, type Soup, type V3 } from '../mesh.ts';
import { hatchetAt } from '../villager.ts';
import { finishRig, RigMesh, RIDE } from './skin.ts';
import { buildHeld, buildQuiver, buildShield, type Held, type Shield } from './weapons.ts';

/** What the tint slots look like in pictures (cloth and skin white, the crest blue and gold). */
export const CREST: V3[] = [hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#22408c'), hex('#dec460')];
export const UPRIGHT: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** The raiders' shield paint. */
export const RAID_PAINT = { field: plain('#7a2f22'), charge: plain('#34302b') };
export type Alone = Soup & { tris: number };

export function piece(go: (m: RigMesh) => void): Alone {
  const m = new RigMesh();
  m.skin = RIDE('pelvis');
  go(m);
  const r = finishRig(m, CREST, { dirs: 60, ao: 0.6 });
  return { pos: r.pos, nor: r.nor, col: r.col, tris: r.tris };
}
export const heldAlone = (k: Held): Alone => piece((m) => buildHeld(m, k, UPRIGHT));
/** Straps sit where a real arm puts them, so a shield on its own is shown without them. */
export function shieldAlone(k: Shield, field = slot(5), charge = slot(6)): Alone {
  const r = piece((m) => buildShield(m, k, { field, charge }, UPRIGHT)), keep: number[] = [];
  for (let t = 0; t < r.pos.length / 9; t++) if ([0, 1, 2].every((q) => { const x = r.pos[t * 9 + q * 3]!, y = r.pos[t * 9 + q * 3 + 1]!; return r.pos[t * 9 + q * 3 + 2]! > -0.045 && Math.hypot(x, y) < 0.38; })) keep.push(t);
  const cut = (v: Float32Array): Float32Array => new Float32Array(keep.flatMap((t) => [...v.subarray(t * 9, t * 9 + 9)]));
  return { pos: cut(r.pos), nor: cut(r.nor), col: cut(r.col), tris: r.tris };
}
export const quiverAlone = (): Alone => piece((m) => { buildQuiver(m, UPRIGHT); });
/** Any of them by its catalog name: 'sword', 'shield-cross', 'quiver', or the villagers' 'hatchet'. */
export const gearAlone = (id: string): Alone =>
  id === 'quiver' ? quiverAlone() : id === 'hatchet' ? piece((m) => hatchetAt(m)) : id.startsWith('shield-round') ? shieldAlone(id.slice(7) as Shield, RAID_PAINT.field, RAID_PAINT.charge) : id.startsWith('shield-') ? shieldAlone(id.slice(7) as Shield) : heldAlone(id as Held);

// The file each outfit is baked to (public/units/<name>.bin). The first of each role keeps the
// name the game has always used for it; the other outfits add a letter.

import type { Kind } from './clips.ts';
import { readUnit } from '../../unitFile.ts';

const three = (n: string): string[] => [n, `${n}-b`, `${n}-c`];
export const ARMY_FILES: Record<Kind, string[]> = {
  raiders: [...three('raider'), ...three('raider-scout')],
  brute: three('raider-brute'),
  chief: three('raider-chief'),
  swords: [...three('knight'), ...three('knight-sergeant'), ...three('knight-captain')],
  spear: three('knight-spear'),
  archer: three('knight-archer'),
  bearer: three('knight-bearer'),
  hunter: three('raider-archer'),
  slinger: three('raider-slinger'),
  general: ['general'],
  'general-axe': ['general-axe'],
  'general-bow': ['general-bow'],
  'general-held': ['general-held'],
  'lord-torch': ['raider-lord-torch'],
  'lord-widow': ['raider-lord-widow'],
  'lord-hammer': ['raider-lord-hammer'],
  'lord-rider': ['raider-lord-rider'],
};

/** A baked body as the game reads it, for the tests and tools. */
export interface ArmyBody {
  bones: number;
  clips: { name: string; start: number; count: number; speed?: number }[];
  triangles: number;
  /** Per corner: place, bones, weights, tint slot. */
  pos: Float32Array;
  joints: Uint8Array;
  weights: Uint8Array;
  slot: Uint8Array;
  /** Every frame, every bone: 3 × 4, rows. */
  frames: Float32Array;
  framesFile: string;
}
const half = (h: number): number => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return s * (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15)); };
export function readArmy(name: string, dir = new URL('../../../public/units/', import.meta.url)): ArmyBody {
  const file = (f: string): ArrayBuffer => { const b = readUnit(new URL(f, dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  const b = file(`${name}.bin`), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const at = (k: string): ArrayBuffer => { const [o, len] = h.layout[k] as [number, number]; return b.slice(4 + n + o, 4 + n + o + len); };
  return {
    bones: h.boneCount, clips: h.clips, triangles: h.triangles, framesFile: h.frames.file,
    pos: new Float32Array(at('positions')), joints: new Uint8Array(at('bones')), weights: new Uint8Array(at('weights')), slot: new Uint8Array(at('slots')),
    frames: Float32Array.from(new Uint16Array(file(h.frames.file)), half),
  };
}
/** One corner of a body in a frame. */
export function cornerAt(b: ArmyBody, v: number, frame: number): [number, number, number] {
  const o: [number, number, number] = [0, 0, 0], x = b.pos[v * 3]!, y = b.pos[v * 3 + 1]!, z = b.pos[v * 3 + 2]!;
  for (let k = 0; k < 2; k++) {
    const w = b.weights[v * 2 + k]! / 255, a = (frame * b.bones + b.joints[v * 2 + k]!) * 12;
    if (w) for (let r = 0; r < 3; r++) o[r]! += w * (b.frames[a + r * 4]! * x + b.frames[a + r * 4 + 1]! * y + b.frames[a + r * 4 + 2]! * z + b.frames[a + r * 4 + 3]!);
  }
  return o;
}
/** Where the torch's flame is in a clip, on average: the middle of its top corners. The torch is the raiders' last bone. */
export function torchTip(b: ArmyBody, clip: string): [number, number, number] {
  const c = b.clips.find((q) => q.name === clip)!, vs: number[] = [], sum: [number, number, number] = [0, 0, 0];
  for (let v = 0; v < b.pos.length / 3; v++) if (b.joints[v * 2] === b.bones - 1 && b.weights[v * 2]! > 200) vs.push(v);
  for (let f = 0; f < c.count; f++) {
    const p = vs.map((v) => cornerAt(b, v, c.start + f)).sort((q, r) => r[1] - q[1]).slice(0, 8);
    for (const q of p) for (let k = 0; k < 3; k++) sum[k]! += q[k]! / p.length / c.count;
  }
  return sum;
}

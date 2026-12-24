// 7n: the ballista and the catapult as drawn: their pieces as parts, and where each piece is at any
// moment of a shot (`enginePieces`, one pure function for the game, the clip check and the pictures).
// 8a's raiders push the same engines. In an engine's own space it stands on y = 0 at the origin and
// shoots along +z. What turns with the aim is all of it, bar the ballista's stand. The parts are written
// small and drawn SCALE times that, so an engine fills its tower's roof and still turns inside the parapet.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ENGINE, type EngineKind } from '../sim/config.ts';
import type { Engine } from '../sim/types.ts';
import { box, C, cone, cyl, blob, shade } from './city/kit.ts';
import { centred } from './city/masonry.ts';
import { rod } from './city/timber.ts';
import { smoothGeometry, type Part } from './props.ts';

const WOOD = C.TIMBER_L;
const DARK = C.TIMBER;
const PALE = 0x9a7148;
/** A bar across, along x, its middle at (x, y, z). */
const across = (x: number, y: number, z: number, r: number, len: number, c: number, n = 8): Part => rod([x - len / 2, y, z], [x + len / 2, y, z], r, c, n);

export const SCALE = 2.2;
/** The ballista's pivot height; its coils, its arms and its string. */
export const PIVOT = ENGINE.ballista.height / SCALE;
/** Its stock is hung a little forward on the pivot: the crew pass behind it. */
const FORE = 0.09;
const COIL = { x: 0.23, z: 0.4 };
const ARM = 0.48;
const REST = (14 * Math.PI) / 180;
const DRAWN = (52 * Math.PI) / 180;
const STRING = COIL.x + ARM * Math.cos(REST);
const STRING_Y = 0.075;
/** The catapult's axle, and its arm at rest and thrown (angle up from lying back). */
const AXLE = { y: 0.42, z: 0.1 };
const THROW = 0.92;
const DOWN = (12 * Math.PI) / 180;
const UP = (86 * Math.PI) / 180;
const DRUM = { y: 0.11, z: -0.66 };
const CDRUM = { y: 0.32, z: -0.5 };

/** Four spokes on each end of a windlass drum along x, turning about the origin. */
const windlass = (len: number, r: number, out: number, spoke: number): Part[] => {
  const p: Part[] = [across(0, 0, 0, r, len, PALE)];
  for (const s of [-1, 1]) p.push(box(s * out, -spoke, 0, 0.035, spoke * 2, 0.035, WOOD), box(s * (out + 0.004), -0.0165, 0, 0.034, 0.033, spoke * 2, shade(WOOD, 0.9)));
  return p;
};

export const ENGINE_PARTS = {
  balStand: (): Part[] => [
    box(0, 0, 0, 0.92, 0.1, 0.12, WOOD), box(0, 0, 0, 0.115, 0.085, 0.92, shade(WOOD, 0.88)),
    cyl(0, 0.06, 0, 0.075, PIVOT - 0.26, WOOD), cyl(0, PIVOT - 0.26, 0, 0.095, 0.1, C.IRON),
    ...([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, z]) => rod([x * 0.4, 0.07, z * 0.4], [x * 0.04, PIVOT - 0.3, z * 0.04], 0.035, DARK, 6)),
    // Iron shoes on the feet, a pin where they cross, bands on the post.
    ...[-1, 1].flatMap((s) => [box(s * 0.43, -0.004, 0, 0.075, 0.112, 0.132, C.IRON), box(0, -0.004, s * 0.43, 0.127, 0.097, 0.075, C.IRON)]),
    cyl(0, 0.1, 0, 0.088, 0.04, C.IRON, 8), cyl(0, PIVOT - 0.36, 0, 0.083, 0.03, C.IRON, 8),
  ],
  balTop: (): Part[] => [
    // The stock, its groove's two lips, the head that swings on the stand.
    box(0, -0.06, -0.08, 0.13, 0.11, 1.34, WOOD), ...[-1, 1].map((s) => box(s * 0.05, 0.045, 0.02, 0.022, 0.02, 1.0, DARK)),
    box(0, -0.2, -FORE, 0.2, 0.145, 0.24, DARK), box(0, -0.11, 0.41, 0.12, 0.06, 0.12, DARK),
    // Straps round it, a shod tail, a keel under the front.
    ...[-0.5, -0.32, 0.18].map((z) => box(0, -0.066, z, 0.142, 0.117, 0.032, C.IRON)), box(0, -0.066, -0.745, 0.142, 0.122, 0.03, C.IRON), box(0, -0.105, 0.16, 0.07, 0.05, 0.36, shade(WOOD, 0.86)),
    // The town's colours across the front, studded.
    ...[-0.1625, 0.2075].flatMap((y) => [box(0, y, 0.503, 0.5, 0.055, 0.012, C.BANNER), ...[-0.2, 0, 0.2].map((x) => box(x, y + 0.0125, 0.51, 0.03, 0.03, 0.012, C.CHARGE))]),
    // The spring frame: two plates, two uprights, the twisted ropes between them.
    box(0, -0.17, 0.415, 0.7, 0.07, 0.17, WOOD), box(0, 0.2, 0.415, 0.7, 0.07, 0.17, WOOD),
    ...[-1, 1].flatMap((s) => [
      box(s * 0.1, -0.11, 0.47, 0.055, 0.32, 0.055, DARK),
      cyl(s * COIL.x, -0.11, COIL.z, 0.07, 0.32, C.ROPE, 9), ...[-0.085, 0.125].map((y) => cyl(s * COIL.x, y, COIL.z, 0.0745, 0.035, shade(C.ROPE, 0.72), 9)),
      cyl(s * COIL.x, 0.26, COIL.z, 0.075, 0.045, C.IRON, 8), cyl(s * COIL.x, -0.205, COIL.z, 0.075, 0.045, C.IRON, 8),
      box(s * 0.3385, -0.175, 0.415, 0.03, 0.08, 0.18, C.IRON), box(s * 0.3385, 0.195, 0.415, 0.03, 0.08, 0.18, C.IRON),
      // The windlass's cheeks.
      box(s * 0.085, -0.05, DRUM.z, 0.045, 0.22, 0.13, DARK),
    ]),
  ],
  /** One arm from the middle of its coil, along +x. */
  balArm: (): Part[] => [box(ARM / 2, -0.028, 0, ARM, 0.056, 0.05, PALE), ...[0.2, 0.33].map((x) => box(x, -0.033, 0, 0.035, 0.066, 0.06, C.ROPE)), box(ARM - 0.02, -0.034, 0, 0.05, 0.068, 0.062, C.IRON)],
  balDrum: (): Part[] => windlass(0.56, 0.032, 0.25, 0.16),
  /** A rope a metre long from the origin along +z (stretched to fit). */
  rope: (): Part[] => [rod([0, 0, 0], [0, 0, 1], 0.012, C.ROPE, 5)],
  /** The bolt, its tail at the origin. */
  bolt: (): Part[] => [
    rod([0, 0, 0], [0, 0, 0.86], 0.02, 0x8a6238, 6), centred({ ...cone(0, 0, 0.93, 0.036, 0.2, 0x9aa0a8, 4), rx: Math.PI / 2 }, 0),
    box(0, -0.004, 0.15, 0.13, 0.008, 0.22, 0xe4dcc8), box(0, 0.012, 0.15, 0.008, 0.06, 0.22, 0xe4dcc8),
  ],
  catBase: (): Part[] => [
    ...[-0.46, 0.46].map((z) => box(0, 0, z, 0.9, 0.08, 0.14, DARK)),
    ...[-1, 1].flatMap((s) => [
      box(s * 0.34, 0.06, 0, 0.12, 0.16, 1.3, WOOD),
      box(s * 0.34, 0.21, 0.05, 0.135, 0.38, 0.4, shade(WOOD, 0.9)),
      box(s * 0.34, 0.21, 0.24, 0.11, 0.98, 0.14, WOOD),
      rod([s * 0.34, 0.98, 0.28], [s * 0.34, 0.2, 0.58], 0.04, DARK, 6),
      cyl(s * 0.34, 0.21, CDRUM.z, 0.055, 0.18, DARK, 6),
      across(s * 0.415, AXLE.y, AXLE.z, 0.1, 0.04, C.IRON, 10),
      box(s * 0.34, 0.055, 0.635, 0.13, 0.17, 0.05, C.IRON), box(s * 0.34, 0.055, -0.635, 0.13, 0.17, 0.05, C.IRON),
      // Straps round the cheeks and the rails, lashings where the beam lies on its posts.
      box(s * 0.34, 0.255, 0.05, 0.149, 0.04, 0.414, C.IRON), box(s * 0.34, 0.535, 0.05, 0.149, 0.03, 0.414, C.IRON), box(s * 0.34, 0.054, -0.3, 0.132, 0.172, 0.045, C.IRON),
      box(s * 0.34, 1.045, 0.24, 0.124, 0.04, 0.154, C.ROPE), box(s * 0.34, 0.74, 0.24, 0.122, 0.035, 0.152, C.IRON),
      // The skein's turns, dark and light.
      ...[0.1, 0.19].map((x) => across(s * x, AXLE.y, AXLE.z, 0.0855, 0.035, shade(C.ROPE, 0.72), 10)),
    ]),
    // Spare stones on a plank before the axle; the town's colours on the beam.
    box(0, 0.12, 0.4, 0.57, 0.05, 0.22, PALE), blob(-0.13, 0.16, 0.41, 0.17, 0.17, 0.17, C.ROCK, 1), blob(0.05, 0.16, 0.39, 0.17, 0.17, 0.17, shade(C.ROCK, 0.88), 1),
    box(0, 1.12, 0.305, 0.5, 0.09, 0.014, C.BANNER), ...[-0.17, 0, 0.17].map((x) => box(x, 1.147, 0.313, 0.036, 0.036, 0.014, C.CHARGE)),
    ...[-1, 1].map((s) => box(s * 0.085, 1.067, 0.111, 0.025, 0.196, 0.012, C.ROPE)),
    box(0, 0.08, 0.55, 0.58, 0.1, 0.1, DARK), box(0, 0.08, -0.55, 0.58, 0.1, 0.1, DARK),
    across(0, AXLE.y, AXLE.z, 0.08, 0.6, C.ROPE, 10),
    // The beam the arm strikes, with its straw pad.
    box(0, 1.1, 0.24, 0.84, 0.13, 0.12, WOOD), box(0, 1.07, 0.15, 0.28, 0.19, 0.075, C.HAY),
  ],
  /** The arm from its axle, along +z, its cup up (+y). */
  catArm: (): Part[] => [
    box(0, -0.035, THROW / 2 - 0.09, 0.08, 0.07, THROW - 0.05, PALE), box(0, -0.041, 0.52, 0.092, 0.082, 0.05, C.IRON), ...[0.3, 0.38, 0.66].map((z) => box(0, -0.04, z, 0.09, 0.08, 0.035, C.ROPE)),
    cyl(0, -0.03, THROW - 0.11, 0.115, 0.05, DARK, 9, 1.1),
    ...[0, 1, 2, 3, 4, 5].map((i) => box(Math.sin((i * Math.PI) / 3) * 0.105, 0.01, THROW - 0.11 + Math.cos((i * Math.PI) / 3) * 0.105, 0.09, 0.05, 0.025, WOOD, (i * Math.PI) / 3)),
  ],
  catDrum: (): Part[] => windlass(0.92, 0.045, 0.45, 0.19),
  /** The stone, its middle at the origin. */
  stone: (): Part[] => [blob(0, -0.095, 0, 0.19, 0.19, 0.19, C.ROCK, 1)],
} as const;
export type EnginePiece = keyof typeof ENGINE_PARTS;

/** A moment of an engine: how far drawn (0 to 1), the shot lying on it, its windlass's turn, how it's tilted. */
export interface EngineLook {
  kind: EngineKind;
  draw: number;
  armed: boolean;
  /** Being wound: the rope from the windlass holds it. */
  winding: boolean;
  drum: number;
  /** Rise per metre of a ballista's stock. */
  slope: number;
}

const smooth = (k: number): number => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};

/** What an engine looks like `ago` ticks (a share of one, too) after the sim's tick. */
export function engineLook(e: Engine, tick: number, ago = 0): EngineLook {
  const def = ENGINE[e.kind];
  const look: EngineLook = { kind: e.kind, draw: 0, armed: false, winding: false, drum: 0, slope: e.slope };
  if (e.loaded) return { ...look, draw: 1, armed: true };
  const since = e.shot < 0 ? Infinity : tick + ago - e.shot;
  if (e.release > 0) {
    // On its way: the arm swings up, or the string is just let go.
    const k = Math.max(0, Math.min(1, (since + 1) / def.releaseTicks));
    return { ...look, draw: e.kind === 'catapult' ? 1 - k * k : 1, armed: true };
  }
  if (e.load > 0) {
    const k = 1 - (e.load - ago) / def.reloadTicks;
    // Rattling to rest, wound back, then the shot is laid on.
    const w = smooth((k - 0.1) / 0.62);
    return { ...look, draw: Math.max(w, bounce(e.kind, since - def.releaseTicks)), armed: k > 0.84, winding: k > 0.1, drum: -w * 14 };
  }
  return { ...look, draw: bounce(e.kind, since - def.releaseTicks) };
}
/** The catapult's arm springs back off its beam and settles. */
const bounce = (kind: EngineKind, t: number): number => (kind === 'catapult' && t > 0 && t < 24 ? 0.16 * Math.abs(Math.sin(t * 0.4)) * (1 - t / 24) : 0);

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
/** The metre of rope from a to b. */
function rope(a: THREE.Vector3, b: THREE.Vector3): THREE.Matrix4 {
  const d = b.clone().sub(a);
  const l = d.length();
  return new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.divideScalar(l || 1)), new THREE.Vector3(1, 1, l));
}
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Every piece of an engine and its place in the engine's own space. `ry`: how the stand was set down against the aim (it doesn't turn). */
export function enginePieces(l: EngineLook, ry = 0): { piece: EnginePiece; m: THREE.Matrix4 }[] {
  const out = smallPieces(l, ry);
  for (const p of out) p.m.premultiply(BIG);
  return out;
}
const BIG = new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE);
function smallPieces(l: EngineLook, ry: number): { piece: EnginePiece; m: THREE.Matrix4 }[] {
  const out: { piece: EnginePiece; m: THREE.Matrix4 }[] = [];
  if (l.kind === 'ballista') {
    out.push({ piece: 'balStand', m: new THREE.Matrix4().makeRotationY(ry) });
    const top = move(0, PIVOT, 0).multiply(new THREE.Matrix4().makeRotationX(-Math.atan(l.slope))).multiply(move(0, 0, FORE));
    const put = (piece: EnginePiece, m: THREE.Matrix4): void => void out.push({ piece, m: top.clone().multiply(m) });
    put('balTop', new THREE.Matrix4());
    const a = REST + (DRAWN - REST) * l.draw;
    const [tx, tz] = [COIL.x + ARM * Math.cos(a), COIL.z - ARM * Math.sin(a)];
    const nut = tz - Math.sqrt(Math.max(0, STRING * STRING - tx * tx));
    put('balArm', move(COIL.x, STRING_Y, COIL.z).multiply(new THREE.Matrix4().makeRotationAxis(Y, a)));
    put('balArm', move(-COIL.x, STRING_Y, COIL.z).multiply(new THREE.Matrix4().makeRotationAxis(Y, Math.PI - a)));
    for (const s of [-1, 1]) put('rope', rope(v(s * tx, STRING_Y, tz), v(0, STRING_Y, nut)));
    put('balDrum', move(0, DRUM.y, DRUM.z).multiply(new THREE.Matrix4().makeRotationAxis(X, l.drum)));
    if (l.winding) put('rope', rope(v(0, DRUM.y, DRUM.z + 0.03), v(0, STRING_Y, nut)));
    if (l.armed) put('bolt', move(0, STRING_Y, nut + 0.012));
    return out;
  }
  out.push({ piece: 'catBase', m: new THREE.Matrix4() });
  const a = UP + (DOWN - UP) * l.draw;
  // Along +z in its own space: turned to lie back (-z) and lifted by a, its cup up.
  const arm = move(0, AXLE.y, AXLE.z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeRotationX(-a));
  out.push({ piece: 'catArm', m: arm });
  out.push({ piece: 'catDrum', m: move(0, CDRUM.y, CDRUM.z).multiply(new THREE.Matrix4().makeRotationAxis(X, l.drum)) });
  if (l.winding || l.draw === 1) out.push({ piece: 'rope', m: rope(v(0, CDRUM.y + 0.04, CDRUM.z), v(0, -0.02, 0.52).applyMatrix4(arm)) });
  if (l.armed) out.push({ piece: 'stone', m: arm.clone().multiply(move(0, 0.115, THROW - 0.11)) });
  return out;
}

/** An engine's parts with each one's place, for pictures and the clip check: standing at `at`, aimed `yaw` (0 = +z). */
export function engineSolids(l: EngineLook, at: THREE.Vector3, yaw: number): { parts: Part[]; mats: THREE.Matrix4[] } {
  const whole = move(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationY(yaw));
  const parts: Part[] = [];
  const mats: THREE.Matrix4[] = [];
  for (const { piece, m } of enginePieces(l, -yaw)) {
    const w = whole.clone().multiply(m);
    for (const p of ENGINE_PARTS[piece]()) parts.push(p), mats.push(w);
  }
  return { parts, mats };
}

/** A whole engine as one mesh, loaded and level (the build ghost). */
export function engineGeometry(kind: EngineKind): THREE.BufferGeometry {
  return mergeGeometries(enginePieces({ kind, draw: 1, armed: true, winding: false, drum: 0, slope: 0 }).map(({ piece, m }) => smoothGeometry(ENGINE_PARTS[piece]()).applyMatrix4(m)))!;
}

/** The room an engine takes at knee to chest height: boxes in its own space [half width, z0, z1]. */
const FOOTPRINT: Record<EngineKind, readonly (readonly [number, number, number])[]> = {
  ballista: [[0.13, -0.66, 0.72], [0.74, 0.1, 0.62], [0.47, -0.47, 0.47]],
  catapult: [[0.44, -0.66, 0.66]],
};

/** Where one of its crew stands to wind it, beside the end of the windlass on side `s` (in its own space, metres). */
export const windSpot = (kind: EngineKind, s: number): [number, number] => {
  const [x, z] = kind === 'ballista' ? [0.25, DRUM.z + FORE] : [0.45, CDRUM.z];
  return [s * (x * SCALE + 0.3), z * SCALE];
};

/** Can a man of radius `r` walk straight from a to b (in its own space, metres) without brushing it? */
export function walkClear(kind: EngineKind, a: readonly [number, number], b: readonly [number, number], r: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
  for (let i = 0; i <= n; i++) {
    const [x, z] = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
    if (FOOTPRINT[kind].some(([w, z0, z1]) => Math.hypot(Math.max(0, Math.abs(x) - w * SCALE), Math.max(0, z0 * SCALE - z, z - z1 * SCALE)) < r)) return false;
  }
  return true;
}

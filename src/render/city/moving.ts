// Buildings pass, round 2 (owner: "I also want the world to be animated, having smoke and other
// stuff happen in the buildings"): the moving parts of the models. A part that moves carries
// `mv` (src/render/props.ts); the town's one material slides it in the vertex shader
// (src/render/city/townMaterial.ts), so a flag costs no frame time on the CPU and no extra draw.
// What rises out of a building (smoke, flames, sparks) is `Model.fx`, drawn by buildingFx.ts.

import { ASPECT } from '../crestArt.ts';
import type { Motion, Part } from '../props.ts';
import { box, C, cone } from './kit.ts';

/** Where something rises from a building. `size` 1 is a cottage's chimney. */
export interface Fx {
  k: 'smoke' | 'fire' | 'sparks';
  p: [number, number, number];
  size?: number;
  /** Only while somebody works there; `hearth` follows the household's mealtimes and the cold. Neither: always. */
  when?: 'work' | 'hearth';
  /** Darker smoke (charcoal, ore). */
  dark?: boolean;
}

/**
 * The wave every moving part rides, -1 to 1: `a` is its angle (time × speed + phase). Cloth and
 * flames get a second, quicker beat so they never look like a pendulum; working parts don't.
 * WAVE_GLSL is the same sum for the shader.
 */
export const wave = (a: number, work = false): number => (work ? Math.sin(a) : 0.75 * Math.sin(a) + 0.25 * Math.sin(2.3 * a + 1));
export const WAVE_GLSL = 'float townWave(float a, bool work) { return work ? sin(a) : 0.75 * sin(a) + 0.25 * sin(2.3 * a + 1.0); }';

/**
 * 11: how a flag flies: where a point of the cloth goes, for a flag `w` metres long: `s` from its pole,
 * at height `y`. `t` is the flags' clock and `g` the wind (wind.ts `uCloth`). Gives how far it moves out
 * along the flag, up, and out of its plane. Waves run out from the pole and grow toward the free end;
 * a hard wind makes them deeper, closer and quicker with a snap at the end, a calm lets the end hang
 * a little. Cloth that bends reaches less far: without that the waves would stretch it.
 * FLAG_GLSL is the same sum for the shaders.
 */
export function flagAt(s: number, w: number, y: number, t: number, g: number): [along: number, up: number, out: number] {
  const u = s / w, k = 4.2 + 2.6 * g, deep = 0.06 + 0.06 * g;
  const a = t / Math.sqrt(w) - k * u - 0.7 * y;
  const out = w * u * (deep * (1.3 - 0.3 * u) * (0.8 * Math.sin(a) + 0.2 * Math.sin(2.3 * a + 1)) + 0.03 * g * u * Math.sin(4.1 * a));
  return [-s * 0.25 * (k * deep) ** 2, w * u * u * (0.02 * g * Math.sin(0.6 * a) - 0.13 * (1 - Math.min(1, g)) ** 2), out];
}
export const FLAG_GLSL = /* glsl */ `
vec3 flagAt(float s, float w, float y, float t, float g) {
  float u = s / w, k = 4.2 + 2.6 * g, deep = 0.06 + 0.06 * g;
  float a = t / sqrt(w) - k * u - 0.7 * y;
  float away = w * u * (deep * (1.3 - 0.3 * u) * (0.8 * sin(a) + 0.2 * sin(2.3 * a + 1.0)) + 0.03 * g * u * sin(4.1 * a));
  float hang = 1.0 - min(1.0, g);
  return vec3(-s * 0.25 * k * k * deep * deep, w * u * u * (0.02 * g * sin(0.6 * a) - 0.13 * hang * hang), away);
}`;
/** 11: how far hung cloth swings in a wind, as a share of what its model says (never more, so it stays off its wall); a hard one shakes it as well. CLOTH_GLSL is the same sum. */
export const clothSwing = (a: number, g: number): number => (0.6 + 0.2 * Math.min(1, g)) * wave(a) + 0.2 * Math.min(1, g) * Math.sin(3.7 * a);
export const CLOTH_GLSL = 'float clothSwing(float a, float g) { return (0.6 + 0.2 * min(1.0, g)) * townWave(a, false) + 0.2 * min(1.0, g) * sin(3.7 * a); }';

/** How long a puff, a tongue of fire and a spark live (seconds). */
export const FX_LIFE = { smoke: 6.5, fire: 0.85, sparks: 1.3 } as const;
/** Which way the breeze carries smoke (x, z; metres a puff drifts over its life at size 1). */
export const DRIFT: [number, number] = [1.25, 0.7];

/** Cold air: in winter every chimney's smoke stands this much thicker (owner: "except maybe in winter"). */
export const WINTER_SMOKE = 1.6;
/** How much wider a puff of a source burning at `on` is (1 and below: as drawn; above: thicker smoke). PUFF_GLSL has the same sum. */
export const billow = (on: number): number => 1 + 0.6 * Math.max(0, on - 1);

export interface Puff { x: number; y: number; z: number; r: number; a: number }

/**
 * Where one puff is at `age` (0 to 1) from its source, its radius and how solid it is. Smoke goes
 * straight up first and only then leans with the wind, so it clears the roof it comes out of.
 * PUFF_GLSL is the same path for the shader; `seed` is the puff's own number, 0 to 1.
 */
export function puffAt(k: Fx['k'], age: number, seed: number, s: number): Puff {
  const t = seed * Math.PI * 2;
  if (k === 'smoke') {
    const lean = age ** 1.7 * s * (0.75 + 0.5 * seed);
    const curl = 0.16 * s * age;
    return { x: DRIFT[0] * lean + curl * Math.sin(age * 7 + t), y: s * (0.12 + 2.5 * age), z: DRIFT[1] * lean + curl * Math.cos(age * 6 + t), r: s * (0.1 + 0.4 * age ** 0.8), a: Math.min(1, age * 9) * (1 - age) ** 1.4 };
  }
  if (k === 'fire') return { x: 0.09 * s * Math.sin(age * 5 + t), y: s * 0.75 * age, z: 0.09 * s * Math.cos(age * 5 + t), r: s * (0.17 * (1 - age) + 0.015), a: 1 - age };
  return { x: Math.cos(t) * 0.55 * s * age, y: s * (0.5 + seed) * (1.5 * age - 1.55 * age * age), z: Math.sin(t) * 0.55 * s * age, r: 0.022 * s, a: 1 - age * age };
}
export const PUFF_GLSL = /* glsl */ `
  float billow(float on) { return 1.0 + 0.6 * max(0.0, on - 1.0); }
  // xyz: from the source, w: radius. alpha comes out by itself.
  vec4 puffAt(float k, float age, float seed, float s, out float alpha) {
    float t = seed * 6.2831853;
    if (k < 0.5) {
      float lean = pow(age, 1.7) * s * (0.75 + 0.5 * seed);
      float curl = 0.16 * s * age;
      alpha = min(1.0, age * 9.0) * pow(1.0 - age, 1.4);
      return vec4(${DRIFT[0].toFixed(3)} * lean + curl * sin(age * 7.0 + t), s * (0.12 + 2.5 * age), ${DRIFT[1].toFixed(3)} * lean + curl * cos(age * 6.0 + t), s * (0.1 + 0.4 * pow(age, 0.8)));
    }
    if (k < 1.5) {
      alpha = 1.0 - age;
      return vec4(0.09 * s * sin(age * 5.0 + t), s * 0.75 * age, 0.09 * s * cos(age * 5.0 + t), s * (0.17 * (1.0 - age) + 0.015));
    }
    alpha = 1.0 - age * age;
    return vec4(cos(t) * 0.55 * s * age, s * (0.5 + seed) * (1.5 * age - 1.55 * age * age), sin(t) * 0.55 * s * age, 0.022 * s);
  }
`;

/** How much longer a flag's cloth is than its caller asks for, and at most how many metres: from above a crest needs the room to be read. One asked for nearly in proportion (the great hall's, between two smoking chimneys) keeps its length. */
const FLAG_SIZE = 1.3, FLAG_MORE = 0.17;
/** The town's flag flying from a pole at x toward +x (before `at`): cloth w × h, its bottom at y. 9j: it shows the player's crest, its end cut as they chose. `plain`: somebody else's, all one colour.
 *  11: the callers' sizes are the poles'; the cloth itself is drawn larger and in the drawing's own proportions, hung from the same top edge. */
export function flag(x: number, y: number, z: number, w: number, h: number, dir: 1 | -1 = 1, plain?: number): Part[] {
  y += h;
  if (w / h > 1.4) w = Math.min(w * FLAG_SIZE, w + FLAG_MORE);
  h = w / ASPECT.flag;
  y -= h;
  const cx = x + (dir * w) / 2;
  const mv: Motion = { ax: 'x', from: (-dir * w) / 2, len: dir * w, by: [0, 0, 0.14 * w], speed: 3.4, lag: 3.6, cuts: 12, cloth: 'flag' };
  return [plain === undefined ? { ...box(cx, y, z, w, h, 0.03, C.BANNER), mv, arms: 'flag' } : { ...box(cx, y, z, w, h, 0.03, plain), mv }];
}

/** Cloth hung from its top edge (a banner on a crossbar or a wall rod): it swings `amp` metres at its foot. */
export function hung(parts: Part[], top: number, len: number, amp: number, phase = 0): Part[] {
  return parts.map((p) => ({ ...p, mv: { ax: 'y', from: top - (p.y + p.h / 2), len: -len, by: [0, 0, amp], speed: 1.7, lag: 1.1, phase, cuts: p.h > len * 0.5 ? 6 : 1, cloth: 'hung' } satisfies Motion }));
}

/** Parts hanging still from a point at height `top`: they swing as one, stiff, `amp` metres at `len` below it. */
export function swinging(parts: Part[], top: number, len: number, amp: number, axis: 'x' | 'z' = 'z'): Part[] {
  return parts.map((p) => ({ ...p, mv: { ax: 'y', from: top - (p.y + p.h / 2), len: -len, by: axis === 'z' ? [0, 0, amp] : [amp, 0, 0], speed: 1.3 } satisfies Motion }));
}

/** Parts that travel together while somebody works there, `by` either way from where they stand. `squash`: a bellows, whose board presses into the bag. */
export function working(parts: Part[], by: [number, number, number], speed: number, phase = 0, squash = false): Part[] {
  return parts.map((p) => {
    // The slide is given in the model's frame; a part is turned by its own `ry` first.
    const c = Math.cos(-(p.ry ?? 0));
    const s = Math.sin(-(p.ry ?? 0));
    if (Math.abs(p.rx ?? 0) > 1e-6 || Math.abs(p.rz ?? 0) > 1e-6) throw new Error('working(): only upright parts');
    return { ...p, mv: { ax: 'y', from: 0, len: 0, by: [by[0] * c + by[2] * s, by[1], -by[0] * s + by[2] * c], speed, phase, work: true, squash } satisfies Motion };
  });
}

/** 9b: parts that turn together about the point (x, y), facing +z (a mill's sails), `speed` radians a second while somebody works there. Not to be passed through `at` afterwards. */
export const spinning = (parts: Part[], x: number, y: number, speed: number): Part[] => parts.map((p) => ({ ...p, mv: { ax: 'y', from: 0, len: 0, by: [0, 0, 0], speed, spin: [x, y] } satisfies Motion }));

/** Cones of fire standing at their own bases: their tips lick about, `amp` of their width. */
export function licking(parts: Part[], amp = 0.16): Part[] {
  return parts.map((p, i) => ({ ...p, mv: { ax: 'y', from: -p.h / 2, len: p.h, by: [amp * p.w * Math.cos(i * 2.1), amp * p.w * 0.9, amp * p.w * Math.sin(i * 2.1)], speed: 7.3 + i * 2.2, phase: i * 1.7 } satisfies Motion }));
}

/** Tongues of flame: cones (radius, height) round (x, z) whose tips lick about, over a base at y. */
export function flames(x: number, y: number, z: number, r: number, h: number): Part[] {
  return licking([
    cone(x, y, z, r, h, 0xff6a1a, 6),
    cone(x + r * 0.42, y, z - r * 0.22, r * 0.56, h * 0.7, 0xff9a30, 5),
    cone(x - r * 0.34, y, z + r * 0.36, r * 0.44, h * 0.58, 0xffd860, 5),
  ], 0.4);
}

/** Marks the dark panes of a model as windows with somebody behind them: each gets its own number, so they light up one by one. */
export function litPanes(parts: Part[], pane: number = C.WINDOW): Part[] {
  let n = 0;
  return parts.map((p) => (p.c === pane ? { ...p, lit: 0.05 + (((n++ * 0.618034) % 1) * 0.9) } : p));
}


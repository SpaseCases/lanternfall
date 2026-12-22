// 7g: how the river's fish move. The spine follows a wave that runs from head to tail and grows on the way; the ground
// speed of swim and dart comes from that wave. In the water a fish's middle is at the origin; the flop lies on the ground (y = 0).
//   idle = holding in the current   walk = swimming   gallop = darting   rear = a leap clear of the water   fall = flopping when caught
import * as THREE from 'three';
import { SLOTS } from './animals.ts';
import type { Baked } from './crowdFile.ts';
import { buildFish, cornerKey, FISH, FISH_BONES, JOINTS, type FishBody } from './fish.ts';
import { bakeMoves, lowest, type Move } from './farmMoves.ts';
import type { Moving } from './farmBake.ts';
import type { V3 } from '../people/mesh.ts';

/** A paired fin in degrees: spread from where it lies back along the body, raised, and its trailing edge dropped. */
interface Fin { open: number; lift: number; twist: number }
export interface FishMoment {
  /** How far the spine stands out to the left at each share of the length (shares of the length). */ bend: (s: number) => number;
  breast: [Fin, Fin]; belly: [Fin, Fin]; /** Degrees the jaw hangs open. */ jaw: number;
  /** The whole fish, metres and degrees; nose up is positive, and so is the left side up. */ at: V3; pitch: number; roll: number; yaw: number;
  /** On the ground: its lowest corner this high (m). */ hop?: number;
}
interface Style {
  /** Beats a second: holding, swimming, darting. */ beat: [number, number, number];
  /** Tail swing against a trout's, and the wave's length in bodies. */ swing: number; wave: number;
  /** How high it leaps (m). */ leap: number;
}
export const STYLE: Record<string, Style> = {
  trout: { beat: [0.75, 2.4, 5], swing: 1, wave: 1, leap: 0.55 },
  salmon: { beat: [0.6, 1.8, 4], swing: 1, wave: 1.05, leap: 1.05 },
  pike: { beat: [0.45, 1.4, 4], swing: 0.95, wave: 1.1, leap: 0.5 },
  perch: { beat: [0.9, 2.6, 5.5], swing: 0.85, wave: 1.1, leap: 0.32 },
};
/** Of the wave's own speed down the body, how much the fish makes good through the water. */
const GRIP = 0.62;
const TAU = Math.PI * 2, clamp = (x: number): number => Math.min(1, Math.max(0, x)), ease = (x: number): number => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** How far each part swings: the nose a little, the shoulders least, the tail most. */
const reach = (s: number): number => 0.022 - 0.085 * s + 0.165 * s * s;
const wave = (st: Style, size: number, turn: number) => (s: number): number => size * st.swing * reach(s) * Math.sin(TAU * (s / st.wave - turn));
const both = (f: Fin): [Fin, Fin] => [f, { ...f }];
const mixFin = (a: Fin, b: Fin, k: number): Fin => ({ open: mix(a.open, b.open, k), lift: mix(a.lift, b.lift, k), twist: mix(a.twist, b.twist, k) });
const blend = (a: FishMoment, b: FishMoment, k: number): FishMoment => ({
  bend: (s) => mix(a.bend(s), b.bend(s), k), breast: [mixFin(a.breast[0], b.breast[0], k), mixFin(a.breast[1], b.breast[1], k)], belly: [mixFin(a.belly[0], b.belly[0], k), mixFin(a.belly[1], b.belly[1], k)],
  jaw: mix(a.jaw, b.jaw, k), at: a.at.map((x, i) => mix(x, b.at[i]!, k)) as V3, pitch: mix(a.pitch, b.pitch, k), roll: mix(a.roll, b.roll, k), yaw: mix(a.yaw, b.yaw, k),
});

export type FishMove = Omit<Move, 'at'> & { at: (t: number) => FishMoment };
export function fishMoves(name: string, b: FishBody): { moves: Record<'idle' | 'walk' | 'gallop' | 'rear' | 'fall', FishMove>; /** How fast it goes forward in the leap, m/s: its nose points along that path. */ ahead: number } {
  const f = FISH[name]!, st = STYLE[name]!, L = f.size, back: Fin = { open: 0, lift: 0, twist: 0 };
  /** Whole beats in a whole number of frames; the wave's pace gives the speed. */
  const swim = (beats: number, hz: number, at: (t: number, turn: number) => FishMoment, still = false): FishMove => { const n = Math.round((beats / hz) * 60), s = n / 60; return { seconds: s, speed: still ? 0 : (GRIP * st.wave * L * beats) / s, loop: true, at: (t) => at(t, t * beats) }; };
  // Holding: the tail just keeps it there, the breast fins scull one after the other, it breathes and drifts a little.
  const idle = swim(3, st.beat[0], (t, turn) => {
    const a = TAU * t, scull = (p: number): Fin => ({ open: 13 + 8 * Math.sin(a * 5 + p), lift: 16 + 13 * Math.sin(a * 5 + p + 1.4), twist: 8 + 8 * Math.cos(a * 5 + p) });
    return { bend: (s) => wave(st, 0.42, turn)(s) + 0.012 * Math.sin(a + 0.6) * (s - 0.4), breast: [scull(0), scull(2.2)], belly: [{ open: 5 + 3 * Math.sin(a * 3), lift: 4 * Math.cos(a * 2), twist: 0 }, { open: 5 + 3 * Math.sin(a * 3 + 1), lift: 4 * Math.cos(a * 2 + 1), twist: 0 }], jaw: 3.5 + 3.5 * Math.sin(a * 6), at: [0.02 * L * Math.sin(a + 1), 0.016 * L * Math.sin(a * 2), 0.03 * L * Math.sin(a)], pitch: 1.6 * Math.sin(a * 2 + 0.9), roll: 2.2 * Math.sin(a + 2.1), yaw: 1.8 * Math.sin(a + 0.4) };
  }, true);
  const walk = swim(2, st.beat[1], (t, turn) => {
    const a = TAU * t, fin = (p: number): Fin => ({ open: 5 + 3 * Math.sin(a * 2 + p), lift: 6 + 5 * Math.sin(a + p), twist: 0 });
    return { bend: wave(st, 0.85, turn), breast: [fin(0), fin(1.3)], belly: both({ open: 2, lift: 2 * Math.sin(a * 2), twist: 0 }), jaw: 2.5 + 2 * Math.sin(a * 2), at: [0, 0.008 * L * Math.sin(a), 0.012 * L * Math.sin(a * 4)], pitch: 0.8 * Math.sin(a + 0.7), roll: 2.4 * Math.sin(a * 2 + 0.5), yaw: 0 };
  });
  const gallop = swim(4, st.beat[2], (t, turn) => {
    const a = TAU * t;
    return { bend: wave(st, 1.2 + 0.1 * Math.sin(a), turn), breast: both(back), belly: both(back), jaw: 0, at: [0, 0.01 * L * Math.sin(a), 0.014 * L * Math.sin(a * 8)], pitch: 1.2 * Math.sin(a + 0.7), roll: 3.5 * Math.sin(a * 4 + 0.5), yaw: 0 };
  });
  // The leap: down a little, up through the surface, over in the air on one side, in again nose first and level.
  const up = Math.sqrt(2 * 9.81 * st.leap), run = 0.2 + st.leap * 0.22, air = (2 * up) / 9.81, all = 2 * run + air, ahead = up / Math.tan((58 * Math.PI) / 180), nose = (vy: number): number => (Math.atan2(vy, ahead) * 180) / Math.PI;
  const rise = (t: number): [number, number] => {
    if (t < run) { const u = t / run; return [run * up * (u ** 3 - u ** 2), up * (3 * u * u - 2 * u)]; }
    if (t > run + air) { const u = (all - t) / run; return [run * up * (u ** 3 - u ** 2), -up * (3 * u * u - 2 * u)]; }
    const u = t - run; return [up * u - 4.905 * u * u, up - 9.81 * u];
  };
  const still = idle.at(0), beats = Math.max(4, Math.round(all * st.beat[2] * 0.75));
  const rear: FishMove = { seconds: Math.round(all * 60) / 60, speed: 0, loop: false, at: (q) => {
    const t = q * all, [y, vy] = rise(t), fly = ease((t - run * 0.8) / 0.12) * ease((run + air * 1.02 - t) / 0.12), over = clamp((t - run) / air), out = ease(Math.min(t, all - t) / 0.14);
    const o: FishMoment = {
      bend: (s) => wave(st, 1.25 + 0.35 * fly, q * beats)(s) + fly * 0.16 * Math.sin(TAU * over) * (s - 0.42) ** 2,
      breast: [0, 1].map((k) => ({ open: fly * (16 + 6 * Math.sin(q * 40 + k * 2)), lift: fly * (16 + 14 * Math.sin(q * 33 + k)), twist: 0 })) as [Fin, Fin], belly: both({ open: 9 * fly, lift: 0, twist: 0 }), jaw: 13 * fly,
      at: [0, y, 0], pitch: nose(vy), roll: 62 * fly * Math.sin(Math.PI * over) ** 1.5, yaw: 0,
    };
    return blend({ ...still, at: [still.at[0], still.at[1] + y, still.at[2]] }, o, out);
  } };
  // Caught, on its right side: it lies and gasps, then slaps head and tail down and jumps, twice, and lies as it lay.
  const widest = Math.max(...Array.from({ length: 50 }, (_, i) => b.half(i / 50))), sag = (s: number): number => (b.half(s) - widest) / L * (s < 0.5 ? 0.6 : 1);
  const bursts = [{ from: 0.55, n: 3, high: 0.34, turn: 34 }, { from: 2.15, n: 2, high: 0.2, turn: -34 }], one = 0.34, secs = 3.6;
  const fall: FishMove = { seconds: secs, speed: 0, loop: false, at: (q) => {
    const t = q * secs;
    let curl = 0, hop = 0, yaw = 0, stir = 0;
    for (const u of bursts) {
      const long = u.n * one, k = clamp((t - u.from) / long), x = (t - u.from) / one;
      yaw += u.turn * ease(k);
      if (x <= 0 || x >= u.n) continue;
      const edge = ease(x / 0.35) * ease((u.n - x) / 0.5), i = Math.floor(x), v = x - i;
      // Bent up like a bow, then slapped flat: that throws it into the air until it bends again.
      curl += edge * (0.6 * Math.cos(TAU * (x - 0.3)) + 0.14);
      if (v > 0.52) { const h = (v - 0.52) / 0.48; hop += u.high * L * (1 - 0.25 * i) * 4 * h * (1 - h) * (i === u.n - 1 ? 0.6 : 1); }
      stir = Math.max(stir, edge);
    }
    const gasp = 9 + 9 * Math.cos(TAU * (q * 6)), flap = (p: number): Fin => ({ open: mix(4 + 3 * Math.sin(TAU * q * 6 + p), 13 + 9 * Math.sin(t * 24 + p), stir), lift: mix(3 * Math.sin(TAU * q * 6), 14 * Math.sin(t * 21 + p), stir), twist: 0 });
    return { bend: (s) => sag(s) * (1 - stir) + curl * (s - 0.44) ** 2 * (s < 0.44 ? 0.9 : 1), breast: [flap(0), back], belly: [{ open: 3 + 6 * stir * (1 + Math.sin(t * 19)), lift: 0, twist: 0 }, back], jaw: gasp + 6 * stir, at: [0, 0, 0], pitch: 0, roll: 90, yaw, hop };
  } };
  return { moves: { idle, walk, gallop, rear, fall }, ahead };
}

const BENDS = JOINTS.slice(1), D = Math.PI / 180;
/** Every bone's matrix at a moment. */
export function fishPose(b: FishBody, L: number, o: FishMoment): THREE.Matrix4[] {
  const T = (v: V3, k = 1): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(v[0] * k, v[1] * k, v[2] * k), E = (x: number, y: number, z: number, order: THREE.EulerOrder = 'YXZ'): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x * D, y * D, z * D, order));
  // The spine's pieces laid along the curve, each as long as it is; the head's own bone turns about the first bend.
  const turnTo = (dx: number, ds: number): number => -Math.atan2(dx, ds) / D, z = (s: number): number => (0.5 - s) * L;
  let x = o.bend(BENDS[0]!), s = BENDS[0]!;
  const out: THREE.Matrix4[] = [], put = (joint: number, deg: number): THREE.Matrix4 => T([x * L, 0, z(s)]).multiply(E(0, deg, 0)).multiply(T([0, 0, z(joint)], -1));
  out[0] = put(BENDS[0]!, turnTo(o.bend(BENDS[0]!) - o.bend(0.1), BENDS[0]! - 0.1));
  BENDS.forEach((j, i) => {
    const next = BENDS[i + 1] ?? 1.1, long = next - j, dx = o.bend(next) - x, a = Math.atan2(dx, long);
    out[i + 1] = put(j, turnTo(dx, long));
    x += Math.sin(a) * long, s += Math.cos(a) * long;
  });
  const hung = (from: THREE.Matrix4, at: V3, turn: THREE.Matrix4): THREE.Matrix4 => from.clone().multiply(T(at)).multiply(turn).multiply(T(at, -1));
  out[5] = hung(out[0]!, b.jaw, E(o.jaw, 0, 0));
  // Fins on the left open by turning one way, on the right the other.
  o.breast.forEach((q, i) => { const k = i ? -1 : 1; out[6 + i] = hung(out[0]!, b.fins[i]!, E(q.twist, -k * q.open, k * q.lift)); });
  // A belly fin's root goes where the skin round it goes, which two pieces of the spine may share.
  o.belly.forEach((q, i) => {
    const k = i ? -1 : 1, p = b.fins[2 + i]!, at = new THREE.Vector3(), turn = new THREE.Quaternion();
    let sum = 0;
    for (const [bone, w] of b.spine(p)) { at.addScaledVector(new THREE.Vector3(...p).applyMatrix4(out[bone]!), w); sum += w; turn.slerp(new THREE.Quaternion().setFromRotationMatrix(out[bone]!), w / sum); }
    out[8 + i] = T([at.x, at.y, at.z]).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(E(q.twist, -k * q.open, k * q.lift)).multiply(T(p, -1));
  });
  const all = T(o.at).multiply(E(-o.pitch, o.yaw, o.roll));
  return out.map((m) => all.clone().multiply(m));
}

export function fishBake(name: string): Moving {
  const b = buildFish(FISH[name]!), L = FISH[name]!.size, moves = fishMoves(name, b).moves as unknown as Moving['moves'], ids = Array.from({ length: b.baked.positions.length / 3 }, (_, i) => i);
  const made = { baked: b.baked, figure: b.figure, bones: FISH_BONES } as unknown as Moving['made'];
  const { frames, clips, miss } = bakeMoves(made, moves, SLOTS, (_, o: FishMoment) => {
    const ms = fishPose(b, L, o);
    if (o.hop !== undefined) { const up = o.hop - lowest(b.baked, ids, ms); for (const m of ms) m.elements[13]! += up; }
    return { ms, miss: 0 } as never;
  });
  const limb = (n: string): string => n;
  return {
    made, moves, miss, baked: { ...b.baked, frames, clips } as Baked, size: L, skins: new Set(['body']), limb, jerk: 0.1 * L, feet: {}, soleOf: () => [0, 0, 0], blade: (n, p) => /^(breast|belly) fin$/.test(n) && !b.figure.stems.has(cornerKey(p)), swims: new Set(['idle', 'walk', 'gallop', 'rear']),
    crease: (p, q) => Math.abs(FISH_BONES.indexOf(p) - FISH_BONES.indexOf(q)) === 1,
  };
}

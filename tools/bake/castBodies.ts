// The crowd cast built in code (4b part 2, owner: "build the rest of the cast from three.js too",
// "variants that would be better than downloaded"), in the general's style, from the shared
// body kit (tools/bake/bodyKit.ts). Colours in T(...) are picked per person at draw time
// (src/render/castLooks.ts); knights' crest colours come from the player's crest.

import * as THREE from 'three';
import { Body, type BodyPiece } from './bodyKit.ts';
import { SLOT, T, type BodyFrame, type RGB } from './gear.ts';

export type CastBody = 'reaver' | 'brute' | 'scout' | 'chief' | 'knight' | 'sergeant' | 'captain' | 'man' | 'woman' | 'old' | 'girl';

const A = (shade = 1) => T(SLOT.clothA, shade);
const B2 = (shade = 1) => T(SLOT.clothB, shade);
const HAIR = (shade = 1) => T(SLOT.hair, shade);
const SKIN = (shade = 1) => T(SLOT.skin, shade);
const FIELD = (shade = 1) => T(SLOT.field, shade);
const CHARGE = (shade = 1) => T(SLOT.charge, shade);

const LEATHER: RGB = [62, 42, 26];
const LEATHER_D: RGB = [40, 28, 18];
const IRON: RGB = [96, 98, 104];
const IRON_D: RGB = [62, 64, 70];
const STEEL: RGB = [176, 182, 192];
const STEEL_D: RGB = [110, 116, 126];
const MAIL: RGB = [120, 124, 132];
const FUR: RGB = [92, 72, 52];
const FUR_D: RGB = [58, 44, 32];
const BONE: RGB = [222, 212, 186];
const GOLD: RGB = [206, 164, 66];
const STRAW: RGB = [208, 176, 104];

export function buildCastBody(kind: CastBody, f: BodyFrame): BodyPiece[] {
  const b = new Body(f);
  BUILD[kind](b);
  return b.out;
}

const BUILD: Record<CastBody, (b: Body) => void> = {
  /** The hooded reaver: dark hood and shoulder mantle, a tunic, leg wraps, leather bracers. */
  reaver(b) {
    b.legs({ thigh: B2(0.55), shin: B2(0.75) }, { calf: [0.054, 0.044] });
    b.boots(LEATHER_D, { top: 0.55, cuff: B2(0.6) });
    b.torso({ chest: A(), belly: A(0.92), hips: A(0.85) });
    b.skirt(A(0.9), A(0.45), { len: 0.3, flare: 1.32, hem: A(0.65) });
    b.belt(LEATHER, IRON, { pouch: LEATHER_D });
    b.arms({ upper: A(), lower: A(0.85), cuff: LEATHER });
    b.hand('l', SKIN(0.9));
    b.hand('r', SKIN(0.9));
    b.head(SKIN(0.72), { brow: HAIR(0.8) });
    b.beard('stubble', HAIR(0.8));
    b.mantle(B2(), B2(0.45), { r1: 0.31, drop: 0.24, ragged: 0.03, depth: 0.82 });
    b.hood(B2(), B2(0.35));
  },
  /** The brute: bare arms, a fur mantle, a leather jerkin, shaggy hair and a full beard, a great axe. */
  brute(b) {
    b.legs({ thigh: B2(0.6), shin: FUR_D }, { thigh: [0.084, 0.064], calf: [0.06, 0.048] });
    b.boots(FUR_D, { top: 0.4, cuff: FUR, r: 0.064, wide: 1.1 });
    b.torso({ chest: LEATHER, belly: LEATHER, hips: B2(0.6) }, { chest: [0.205, 0.175], belly: 0.172, hips: 0.172, depth: 0.78 });
    b.skirt(B2(0.6), B2(0.3), { len: 0.26, flare: 1.3, top: 0.185 });
    b.belt(LEATHER_D, IRON, { r: 0.182, pouch: LEATHER });
    b.arms({ upper: SKIN(), lower: SKIN(0.95), cuff: LEATHER_D }, { upper: [0.064, 0.054], lower: [0.052, 0.043], shoulder: 0.078 });
    b.hand('l', SKIN());
    b.hand('r', SKIN());
    b.head(SKIN(), { brow: HAIR(), jaw: 1.1 });
    b.hair('long', HAIR());
    b.beard('full', HAIR());
    b.mantle(FUR, FUR_D, { r0: 0.13, r1: 0.3, drop: 0.17, ragged: 0.05, depth: 0.82 });
  },
  /** The scout: a leather cap, quilted gambeson, gloves, a long knife. */
  scout(b) {
    b.legs({ thigh: B2(0.7), shin: B2(0.7) }, { thigh: [0.074, 0.058], calf: [0.052, 0.042] });
    b.boots(LEATHER, { top: 0.3, cuff: LEATHER_D, r: 0.056 });
    b.torso({ chest: A(), belly: A(0.92), hips: A(0.88) }, { chest: [0.185, 0.158] });
    b.tag = 'torso';
    quilting(b, A(0.7));
    b.skirt(A(0.92), A(0.45), { len: 0.24, flare: 1.25, hem: A(0.7) });
    b.belt(LEATHER_D, IRON, { pouch: LEATHER });
    b.arms({ upper: A(), lower: A(0.9), cuff: LEATHER_D });
    b.hand('l', LEATHER_D);
    b.hand('r', LEATHER_D);
    b.head(SKIN(), { brow: HAIR() });
    b.hair('cropped', HAIR());
    b.beard('stubble', HAIR(0.85));
    leatherCap(b);
    // A scarf round the neck.
    b.tag = 'scarf';
    b.piece('neck_01', b.at(b.J('neck_01')), (k) => k.add(new THREE.TorusGeometry(0.075 * b.s, 0.03 * b.s, 5, 10), B2(), new THREE.Matrix4().makeTranslation(0, -0.01 * b.s, 0.005 * b.s).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))));
  },
  /** The chieftain: horned helm, mail shirt, fur mantle, a cloak, gold arm rings, long beard and braids. */
  chief(b) {
    b.legs({ thigh: B2(0.6), shin: FUR_D }, { thigh: [0.082, 0.062], calf: [0.058, 0.046] });
    b.boots(LEATHER_D, { top: 0.45, cuff: FUR, r: 0.062, wide: 1.05 });
    b.torso({ chest: MAIL, belly: MAIL, hips: MAIL }, { chest: [0.2, 0.172], belly: 0.168, hips: 0.17 });
    b.skirt(MAIL, IRON_D, { len: 0.34, flare: 1.28, top: 0.18, hem: IRON_D });
    b.belt(LEATHER_D, GOLD, { r: 0.18 });
    b.arms({ upper: MAIL, lower: SKIN(), cuff: GOLD }, { upper: [0.062, 0.054], lower: [0.05, 0.042] });
    b.hand('l', SKIN());
    b.hand('r', SKIN());
    b.head(SKIN(), { brow: HAIR() });
    b.hair('long', HAIR());
    b.beard('long', HAIR());
    braids(b, HAIR());
    hornedHelm(b);
    b.cloak(A(), A(0.5), { len: 1.0, width: 1.05 });
    b.mantle(FUR, FUR_D, { r0: 0.13, r1: 0.33, drop: 0.22, ragged: 0.05, depth: 0.82 });
  },
  /** Plate and a great helm, the crest's tabard. */
  knight(b) {
    plateBody(b);
    b.skirt(FIELD(), FIELD(0.5), { len: 0.36, flare: 1.22, top: 0.19, hem: CHARGE(), name: 'surcoat' });
    tabardChest(b);
    greatHelm(b, false);
  },
  /** Mail and an open nasal helm over a coif: the face shows. The crest's surcoat. */
  sergeant(b) {
    b.legs({ thigh: MAIL, shin: MAIL, knee: STEEL_D }, { thigh: [0.08, 0.062], calf: [0.057, 0.046] });
    b.boots(LEATHER, { top: 0.35, cuff: LEATHER_D });
    b.torso({ chest: MAIL, belly: MAIL, hips: MAIL }, { chest: [0.195, 0.168] });
    b.skirt(MAIL, IRON_D, { len: 0.4, flare: 1.25, top: 0.18 });
    b.skirt(FIELD(), FIELD(0.5), { len: 0.32, flare: 1.24, top: 0.192, hem: CHARGE(), name: 'surcoat', y0: 0.07 });
    b.belt(LEATHER_D, STEEL_D, { r: 0.182 });
    tabardChest(b);
    b.arms({ upper: MAIL, lower: MAIL, elbow: STEEL_D, cuff: LEATHER_D }, { upper: [0.06, 0.052], lower: [0.05, 0.042] });
    b.hand('l', LEATHER_D);
    b.hand('r', LEATHER_D);
    b.head(SKIN(), { brow: HAIR() });
    b.beard('moustache', HAIR());
    b.hood(MAIL, IRON_D, { scale: 0.94 }); // the mail coif
    b.tag = 'hood';
    nasalHelm(b);
  },
  /** The captain: plate, a great helm with a plume, a cloak in the crest's colours. */
  captain(b) {
    plateBody(b);
    b.skirt(FIELD(), FIELD(0.5), { len: 0.4, flare: 1.24, top: 0.19, hem: CHARGE(), name: 'surcoat' });
    tabardChest(b);
    greatHelm(b, true);
    b.cloak(FIELD(0.85), CHARGE(0.8), { len: 1.12, collar: CHARGE(), clasp: GOLD });
  },
  /** The townsman: a belted tunic, hose, a straw hat, hair and a beard. */
  man(b) {
    b.legs({ thigh: B2(0.75), shin: B2(0.75) }, { thigh: [0.074, 0.058], calf: [0.052, 0.042] });
    b.boots(LEATHER, { top: 0.6, r: 0.054 });
    b.torso({ chest: A(), belly: A(0.95), hips: A(0.9) }, { chest: [0.183, 0.158] });
    b.skirt(A(0.95), A(0.5), { len: 0.3, flare: 1.3, hem: A(0.8) });
    b.belt(LEATHER, IRON, { pouch: LEATHER_D });
    b.arms({ upper: A(), lower: A(0.95) });
    b.hand('l', SKIN());
    b.hand('r', SKIN());
    b.head(SKIN(), { brow: HAIR() });
    b.hair('short', HAIR());
    b.beard('full', HAIR());
    strawHat(b);
  },
  /** The townswoman: a long dress, an apron, a bun. */
  woman(b) {
    b.legs({ thigh: A(0.7), shin: A(0.7) }, { thigh: [0.07, 0.054], calf: [0.048, 0.04], from: 0.4 });
    b.boots(LEATHER_D, { top: 0.8, r: 0.048, wide: 0.9 });
    b.torso({ chest: A(), belly: A(0.95), hips: A(0.95) }, { chest: [0.172, 0.15], belly: 0.148, hips: 0.165 });
    b.skirt(A(0.95), A(0.45), { len: 0.76, flare: 1.55, top: 0.17, hem: A(0.75), rows: 5 });
    b.skirt(B2(), B2(0.6), { len: 0.55, flare: 1.42, top: 0.178, arc: 1.7, name: 'apron', y0: 0.07 });
    b.belt(B2(0.9), B2(0.9), { r: 0.16 });
    b.arms({ upper: A(), lower: A(0.95) }, { upper: [0.052, 0.045], lower: [0.044, 0.037], shoulder: 0.064 });
    b.hand('l', SKIN());
    b.hand('r', SKIN());
    b.head(SKIN(), { brow: HAIR(), jaw: 0.9, nose: 0.85 });
    b.hair('bun', HAIR());
  },
  /** The old man: stooped, a long robe and hood down on the shoulders, a fringe and a long white beard. */
  old(b) {
    b.legs({ thigh: B2(0.7), shin: B2(0.7) }, { thigh: [0.07, 0.055], calf: [0.05, 0.04], from: 0.15 });
    b.boots(LEATHER_D, { top: 0.7, r: 0.052 });
    b.torso({ chest: A(), belly: A(0.95), hips: A(0.9) }, { chest: [0.178, 0.158] });
    b.skirt(A(0.92), A(0.45), { len: 0.62, flare: 1.45, hem: A(0.75), rows: 5 });
    b.belt(B2(0.6), B2(0.6), { r: 0.17 });
    b.arms({ upper: A(), lower: A(0.95) }, { upper: [0.056, 0.048], lower: [0.048, 0.04] });
    b.hand('l', SKIN(0.95));
    b.hand('r', SKIN(0.95));
    b.head(SKIN(0.95), { brow: HAIR() });
    b.hair('fringe', HAIR());
    b.beard('long', HAIR());
    b.mantle(B2(), B2(0.5), { r1: 0.27, drop: 0.2, depth: 0.8 }); // the hood, down
  },
  /** The young woman: a headscarf, a kirtle with sleeves rolled to the elbow. */
  girl(b) {
    b.legs({ thigh: A(0.7), shin: A(0.7) }, { thigh: [0.068, 0.053], calf: [0.047, 0.039], from: 0.4 });
    b.boots(LEATHER, { top: 0.82, r: 0.047, wide: 0.9 });
    b.torso({ chest: A(), belly: A(0.95), hips: A(0.95) }, { chest: [0.168, 0.148], belly: 0.145, hips: 0.162 });
    b.skirt(A(0.95), A(0.45), { len: 0.74, flare: 1.5, top: 0.168, hem: B2(0.8), rows: 5 });
    b.belt(B2(), B2(), { r: 0.155 });
    b.arms({ upper: A(), lower: SKIN(), cuff: A(0.85) }, { upper: [0.052, 0.046], lower: [0.04, 0.034], shoulder: 0.062 });
    b.hand('l', SKIN());
    b.hand('r', SKIN());
    b.head(SKIN(), { brow: HAIR(), jaw: 0.88, nose: 0.8 });
    b.hood(B2(), B2(0.55), { scale: 0.9 }); // the headscarf
    b.tag = 'hood';
    b.piece('Head', b.at(b.skull().o), (k) => k.add(new THREE.IcosahedronGeometry(0.035 * b.s, 0), B2(0.9), new THREE.Matrix4().makeTranslation(0, -0.04 * b.s, -0.15 * b.s))); // the knot
  },
};


// ---------- shared pieces ----------

const M4 = (): THREE.Matrix4 => new THREE.Matrix4();
const tr = (x: number, y: number, z: number): THREE.Matrix4 => M4().makeTranslation(x, y, z);

/** Stitched bands round a quilted gambeson's chest. */
function quilting(b: Body, c: ReturnType<typeof A>): void {
  const s = b.s;
  const sp3 = b.J('spine_03');
  b.piece('spine_03', b.at(sp3), (k) => {
    for (const y of [-0.06, 0, 0.06, 0.12]) k.add(new THREE.CylinderGeometry(0.183 * s - y * 0.12 * s, 0.183 * s - y * 0.12 * s, 0.008 * s, 10, 1, true), c, tr(0, y * s, 0).multiply(M4().makeScale(1.01, 1, 0.73)));
  });
}

/** Steel plate: legs, arms, pauldrons and gauntlets (the general's harness, in plain steel). */
function plateBody(b: Body): void {
  const s = b.s;
  b.legs({ thigh: STEEL, shin: STEEL, knee: STEEL_D }, { thigh: [0.086, 0.066], calf: [0.062, 0.048], knee: 0.064 });
  b.boots(STEEL_D, { top: 0.82, r: 0.052, sole: IRON_D });
  b.torso({ chest: STEEL, belly: STEEL, hips: MAIL }, { chest: [0.2, 0.17], belly: 0.165, hips: 0.172 });
  b.belt(LEATHER_D, STEEL_D, { r: 0.178 });
  b.arms({ upper: STEEL, lower: STEEL, elbow: STEEL_D, shoulder: STEEL_D, cuff: STEEL_D }, { upper: [0.062, 0.055], lower: [0.054, 0.046], shoulder: 0.07 });
  b.tag = 'arms';
  for (const side of ['l', 'r'] as const) {
    const sh = b.J(`upperarm_${side}`);
    const outDir = b.outward(side);
    b.piece(`upperarm_${side}`, frameMat(new THREE.Vector3().crossVectors(outDir, b.fwd).normalize(), outDir, b.fwd, sh.clone().addScaledVector(b.up, 0.02 * s)), (k) => {
      k.add(new THREE.SphereGeometry(0.115 * s, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), STEEL, M4().makeScale(1, 0.85, 1.05));
      k.add(new THREE.CylinderGeometry(0.118 * s, 0.118 * s, 0.022 * s, 8, 1), CHARGE(0.85), tr(0, -0.005 * s, 0).multiply(M4().makeScale(1, 1, 1.05)));
    });
  }
  b.hand('l', STEEL_D, { plate: STEEL_D, knuckle: STEEL });
  b.hand('r', STEEL_D, { plate: STEEL_D, knuckle: STEEL });
  b.tag = 'neck';
  b.piece('neck_01', b.at(b.J('neck_01')), (k) => k.add(new THREE.CylinderGeometry(0.075 * s, 0.11 * s, 0.1 * s, 10, 1), STEEL_D, tr(0, 0.01 * s, 0)));
}

/** The crest on the chest and back: the field with the charge's cross. */
function tabardChest(b: Body): void {
  const s = b.s;
  const sp3 = b.J('spine_03');
  const chestH = b.J('neck_01').sub(sp3).dot(b.up) + 0.06 * s;
  b.tag = 'tabard';
  b.piece('spine_03', b.at(sp3), (k) => {
    const ty = chestH / 2 - 0.1 * s;
    for (const z of [1, -1]) {
      k.box(0, ty, z * 0.15 * s, 0.27 * s, chestH * 0.95, 0.012 * s, FIELD());
      k.box(0, ty + 0.01 * s, z * 0.158 * s, 0.05 * s, chestH * 0.8, 0.008 * s, CHARGE());
      k.box(0, ty + 0.06 * s, z * 0.158 * s, 0.2 * s, 0.045 * s, 0.008 * s, CHARGE());
    }
  });
}

const frameMat = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, o: THREE.Vector3): THREE.Matrix4 => M4().makeBasis(x, y, z).setPosition(o);

/** On the skull's frame (X right, Y up, Z forward, origin the skull's centre). */
function onHead(b: Body, name: string, build: (k: Parameters<Parameters<Body['piece']>[2]>[0], s: number) => void): void {
  b.tag = name;
  b.piece('Head', b.at(b.skull().o), (k) => build(k, b.s));
}

/** A great helm (flat-topped, eye slit, breaths), the crest's colours on a crest ridge or a plume. */
function greatHelm(b: Body, plume: boolean): void {
  onHead(b, 'helm', (k, s) => {
    const r = 0.125 * s;
    const y0 = -0.14 * s;
    const y1 = 0.1 * s;
    k.add(new THREE.CylinderGeometry(r, r * 1.04, y1 - y0, 10, 1), STEEL, tr(0, (y0 + y1) / 2, 0.005 * s).multiply(M4().makeScale(1, 1, 1.1)));
    k.add(new THREE.SphereGeometry(r, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), STEEL, tr(0, y1, 0.005 * s).multiply(M4().makeScale(1, 0.55, 1.1)));
    k.box(0, 0.015 * s, r * 1.08, r * 1.45, 0.022 * s, 0.03 * s, [24, 24, 28]);
    for (let i = 0; i < 3; i++) for (const x of [-1, 1]) k.box(x * 0.04 * s, -0.04 * s - i * 0.025 * s, r * 1.08, 0.03 * s, 0.01 * s, 0.03 * s, [24, 24, 28]);
    k.box(0, -0.02 * s, r * 1.12, 0.018 * s, 0.11 * s, 0.015 * s, CHARGE()); // cross on the face
    k.box(0, 0.015 * s, r * 1.13, 0.08 * s, 0.014 * s, 0.012 * s, CHARGE());
    k.add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.022 * s, 10, 1), STEEL_D, tr(0, y1 - 0.012 * s, 0.005 * s).multiply(M4().makeScale(1, 1, 1.1)));
    if (plume) {
      // A plume of feathers rising from the crown and falling back.
      for (let i = 0; i < 7; i++) {
        const a = -0.5 + (i / 6) * 1.8;
        k.add(new THREE.ConeGeometry(0.032 * s, 0.2 * s, 4), i % 2 ? CHARGE() : FIELD(), tr(0, y1 + 0.08 * s + Math.cos(a) * 0.05 * s, -Math.sin(a) * 0.1 * s).multiply(M4().makeRotationX(-a - 0.3)));
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const a = -0.8 + (i / 4) * 1.9;
        k.box(0, y1 + 0.03 * s + Math.cos(a) * 0.08 * s, Math.sin(a) * 0.12 * s - 0.01 * s, 0.028 * s, 0.06 * s, 0.055 * s, i % 2 ? CHARGE() : FIELD());
      }
    }
  });
}

/** A conical nasal helm with a rim and a nose guard. */
function nasalHelm(b: Body): void {
  onHead(b, 'helm', (k, s) => {
    k.add(new THREE.ConeGeometry(0.14 * s, 0.13 * s, 8), STEEL, tr(0, 0.135 * s, -0.005 * s).multiply(M4().makeScale(1, 1, 1.08)));
    k.add(new THREE.CylinderGeometry(0.142 * s, 0.142 * s, 0.035 * s, 8, 1), STEEL_D, tr(0, 0.07 * s, -0.005 * s).multiply(M4().makeScale(1, 1, 1.08)));
    k.box(0, 0.025 * s, 0.155 * s, 0.022 * s, 0.085 * s, 0.014 * s, STEEL_D);
  });
}

/** The chieftain's helm: an iron cap with a brow band, a nose guard and two curving horns. */
function hornedHelm(b: Body): void {
  onHead(b, 'helm', (k, s) => {
    k.add(new THREE.SphereGeometry(0.128 * s, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), IRON, tr(0, 0.04 * s, 0).multiply(M4().makeScale(0.95, 1.05, 1.08)));
    k.add(new THREE.CylinderGeometry(0.124 * s, 0.124 * s, 0.035 * s, 10, 1), IRON_D, tr(0, 0.045 * s, 0).multiply(M4().makeScale(0.96, 1, 1.09)));
    k.box(0, 0.0, 0.14 * s, 0.022 * s, 0.08 * s, 0.014 * s, IRON_D);
    for (const x of [-1, 1]) {
      // Three tapering segments, out from the temple, then up and forward.
      let p = new THREE.Vector3(x * 0.115 * s, 0.09 * s, 0.01 * s);
      const dirs = [new THREE.Vector3(x, 0.35, 0.05), new THREE.Vector3(x * 0.6, 0.9, 0.2), new THREE.Vector3(x * 0.1, 1, 0.45)];
      dirs.forEach((d, i) => {
        const len = [0.07, 0.07, 0.06][i]! * s;
        const r0 = [0.03, 0.022, 0.014][i]! * s;
        const dn = d.clone().normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dn);
        const geo = i === 2 ? new THREE.ConeGeometry(r0, len, 5) : new THREE.CylinderGeometry(r0 * 0.75, r0, len, 5);
        k.add(geo, BONE, M4().compose(p.clone().addScaledVector(dn, len / 2), q, new THREE.Vector3(1, 1, 1)));
        p = p.clone().addScaledVector(dn, len * 0.92);
      });
    }
  });
}

/** A leather cap with a rim and ear flaps. */
function leatherCap(b: Body): void {
  onHead(b, 'hat', (k, s) => {
    k.add(new THREE.SphereGeometry(0.112 * s, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), B2(0.9), tr(0, 0.02 * s, -0.004 * s).multiply(M4().makeScale(0.96, 1.02, 1.06)));
    k.add(new THREE.CylinderGeometry(0.114 * s, 0.116 * s, 0.03 * s, 10, 1), B2(0.7), tr(0, 0.02 * s, -0.004 * s).multiply(M4().makeScale(0.97, 1, 1.07)));
    for (const x of [-1, 1]) k.box(x * 0.1 * s, -0.025 * s, -0.01 * s, 0.02 * s, 0.08 * s, 0.07 * s, B2(0.8));
  });
}

/** A wide straw hat. */
function strawHat(b: Body): void {
  onHead(b, 'hat', (k, s) => {
    k.add(new THREE.CylinderGeometry(0.2 * s, 0.2 * s, 0.014 * s, 12, 1), STRAW, tr(0, 0.07 * s, 0));
    k.add(new THREE.CylinderGeometry(0.085 * s, 0.106 * s, 0.085 * s, 10, 1), STRAW, tr(0, 0.11 * s, 0));
    k.add(new THREE.CylinderGeometry(0.104 * s, 0.107 * s, 0.022 * s, 10, 1), A(0.6), tr(0, 0.085 * s, 0));
  });
}

/** Two braids hanging at the sides of the head. */
function braids(b: Body, c: ReturnType<typeof HAIR>): void {
  onHead(b, 'hair', (k, s) => {
    for (const x of [-1, 1]) for (let i = 0; i < 3; i++) k.add(new THREE.IcosahedronGeometry(0.022 * s, 0), c, tr(x * 0.085 * s, -0.08 * s - i * 0.04 * s, 0.04 * s));
  });
}

// Army look study: the fighters. `buildFighter` puts one together in the bind pose with all he
// carries; `rollFighter` picks hair, skin, clothes, helm and weapon from a seed. Raiders wear
// dark hide, fur and rust red; soldiers the town's crest over mail or padded cloth; the general
// has one fixed look.

import { clamp, dot, hex, lerp, mad, norm, plain, rng, shade, slot, smooth, sub, type Col, type Frame, type V3 } from '../mesh.ts';
import { buildBeard, buildHair, Head, type BeardStyle, type Face, type HairStyle } from '../head.ts';
import { dye } from '../villager.ts';
import { brim, BRASS, BRIGHT, cowl, dome, Fig, GOLD, GOLD_D, IRON, IRON_D, LEATHER, LEATHER_D, MAIL, MAIL_D, mask, nasal, onDome, ringmail, STEEL, STEEL_D, warpaint, wolf, type Dome } from './figure.ts';
import { dressLord, type LordName } from './lords.ts';
import { buildHand, gripFrame, type HandLook } from './hand.ts';
import { finishRig, HANG, HEAD, NECK, RIDE, RigMesh, TORSO, type Rigged, type SkinFn } from './skin.ts';
import { arrowFrame, buildHeld, buildQuiver, buildShield, DRAWN, FAR, HOLD, quiverFrame, shieldFrame, STRING_X, type Held, type Shield } from './weapons.ts';

export type Role = 'reaver' | 'scout' | 'brute' | 'chief' | 'knight' | 'sergeant' | 'captain' | 'spearman' | 'archer' | 'general';
export interface Fighter {
  role: Role;
  seed: number;
  /** Which outfit of the role. */
  kit: number;
  right: Held | null;
  /** Left hand: a torch, a bow, a shield or nothing. */
  left: Held | null;
  shield: Shield | null;
  quiver: boolean;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: BeardStyle;
  /** Cloth A and B. */
  a: string;
  b: string;
  girth: number;
  height: number;
  face: Face;
  /** 34: a warlord: his own clothes and head (lords.ts) on a chief's frame. */
  lord?: LordName;
  /** Dressed for the saddle: his skirts are split over the thighs. */
  mounted?: boolean;
  /** His lance's pennon, radians back along the shaft (lowered in the charge). */
  fly?: number;
}

const FAIR = ['#b08a52', '#c2a068', '#8f6a3c', '#a07844'], RED = ['#93451f', '#a3582c', '#7c3a1f'], BROWN = ['#4d3220', '#5f4029', '#3b271b', '#6d4c30'], DARK = ['#241914', '#2e2019', '#1b1411'], GREY = ['#a8a196', '#8b857b'];
const SKINS: [string, number, [string[], number][]][] = [
  ['#ecc4a6', 22, [[FAIR, 4], [RED, 2.4], [BROWN, 4]]], ['#e4b794', 26, [[FAIR, 3], [RED, 1], [BROWN, 6], [DARK, 1]]], ['#e0a888', 16, [[FAIR, 2.5], [RED, 1.6], [BROWN, 5]]], ['#d6a27a', 14, [[FAIR, 1.2], [BROWN, 6], [DARK, 1.5]]],
  ['#c98f68', 9, [[BROWN, 4], [DARK, 2]]], ['#b9825a', 7, [[DARK, 5], [BROWN, 2]]], ['#8f5f40', 3, [[DARK, 1]]], ['#6a432e', 2, [[DARK, 1]]],
];
/** Raiders' cloth and hide: [main, second]. */
const RAID: [string, string][] = [['#4a382a', '#7d3324'], ['#3a332e', '#863a26'], ['#54402c', '#5c2a22'], ['#453a32', '#8a4a2a'], ['#33302e', '#74302a'], ['#5a4632', '#40362c']];
const FUR = ['#75685a', '#5a4a3b', '#94866f', '#453b33', '#83715b'];
/** Under the crest: hose and padding. */
const TOWN: [string, string][] = [['#a89878', '#4c4a48'], ['#8f8671', '#3f4a5c'], ['#b3a78c', '#5a4a3a'], ['#9a8c70', '#44403c']];

export function rollFighter(role: Role, seed: number, force: Partial<Fighter> = {}): Fighter {
  const r = rng(seed * 6007 + role.length * 331 + role.charCodeAt(0) * 17);
  for (let i = 0; i < 5; i++) r();
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const wp = <T,>(l: [T, number][]): T => { let x = r() * l.reduce((n, e) => n + e[1], 0); for (const [v, w] of l) if ((x -= w) <= 0) return v; return l[0]![0]; };
  const raider = ['reaver', 'scout', 'brute', 'chief'].includes(role);
  const sk = wp(SKINS.map((s) => [s, s[1]] as [(typeof SKINS)[0], number]));
  const old = !raider && role !== 'general' ? r() < 0.12 : r() < 0.08;
  const hair = old ? pick(GREY) : pick(wp(sk[2]));
  const v = (k: number): number => 1 + (r() - 0.5) * 2 * k;
  const face: Face = { jaw: 1.05 * v(0.08), chin: 1.05 * v(0.25), nose: v(0.09), noseW: 1.05 * v(0.14), brow: (raider ? 1.35 : 1.1) * v(0.25), cheek: v(0.3), gaunt: r() * (raider ? 0.8 : 0.45), wide: v(0.03), lips: 0.88, hook: r() < 0.3 ? 1 : 0, eye: 1.02, soft: 0.05 };
  const kit = Math.floor(r() * 3);
  const [a, b] = pick(raider ? RAID : TOWN);
  const girth = { reaver: 0.95 + r() * 0.12, scout: 0.88 + r() * 0.05, brute: 1.2 + r() * 0.06, chief: 1.1, knight: 0.96 + r() * 0.1, sergeant: 1.0 + r() * 0.13, captain: 1.0, spearman: 0.94 + r() * 0.13, archer: 0.9 + r() * 0.1, general: 1.04 }[role];
  const f: Fighter = {
    role, seed, kit, skin: sk[0], hair, a, b, girth, face, quiver: role === 'archer',
    height: { reaver: 1, scout: 0.965, brute: 1.05, chief: 1.1, knight: 1, sergeant: 1, captain: 1.02, spearman: 1, archer: 0.985, general: 1.03 }[role] * v(role === 'general' ? 0 : 0.02),
    hairStyle: wp(raider ? [['shoulder', 4], ['tied', 2], ['crop', 2], ['balding', 1.2], ['short', 1.5]] : [['short', 4], ['crop', 3], ['bowl', 2]] as [HairStyle, number][]),
    beard: wp(role === 'brute' || role === 'chief' ? [['long', 2], ['full', 2]] : raider ? [['full', 4], ['short', 2.5], ['stubble', 1.5], ['long', 1.2], ['moustache', 1]] : role === 'sergeant' ? [['moustache', 4], ['full', 1.5], ['short', 1]] : [['stubble', 3], ['none', 2], ['short', 2.5], ['moustache', 1.2], ['full', 1]] as [BeardStyle, number][]),
    right: ({ reaver: pick(['axe', 'axe-broad', 'axe-hook'] as const), scout: pick(['seax', 'cleaver'] as const), brute: 'greataxe', chief: 'axe-broad', knight: 'sword', sergeant: 'sword', captain: 'sword-fine', spearman: 'spear', archer: null, general: 'general-sword' } as Record<Role, Held | null>)[role],
    left: role === 'archer' ? 'bow' : (role === 'reaver' || role === 'scout') && r() < 0.35 ? 'torch' : null,
    shield: ({ chief: 'round-chief', knight: 'cross', sergeant: 'pale', captain: 'fine', spearman: 'chevron', general: 'general' } as Partial<Record<Role, Shield>>)[role] ?? null,
  };
  return { ...f, ...force };
}

/** The colour each tint slot takes on this fighter (src/render/crowd.ts): cloth A and B, hair, skin, the crest's field and charge. */
export function tintsOf(f: Fighter): V3[] {
  const raider = ['reaver', 'scout', 'brute', 'chief'].includes(f.role);
  return [[1, 1, 1], dye(f.a, raider ? 0.3 : 0.12), dye(f.b, raider ? 0.36 : 0.12), dye(f.hair, 0.16), dye(f.skin, hex(f.skin)[1] < 0.3 ? 0.24 : 0.12), raider ? dye(f.b, 0.36) : dye('#22408c', 0.2), raider ? dye(f.a, 0.3) : dye('#dec460', 0.15)];
}

/** Radius of a loose empty hand's hold. */
const LOOSE = 0.017;
const TWO = new Set(['greataxe', 'glaive', 'warhammer', 'general-axe', 'general-crossbow']);
export const GRIP = (f: Fighter, s: number): number => { const h = s < 0 ? f.right : f.shield ? 'sword' : f.right && TWO.has(f.right) ? f.right : f.left; return h ? HOLD[h] : LOOSE; };

export function buildFighter(f: Fighter, o: { dirs?: number; nock?: V3; arrow?: boolean; /** His two-handed axe on the shoulder: the left hand is free. */ one?: boolean; /** For the game's files: torch, bowstring, limbs and arrow on bones of their own. */ rig?: boolean; /** Keep what clothes cover: the far body folds, and holes would show. */ whole?: boolean } = {}): Rigged {
  const m = new RigMesh();
  m.under = f.role === 'chief' || f.role === 'captain' || f.role === 'general' ? /^(skirt|leg|body)$/ : f.role === 'brute' ? (f.kit === 2 ? /^(skirt|leg|body|mantle)$/ : /^(mantle|body)$/) : /^body$/;
  if (o.whole) m.under = /^(body|leg|neck|mantle|arm_[lr])$/;
  const r = rng(f.seed * 97 + f.role.length * 13 + 3);
  for (let i = 0; i < 3; i++) r();
  const A = slot(1), B = slot(2), H = slot(3), S = slot(4), CR = slot(5), CH = slot(6);
  const role = f.role, kit = f.kit;
  const raider = ['reaver', 'scout', 'brute', 'chief'].includes(role);
  /** The game's axemen and scouts light a torch at night; bowmen, slingers and horsemen have their hands full. */
  const lights = !!o.rig && (role === 'reaver' || role === 'scout') && !f.quiver && f.right !== 'sling' && !f.mounted;
  const hem = { reaver: 0.62, scout: 0.76, brute: 0.6, chief: 0.55, knight: 0.55, sergeant: 0.62, captain: 0.53, spearman: 0.63, archer: 0.7, general: 0.6 }[role];
  const fig = new Fig(m, { woman: f.lord === 'widow', girth: f.girth, belly: role === 'brute' ? 0.45 : 0, shoulders: { brute: 1.1, chief: 1.06, scout: 0.96, archer: 0.98, general: 1.05 }[role as 'brute'] ?? 1.02, stoop: 0, weight: 0 }, { hem, flare: role === 'scout' ? 0.7 : 0.85, folds: raider ? 0.6 : 0.75 }, r);
  const leather = plain(['#5b3a26', '#6b4a2f', '#4a3022'][Math.floor(r() * 3)]!), leatherD = plain('#33231a');
  const fur = plain(FUR[Math.floor(r() * 5)]!), linen = plain('#b9ab8c');
  const ragged = Array.from({ length: 24 }, () => r());
  const h = new Head(f.face);
  const face = (t: { stubble?: number; ears?: boolean; hair?: HairStyle | null; beard?: BeardStyle | null; flat?: number; eyes?: boolean }): void => {
    fig.inHead(() => {
      h.build(m, S, H, { stubble: t.stubble ?? (f.beard === 'none' ? 0.15 : 0.6), ears: t.ears ?? true, lash: false, browW: 1.12, age: 1 });
      if (t.flat !== undefined) h.flat = t.flat;
      if (t.hair !== null) buildHair(h, m, t.hair ?? f.hairStyle, H, r);
      if (t.beard !== null) buildBeard(h, m, t.beard ?? f.beard, H, r);
    }, { skin: (p) => (p[1] < 1.5 ? HANG(p) : HEAD(p)) });
  };
  const inHead = (go: () => void, skin = HEAD, kind = 'helm'): void => fig.inHead(go, { kind, skin });
  const hands = (look: (s: number) => HandLook): void => {
    for (const s of [1, -1]) {
      const holds = s < 0 ? f.right : f.left ?? (o.one ? null : f.right && TWO.has(f.right) ? f.right : null);
      const fist = holds || (s > 0 && f.shield) || (f.quiver && role !== 'general' && s < 0) || (o.rig && f.quiver);
      const lit = lights && s > 0, string = s < 0 && (o.arrow || (o.rig && f.quiver));
      const far = s > 0 && f.right ? FAR[f.right] : undefined;
      if (far) { buildHand(m, s, { ...look(s), cup: { aslant: far.aslant, half: 0.0195 } }, far.r); continue; }
      buildHand(m, s, look(s), string ? DRAWN : lit ? HOLD.torch : fist ? GRIP(f, s) : LOOSE, fist || lit ? 0 : 0.35);
    }
  };
  const bare = (): HandLook => ({ skin: S, bare: true });
  const glove = (c: Col, plate?: Col): HandLook => ({ skin: c, bare: false, k: 1.08, plate });

  if (f.lord) dressLord(f.lord, { fig, m, h, r, skin: plain(f.skin), hair: plain(f.hair), mounted: !!f.mounted, inHead, hands, glove });
  else if (raider) {
    const boots = kit !== 1 || role === 'chief';
    fig.dressLegs(shade(role === 'scout' ? A : B, role === 'scout' ? 0.8 : 0.5), { wraps: boots ? undefined : shade(linen, [0.66, 0.6, 0.52]), from: f.mounted ? 0.12 : 0.35, shoe: boots ? 'boot' : 'shoe', leather: shade(leatherD, 1.2) });
    if (role === 'reaver' && kit === 0) {
      // Leather coat, a fur collar, long sleeves.
      fig.trunk((y, a) => shade(A, 0.95 + 0.06 * Math.sin(a * 7 + y * 20)), { top: 1.44 });
      // 8: in the saddle the coat is split over the thighs, like the knights' mail.
      if (f.mounted) fig.splitTail({ yoke: 0.87, hem: 0.56, off: 0, drop: 0.13, name: 'coat', col: (v, u) => shade(leather, (1 - 0.2 * v) * (0.9 + 0.15 * ragged[Math.round(u * 23)]!)), edge: leatherD, inner: shade(leatherD, 0.6) });
      else fig.tail(hem, 0, (v, j) => shade(A, [1, 1, 0.98, 0.92, 0.82][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { vs: [0.25, 0.5, 0.75, 1], cut: (j) => 0.05 * ragged[(j * 5) % 24]! });
      if (!f.mounted) fig.tail(0.86, 0.016, (_v, j) => shade(leather, 0.8 + 0.25 * ragged[j]!), { cut: (j) => (j % 4 < 2 ? 0.0 : 0.035), name: 'coat-tail', rows: 2 });
      fig.throat(S);
      for (const s of [1, -1]) { fig.clothArm(s, A); fig.bracer(s, leather, leatherD, { from: 1.4, bare: false, off: 0.006 }); }
      fig.pelt([1.515, 1.45, 1.37, 1.30], fur, { back: 0.05 });
    } else if (role === 'reaver' && kit === 1) {
      // Bare arms, a hide vest crossed with straps, a fur kilt.
      fig.trunk((y, a) => shade(leather, 0.92 + 0.08 * Math.sin(a * 5 + y * 26)), { low: 0.085, edge: fur, off: 0.009 });
      fig.tuck = 0.12;
      if (f.mounted) fig.splitTail({ yoke: 0.87, hem: 0.62, off: 0.004, drop: 0.12, name: 'kilt', col: (v, u) => shade(fur, 0.65 + 0.6 * ragged[(Math.round(u * 23) * 3 + Math.round(v * 9)) % 24]!), edge: shade(fur, 0.6), inner: shade(fur, 0.35) });
      else fig.tail(hem, 0, (v, j) => shade(B, [0.95, 0.95, 0.92, 0.85, 0.74][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { vs: [0.25, 0.5, 0.75, 1], cut: (j) => 0.06 * ragged[(j * 5) % 24]! });
      if (!f.mounted) fig.tail(0.84, 0.017, (v, j) => shade(fur, 0.65 + 0.6 * ragged[(j * 3 + Math.round(v * 9)) % 24]!), { cut: (j) => (j % 2 ? 0 : 0.045), name: 'kilt', rows: 3, strip: true });
      fig.throat(S, 0.12);
      for (const s of [1, -1]) { fig.bareArm(s, S); fig.bracer(s, leather, leatherD, { from: 1.3 }); }
      fig.furCuff(-1, 1.3, fur);
      fig.strapOver(1, leatherD, { off: 0.02 });
      fig.strapOver(-1, leatherD, { off: 0.0245, buckle: IRON });
      fig.spaulder(1, shade(leather, 0.8), { trim: IRON, lames: 2, size: 1.02 });
    } else if (role === 'reaver') {
      // Rust tunic under a studded jack, cloth hood or cap, one mail sleeve.
      fig.trunk((y, a) => shade(A, 0.95 + 0.06 * Math.sin(a * 6 + y * 18)), { top: 1.44 });
      fig.tail(hem, 0, (v, j) => shade(B, [1, 1, 0.97, 0.9, 0.8][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { vs: [0.25, 0.5, 0.75, 1], cut: (j) => 0.05 * ragged[(j * 5) % 24]! });
      fig.tail(0.82, 0.015, (_v, j) => shade(A, 0.9 + 0.15 * ragged[j]!), { name: 'coat-tail', rows: 2 });
      fig.on('body', TORSO);
      for (let i = 0; i < 2; i++) for (const a of [-42, -15, 15, 42]) m.part('stud', 60, true).ball(fig.torso((a * Math.PI) / 180, 1.215 - i * 0.075, 0.002), [0.009, 0.009, 0.006], IRON, 2, 5);
      fig.throat(S);
      for (const s of [1, -1]) { fig.clothArm(s, B); fig.bracer(s, leather, leatherD, { from: 1.4, bare: false }); }
      fig.mailArm(-1, 0.75, plain('#6b6d72'));
      fig.collar((v, j) => shade(B, [0.75, 0.9, 1, 0.95, 0.85][Math.round(v * 4)]! * (0.94 + 0.12 * ragged[j]!)), 1.525, 1.37, { point: 0.05, dag: 0.03, off: 0.004 });
    } else if (role === 'scout') {
      fig.trunk((y, a) => shade(A, 0.95 + 0.05 * Math.sin(a * 6 + y * 22)), { top: 1.44 });
      fig.tail(hem, 0, (v, j) => shade(A, [1, 1, 0.95, 0.85, 0.75][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { cut: (j) => 0.05 * ragged[(j * 7) % 24]!, rows: 3 });
      fig.throat(S);
      for (const s of [1, -1]) { fig.clothArm(s, kit === 1 ? shade(linen, 0.62) : A); fig.bracer(s, leather, leatherD, { from: 1.35, bare: false, off: 0.004 }); }
      fig.collar((v, j) => shade(kit === 2 ? A : B, [0.7, 0.85, 1, 0.95, 0.85][Math.round(v * 4)]! * (0.94 + 0.12 * ragged[j]!)), 1.525, 1.35, { point: 0.05, dag: kit === 0 ? 0.03 : 0, off: 0.002 });
      if (f.quiver) fig.strapOver(-1, leatherD, { off: 0.0235 });
    } else if (role === 'brute' && kit === 0) {
      // The bear: bare arms under a great fur mantle, a fur kilt.
      fig.trunk((y, a) => shade(y > 1.12 ? A : leather, y > 1.12 ? 0.92 + 0.08 * Math.sin(a * 5 + y * 24) : 0.8), { low: 0.09, edge: fur });
      fig.tail(hem, 0, (v, j) => shade(B, [0.9, 0.9, 0.88, 0.8, 0.7][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { vs: [0.25, 0.5, 0.75, 1], cut: (j) => 0.06 * ragged[(j * 5) % 24]! });
      fig.tail(0.8, 0.02, (v, j) => shade(fur, 0.6 + 0.65 * ragged[(j * 3 + Math.round(v * 9)) % 24]!), { cut: (j) => (j % 2 ? 0 : 0.05), name: 'kilt', rows: 3, strip: true });
      fig.throat(S, 0.1);
      fig.tuck = 0.34;
      for (const s of [1, -1]) { fig.bareArm(s, S); fig.bracer(s, leather, IRON_D, { from: 1.25, off: 0.007 }); }
      fig.pelt([1.52, 1.45, 1.36, 1.27], fur, { back: 0.12, open: 14 });
    } else if (role === 'brute' && kit === 1) {
      // The butcher: shaved head, bare chest crossed with straps, one iron shoulder, a long hide apron.
      fig.trunk((y, a) => { const c = Math.cos(a), chest = c > 0 ? 0.05 * Math.cos((y - 1.31) * 34) * c : 0, mid = c > 0.96 ? -0.07 : 0; return y < 1.075 ? shade(leatherD, 1.1) : shade(S, 0.95 + chest + mid); }, { low: 0.012, edge: S });
      fig.tail(hem, 0, (v, j) => shade(B, [0.8, 0.8, 0.76, 0.7, 0.6][Math.round(v * 4)]! * (0.94 + 0.1 * ragged[j]!)), { vs: [0.25, 0.5, 0.75, 1], cut: (j) => 0.05 * ragged[(j * 5) % 24]! });
      fig.tail(0.58, 0.018, (v, j) => shade(leather, (0.95 - 0.25 * v) * (0.9 + 0.2 * ragged[(j * 3 + Math.round(v * 5)) % 24]!)), { cut: (j) => { const a = Math.abs((((j + 0) / 24) * 360 + 180) % 360 - 180); return a > 50 ? 0.33 : 0.03 * ragged[j]!; }, name: 'apron', rows: 5 });
      fig.throat(S, 0.02);
      for (const s of [1, -1]) fig.bareArm(s, S);
      fig.bracer(1, IRON_D, IRON, { from: 1.2, off: 0.009 });
      fig.bracer(-1, leather, leatherD, { from: 1.45, off: 0.006 });
      fig.strapOver(1, leatherD, { off: 0.013, w: 0.024 });
      fig.strapOver(-1, leatherD, { off: 0.0175, w: 0.024, buckle: IRON });
      fig.spaulder(1, IRON, { trim: IRON_D, lames: 3, size: 1.14 });
    } else if (role === 'brute') {
      // The wolf: a wolf's head and skin down his back over dark mail.
      const dark = plain('#5b5d63');
      fig.trunk((_y, _a, k) => shade(dark, 0.9 + 0.25 * k), { top: 1.44 });
      fig.tail(hem, 0, (v, j) => (v > 0.86 ? shade(IRON_D, 1) : ringmail(dark, Math.round(v * 12) >> 1, j)), { cut: (j) => (j % 2 ? 0.0 : 0.03), rows: 5, strip: true });
      fig.tail(0.8, 0.018, (v, j) => shade(B, (1 - 0.25 * v) * (0.9 + 0.2 * ragged[(j * 3 + Math.round(v * 7)) % 24]!)), { cut: (j) => (j % 3 ? 0.05 * ragged[j]! : 0), name: 'sash', rows: 3 });
      fig.throat(S);
      for (const s of [1, -1]) { fig.bareArm(s, S); fig.mailArm(s, 0.72, dark); fig.bracer(s, leather, IRON_D, { from: 1.25, off: 0.007 }); }
      fig.drape(fur, 0.62, { fur: true, wide: 0.98 });
      fig.pelt([1.52, 1.45, 1.38], fur, { back: 0.05 });
    } else {
      // Chief: mail to the knee under a wolf pelt.
      fig.trunk((_y, _a, k) => shade(plain('#6d7077'), 0.95 + 0.2 * k), { top: 1.44 });
      fig.tail(hem, 0, (v, j) => (v > 0.86 ? shade(IRON_D, 1) : ringmail(plain('#6d7077'), Math.round(v * 12) >> 1, j)), { cut: (j) => (j % 2 ? 0.0 : 0.03), rows: 6, strip: true });
      fig.tail(0.74, 0.016, (v, j) => (v > 0.93 ? GOLD_D : shade(B, 0.95 + 0.12 * ragged[j]!)), { vs: [0, 0.3, 0.62, 0.9, 1], strip: true, cut: (j) => { const a = Math.abs(((j / 24) * 360 + 180) % 360 - 180); return a > 40 && a < 140 ? 0.24 : 0; }, name: 'sash' });
      fig.throat(S);
      for (const s of [1, -1]) { fig.clothArm(s, shade(B, 0.7), undefined, 1.86); fig.mailArm(s, 1.1, plain('#6d7077')); fig.bracer(s, leather, BRASS, { from: 1.35, bare: false, off: 0.008 }); }
      fig.drape(shade(fur, 0.8), 0.42, { fur: true, wide: 1.02 });
      fig.pelt([1.52, 1.45, 1.36, 1.28], fur, { back: 0.08 });
    }
    fig.waistBelt(role === 'chief' ? leather : leatherD, { tail: role !== 'chief', plate: role === 'brute' ? (kit === 1 ? BRASS : IRON) : role === 'chief' ? BRASS : undefined, buckle: role === 'reaver' || role === 'scout' ? IRON : undefined, pouch: role === 'scout' || kit === 2 ? leather : undefined });
    hands(() => (role === 'chief' ? glove(leatherD) : bare()));
    // ---- Heads
    if (role === 'reaver' && kit === 2) {
      face({ hair: null, ears: false });
      inHead(() => cowl(m, (i, j) => shade(B, (0.86 + 0.04 * i) * (0.95 + 0.1 * ragged[(i * 5 + j) % 24]!)), { peak: 1, inner: shade(B, 0.35) }), HANG, 'cowl');
    } else if (role === 'reaver' && kit === 0) {
      const d: Dome = { rim: (a) => 0.044 - 0.05 * Math.max(0, -Math.cos(a)), off: f.hairStyle === 'shoulder' || f.hairStyle === 'tied' ? 0.022 : 0.013, top: 0.172, cone: 0.35 };
      face({ flat: 0.04, ears: !['shoulder'].includes(f.hairStyle), hair: f.hairStyle === 'short' || f.hairStyle === 'balding' ? 'crop' : f.hairStyle });
      if (f.seed % 3 !== 1) inHead(() => { dome(h, m, d, IRON, { band: IRON_D, ribs: IRON_D }); nasal(h, m, d, IRON_D); });
      else inHead(() => { const dd: Dome = { ...d, off: 0.022, top: 0.155, cone: 0 }; dome(h, m, dd, shade(leather, 0.8), { N: 18 }); m.part('fur', 18); const N = 20, an = Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2); m.loft([an.map((a, j) => onDome(h, dd, a, 0.3, 0.002 + 0.004 * (j % 2))), an.map((a, j) => { const p = onDome(h, dd, a, 0.1, 0.014 + 0.007 * (j % 2)); return p; }), an.map((a, j) => { const p = onDome(h, dd, a, 0, 0.012); return [p[0], p[1] - 0.004 - 0.014 * (j % 2), p[2]] as V3; }), an.map((a) => onDome(h, dd, a, 0, -0.005))], (i, j) => shade(fur, 0.7 + 0.6 * ragged[(j * 5 + i) % 24]!), { strip: (i, j) => shade(fur, 0.7 + 0.6 * ragged[(j * 5 + i) % 24]!) }); });
    } else if (role === 'scout') {
      face({ hair: null, ears: false, beard: kit === 1 ? f.beard : null });
      inHead(() => cowl(m, (i, j) => shade(kit === 2 ? A : B, (0.84 + 0.04 * i) * (0.95 + 0.1 * ragged[(i * 5 + j) % 24]!)), { peak: 1, k: 1.0, inner: shade(A, 0.3) }), HANG, 'cowl');
      if (kit !== 1) inHead(() => mask(h, m, shade(kit === 2 ? B : A, 0.8), r), HANG, 'cowl');
    } else if (role === 'chief') {
      const d: Dome = { rim: (a) => 0.04 - 0.035 * Math.max(0, -Math.cos(a)), off: 0.014, top: 0.178, cone: 0.75 };
      face({ flat: 0.036, ears: false, hair: 'shoulder' });
      inHead(() => {
        dome(h, m, d, IRON, { band: BRASS, ribs: BRASS, rivets: GOLD });
        nasal(h, m, d, BRASS);
        // A horsetail from a socket on the crown.
        m.part('socket', 40).tube([[0, 0.17, -0.006], [0, 0.202, -0.008]], [0.012, 0.0075], 6, () => BRASS, { cap1: BRASS });
        m.part('tail', 40);
        const red = plain('#7e2a1e');
        m.tube([[0, 0.198, -0.008], [0, 0.222, -0.026], [0, 0.21, -0.075], [0, 0.155, -0.125], [0, 0.07, -0.152], [0, -0.02, -0.162]], [0.008, 0.016, 0.021, 0.022, 0.018, 0.003], 7, (i, j) => shade(red, 0.8 + 0.4 * ragged[(i * 5 + j) % 24]!), { bump: (i, a) => (i ? 0.16 * Math.sin(a * 3 + i) : 0) });
      });
    } else {
      // Bare head, or a wolf's face pulled over it for the brutes.
      if (role === 'brute' && kit === 2) {
        face({ hair: null, ears: false });
        inHead(() => { cowl(m, (i, j) => shade(fur, (0.8 + 0.4 * ragged[(i * 7 + j * 3) % 24]!)), { peak: 0.6, k: 1.02, strip: true, inner: shade(fur, 0.3) }); wolf(m, fur); }, HANG, 'cowl');
      } else {
        const shaved = role === 'brute' && kit === 1;
        face({ ears: !['shoulder', 'bowl'].includes(f.hairStyle) || shaved, ...(shaved ? { hair: null, stubble: 1 } : {}) });
        if (shaved) inHead(() => warpaint(h, m, plain('#2b2a2c')), HEAD, 'head');
      }
    }
  } else if (role === 'general') general(fig, m, h, H, S, face, inHead, hands, glove, r, f.quiver, f.mounted);
  else {
    // ---- The town's men
    fig.under = role === 'archer' ? 0.0125 : role === 'spearman' || role === 'sergeant' ? 0.013 : 0.01;
    const mail = role === 'knight' || role === 'captain';
    const pad = plain(TOWN[f.seed % 4]![0]);
    const halved = role === 'spearman' || (role === 'sergeant' && kit === 1);
    const coat = (a: number, k = 1): Col => shade(halved && Math.sin(a) < 0 ? CH : CR, k);
    fig.dressLegs(mail ? shade(MAIL, 0.78) : shade(B, 0.85), { from: f.mounted ? 0.12 : 0.35, shoe: 'boot', leather: leather });
    if (mail) {
      // Mail to the knee, the crest's surcoat over it.
      if (f.mounted) fig.splitTail({ yoke: 0.87, hem: 0.535, off: 0, drop: 0.12, name: 'mail', col: (v, u) => ringmail(MAIL, Math.round(v * 12), Math.round(u * 9)), edge: MAIL_D, inner: shade(MAIL_D, 0.5) });
      else fig.tail(hem, 0, (v, j) => (v > 0.88 ? MAIL_D : ringmail(MAIL, Math.round(v * 12) >> 1, j)), { vs: [0.5, 0.7, 0.8, 0.9, 1], strip: true });
      fig.trunk((y, a) => coat(a, 0.96 + 0.05 * Math.sin(a * 5 + y * 14)), { top: 1.44, off: 0.008 });
      const h2 = hem + (role === 'captain' ? 0.05 : 0.085);
      if (f.mounted) fig.splitTail({ yoke: 0.86, hem: 0.6, off: 0.013, drop: 0.17, name: 'surcoat', col: (v) => shade(CR, 1 - 0.12 * v), edge: CH, inner: shade(CR, 0.3) });
      else fig.tail(h2, 0.013, (v, j) => (v > 0.93 ? CH : coat(((j + 0.5) / 24) * Math.PI * 2, 1 - 0.12 * v)), { vs: [0, 0.18, 0.4, 0.66, 0.92, 1], strip: true, name: 'surcoat', cut: (j) => (j === 0 || j === 12 ? 0.12 : 0), inner: shade(CR, 0.3) });
      for (const s of [1, -1]) {
        fig.mailArm(s, 1.86);
        if (role === 'captain') fig.spaulder(s, STEEL, { lames: 3, trim: BRASS, size: 1.08 });
        else if (kit === 1) fig.spaulder(s, STEEL_D, { lames: 2, size: 1.05 });
        fig.bracer(s, role === 'captain' ? STEEL : leather, role === 'captain' ? BRASS : leatherD, { from: 1.42, bare: false, off: 0.009 });
      }
      badge(fig, m, CH);
    } else if (role === 'archer') {
      fig.trunk((y, a) => shade(CR, 0.95 + 0.05 * Math.sin(a * 5 + y * 18)), kit !== 1 ? { top: 1.44 } : { low: 0.02 });
      fig.tail(hem, 0, (v, j) => (v > 0.93 ? CH : shade(CR, (1 - 0.1 * v) * (0.97 + 0.05 * ragged[j]!))), { vs: [0, 0.18, 0.4, 0.66, 0.92, 1], strip: true });
      jack(fig, m, leather, leatherD);
      for (const s of [1, -1]) fig.clothArm(s, kit === 1 ? shade(pad, 0.95) : CR);
      fig.bracer(1, leather, leatherD, { from: 1.25, bare: false, off: 0.006 });
      fig.bracer(-1, leather, leatherD, { from: 1.6, bare: false, off: 0.004 });
      fig.strapOver(-1, leatherD, { off: 0.0235 });
    } else {
      // Quilted coat, a short tabard in the crest's colours over it.
      fig.tail(hem, 0, (v, j) => shade(pad, (j % 2 ? 0.78 : 1.04) * (v > 0.9 ? 0.75 : 1)), { vs: [0.35, 0.65, 0.92, 1], strip: true });
      const tab = role === 'sergeant' ? 0.72 : 0.78;
      fig.trunk((y, a) => coat(a, 0.96 + 0.05 * Math.sin(a * 5 + y * 14)), { top: 1.44, off: 0.012 });
      fig.tail(tab, 0.0145, (v, j) => (v > 0.9 ? (halved ? shade(CR, 0.7) : CH) : coat(((j + 0.5) / 24) * Math.PI * 2, 1 - 0.1 * v)), { vs: [0, 0.25, 0.55, 0.88, 1], strip: true, name: 'tabard', cut: (j) => (j === 6 || j === 18 ? 0.12 : 0), inner: shade(CR, 0.3) });
      for (const s of [1, -1]) { fig.paddedArm(s, pad); if (role === 'sergeant') { fig.mailArm(s, 0.62, MAIL, 0.008); fig.bracer(s, STEEL_D, leatherD, { from: 1.45, bare: false, off: 0.012 }); } }
      if (!halved) badge(fig, m, CH);
    }
    fig.throat(S);
    fig.waistBelt(leather, { buckle: role === 'captain' ? GOLD : BRASS, tail: true, pouch: role === 'archer' || role === 'spearman' ? leather : undefined });
    if (role === 'captain') fig.drape(shade(CR, 0.72), 0.34, { lining: shade(CH, 0.55), over: 0.03, wide: 1.16 });
    hands((s) => (mail || role === 'sergeant' ? glove(leather, role === 'captain' ? STEEL : undefined) : role === 'archer' && s < 0 ? glove(leather) : bare()));
    const mailCowl = (): void => {
      inHead(() => cowl(m, (i, j) => ringmail(MAIL, i, j), { k: 0.965, strip: true, inner: MAIL_D, helm: true }), HANG, 'cowl');
      fig.collar((v, j) => (v > 0.9 ? MAIL_D : ringmail(MAIL, Math.round(v * 8) >> 1, j)), 1.53, 1.395, { off: 0.0145, strip: true, dag: 0.014 });
    };
    if (mail) {
      mailCowl();
      const greathelm = role === 'knight' && kit === 2;
      if (greathelm) helm(h, m, inHead, STEEL, BRASS, false);
      else {
        face({ hair: null, ears: false });
        const d: Dome = { rim: (a) => 0.05 - 0.045 * Math.max(0, -Math.cos(a)), off: 0.026, top: 0.19, cone: role === 'captain' ? 0.35 : kit === 1 ? 0.1 : 0.7 };
        inHead(() => {
          dome(h, m, d, role === 'captain' ? BRIGHT : STEEL, { band: role === 'captain' ? BRASS : STEEL_D, ribs: role === 'captain' ? BRASS : kit === 0 ? STEEL_D : undefined, rivets: BRIGHT });
          nasal(h, m, d, role === 'captain' ? BRASS : STEEL_D);
          if (role === 'captain') plume(m, CR, CH, ragged);
        });
      }
    } else if (role === 'archer') {
      const hood = kit !== 1;
      face({ hair: hood ? null : f.hairStyle, ears: !hood, flat: hood ? undefined : 0.05 });
      if (hood) {
        inHead(() => cowl(m, (i, j) => shade(CR, (0.86 + 0.035 * i) * (0.96 + 0.08 * ragged[(i * 5 + j) % 24]!)), { peak: 1, inner: shade(CR, 0.35) }), HANG, 'cowl');
        fig.collar((v, j) => (v > 0.86 ? CH : shade(CR, (0.8 + 0.2 * v) * (0.95 + 0.1 * ragged[j]!))), 1.525, 1.385, { strip: true, off: 0.008, dag: kit === 2 ? 0.02 : 0, point: 0.02 });
      } else inHead(() => { // A bowman's cap with a feather.
        const d: Dome = { rim: (a) => 0.052 - 0.02 * Math.max(0, -Math.cos(a)), off: 0.014, top: 0.158 };
        dome(h, m, d, CR, { band: CH });
        m.part('plume', 60, true); const c = plain('#d9d2c2');
        const pts: V3[] = [[0.098, 0.06, 0.0], [0.108, 0.1, -0.035], [0.11, 0.14, -0.08], [0.104, 0.165, -0.135]];
        m.loft([pts.map((p): V3 => [p[0], p[1] + 0.014, p[2] + 0.008]), pts.map((p): V3 => [p[0] + 0.004, p[1], p[2]]), pts.map((p): V3 => [p[0], p[1] - 0.012, p[2] - 0.006])], (i) => shade(c, [0.95, 0.7, 1][i]!), { closed: false, out: [1, 0, 0], inner: shade(c, 0.8) });
      });
    } else {
      // Padded coif or bare hair under a kettle hat or a steel cap.
      const kettle = role === 'sergeant' || kit !== 1;
      face({ hair: null, ears: false });
      inHead(() => cowl(m, (i, j) => role === 'sergeant' ? ringmail(MAIL, i, j) : shade(pad, j % 2 ? 0.86 : 1.04), { k: 0.955, strip: true, inner: shade(pad, 0.35), helm: true }), HANG, 'cowl');
      if (role === 'sergeant') fig.collar((v, j) => (v > 0.9 ? MAIL_D : ringmail(MAIL, Math.round(v * 8) >> 1, j)), 1.53, 1.4, { off: 0.0155, strip: true, dag: 0.014 });
      else fig.collar((_v, j) => shade(pad, j % 2 ? 0.8 : 1), 1.525, 1.41, { off: 0.0155, strip: true, rows: 3 });
      const d: Dome = { rim: (a) => (kettle ? 0.066 : 0.05 - 0.04 * Math.max(0, -Math.cos(a))), off: 0.024, top: 0.185, cone: kettle ? 0.15 : 0.6 };
      inHead(() => { dome(h, m, d, STEEL, { band: kettle ? undefined : STEEL_D, ribs: kettle && kit === 0 ? STEEL_D : undefined, rivets: kettle ? undefined : BRIGHT }); if (kettle) brim(h, m, d, 0.05, 0.03, STEEL, STEEL_D); else nasal(h, m, d, STEEL_D); });
    }
  }
  // ---- What he carries
  m.warp = (p) => p;
  const give = (what: Held, frame: Frame, kind: string, skin: SkinFn, how: { nock?: V3; rigged?: boolean; fly?: number } = {}): void => {
    m.skin = skin;
    buildHeld(m, what, frame, how);
    m.kinds.forEach((k, i) => { if (k === 'gear' && m.skins[i] === skin) m.kinds[i] = kind; });
  };
  if (f.right) give(f.right, gripFrame(-1, HOLD[f.right]), 'gear_r', RIDE(o.rig && f.right === 'sling' ? 'sling' : 'hand_r'), f.right === 'general-crossbow' ? { nock: o.nock } : f.fly ? { fly: f.fly } : {});
  if (f.left) {
    const g = gripFrame(1, HOLD[f.left]);
    // The string's middle rides the drawing hand, its ends the limbs, and the limbs bend from near the grip.
    const flex: SkinFn = (p) => {
      const d = sub(p, g.o), y = dot(d, g.y), x = dot(d, g.x), limb = y > 0 ? 'limb_u' : 'limb_d';
      if (Math.abs(y) < 0.05 && x < STRING_X * 0.7) return [['nock', 1]];
      const k = smooth(0.05, 0.46, Math.abs(y));
      return [[limb, k], ['hand_l', 1 - k]];
    };
    give(f.left, g, 'gear_l', o.rig ? flex : RIDE('hand_l'), { nock: o.nock, rigged: o.rig });
  }
  if (o.rig && f.right === 'sling') give('slingstone', gripFrame(-1, HOLD.sling), 'arrow', RIDE('stone'));
  if (lights) give('torch', gripFrame(1, HOLD.torch), 'torch', RIDE('torch'));
  if (o.arrow || (o.rig && f.quiver)) give('arrow', arrowFrame(), 'arrow', RIDE(o.rig ? 'arrow' : 'hand_r'));
  if (f.shield) { m.skin = RIDE('lowerarm_l'); const rf = plain('#7a2f22'), rc = plain('#2f2c29'); buildShield(m, f.shield, f.role === 'general' ? { field: plain('#80141a'), charge: plain('#d6aa46') } : raider ? f.lord ? { field: plain('#ab2129'), charge: plain('#e6d9b8') } : { field: rf, charge: rc } : { field: CR, charge: CH }, shieldFrame(0.8, role === 'general' ? 0.084 : 0.074)); }
  if (f.quiver) { buildQuiver(m, quiverFrame(role === 'general' ? 0.28 : 0.236), { col: role === 'general' ? plain('#6e231e') : leather, trim: role === 'general' ? GOLD : leatherD }); m.kinds.forEach((k, i) => { if (k === 'gear') m.kinds[i] = 'quiver'; }); }
  return finishRig(m, tintsOf(f), { dirs: o.dirs ?? 48 });
}

/** The lantern on the chest. */
function badge(fig: Fig, m: RigMesh, on: Col): void {
  fig.on('body', TORSO);
  const P = (x: number, y: number, e: number): V3 => fig.torso(x / 0.17, 1.27 + y * 1.25, 0.012 + e);
  // Rows of [y, half width], cut fine enough to lie on the chest.
  const lay = (rows: [number, number][], c: Col, e: number): void => { m.part('badge', 40, true, 0.4); m.loft(rows.map(([y, w]) => [-1, -0.5, 0, 0.5, 1].map((u) => P(u * w, y, e))), () => c, { closed: false, out: [0, 0, 1] }); };
  lay([[0.072, 0.006], [0.062, 0.02], [0.036, 0.05]], on, 0.004);
  lay([[0.036, 0.036], [0.0, 0.036], [-0.044, 0.036]], on, 0.004);
  lay([[-0.044, 0.046], [-0.058, 0.046]], on, 0.004);
  lay([[0.026, 0.023], [-0.006, 0.023], [-0.036, 0.023]], plain('#6b2f12'), 0.0065);
  lay([[0.016, 0.005], [-0.004, 0.012], [-0.028, 0.009]], plain('#ffd98a'), 0.0085);
}
/** An archer's sleeveless leather jack, laced down the front. */
function jack(fig: Fig, m: RigMesh, c: Col, lace: Col): void {
  fig.on('body', TORSO);
  fig.panel('jack', 8, 352, [1.45, 1.4, 1.33, 1.23, 1.13, 1.09, fig.waist], 19, (v) => 0.0125 + 0.005 * v, (v, u) => shade(c, 0.95 + 0.06 * Math.sin(u * 40 + v * 6)), { inner: shade(c, 0.4), top: (u) => -0.05 * Math.max(0, Math.cos((u - 0.5) * 2 * Math.PI + Math.PI)) ** 6 });
  m.part('lace', 30, true);
  for (let i = 0; i < 4; i++) { const y = 1.36 - i * 0.07; const P = (a: number, dy: number): V3 => fig.torso((a * Math.PI) / 180, y + dy, 0.0175); m.loft([[P(-10, 0.006), P(-10, -0.006)], [P(10, 0.006), P(10, -0.006)]], () => lace, { closed: false, out: [0, 0, 1] }); }
}
/** A captain's plume: two swept feathers in the crest's colours. */
function plume(m: RigMesh, a: Col, b: Col, t: number[]): void {
  m.part('socket', 40).tube([[0, 0.178, -0.01], [0, 0.212, -0.014]], [0.011, 0.008], 6, () => GOLD, { cap1: GOLD });
  const f = (dx: number, k: number, c: Col): void => { m.part('plume', 40); m.tube([[dx * 0.2, 0.205, -0.013], [dx * 0.6, 0.262 * k, -0.04], [dx, 0.276 * k, -0.095], [dx * 1.1, 0.235 * k, -0.155], [dx, 0.16 * k, -0.19], [dx * 0.8, 0.09 * k, -0.2]], [[0.007, 0.007], [0.022, 0.014], [0.028, 0.016], [0.028, 0.015], [0.021, 0.012], [0.003, 0.003]], 7, (i, j) => shade(c, 0.82 + 0.35 * t[(i * 5 + j * 3) % 24]!), { bump: (i, a) => (i ? 0.13 * Math.sin(a * 4 + i * 2) : 0) }); };
  f(0.012, 1, a);
  f(-0.016, 0.93, b);
}
/** A great helm: a closed steel drum with eye slits, a face cross and breaths. */
function helm(_h: Head, m: RigMesh, inHead: (go: () => void) => void, steel: Col, trim: Col, crown: boolean): void {
  inHead(() => {
    const N = 16, an = Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2);
    const R = (y: number, w: number, f: number, b: number): V3[] => an.map((a) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(s) * Math.abs(s) ** 0.92 * w, y - (y < -0.1 ? 0.028 * Math.max(0, c) ** 2 : 0), -0.004 + (c > 0 ? c ** 0.9 * f : -(Math.abs(c) ** 0.92) * b)]; });
    m.part('helm', 32);
    m.loft([R(-0.13, 0.098, 0.128, 0.112), R(-0.135, 0.105, 0.138, 0.12), R(-0.04, 0.107, 0.14, 0.13), R(0.045, 0.106, 0.133, 0.131), R(0.12, 0.099, 0.118, 0.124), R(0.165, 0.074, 0.088, 0.095), R(0.182, 0.03, 0.035, 0.04)], (i) => shade(steel, [0.35, 0.86, 0.98, 1, 1.05, 1.1, 1.12][i]!), { cap0: plain('#1a1a1e'), cap1: shade(steel, 1.12) });
    const Z = (x: number, y: number, e: number): V3 => { const a = Math.asin(clamp(x / 0.108, -1, 1)); const f = y < 0.045 ? lerp(0.139, 0.133, clamp((y + 0.04) / 0.085)) : lerp(0.133, 0.118, clamp((y - 0.045) / 0.075)); return [x, y, -0.004 + Math.max(0, Math.cos(a)) ** 0.9 * f + e]; };
    const strip = (pts: [number, number][][], c: Col, e: number, name = 'helm-trim'): void => { m.part(name, 40, true); m.loft(pts.map((r) => r.map(([x, y]) => Z(x, y, e))), () => c, { closed: false, out: [0, 0, 1] }); };
    const xs = [-0.094, -0.07, -0.04, -0.014, 0.014, 0.04, 0.07, 0.094];
    strip([xs.map((x) => [x, 0.042]), xs.map((x) => [x, 0.002])], trim, 0.003);
    for (const s of [-1, 1]) strip([[0.016, 0.045, 0.08].map((x) => [x * s, 0.03]), [0.016, 0.045, 0.08].map((x) => [x * s, 0.015])], plain('#0c0b0c'), 0.0055, 'slit');
    strip([[0.13], [0.045], [0.0], [-0.09], [-0.155]].map(([y]) => [[-0.012, y!], [0, y!], [0.012, y!]]), trim, 0.0042);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * (0.034 + 0.02 * (i % 3)), y = -0.04 - 0.03 * Math.floor(i / 3); strip([[[x - 0.0045, y + 0.0045], [x + 0.0045, y + 0.0045]], [[x - 0.0045, y - 0.0045], [x + 0.0045, y - 0.0045]]], plain('#0c0b0c'), 0.004, 'slit'); }
    if (crown) {
      // A gold crown: a band and points.
      m.part('crown', 30);
      const b0 = R(0.095, 0.107, 0.1285, 0.1325), b1 = R(0.125, 0.105, 0.125, 0.131);
      m.loft([b0, b1], () => GOLD, { strip: (_, j) => shade(GOLD, j % 2 ? 0.92 : 1.05) });
      m.loft([b1.map((p, j) => [p[0] * (j % 2 ? 1 : 1.03), p[1] + (j % 2 ? 0.004 : 0.034), p[2] * (j % 2 ? 1 : 1.03)] as V3), b1.map((p) => [p[0] * 0.985, p[1] - 0.001, p[2] * 0.985] as V3)], (i) => shade(GOLD, i ? 0.7 : 1.1));
      m.loft([b1, b1.map((p, j) => [p[0] * (j % 2 ? 1 : 1.03), p[1] + (j % 2 ? 0.004 : 0.034), p[2] * (j % 2 ? 1 : 1.03)] as V3)], () => GOLD, { out: [0, 0.3, 0] });
      for (let j = 0; j < N; j += 2) { const p = R(0.11, 0.108, 0.1295, 0.134)[j]!; m.part('gem', 60).ball(p, [0.006, 0.007, 0.006], j % 4 ? plain('#8a1a20') : plain('#e8d9a6'), 2, 5); }
      // The crimson crest, front to back.
      m.part('crest', 30);
      const c = plain('#8c1a20');
      const arc: [number, number, number][] = [[0.066, 0.158, 0.02], [0.05, 0.178, 0.05], [0.01, 0.184, 0.066], [-0.04, 0.182, 0.066], [-0.085, 0.16, 0.058], [-0.12, 0.118, 0.045], [-0.134, 0.07, 0.03]];
      m.loft(arc.map(([z, y, up], i) => { const n = norm([0, clamp(1 - i * 0.16, 0.12, 1), i < 2 ? 0.5 - i * 0.25 : -i * 0.16]); const t: V3 = mad([0, y, z], n, up); return [[-0.009, y, z], [-0.0115, lerp(y, t[1], 0.75), lerp(z, t[2], 0.75)], t, [0.0115, lerp(y, t[1], 0.75), lerp(z, t[2], 0.75)], [0.009, y, z]] as V3[]; }), (i, j) => shade(c, j === 2 ? 1.25 : i % 2 ? 0.85 : 1.05), { cap0: c, cap1: c, strip: (i, j) => shade(c, (j === 1 || j === 2 ? 1.12 : 0.9) * (i % 2 ? 0.86 : 1.06)) });
    }
  });
}

/** The general: burnished plate and gold, crimson tabard and cloak, a crowned great helm. */
function general(fig: Fig, m: RigMesh, h: Head, _H: Col, S: Col, _face: unknown, inHead: (go: () => void, skin?: never, kind?: string) => void, hands: (l: (s: number) => HandLook) => void, glove: (c: Col, plate?: Col) => HandLook, _r: () => number, quiver: boolean, mounted = false): void {
  const P = plain('#989eaa'), PD = plain('#6c717c'), CRIM = plain('#8a1a21'), CRIM_D = plain('#5c1016');
  const under = shade(MAIL, 0.7);
  fig.dressLegs(under, { shoe: 'shoe', from: mounted ? 0.12 : 0.35, leather: PD });
  // Plate on the legs: cuisse, knee cop, greave.
  for (const s of [1, -1]) {
    const { hip, knee, foot } = fig.leg(s);
    fig.on('leg', (p) => (p[1] > knee[1] ? [[`thigh_${s > 0 ? 'l' : 'r'}`, 1]] : [[`calf_${s > 0 ? 'l' : 'r'}`, 1]]), false);
    const L = (t: number, a: V3, b: V3): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    // 8b: in the saddle it starts lower, clear of the pommel; the split coat covers the rest.
    m.part('cuisse', 40).tube((mounted ? [0.5, 0.68, 0.86] : [0.3, 0.6, 0.86]).map((t) => L(t, hip, knee)), mounted ? [0.079, 0.074, 0.068] : [0.088, 0.078, 0.068], 10, (i) => shade(P, 0.9 + 0.06 * i), { face: [0, 0, 1] });
    m.part('greave', 40).tube([0.12, 0.16, 0.34, 0.6, 0.84, 0.9].map((t) => L(t, knee, foot)), [0.058, 0.064, 0.0665, 0.058, 0.0515, 0.055], 10, (i) => (i === 0 || i === 5 ? GOLD : shade(P, 0.92 + 0.03 * i)), { face: [0, 0, 1] });
    fig.on('leg', () => [[`thigh_${s > 0 ? 'l' : 'r'}`, 0.5], [`calf_${s > 0 ? 'l' : 'r'}`, 0.5]], false);
    m.part('poleyn', 35).ball([knee[0], knee[1] + 0.004, knee[2] + 0.004], [0.072, 0.07, 0.074], shade(P, 1.05), 5, 10);
    m.part('poleyn', 35).ball([knee[0], knee[1] + 0.004, knee[2] + 0.068], [0.022, 0.03, 0.016], GOLD, 3, 6);
  }
  fig.under = 0.024;
  fig.trunk((_y, a) => shade(P, 0.95 + 0.05 * Math.cos(a)), { top: 1.44, off: 0.008 });
  // 8b: in the saddle, mail and a crimson coat split over the thighs, and no cloak.
  if (mounted) {
    fig.splitTail({ yoke: 0.87, hem: 0.535, off: 0, drop: 0.12, name: 'mail', col: (v, u) => ringmail(MAIL, Math.round(v * 12), Math.round(u * 9)), edge: MAIL_D, inner: shade(MAIL_D, 0.5) });
    fig.splitTail({ yoke: 0.86, hem: 0.6, off: 0.013, drop: 0.17, name: 'surcoat', col: (v) => shade(CRIM, 1 - 0.12 * v), edge: GOLD, inner: CRIM_D });
  }
  // Faulds: three lames of plate, each wider than the last.
  else for (const [i, [t, b, off]] of ([[1.045, 0.965, 0.014], [0.975, 0.885, 0.02], [0.895, 0.8, 0.026]] as const).entries()) {
    fig.on('skirt', (p) => { const k = 0.55 * clamp((1.0 - p[1]) / 0.22) * clamp(Math.abs(p[0]) / 0.09); return [['pelvis', 1 - k], [`thigh_${p[0] > 0 ? 'l' : 'r'}`, k]]; });
    m.part('fauld', 35);
    const N = 20;
    const ring = (y: number, e: number): V3[] => Array.from({ length: N }, (_, j) => fig.skirt((j / N) * Math.PI * 2, y, e, 0));
    m.loft([ring(t, off - 0.006), ring(b + 0.016, off), ring(b + 0.012, off + 0.004), ring(b, off + 0.004)], (k) => (k > 1 ? GOLD_D : shade(P, 0.9 + 0.05 * i + 0.05 * k)), { inner: shade(P, 0.3) });
  }
  // Tabard: chest, back and two long flaps.
  const flap = (a0: number, a1: number, n: number, sway: number): void => {
    fig.on('body', TORSO);
    // Rows level with the breastplate's (`trunk`), so both bend the same way and the plate stays under it.
    fig.panel('tabard', a0, a1, [1.44, 1.385, 1.3, 1.2, 1.125, 1.092, fig.waist], n, (v) => 0.021 + 0.004 * v, (v, u) => shade(CRIM, 0.96 + 0.05 * Math.sin(u * 14 + v * 5)), { inner: CRIM_D });
    if (mounted) return;
    fig.on('skirt', (p) => { const d = clamp((0.99 - p[1]) / 0.2), k = 0.95 * d * (0.35 + 0.65 * clamp(Math.abs(p[0]) / 0.08)); return [['pelvis', 1 - k], [`thigh_${p[0] > 0 ? 'l' : 'r'}`, k]]; });
    const ys = [1.045, 0.96, 0.86, 0.76, 0.66, 0.56, 0.545, 0.5];
    m.part('tabard', 40, true);
    m.loft(ys.map((y) => Array.from({ length: n }, (_, j) => { const a = (lerp(a0, a1, j / (n - 1)) * Math.PI) / 180; const p = fig.skirt(a, Math.max(y, 0.66), 0.044 + sway * (1.05 - y), 0); return [p[0], y, p[2]] as V3; })), () => shade(CRIM, 0.96), { closed: false, strip: (i, j) => (i >= 6 ? GOLD : shade(CRIM, 0.94 + 0.06 * (j % 2))), out: [0, 0, Math.cos((((a0 + a1) / 2) * Math.PI) / 180)], inner: CRIM_D });
  };
  flap(-42, 42, 7, 0.012); // none behind: his cloak hangs there
  // A gold sword on the chest.
  fig.on('body', TORSO);
  const on = (x: number, y: number): V3 => fig.torso(x / 0.14, y, 0.0275);
  m.part('emblem', 40, true);
  m.loft([1.395, 1.36, 1.2, 1.17].map((y, i) => [-1, 0, 1].map((k) => on(k * [0.008, 0.008, 0.011, 0.001][i]!, y))), () => GOLD, { closed: false, out: [0, 0, 1] });
  m.loft([1.368, 1.352].map((y) => [-0.045, -0.02, 0, 0.02, 0.045].map((x) => on(x, y))), () => GOLD, { closed: false, out: [0, 0, 1] });
  fig.throat(shade(MAIL, 0.8));
  fig.on('body', NECK);
  m.part('aventail', 40, true).tube([[0, 1.42, -0.022], [0, 1.5, -0.022], [0, 1.57, -0.012]], [0.1, 0.088, 0.088], 12, () => shade(MAIL, 0.55));
  for (const s of [1, -1]) {
    fig.mailArm(s, 1.86);
    fig.spaulder(s, P, { lames: 3, trim: GOLD, size: 1.16 });
    fig.sleeve(s, 'rerebrace', [0.42, 0.44, 0.74, 0.76], (_, i) => [0.0, 0.013, 0.011, 0.0][i]!, (i) => shade(P, i === 0 || i === 3 ? 0.6 : 1), { crease: 35 });
    fig.sleeve(s, 'couter', [0.8, 0.88, 1.0, 1.12, 1.2], (_, i) => [0.004, 0.014, 0.021, 0.014, 0.004][i]!, (i) => shade(i === 1 || i === 2 ? P : PD, i === 1 ? 1.08 : 1), { crease: 20, strip: true });
    fig.sleeve(s, 'vambrace', [1.26, 1.28, 1.6, 1.88, 1.9, 1.96], (_, i) => [0.002, 0.013, 0.012, 0.012, 0.016, 0.017][i]!, (i) => (i > 2 ? GOLD : shade(P, 0.94 + 0.03 * i)), { crease: 32, strip: true });
  }
  fig.girdle(plain('#4a2c1b'), 0.033);
  if (!mounted) fig.drape(CRIM, 0.2, { lining: shade(CRIM_D, 0.8), wide: 1.08, low: quiver });
  fig.collar((v) => (v < 0.2 ? GOLD_D : shade(CRIM, 0.9 + 0.1 * v)), 1.53, 1.425, { off: 0.012, rows: 3 });
  for (const s of [1, -1]) { fig.on('mantle', RIDE('spine_03')); const p = fig.mantle((s * 38 * Math.PI) / 180, 1.425, 0.022); m.part('clasp', 40).ball(p, [0.024, 0.024, 0.012], GOLD, 3, 8); }
  hands(() => glove(P, shade(P, 1.06)));
  helm(h, m, inHead as (go: () => void) => void, P, GOLD, true);
  void S; void sub; void LEATHER; void LEATHER_D;
}

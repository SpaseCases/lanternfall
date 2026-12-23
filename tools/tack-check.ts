// 7g: does anything a ridden horse wears or carries pass through anything else?
//   node tools/tack-check.ts [--clips=idle,walk,trot,gallop,rear,fall] [--carry=up,low] [--kits=0] [--every=1] [--part=1/2] [--war] [--raider] [--mm=2]
// Every frame of the horse's movements. Things that lie on others (straps and cloth on the hide, saddle and girth on
// the cloth) may touch them underneath: they fail when what's below comes up through their outer face. The rider, his
// arms, the stirrups and the reins may not cross anything. Left and right apart. A line per problem; exits 1.
// Run the movements side by side (one --clips each, long ones in parts): about a minute for all.

import { cross, dot, norm, sub, type Soup, type V3 } from './people/mesh.ts';
import { crossings } from './people/army/clip.ts';
import { figure, pair, some, take, type RideClip } from './people/army/ridden.ts';
import { cavalry, generalRider, raiderRider, type Carry } from './people/army/rider.ts';
import { horse } from './people/army/mount.ts';
import { Solid } from './people/army/rein.ts';
import type { Rigged } from './people/army/skin.ts';
import { isHair } from './people/army/tack.ts';

const args = process.argv.slice(2), opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const every = Number(opt('every', '1')), least = Number(opt('mm', '2')) / 1000;
const h = horse();
type Group = { name: string; kind: string[]; part: string[]; s: Soup };
const sideOf = (x: number): string => (Math.abs(x) < 0.012 ? '' : x > 0 ? ' L' : ' R');
/** The outer faces of `top` (those that look the way the ground under them does) that lie under `base`: deepest, by part. */
function through(top: Soup, use: (t: number) => boolean, name: (t: number) => string, base: Solid, note: (k: string, d: number, at: V3) => void): void {
  for (let t = 0; t < top.pos.length / 9; t++) {
    if (!use(t)) continue;
    const v = [0, 3, 6].map((k): V3 => [top.pos[t * 9 + k]!, top.pos[t * 9 + k + 1]!, top.pos[t * 9 + k + 2]!]) as [V3, V3, V3], n = norm(cross(sub(v[1], v[0]), sub(v[2], v[0])));
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.33, 0.33]] as const) {
      const p = [0, 1, 2].map((k) => v[0][k]! * (1 - a - b) + v[1][k]! * a + v[2][k]! * b) as V3, h = base.over(p);
      if (h && h.square > 0.8 && h.d < 0.0005 && h.d > -0.05 && dot(h.n, n) > 0.5) note(name(t), 0.0005 - h.d, p);
    }
  }
}
/** What he and his gear do to himself: lance and shield through him, hands and forearms through his clothes. */
function own(r: Rigged, s: Soup): Map<string, { span: number; at: V3 }> {
  const K = r.kind, low = (t: number): boolean => /^hand_|^lowerarm_/.test(r.b0[t * 3]!), o = new Map<string, { span: number; at: V3 }>();
  for (const [A, B] of [[(t) => K[t] === 'gear_r', (t) => !/gear_r|hand_r/.test(K[t]!)], [(t) => K[t] === 'shield' && r.part[t] !== 'strap', (t) => K[t] !== 'shield'], [(t) => /^hand|^arm/.test(K[t]!) && low(t), (t) => !/^hand|^arm|gear|shield/.test(K[t]!)]] as [(t: number) => boolean, (t: number) => boolean][])
    for (const c of crossings(r, s.pos, A, B)) { const k = `${c.a} x ${c.b} (himself)`; if (c.span > (o.get(k)?.span ?? 0)) o.set(k, c); }
  return o;
}
const all = (name: string, s: Soup): Group => { const n = s.pos.length / 9; return { name, kind: new Array(n).fill(name), part: new Array(n).fill(name), s }; };
const worst = new Map<string, { span: number; n: number; at: string }>();
let names: string[] = [];
let frames = 0, bad = 0, where = '';
const note = (k: string, span: number, at: V3): void => { const w = worst.get(k); bad++; if (!w || span > w.span) worst.set(k, { span, n: (w?.n ?? 0) + 1, at: `${where} at ${at.map((v) => v.toFixed(2)).join(' ')}` }); else w.n++; };
const t0 = Date.now();
for (const kit of opt('kits', '0').split(',').map(Number)) for (const clip of opt('clips', 'idle,walk,trot,gallop,rear,fall').split(',') as RideClip[]) for (const carry of opt('carry', 'up,low').split(',') as Carry[]) {
  const war = args.includes('--war'), f = args.includes('--general') ? generalRider(kit ? 'lance' : 'general-sword') : args.includes('--raider') ? raiderRider(kit) : cavalry(2 + kit, kit, { girth: 1.06 }), [pt, of_] = opt('part', '1/1').split('/').map(Number) as [number, number], N = take(f, clip, carry, war).frames.length, F = figure(f, war), man = some(F.r, 0, F.man), tack = some(F.r, F.man, F.man + F.tack), still = own(man, pair(f, 'idle', 0, carry, war).man);
  for (let i = Math.floor((N * (pt - 1)) / of_); i < Math.floor((N * pt) / of_); i += every) {
    const q = pair(f, clip, i, carry, war);
    const m = { ...q, r: man, tack };
    frames++;
    where = `${clip} ${carry} frame ${i} kit ${kit}`;
    // Horse, tack, rider and reins as one figure, by group.
    const g: Group[] = [{ name: 'man', kind: m.r.kind, part: m.r.part, s: m.man }, { name: 'tack', kind: m.tack.kind, part: m.tack.part, s: m.worn }, all('horse', m.beast), all('reins', m.reins)];
    // Sides by where a thing is on the horse and rider at rest.
    if (!names.length || names.length !== g.reduce((n, x) => n + x.part.length, 0)) names = g.flatMap((x) => x.part.map((p, t) => p + (x.name === 'tack' ? sideOf((m.tack.pos[t * 9]! + m.tack.pos[t * 9 + 3]! + m.tack.pos[t * 9 + 6]!) / 3) : x.name === 'man' ? sideOf((m.r.pos[t * 9]! + m.r.pos[t * 9 + 3]! + m.r.pos[t * 9 + 6]!) / 3) : '')));
    const kind = g.flatMap((x) => x.kind), part = names, of = g.flatMap((x) => x.kind.map(() => x.name)), pos = new Float32Array(g.reduce((n, x) => n + x.s.pos.length, 0));
    let o = 0;
    for (const x of g) (pos.set(x.s.pos, o), (o += x.s.pos.length));
    const r = { kind, part } as unknown as Rigged, is = (n: string) => (t: number): boolean => of[t] === n;
    const pairs: [(t: number) => boolean, (t: number) => boolean][] = [
      [is('man'), (t) => of[t] !== 'man'], [(t) => of[t] !== 'man', is('man')],
      [(t) => /dock/.test(part[t]!), is('horse')], [(t) => /^(hip|medal|crupper)/.test(part[t]!) && of[t] === 'tack', (t) => kind[t] === 'cloth'],
      // Armour against armour: mail over the trapper, trapper beside the saddle cloth, plate over the bridle.
      [(t) => kind[t] === 'mail' && of[t] === 'tack', (t) => kind[t] === 'trapper' || kind[t] === 'cloth' || kind[t] === 'saddle'], [(t) => kind[t] === 'trapper' && !/lining/.test(part[t]!), (t) => kind[t] === 'cloth' || kind[t] === 'saddle'], [(t) => kind[t] === 'plate', (t) => (kind[t] === 'tack' || kind[t] === 'mail') && !/medal|stud/.test(part[t]!)],
      [is('reins'), (t) => of[t] === 'horse' || of[t] === 'tack'],
    ];
    for (const [A, B] of pairs) for (const c of crossings(r, pos, A, B)) {
      if (c.span < least) continue;
      // What is meant to touch: the reins leave his fist and hang in the bit's ring; buckles and medals sit on their straps.
      if (/reins/.test(c.a + c.b) && /hand_l|bit\/ring/.test(c.a + c.b)) continue;
      note([c.a, c.b].sort().join(' x '), c.span, c.at);
    }
    // Against himself: nothing that isn't there in the approved still, or that much deeper than in it.
    for (const [k, c] of own(man, m.man)) if (c.span > Math.max(least, (still.get(k)?.span ?? 0) + 0.004)) note(k, c.span, c.at);
    // Under and over: the hide, then the saddle cloth.
    const T = m.tack, pick = (s: Soup, use: (t: number) => boolean): Soup => { const l: number[] = []; for (let t = 0; t < s.pos.length / 9; t++) if (use(t)) l.push(t); const f = (a: Float32Array): Float32Array => Float32Array.from(l.flatMap((t) => [...a.subarray(t * 9, t * 9 + 9)])); return { pos: f(s.pos), nor: f(s.nor), col: f(s.col) }; }, hide = new Solid([pick(m.beast, (t) => !isHair([m.beast.col[t * 9]!, m.beast.col[t * 9 + 1]!, m.beast.col[t * 9 + 2]!]))], (lo) => lo[1] > 0.6 || clip === 'fall');
    const label = (o: number) => (t: number): string => `${T.kind[t]}/${names[o + t]}`, at = m.r.part.length, deep = new Map<string, [number, V3]>(), sink = (over: string) => (k: string, d: number, p: V3): void => { const w = deep.get(`${over} up through ${k}`); if (!w || d > w[0]) deep.set(`${over} up through ${k}`, [d, p]); };
    through(m.worn, (t) => !/hem|lining|edge|dock/.test(T.part[t]!) && T.kind[t] !== 'bit', label(at), hide, sink('hide'));
    // The dock and tail against the crupper's loop.
    const tail = new Solid([pick(m.beast, (t) => { const p = h.rest.tri[t]!; return p.some((i) => /^Tail/.test(h.rest.on[i]![0])); })], () => true);
    through(m.worn, (t) => T.part[t] === 'dock', label(at), tail, sink('tail'));
    const blanket = new Solid([pick(m.worn, (t) => T.part[t] === 'cloth')], () => true);
    through(m.worn, (t) => T.kind[t] !== 'cloth' && T.kind[t] !== 'trapper' && !/edge|breast|hip/.test(T.part[t]!), label(at), blanket, sink('cloth'));
    const trap = new Solid([pick(m.worn, (t) => /^(front|back)$/.test(T.part[t]!))], () => true);
    through(m.worn, (t) => (T.kind[t] === 'mail' || /charge|breast|crupper|medal/.test(T.part[t]!)) && !/edge/.test(T.part[t]!), label(at), trap, sink('trapper'));
    for (const [k, [d, p]] of deep) if (d > least / 2) note(k, d, p);
  }
}
for (const [k, w] of [...worst].sort((a, b) => b[1].span - a[1].span)) console.log(`${(w.span * 1000).toFixed(0).padStart(4)} mm  ${k}  (${w.n}) worst ${w.at}`);
console.log(`${bad ? 'FAIL' : 'PASS'}: ${frames} frames, ${worst.size} pairs that cross, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (bad) process.exitCode = 1;

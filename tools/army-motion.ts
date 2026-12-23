// The army's animations without a browser: strips of frames, or every frame checked.
//   node tools/army-motion.ts strip <out.png> --who=knight:0 --clips=walk,chop [--n=8] [--yaw=60] [--pitch=0..80] [--torch]
//   node tools/army-motion.ts film <outDir> --who=knight:0:guard:30,reaver:1:chop --frames=60 [--fps=30]
//   node tools/army-motion.ts check [--kinds=swords,brute] [--clips=chop] [--verbose]
// The check, per clip: wrists and forearms inside what an arm does, the second hand on its haft,
// gear through the body or the ground, and jumps from frame to frame (the loop's seam too).

import fs from 'node:fs';
import { len, sub, type Soup } from './people/mesh.ts';
import { buildFighter } from './people/army/cast.ts';
import { crossings } from './people/army/clip.ts';
import { bakeKind, fighterOf, KINDS, type Baked, type Kind } from './people/army/clips.ts';
import { forearmRoll, kitOf } from './people/army/moments.ts';
import { gripNow, wristBend } from './people/army/pose.ts';
import { org } from './people/army/rig.ts';
import { bend, merge, type Rigged } from './people/army/skin.ts';
import { HOLD } from './people/army/weapons.ts';
import { isFall } from '../src/data/armyClips.ts';
import { ground, join, place, render } from './people/soft.ts';
import { writePng } from './png.ts';

const [mode, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k!, v ?? 'yes']; })), out = rest.find((a) => !a.startsWith('--'));
const kindOf = (role: string): Kind => (Object.keys(KINDS) as Kind[]).find((k) => k === role || KINDS[k].some((o) => o.role === role))!;
const built = new Map<string, Rigged[]>();
/** Each outfit of a kind, built for the game. */
const outfits = (k: Kind, dirs: number): Rigged[] => { let l = built.get(k + dirs); if (!l) built.set(k + dirs, (l = KINDS[k].map((o) => buildFighter(fighterOf(o), { dirs, rig: true })))); return l; };
const one = (who: string): { kind: Kind; i: number } => { const [role, kit] = who.split(':') as [string, string?], kind = kindOf(role), i = KINDS[kind].findIndex((o) => (o.role === role || kind === role) && o.kit === +(kit ?? 0)); return { kind, i: Math.max(0, i) }; };
const clips = new Map<string, Baked[]>();
const bake = (k: Kind, only?: string[]): Baked[] => { const id = `${k}|${only}`; let b = clips.get(id); if (!b) clips.set(id, (b = bakeKind(k, outfits(k, 4), only))); return b; };
const drawn = (r: Rigged, c: Baked, i: number): Soup => { const m = c.poses[i % c.count]!.m; return bend(r, (b) => m.get(b)!); };

if (mode === 'strip') {
  const { kind, i } = one(opt.who ?? 'knight:0'), n = +(opt.n ?? 8), yaw = +(opt.yaw ?? 50), r = outfits(kind, 24)[i]!, tall = fighterOf(KINDS[kind][i]!).height;
  const rows = bake(kind, opt.clips && opt.clips !== 'all' ? opt.clips.split(',') : undefined).map((c) => {
    const S = Array.from({ length: n }, (_, j) => place(drawn(r, c, Math.floor(((c.loop ? j / n : j / (n - 1)) * (c.count - (c.loop ? 0 : 1))))), [(j - (n - 1) / 2) * 1.45, 0, 0], yaw, tall)), s = join(S), H = 2.75, up = +(opt.pitch ?? 0) * (Math.PI / 180), far = 14;
    const eye: [number, number, number] = up ? [0, 0.6 + far * Math.sin(up), far * Math.cos(up)] : [0, 1.6, far], aim: [number, number, number] = up ? [0, 0.6, 0] : [0, 1.08, 0];
    return render(join([ground(-20, 20, -30, up ? 12 : 3.2), s]), { w: 210 * n, h: 400, cam: { eye, at: aim, fov: (2 * Math.atan(H / 2 / 14) * 180) / Math.PI }, hour: 10, ss: 1 } as never, s);
  });
  const w = rows[0]!.w, h = rows[0]!.h, px = new Uint8Array(w * h * rows.length * (rows[0]!.px.length / (w * h)));
  rows.forEach((q, k) => px.set(q.px, k * q.px.length));
  writePng(out!, w, h * rows.length, px);
} else if (mode === 'film') {
  // Everyone listed, side by side, at the game's own pace.
  fs.mkdirSync(out!, { recursive: true });
  const fps = +(opt.fps ?? 30), N = +(opt.frames ?? 60), from = +(opt.from ?? 0), every = +(opt.every ?? 1), gap = +(opt.gap ?? 1.5);
  const L = (opt.who ?? '').split(',').map((q) => { const [role, kit, id, yaw] = q.split(':') as [string, string, string, string?], w = one(`${role}:${kit}`); return { r: outfits(w.kind, 40)[w.i]!, c: bake(w.kind, [id])[0]!, yaw: +(yaw ?? 35), tall: fighterOf(KINDS[w.kind][w.i]!).height }; });
  for (let k = from; k < N; k += every) {
    const s = join(L.map(({ r, c, yaw, tall }, j) => { const f = Math.floor((k / fps) * 30); return place(drawn(r, c, c.loop ? f % c.count : Math.min(c.count - 1, f % (c.count + 20))), [(j - (L.length - 1) / 2) * gap, 0, 0], yaw, tall); })), H = +(opt.H ?? 2.6);
    const im = render(join([ground(-20, 20, -30, 3.2), s]), { w: Math.round((+(opt.h ?? 480) / H) * gap * (L.length + 0.1)), h: +(opt.h ?? 480), cam: { eye: [0, 1.7, 13], at: [0, 1.05, 0], fov: (2 * Math.atan(H / 2 / 13) * 180) / Math.PI }, hour: 10, ss: 2 } as never, s);
    writePng(`${out}/${String(k).padStart(4, '0')}.png`, im.w, im.h, im.px);
  }
} else if (mode === 'check') {
  let bad = 0;
  for (const kind of (opt.kinds ? opt.kinds.split(',') : Object.keys(KINDS)) as Kind[]) {
    const fs1 = KINDS[kind].map(fighterOf), f = fs1[0]!, kit = kitOf(f), L = outfits(kind, 4), all = merge(L);
    void all;
    for (const c of bake(kind, opt.clips ? opt.clips.split(',') : undefined)) {
      const says: string[] = [];
      const say = (s: string): void => { says.push(s); };
      // Arms
      for (const s of [-1, 1]) {
        const worst = { w: 0, wi: 0, lo: 0, hi: 0, li: 0, ui: 0 };
        c.poses.forEach(({ now }, i) => { const w = wristBend(now, s), r = forearmRoll(now, s); if (w > worst.w) { worst.w = w; worst.wi = i; } if (r < worst.lo) { worst.lo = r; worst.li = i; } if (r > worst.hi) { worst.hi = r; worst.ui = i; } });
        const n = s > 0 ? 'left' : 'right', dead = isFall(c.id);
        if (worst.w > 46 && !dead) say(`${n} wrist ${worst.w.toFixed(0)}° @${worst.wi}`);
        if ((worst.lo < -86 || worst.hi > 69) && !dead) say(`${n} forearm turned ${worst.lo.toFixed(0)}..${worst.hi.toFixed(0)} @${worst.li}/${worst.ui}`);
      }
      if (kit === 'greataxe') {
        const R = HOLD[f.right!], off = c.poses.map(({ now }) => { const a = gripNow(now, -1, R), b = gripNow(now, 1, R), d = sub(b.o, a.o), y = d[0] * a.y[0] + d[1] * a.y[1] + d[2] * a.y[2]; return len([d[0] - a.y[0] * y, d[1] - a.y[1] * y, d[2] - a.y[2] * y]); });
        const on = off.filter((d) => d < 0.1);
        if (on.length && Math.max(...on) > 0.012 && ['guard', 'advance', 'charge', 'chop', 'crouch'].includes(c.id)) say(`left fist ${(Math.max(...on) * 1000).toFixed(0)} mm off the haft @${off.indexOf(Math.max(...on))}`);
      }
      // Jumps: no hand, foot or head moves much faster than the frames either side.
      for (const b of ['hand_l', 'hand_r', 'foot_l', 'foot_r', 'Head']) {
        const P = c.poses.map(({ now }) => org(now, b)), n = P.length, at = (i: number) => P[c.loop ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!;
        for (let i = 0; i < n; i++) {
          const d = len(sub(at(i + 1), at(i))), e = Math.max(len(sub(at(i), at(i - 1))), len(sub(at(i + 2), at(i + 1))));
          if (d > 0.06 && d > 2.2 * e + 0.02) say(`${b} jumps ${(d * 100).toFixed(0)} cm @${i}${i === n - 1 ? ' (seam)' : ''}`);
        }
      }
      // Things through each other, over a handful of frames
      const m = Math.min(c.count, +(opt.each ?? 8));
      const through = new Map<string, { span: number; at: string }>();
      L.forEach((r, k) => {
        for (let j = 0; j < m; j++) {
          const i = Math.floor((j / m) * c.count), s = drawn(r, c, i);
          let low = 0;
          const n = r.part.length, K = r.kind;
          for (let v = 0; v < s.pos.length / 3; v++) if (/gear|arrow|torch|shield/.test(K[Math.floor(v / 3)]!)) low = Math.min(low, s.pos[v * 3 + 1]!);
          if (low < -0.03 && c.id !== 'death') { const q = through.get('ground'); if (!q || -low > q.span) through.set('ground', { span: -low, at: `${k}@${i}` }); }
          if (isFall(c.id)) continue;
          const gone = (x: number): boolean => { const a = s.pos, o = x * 9; return a[o] === a[o + 3] && a[o + 1] === a[o + 4]; };
          const go = (label: string, A: (x: number) => boolean, B: (x: number) => boolean): void => {
            for (const h of crossings(r, s.pos, (x) => x < n && !gone(x) && A(x), (x) => !gone(x) && B(x))) if (h.span > 0.025) { const id = `${label} ${h.a} × ${h.b}`, q = through.get(id); if (!q || h.span > q.span) through.set(id, { span: h.span, at: `${k}@${i}` }); }
          };
          const body = /^(body|skirt|leg|head|helm|neck|belt|mantle|cowl|spaulder|cloak|quiver)$/;
          for (const g of ['gear_r', 'gear_l', 'shield', 'torch', 'arrow']) go(g, (x) => K[x] === g, (x) => body.test(K[x]!) || (/^arm|^hand/.test(K[x]!) && !(g === 'gear_r' && /_r/.test(K[x]!)) && !((g === 'gear_l' || g === 'shield' || g === 'torch') && /_l/.test(K[x]!)) && !(kit === 'greataxe' || g === 'arrow' || (kit === 'bow' && g === 'gear_l'))));
          go('gear', (x) => K[x] === 'gear_r', (x) => /gear_l|shield|torch/.test(K[x]!));
          go('arm', (x) => /^hand|^arm/.test(K[x]!) && /palm|finger|thumb|bracer|vambrace|handplate/.test(r.part[x]!), (x) => /^(body|skirt|leg|head|helm|belt|cowl|quiver)$/.test(K[x]!));
        }
      });
      for (const [id, q] of [...through].sort((a, b) => b[1].span - a[1].span)) say(`${id} ${(q.span * 100).toFixed(1)} cm (${q.at})`);
      if (says.length) bad++;
      console.log(`${says.length ? 'LOOK' : 'ok  '} ${kind}/${c.id}${says.length ? ': ' + says.slice(0, opt.verbose ? 99 : 6).join('; ') : ''}`);
    }
  }
  console.log(bad ? `${bad} clips to look at` : 'PASS');
}

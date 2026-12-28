// 34: the four warlords beside their paper portraits: node tools/lord-shots.ts <outDir> [--only=torch]
// Per warlord: his front, side and back on guard, and from overhead, then his face near to. Pictures only; the checks are `army-motion check`.
import fs from 'node:fs';
import { LORD_IDS } from '../src/sim/config.ts';
import { buildFighter } from './people/army/cast.ts';
import { bakeKind, fighterOf, KINDS, type Kind } from './people/army/clips.ts';
import { bend } from './people/army/skin.ts';
import type { V3 } from './people/mesh.ts';
import { ground, join, place, render } from './people/soft.ts';
import { writePng } from './png.ts';

const out = process.argv[2]!, only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
fs.mkdirSync(out, { recursive: true });
for (const id of LORD_IDS.filter((o) => !only || only.includes(o))) {
  const kind = `lord-${id}` as Kind, f = fighterOf(KINDS[kind][0]!), r = buildFighter(f, { dirs: 48, rig: true }), clips = bakeKind(kind, [buildFighter(f, { dirs: 4, rig: true })], ['idle', 'guard']);
  const still = (c: string, yaw: number, x: number) => { const k = clips.find((o) => o.id === c)!; return place(bend(r, (b) => k.poses[0]!.m.get(b)!), [x, 0, 0], (yaw * Math.PI) / 180, f.height); };
  const shoot = (name: string, s: ReturnType<typeof still>, eye: V3, at: V3, fov: number, w: number, h: number): void => { const im = render(join([ground(-20, 20, -30, 12), s]), { w, h, cam: { eye, at, fov }, hour: 10, ss: 2 } as never, s); writePng(`${out}/${id}-${name}.png`, im.w, im.h, im.px); };
  shoot('body', join([still('idle', 10, -1.6), still('guard', 35, 0), still('idle', 180, 1.6)]), [0, 1.5, 13], [0, 1.1, 0], 11.5, 760, 420);
  shoot('face', still('idle', 12, 0), [0, 1.7, 5], [0, 1.62, 0], 8.5, 340, 420);
  shoot('above', still('guard', 20, 0), [0, 11, 11], [0, 0.9, 0], 13, 340, 420);
}

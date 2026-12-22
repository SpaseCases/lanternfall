// 7g: the lance rider and his horse moving: a strip of moments of each movement, in the game's light, no browser.
//   node tools/rider-strips.ts [outDir=milestones/7g-shots/finish] [--clips=idle,walk,trot,gallop,rear,fall] [--carry=up,low] [--war] [--kit=0] [--n=8] [--yaw=1.2]
// Files: rider-<movement>[-low].png, or war-…

import { save, strip } from './animal-shots.ts';
import { horse } from './people/army/mount.ts';
import { lancer, mounted, take, type RideClip } from './people/army/ridden.ts';
import type { Carry } from './people/army/rider.ts';

const args = process.argv.slice(2), opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = (args.find((a) => !a.startsWith('--')) ?? 'milestones/7g-shots/finish').replace(/\/?$/, '/'), war = args.includes('--war'), kit = Number(opt('kit', '0')), f = lancer(kit);
for (const clip of opt('clips', 'idle,walk,trot,gallop,rear,fall').split(',') as RideClip[]) for (const carry of opt('carry', 'up,low').split(',') as Carry[]) {
  const seconds = take(f, clip, carry, war).frames.length / horse().fps, n = Number(opt('n', clip === 'fall' ? '12' : '8')), once = clip === 'rear' || clip === 'fall';
  save(`${out}${war ? 'war' : 'rider'}-${clip}${carry === 'low' ? '-low' : ''}.png`, strip((beat) => mounted(f, carry, clip, once ? Math.min(seconds - 0.001, (beat * seconds * n) / (n - 1)) : beat * seconds, war).soup, seconds, once ? 0 : horse().clip(clip).speed ?? 0, { n, cols: 4, yaw: Number(opt('yaw', clip === 'fall' ? '0.35' : '1.2')), ...(clip === 'fall' ? { w: 640, h: 470, pitch: 0.3 } : { w: 560, h: 560 }) }));
}

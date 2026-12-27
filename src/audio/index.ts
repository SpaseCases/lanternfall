// M12: the game's sound, one for the whole page: the title's music plays on while the town loads.
// start.ts opens it, the settings turn it up and down, main.ts calls `frame` once a frame.

import type { LoopId, PieceId, ShotId } from './bank.ts';
import { loadSettings, type Settings } from '../core/settings.ts';
import { hourOf, seasonOf } from '../sim/clock.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { beds, Ears, pieceFor, wildCall, type Around, type Listener, type Seen } from './ears.ts';
import { Mixer, type Volumes } from './mixer.ts';

const volumes = (s: Settings): Volumes => ({ music: s.music, effects: s.effects, nature: s.nature });
const mixer = new Mixer(volumes(loadSettings()));
const ears = new Ears();
/** Beds and birds are looked at this often (s). */
const EVERY = 0.25;
let next = 0;
let bird = 6;

/** A button's tap, wherever it is. */
document.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('button')) mixer.play({ id: 'click' }); }, true);

export const sound = {
  title: (): void => mixer.music('menu'),
  /** 27: what one picture of the opening goes on sounding like; without music, quiet. */
  story({ music, beds }: { music?: PieceId; beds: Partial<Record<LoopId, number>> }): void { mixer.music(music ?? null); mixer.setBeds(beds); },
  cue: (id: ShotId, gain: number): void => mixer.play({ id, gain }),
  volumes: (s: Settings): void => mixer.setVolumes(volumes(s)),
  /** `dt`: real seconds. */
  frame(s: SimState, l: Listener, seen: Seen, sky: Around['sky'], paused: boolean, dt: number): void {
    if (!mixer.on) return void mixer.music(pieceFor(s, seasonOf(s.tick)));
    for (const cue of ears.hear(s, l, seen)) mixer.play(cue, l);
    if ((next -= dt) > 0) return;
    next = EVERY;
    const around: Around = { sky, season: seasonOf(s.tick), hour: hourOf(s.tick), valley: valleyFor(s.seed) };
    mixer.setBeds(beds(s, l, around, !paused), paused ? 0.3 : 1);
    mixer.music(pieceFor(s, around.season));
    if ((bird -= EVERY) > 0 || paused) return;
    bird = 7 + Math.random() * 16;
    const id = wildCall(around, Math.random());
    // From somewhere off to one side.
    const a = Math.random() * Math.PI * 2, far = l.reach * (0.5 + Math.random());
    if (id && !s.raids.some((r) => !r.done && r.phase === 'assault')) mixer.play({ id, x: l.x + Math.cos(a) * far, z: l.z + Math.sin(a) * far, gain: 1.6 }, l);
  },
  stats: (): object => mixer.stats(),
};

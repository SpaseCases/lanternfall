// 13b: gets a graphics level's shaders ready before the game changes to it. How many lamps throw real light, whether the
// sun throws shadows and whether the picture goes through the effects' pass are all built into every shader, so a level
// that differs in one of them needs all of them again: 2.5 to 3.5 s in one frame on a slow Mac, and Auto changes level in
// the middle of play. Here the browser makes them beside the game, a few things' worth a frame, while the old level is drawn.
import * as THREE from 'three';
import type { QualityDef } from './quality.ts';
import { veil } from './veil.ts';

/** The scene's children asked about in one frame. */
const PER_FRAME = 12;

/** What of a level is built into the shaders. */
export const shaderKey = (q: Pick<QualityDef, 'lights' | 'shadowMap'>, offscreen: boolean): string => `${q.lights}|${q.shadowMap > 0}|${offscreen}`;

export function createReadyLevel(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, hemi: THREE.Light) {
  const target = new THREE.WebGLRenderTarget(1, 1), done = new Set<string>();
  const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
  return {
    /** The level drawn now needs nothing. */
    has: (key: string): void => void done.add(key),
    /** Resolves once the shaders are there; `wanted` false on the way: gives up. */
    async ready(q: Pick<QualityDef, 'lights' | 'shadowMap'>, offscreen: boolean, wanted: () => boolean, hands?: THREE.Object3D | null): Promise<void> {
      const key = shaderKey(q, offscreen);
      if (done.has(key)) return;
      // The light the level will have, in a scene of its own (its children only listed: they stay in the town's).
      const light = new THREE.Scene(), bag = new THREE.Scene();
      light.children = [hemi, sun, ...Array.from({ length: q.lights }, () => new THREE.PointLight(0xffffff, 0, 9, 2))];
      const all = scene.children.filter((o) => o.visible && o !== hands && !(o as THREE.Light).isLight), lots: THREE.Object3D[][] = [];
      for (let i = 0; i < all.length; i += PER_FRAME) lots.push(all.slice(i, i + PER_FRAME));
      if (hands) lots.push([hands]); // his arms and weapons, under the sky's lights alone (`viewPass`)
      for (const lot of lots) {
        if (!wanted()) return;
        bag.children = lot;
        if (lot[0] === hands) light.children = [hemi, sun];
        const used = new Set<THREE.Material>();
        bag.traverse((o) => {
          const m = (o as THREE.Mesh).material;
          if (m) for (const one of Array.isArray(m) ? m : [m]) used.add(one);
        });
        for (const m of used) veil(m);
        light.fog = scene.fog;
        light.environment = scene.environment;
        const cast = sun.castShadow, to = renderer.getRenderTarget();
        sun.castShadow = q.shadowMap > 0;
        if (offscreen) renderer.setRenderTarget(target);
        let made: Promise<unknown>;
        try {
          made = renderer.compileAsync(bag, camera, light);
        } finally {
          sun.castShadow = cast;
          if (offscreen) renderer.setRenderTarget(to);
          // Each now holds the shader still being made, and three.js can't tell it's for another scene's lights: it would
          // draw the town with it, and wait for it. This has it look again, and find the one it had.
          for (const m of used) m.needsUpdate = true;
        }
        // One lot at a time: all of them at once keep the graphics card's own process from drawing the game.
        await made;
        await nextFrame();
      }
      if (wanted()) done.add(key);
    },
  };
}

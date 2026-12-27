// 13b: the shadows of things that stand still are kept and used again (owner, 2026-12-27). They are drawn once into a map of
// their own; each frame that map is copied and only what moves is drawn over the copy. The kept map is drawn anew when the
// light has moved a step, the view has moved on, or something in it changed.
import * as THREE from 'three';

/** Frames a mesh must go unchanged before it counts as standing still. */
export const QUIET = 40;

interface Known { key: number; since: number; still: boolean }

/** The things that throw shadows, sorted into those standing still and those that move. */
export interface Casters {
  /** A mesh that throws a shadow this frame. `moves`: its shape moves by its shader, so it never stands still. */
  add(mesh: THREE.Mesh, moves: boolean): void;
  /** After every mesh of the frame. */
  end(): void;
  start(): void;
  readonly still: THREE.Object3D[];
  readonly moving: THREE.Object3D[];
  /** Goes up whenever the still ones aren't what they were. */
  readonly rev: number;
}

export function createCasters(): Casters {
  const known = new WeakMap<THREE.Object3D, Known>();
  let frame = 0, last = 0, sum = 0, due = false, waiting: THREE.Mesh[] = [];
  // (The same whatever order they come in, so one that joins at the end counts as it will next frame.)
  const count = (mesh: THREE.Mesh, k: Known): void => {
    out.still.push(mesh);
    sum = (sum + Math.imul(mesh.id + k.since * 7919, 0x9e3779b1)) | 0;
  };
  const out = {
    still: [] as THREE.Object3D[],
    moving: [] as THREE.Object3D[],
    rev: 0,
    start(): void {
      frame++;
      sum = 0;
      due = false;
      waiting = [];
      out.still = [];
      out.moving = [];
    },
    add(mesh: THREE.Mesh, moves: boolean): void {
      if (moves) return void out.moving.push(mesh);
      const key = keyOf(mesh);
      let k = known.get(mesh);
      if (!k) known.set(mesh, (k = { key, since: frame, still: false }));
      if (k.key !== key) {
        k.key = key;
        k.since = frame;
        k.still = false;
      }
      if (k.still) return count(mesh, k);
      const quiet = frame - k.since;
      if (quiet >= QUIET) waiting.push(mesh);
      else out.moving.push(mesh);
      if (quiet >= QUIET * 1.5) due = true;
    },
    end(): void {
      // Those that settled join together, or when the kept map is drawn anew anyway: not one a frame.
      const join = due || sum !== last;
      for (const mesh of waiting) {
        if (!join) out.moving.push(mesh);
        else {
          const k = known.get(mesh)!;
          k.still = true;
          count(mesh, k);
        }
      }
      if (sum !== last) out.rev++;
      last = sum;
    },
  };
  return out;
}

/** A number that changes when a mesh's shadow would: where it and its instances stand, how many, its shape and its wear. */
function keyOf(mesh: THREE.Mesh): number {
  const inst = mesh as THREE.InstancedMesh, e = mesh.matrixWorld.elements;
  let k = mesh.geometry.id * 1e3;
  if (inst.isInstancedMesh) k += inst.instanceMatrix.version * 7.13 + inst.count * 0.37;
  for (const name of SHAPING) k += ((mesh.geometry.attributes[name] as THREE.BufferAttribute | undefined)?.version ?? 0) * 3.7;
  for (let i = 0; i < 16; i++) k += e[i]! * (i + 1.7);
  return k;
}
/** Attributes that shape a still mesh and may change in play: its corners, and a building's wear and cut. */
const SHAPING = ['position', 'wear', 'cut'];

/** Takes over the renderer's shadow pass for `sun`. `casters` is filled by the scene's walk before each frame. */
export function keepStillShadows(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight, casters: Casters): { kept: number; drawn: number } {
  const map = renderer.shadowMap, draw = map.render, clear = renderer.clear;
  const tally = { kept: 0, drawn: 0 };
  let kept: THREE.WebGLRenderTarget | null = null;
  let lit = '';
  const group = (children: THREE.Object3D[]): THREE.Scene => ({ visible: true, layers: { test: () => false }, children, traverse() {} }) as unknown as THREE.Scene;
  const copy = (from: THREE.RenderTarget, to: THREE.RenderTarget): void => renderer.copyTextureToTexture(from.depthTexture!, to.depthTexture!);
  map.render = function (lights, scene, camera) {
    if (!map.enabled || (!map.autoUpdate && !map.needsUpdate) || !lights.length) return;
    if (lights.length !== 1 || (lights[0] as THREE.Light) !== sun) return draw.call(map, lights, scene, camera);
    const c = sun.shadow.camera, p = sun.position, t = sun.target.position, size = sun.shadow.mapSize.x;
    const now = `${p.x},${p.y},${p.z}|${t.x},${t.y},${t.z}|${c.right}|${size}|${casters.rev}`;
    let laid = false;
    if (now !== lit || !kept || !sun.shadow.map || kept.width !== size) {
      draw.call(map, lights, group(casters.still), camera);
      const made = sun.shadow.map!;
      if (!kept || kept.width !== made.width) {
        kept?.depthTexture?.dispose();
        kept?.dispose();
        kept = new THREE.WebGLRenderTarget(made.width, made.height, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(made.width, made.height, THREE.UnsignedIntType) });
        renderer.initRenderTarget(kept);
      }
      const back = renderer.getRenderTarget();
      copy(made, kept);
      renderer.setRenderTarget(back);
      lit = now;
      laid = true;
      tally.drawn++;
    } else tally.kept++;
    // The pass begins by clearing its map: laying the still shadows into it takes the place of that.
    renderer.clear = () => {
      if (laid) return;
      copy(kept!, sun.shadow.map!);
      renderer.setRenderTarget(null);
      renderer.setRenderTarget(sun.shadow.map as THREE.WebGLRenderTarget);
    };
    try {
      draw.call(map, lights, group(casters.moving), camera);
    } finally {
      renderer.clear = clear;
    }
  };
  return tally;
}

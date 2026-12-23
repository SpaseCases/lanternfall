// 8b: the flame of the general's torch in first person: three nested tongues whose rings are pushed about every frame
// (they lick upward, split and lean away from the way the hand moves), sparks that rise off them, and the light it
// throws on his own arms and weapons. The light on the world is src/render/nightLights.ts. Render only.
import * as THREE from 'three';

const RINGS = 7;
const SIDES = 7;
/** Each tongue: its height and widest radius (m), its colours at the foot and the tip, and how fast it licks. */
const TONGUES = [
  { h: 0.23, r: 0.043, foot: 0xff7a1c, tip: 0xd8360c, speed: 1 },
  { h: 0.165, r: 0.031, foot: 0xffb52e, tip: 0xff7d1a, speed: 1.25 },
  { h: 0.095, r: 0.019, foot: 0xfff3b8, tip: 0xffd24a, speed: 1.5 },
] as const;
const SPARKS = 14;
/** The light on his arms: brightness and reach (m). */
const GLOW = { power: 0.5, range: 2.6, color: 0xff9440 };

/** Smooth noise from -1 to 1. */
const wave = (t: number, s: number): number => (Math.sin(t * 7.3 + s) + Math.sin(t * 12.7 + s * 2.1) * 0.6 + Math.sin(t * 21.1 + s * 3.7) * 0.4) / 2;

export interface TorchFlame {
  group: THREE.Group;
  /** `dt` s on; `at` is the flame's foot in camera space, `up` the way up there turned into the torch's own space; `walk` his pace (m/s). */
  update(dt: number, at: THREE.Vector3, up: THREE.Vector3, walk: number): void;
  /** Kept out of `group`, always in the scene (dark when the torch is away), so lighting it never rebuilds a shader. */
  light: THREE.PointLight;
}

/** `foot`: how far up the torch it sits (m). `layer`: the first-person layer. */
export function createTorchFlame(foot: number, layer: number): TorchFlame {
  const group = new THREE.Group();
  group.position.y = foot;
  const tongues = TONGUES.map((T, k) => {
    const pos = new Float32Array((RINGS - 1) * SIDES * 6 * 3);
    const col = new Float32Array(pos.length);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    m.name = k === 0 ? 'torch-flame' : `torch-flame-${k}`;
    m.frustumCulled = false;
    m.layers.set(layer);
    // The inner ones show through the outer: they are drawn over it.
    m.renderOrder = k + 1;
    const a = new THREE.Color(T.foot), b = new THREE.Color(T.tip), c = new THREE.Color();
    let n = 0;
    for (let i = 0; i < RINGS - 1; i++)
      for (let j = 0; j < SIDES; j++)
        for (const di of [0, 1, 1, 0, 1, 0]) {
          c.lerpColors(a, b, (i + di) / (RINGS - 1)).toArray(col, n);
          n += 3;
        }
    group.add(m);
    return { T, m, g, pos };
  });
  const sp = new Float32Array(SPARKS * 3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffb347, size: 0.007, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: false }));
  sparks.frustumCulled = false;
  sparks.layers.set(layer);
  const life = Array.from({ length: SPARKS }, (_, i) => ({ t: i / SPARKS, a: i * 2.4, v: 0.7 + ((i * 37) % 10) / 16 }));
  const light = new THREE.PointLight(GLOW.color, GLOW.power, GLOW.range, 2);
  light.layers.set(layer);
  light.intensity = 0;
  group.add(sparks);

  let time = 0;
  const last = new THREE.Vector3();
  const lean = new THREE.Vector3();
  const want = new THREE.Vector3();
  let started = false;
  const ring = Array.from({ length: RINGS * SIDES }, () => new THREE.Vector3());
  return {
    group,
    light,
    update(dt, at, up, walk) {
      time += dt;
      if (!started) last.copy(at);
      started = true;
      // It trails behind the hand, and stands upright however the torch is tilted.
      if (dt > 0) {
        want.copy(last).sub(at).multiplyScalar(0.35 / Math.max(dt, 1 / 120));
        want.z += walk * 0.09;
        want.clampLength(0, 0.8);
        lean.lerp(want, Math.min(1, dt * 9));
        last.copy(at);
      }
      for (const { T, g, pos } of tongues) {
        const t = time * T.speed;
        const tall = T.h * (1 + 0.16 * wave(t * 0.8, T.r * 90));
        for (let i = 0; i < RINGS; i++) {
          const k = i / (RINGS - 1);
          // Full near the foot, drawn to a point; the waves run up it.
          const r = T.r * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + 0.78 * k)), 0.9) * (1 + 0.24 * wave(t - k * 0.32, 1.7));
          const y = k * tall;
          const sway = k * k * T.h * 0.42;
          const cx = up.x * y + sway * wave(t - k * 0.22, 0.4) + lean.x * k * k * T.h;
          const cz = up.z * y + sway * wave(t - k * 0.22, 2.9) + lean.z * k * k * T.h;
          for (let j = 0; j < SIDES; j++) {
            const a = (j / SIDES) * Math.PI * 2 + k * 0.7;
            const rr = r * (1 + 0.28 * k * wave(t * 1.3 - k * 0.4, j * 2.3));
            ring[i * SIDES + j]!.set(cx + Math.cos(a) * rr, up.y * y + (k > 0.55 ? 0.09 * T.h * wave(t * 1.2, j * 1.9) * (1 - k) * 2 : 0), cz + Math.sin(a) * rr);
          }
        }
        let n = 0;
        for (let i = 0; i < RINGS - 1; i++)
          for (let j = 0; j < SIDES; j++) {
            const j2 = (j + 1) % SIDES;
            for (const v of [i * SIDES + j, (i + 1) * SIDES + j, (i + 1) * SIDES + j2, i * SIDES + j, (i + 1) * SIDES + j2, i * SIDES + j2]) {
              ring[v]!.toArray(pos, n);
              n += 3;
            }
          }
        g.getAttribute('position').needsUpdate = true;
      }
      life.forEach((s, i) => {
        s.t += dt * s.v;
        if (s.t > 1) {
          s.t -= 1;
          s.a += 2.1;
        }
        const h = 0.08 + s.t * 0.42;
        const w = 0.012 + s.t * 0.05;
        sp[i * 3] = up.x * h + Math.cos(s.a + s.t * 5) * w + lean.x * s.t * 0.25;
        sp[i * 3 + 1] = up.y * h;
        sp[i * 3 + 2] = up.z * h + Math.sin(s.a + s.t * 5) * w + lean.z * s.t * 0.25;
      });
      sg.getAttribute('position').needsUpdate = true;
      light.intensity = GLOW.power * (1 + 0.28 * wave(time, 5.1));
      light.position.copy(at);
      light.position.x += 0.02 * wave(time, 1);
      light.position.y += 0.1 + 0.02 * wave(time, 3);
    },
  };
}

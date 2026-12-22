// M6: region borders drawn on the land (render-only; reads the sim state, never writes it).
// Thin ribbons along the tile edges where the region changes: red where your land meets
// unclaimed land or the wild (the frontier, where raids come), faint gold between your own
// regions, faint pale between regions nobody holds. Rebuilt when the claims or the town change.
import * as THREE from 'three';
import { GRID, TILE } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { isWildEdge, NO_REGION, valleyFor } from '../sim/valley.ts';
import { WATER } from '../sim/landgen.ts';
import { terrainHeight } from './city/terrain.ts';

const LIFT = 0.12;
const WIDE = 0.45;
const THIN = 0.22;
const FRONTIER = new THREE.Color(0xd8402c);
const OWN = new THREE.Color(0xd9b45a);
const WILD = new THREE.Color(0xe8e2d0);

export interface TerritoryView {
  group: THREE.Group;
  update(state: SimState): void;
}

export function createTerritoryView(scene: THREE.Scene): TerritoryView {
  const group = new THREE.Group();
  scene.add(group);
  const strongMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const faintMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const strong = new THREE.Mesh(new THREE.BufferGeometry(), strongMat);
  const faint = new THREE.Mesh(new THREE.BufferGeometry(), faintMat);
  strong.frustumCulled = faint.frustumCulled = false;
  strong.renderOrder = faint.renderOrder = 1;
  group.add(strong, faint);
  let lastState: SimState | null = null;
  let lastKey = '';

  /** A ribbon along a straight run (metres), draped on the land at 1 m steps; `w` wide. */
  const ribbon = (pos: number[], col: number[], c: THREE.Color, x0: number, z0: number, x1: number, z1: number, w: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.round(len));
    const nx = (-(z1 - z0) / len) * (w / 2);
    const nz = ((x1 - x0) / len) * (w / 2);
    for (let k = 0; k < steps; k++) {
      const a = k / steps;
      const b = (k + 1) / steps;
      const ax = x0 + (x1 - x0) * a;
      const az = z0 + (z1 - z0) * a;
      const bx = x0 + (x1 - x0) * b;
      const bz = z0 + (z1 - z0) * b;
      const ha = terrainHeight(ax, az) + LIFT;
      const hb = terrainHeight(bx, bz) + LIFT;
      pos.push(ax - nx, ha, az - nz, ax + nx, ha, az + nz, bx + nx, hb, bz + nz);
      pos.push(ax - nx, ha, az - nz, bx + nx, hb, bz + nz, bx - nx, hb, bz - nz);
      for (let i = 0; i < 6; i++) col.push(c.r, c.g, c.b);
    }
  };
  const fill = (mesh: THREE.Mesh, pos: number[], col: number[]): void => {
    mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    mesh.geometry = g;
  };

  // 7h: a mark over the heart of each hidden region a scout is asked for: faint while it waits for
  // one, bright once he's on his way. The same size on screen from any height.
  const eye = eyeTexture();
  const markMats = [0.55, 1].map((opacity) => new THREE.SpriteMaterial({ map: eye, opacity, transparent: true, depthTest: false, sizeAttenuation: false, fog: false, toneMapped: false }));
  const marks: THREE.Sprite[] = [];
  const mark = (state: SimState): void => {
    let n = 0;
    const put = (r: number, going: boolean): void => {
      const reg = valleyFor(state.seed).regions[r]!;
      let m = marks[n];
      if (!m) {
        m = marks[n] = new THREE.Sprite(markMats[0]);
        m.scale.setScalar(0.06);
        m.renderOrder = 20;
        group.add(m);
      }
      const x = (reg.hx + 0.5) * TILE;
      const z = (reg.hy + 0.5) * TILE;
      m.position.set(x, terrainHeight(x, z) + 6, z);
      m.material = markMats[going ? 1 : 0]!;
      m.visible = true;
      n++;
    };
    if (state.territory) {
      for (const r of state.scouting) put(r, false);
      for (const u of state.units) if (u.kind === 'scout' && u.node >= 0) put(u.node, true);
    }
    for (; n < marks.length; n++) marks[n]!.visible = false;
  };

  const build = (state: SimState): void => {
    const sp: number[] = [];
    const sc: number[] = [];
    const fp: number[] = [];
    const fc: number[] = [];
    if (state.territory && state.regions.length) {
      const v = valleyFor(state.seed);
      const claimed = (r: number): boolean => !!state.regions[r]?.claimed;
      /** Between tiles of regions a and b: which ribbon, if any. */
      const edge = (a: number, b: number, x0: number, z0: number, x1: number, z1: number, wet = false): void => {
        if (a === b || a === NO_REGION || b === NO_REGION) return; // 6c: no border along a mountain core
        if (!state.regions[a]?.revealed || !state.regions[b]?.revealed) return; // 6d: no border into unexplored land
        const ca = claimed(a);
        const cb = claimed(b);
        if (ca !== cb) ribbon(sp, sc, FRONTIER, x0, z0, x1, z1, WIDE);
        else if (wet) return; // 6d: no faint line down the middle of a river
        else if (ca) ribbon(fp, fc, OWN, x0, z0, x1, z1, THIN);
        else ribbon(fp, fc, WILD, x0, z0, x1, z1, THIN);
      };
      // Runs of the same pair are joined, so a border is a few long ribbons, not one per tile.
      for (let y = 0; y < GRID; y++) {
        let run = -1;
        let pair = '';
        for (let x = 0; x <= GRID; x++) {
          const a = x < GRID && y > 0 ? v.regionOf[(y - 1) * GRID + x]! : -1;
          const b = x < GRID ? v.regionOf[y * GRID + x]! : -1;
          const w = x < GRID && y > 0 && (v.flags[(y - 1) * GRID + x]! | v.flags[y * GRID + x]!) & WATER ? 1 : 0;
          const p = a !== b && a >= 0 ? `${a},${b},${w}` : '';
          if (p !== pair) {
            if (pair) {
              const [pa, pb, pw] = pair.split(',').map(Number) as [number, number, number];
              edge(pa, pb, run * TILE, y * TILE, x * TILE, y * TILE, pw === 1);
            }
            pair = p;
            run = x;
          }
        }
      }
      for (let x = 1; x < GRID; x++) {
        let run = -1;
        let pair = '';
        for (let y = 0; y <= GRID; y++) {
          const a = y < GRID ? v.regionOf[y * GRID + x - 1]! : -1;
          const b = y < GRID ? v.regionOf[y * GRID + x]! : -1;
          const w = y < GRID && (v.flags[y * GRID + x - 1]! | v.flags[y * GRID + x]!) & WATER ? 1 : 0;
          const p = y < GRID && a !== b ? `${a},${b},${w}` : '';
          if (p !== pair) {
            if (pair) {
              const [pa, pb, pw] = pair.split(',').map(Number) as [number, number, number];
              edge(pa, pb, x * TILE, run * TILE, x * TILE, y * TILE, pw === 1);
            }
            pair = p;
            run = y;
          }
        }
      }
      // A claimed region's wild edge (the open map edge) is frontier too.
      const wildRun = (tiles: [number, number][], side: (tx: number, ty: number) => [number, number, number, number]): void => {
        let start: [number, number, number, number] | null = null;
        let end: [number, number, number, number] | null = null;
        const flush = (): void => {
          if (start && end) ribbon(sp, sc, FRONTIER, start[0], start[1], end[2], end[3], WIDE);
          start = end = null;
        };
        for (const [tx, ty] of tiles) {
          const on = isWildEdge(v, tx, ty) && claimed(v.regionOf[ty * GRID + tx]!);
          if (!on) {
            flush();
            continue;
          }
          const s = side(tx, ty);
          if (!start) start = s;
          end = s;
        }
        flush();
      };
      const row = (y: number): [number, number][] => Array.from({ length: GRID }, (_, x) => [x, y]);
      const col = (x: number): [number, number][] => Array.from({ length: GRID }, (_, y) => [x, y]);
      wildRun(row(GRID - 1), (tx) => [tx * TILE, GRID * TILE - 0.3, (tx + 1) * TILE, GRID * TILE - 0.3]);
      wildRun(row(0), (tx) => [tx * TILE, 0.3, (tx + 1) * TILE, 0.3]);
      wildRun(col(0), (_, ty) => [0.3, ty * TILE, 0.3, (ty + 1) * TILE]);
      wildRun(col(GRID - 1), (_, ty) => [GRID * TILE - 0.3, ty * TILE, GRID * TILE - 0.3, (ty + 1) * TILE]);
    }
    fill(strong, sp, sc);
    fill(faint, fp, fc);
  };

  return {
    group,
    update(state) {
      mark(state);
      const key = `${state.seed}|${state.territoryRev}|${state.regions.map((r) => (r.claimed ? 1 : 0) + (r.revealed ? 2 : 0)).join('')}`;
      if (state === lastState && key === lastKey) return;
      lastState = state;
      lastKey = key;
      build(state);
    },
  };
}

/** 7h: the scouting mark: an open eye in a gilt ring. */
function eyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#231a12';
  g.strokeStyle = '#d6aa46';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#f2e6c8';
  g.beginPath();
  g.moveTo(12, 32);
  g.quadraticCurveTo(32, 10, 52, 32);
  g.quadraticCurveTo(32, 54, 12, 32);
  g.fill();
  g.fillStyle = '#231a12';
  g.beginPath();
  g.arc(32, 32, 8, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

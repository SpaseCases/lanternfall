// The world around the town: renderer, camera, sun and moon, ground, the
// wild beyond the valley edge, and the build grid overlay. Lighting follows
// the sim's clock (greybox: lighting only).

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';
import { createPixelPass, LOOKS, type LookName } from './look.ts';
import type { SimState } from '../sim/types.ts';
import { createGround } from './city/ground.ts';
import { oakCrown, oakTrunk, pineCrown, pineTrunk, stump } from './city/nature.ts';
import { buildGeometry, type Kit, type Part } from './props.ts';

export const SPAN = GRID * TILE;

const SEASON_PINES: Record<Season, number> = { spring: 0x2f6a35, summer: 0x2c5f2e, autumn: 0x31543a, winter: 0x3d5546 };
/** Oaks go gold in autumn and bare in winter (crowns hidden). */
const SEASON_OAKS: Record<Season, number> = { spring: 0x5d8f3a, summer: 0x4f7f33, autumn: 0xb5672a, winter: 0x000000 };

export interface World {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  ground: THREE.Mesh;
  grid: THREE.LineSegments;
  /** 0 at full night, 1 at full day. */
  daylight: number;
  setClock(hour: number, season: Season): void;
  resize(): void;
  setKit(kit: Kit): void;
  /** The valley floor follows the town: worn paths, tufts and rocks (repaints on a grid change). */
  setTown(state: SimState): void;
  /** Draws one frame in a look; returns the pixels shaded by the main pass. */
  draw(look: LookName): number;
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const pixelPass = createPixelPass(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc8e8);
  scene.fog = new THREE.Fog(0x9cc8e8, 160, 460);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1200);

  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x5a4a30, 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -80;
  sc.right = 80;
  sc.top = 80;
  sc.bottom = -80;
  sc.near = 10;
  sc.far = 300;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.target.position.set(SPAN / 2, 0, SPAN / 2);
  scene.add(sun, sun.target);

  // The valley floor (the build area) and the wild around it. The ground texture carries the
  // season's grass and the worn paths (src/render/city/ground.ts).
  const floor = createGround(scene);
  const groundMat = new THREE.MeshLambertMaterial({ map: floor.texture });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(SPAN / 2, 0, SPAN / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  const wildMat = new THREE.MeshLambertMaterial({ color: 0x4d6b3a });
  const wild = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), wildMat);
  wild.rotation.x = -Math.PI / 2;
  wild.position.set(SPAN / 2, -0.03, SPAN / 2);
  wild.receiveShadow = true;
  scene.add(wild);

  // Decorative forest outside the valley (a stateless hash, so the sim's random isn't touched):
  // pines, oaks and the odd stump. Crowns are tinted by season; trunks keep their colours.
  const crownMat = new THREE.MeshLambertMaterial({ color: SEASON_PINES.spring, vertexColors: true, flatShading: true });
  const oakMat = new THREE.MeshLambertMaterial({ color: SEASON_OAKS.spring, vertexColors: true, flatShading: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const forestParts: [() => Part[], THREE.Material][] = [
    [pineCrown, crownMat],
    [pineTrunk, trunkMat],
    [oakCrown, oakMat],
    [oakTrunk, trunkMat],
    [stump, trunkMat],
  ];
  const TREES = 760;
  const forest = forestParts.map(([parts, mat]) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(parts(), 'smooth'), mat, TREES);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const [pines, pineTrunks, oaks, oakTrunks, stumps] = forest as [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh];
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const sv = new THREE.Vector3();
    const put = (mesh: THREE.InstancedMesh): void => {
      mesh.setMatrixAt(mesh.count++, m);
    };
    let n = 0;
    for (let i = 0; n < TREES && i < TREES * 4; i++) {
      const x = -90 + hash2(i, 1) * (SPAN + 180);
      const z = -90 + hash2(i, 2) * (SPAN + 180);
      if (x > -5 && x < SPAN + 5 && z > -5 && z < SPAN + 5) continue;
      n++;
      const s = 0.75 + hash2(i, 3) * 0.7;
      q.setFromAxisAngle(up, hash2(i, 5) * Math.PI * 2);
      m.compose(p.set(x, 0, z), q, sv.set(s, s * (0.85 + hash2(i, 4) * 0.4), s));
      // Oaks in loose groves (a coarse hash), pines elsewhere; stumps near the valley edge.
      const edge = Math.min(Math.abs(x), Math.abs(z), Math.abs(SPAN - x), Math.abs(SPAN - z));
      const kind = hash2(i, 6);
      if (edge < 14 && kind < 0.12) put(stumps);
      else if (hash2(Math.floor(x / 24) * 97 + Math.floor(z / 24), 7) < 0.35 ? kind < 0.75 : kind < 0.15) {
        put(oaks);
        put(oakTrunks);
      } else {
        put(pines);
        put(pineTrunks);
      }
    }
  }

  // Build grid lines, shown while a build tool is picked.
  const pts: number[] = [];
  for (let i = 0; i <= GRID; i++) {
    pts.push(i * TILE, 0, 0, i * TILE, 0, SPAN);
    pts.push(0, 0, i * TILE, SPAN, 0, i * TILE);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
  grid.position.y = 0.03;
  grid.visible = false;
  scene.add(grid);

  const DAY_SKY = new THREE.Color(0x9cc8e8);
  const DUSK_SKY = new THREE.Color(0xe39a62);
  const NIGHT_SKY = new THREE.Color(0x0c1527);
  const SUN_DAY = new THREE.Color(0xfff1dc);
  const SUN_DUSK = new THREE.Color(0xffa65c);
  const MOON = new THREE.Color(0x9fb4ff);
  const sky = new THREE.Color();
  let lastSeason: Season | null = null;
  let season_: Season = 'spring';

  const world: World = {
    renderer, scene, camera, ground, grid, daylight: 1,
    setClock(hour, season) {
      // Sun height: +1 at noon, -1 at midnight.
      const elev = Math.sin(((hour - 6) / 12) * Math.PI);
      const day = THREE.MathUtils.smoothstep(elev, -0.12, 0.22);
      const dusk = Math.max(0, 1 - Math.abs(elev) / 0.25);
      world.daylight = day;
      const ang = ((hour - 6) / 12) * Math.PI;
      if (day > 0.02) {
        // Sun crosses east to west, a little to the south.
        sun.position.set(SPAN / 2 + Math.cos(ang) * 120, 20 + Math.max(0, elev) * 140, SPAN / 2 + 50);
        sun.color.copy(SUN_DAY).lerp(SUN_DUSK, dusk * 0.8);
        sun.intensity = 0.4 + 2.2 * day;
      } else {
        sun.position.set(SPAN / 2 - 60, 120, SPAN / 2 - 40);
        sun.color.copy(MOON);
        sun.intensity = 0.95;
      }
      // Night keeps a cool ambient lift so dark stone and dark cloaks still read (M3b QA).
      hemi.intensity = 1.05 + 0.2 * day;
      hemi.color.setHex(0xcfe2ff).lerp(new THREE.Color(0x3d5688), 1 - day);
      sky.copy(NIGHT_SKY).lerp(DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.45);
      (scene.background as THREE.Color).copy(sky);
      (scene.fog as THREE.Fog).color.copy(sky);
      if (season !== lastSeason) {
        lastSeason = season;
        season_ = season;
        crownMat.color.setHex(SEASON_PINES[season]);
        oakMat.color.setHex(SEASON_OAKS[season]);
        oaks.visible = season !== 'winter';
        wildMat.color.setHex(season === 'winter' ? 0xc2c9cc : 0x4d6b3a);
      }
    },
    setKit(kit) {
      forest.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = buildGeometry(forestParts[i]![0](), kit, 0.3);
      });
      floor.setKit(kit);
    },
    setTown(state) {
      floor.update(state, season_);
    },
    draw(look) {
      renderer.info.reset();
      const def = LOOKS[look];
      if (def.pixel > 0) return pixelPass.render(scene, camera, def.pixel, def.steps);
      renderer.render(scene, camera);
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      return s.x * s.y;
    },
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
  };
  return world;
}

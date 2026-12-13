// The world around the town: renderer, camera, sun and moon, ground, the
// wild beyond the valley edge, and the build grid overlay. Lighting follows
// the sim's clock (greybox: lighting only).

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';

export const SPAN = GRID * TILE;

const SEASON_GRASS: Record<Season, number> = { spring: 0x6f9f4a, summer: 0x7d9f45, autumn: 0x9c8a45, winter: 0xd5dadc };
const SEASON_TREES: Record<Season, number> = { spring: 0x2f6a35, summer: 0x2c5f2e, autumn: 0x8a5a24, winter: 0x7c8f86 };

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
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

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

  // The valley floor (the build area) and the wild around it.
  const groundMat = new THREE.MeshLambertMaterial({ color: SEASON_GRASS.spring });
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

  // Decorative forest outside the valley (a stateless hash, so the sim's random isn't touched).
  const treeGeo = new THREE.ConeGeometry(1.6, 6, 6);
  treeGeo.translate(0, 3, 0);
  const treeMat = new THREE.MeshLambertMaterial({ color: SEASON_TREES.spring });
  const TREES = 700;
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, TREES);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; n < TREES && i < TREES * 4; i++) {
    const x = -90 + hash2(i, 1) * (SPAN + 180);
    const z = -90 + hash2(i, 2) * (SPAN + 180);
    if (x > -6 && x < SPAN + 6 && z > -6 && z < SPAN + 6) continue;
    const s = 0.7 + hash2(i, 3) * 0.8;
    m.makeScale(s, s * (0.8 + hash2(i, 4) * 0.5), s).setPosition(x, 0, z);
    trees.setMatrixAt(n++, m);
  }
  trees.count = n;
  trees.castShadow = true;
  scene.add(trees);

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
        sun.intensity = 0.55;
      }
      hemi.intensity = 0.6 + 0.65 * day;
      hemi.color.setHex(0xcfe2ff).lerp(new THREE.Color(0x30446e), 1 - day);
      sky.copy(NIGHT_SKY).lerp(DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.45);
      (scene.background as THREE.Color).copy(sky);
      (scene.fog as THREE.Fog).color.copy(sky);
      if (season !== lastSeason) {
        lastSeason = season;
        groundMat.color.setHex(SEASON_GRASS[season]);
        treeMat.color.setHex(SEASON_TREES[season]);
        wildMat.color.setHex(season === 'winter' ? 0xc2c9cc : 0x4d6b3a);
      }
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

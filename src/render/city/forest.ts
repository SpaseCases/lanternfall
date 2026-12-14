// The woods around the valley (M3c): trees placed by a low-frequency forest density (woods and
// clearings, not an even scatter), set on the terrain, bigger inside the woods, with bushes
// along the woods' edges. Near trees are the full models and cast shadows; far ones are
// simpler single meshes that don't. One InstancedMesh per part; crowns tinted by season.
// Render-only: placement is a stateless hash, never the sim's random.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import { bush, farOak, farPine, oakCrown, oakTrunk, pineCrown, pineTrunk, stump } from './nature.ts';
import { edgeDistance, forestDensity, terrainHeight, valueNoise } from './terrain.ts';

const SPAN = GRID * TILE;
/** Near woods reach this far (m) past the valley edge; far woods from there to FAR_REACH. */
const NEAR_REACH = 55;
const FAR_REACH = 220;
const NEAR_TREES = 700;
const FAR_TREES = 1300;
const BUSHES = 700;

const SEASON_PINES: Record<Season, number> = { spring: 0x3d5e3d, summer: 0x38573a, autumn: 0x3b503b, winter: 0x3f5546 };
/** Oaks go gold in autumn and bare in winter (crowns hidden). */
const SEASON_OAKS: Record<Season, number> = { spring: 0x6b8a42, summer: 0x5e7a3a, autumn: 0xa66c32, winter: 0x000000 };
/** Bushes go russet in autumn and twiggy brown in winter. */
const SEASON_BUSHES: Record<Season, number> = { spring: 0x627c3f, summer: 0x586f38, autumn: 0x8c6838, winter: 0x6a5c4c };

export interface Forest {
  setSeason(season: Season): void;
  setKit(kit: Kit): void;
  /** Trees placed: near, far; and bushes. */
  counts: { near: number; far: number; bushes: number };
}

/** Lowest ground under a footprint, so a trunk on a slope never floats on its downhill side. */
function seat(x: number, z: number, r: number): number {
  return Math.min(terrainHeight(x - r, z - r), terrainHeight(x + r, z - r), terrainHeight(x - r, z + r), terrainHeight(x + r, z + r), terrainHeight(x, z)) - 0.05;
}

export function createForest(scene: THREE.Scene): Forest {
  const crownMat = new THREE.MeshLambertMaterial({ color: SEASON_PINES.spring, vertexColors: true, flatShading: true });
  const oakMat = new THREE.MeshLambertMaterial({ color: SEASON_OAKS.spring, vertexColors: true, flatShading: true });
  const bushMat = new THREE.MeshLambertMaterial({ color: SEASON_BUSHES.spring, vertexColors: true, flatShading: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // [parts, material, cap, casts shadow, voxel size]
  const kinds: [() => Part[], THREE.Material, number, boolean, number][] = [
    [pineCrown, crownMat, NEAR_TREES, true, 0.3],
    [pineTrunk, trunkMat, NEAR_TREES, true, 0.3],
    [oakCrown, oakMat, NEAR_TREES, true, 0.3],
    [oakTrunk, trunkMat, NEAR_TREES, true, 0.3],
    [stump, trunkMat, NEAR_TREES, true, 0.3],
    [farPine, crownMat, FAR_TREES, false, 0.5],
    [farOak, oakMat, FAR_TREES, false, 0.5],
    [bush, bushMat, BUSHES, false, 0.3],
  ];
  const meshes = kinds.map(([parts, mat, cap, shadow]) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(parts(), 'smooth'), mat, cap);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const [pines, pineTrunks, oaks, oakTrunks, stumps, farPines, farOaks, bushes] = meshes as [
    THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh,
    THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh,
  ];

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sv = new THREE.Vector3();
  const put = (mesh: THREE.InstancedMesh): void => {
    mesh.setMatrixAt(mesh.count++, m);
  };
  /** Oak groves: lower, gentler ground in a coarse patchwork; pines everywhere else. */
  const oakish = (x: number, z: number): boolean => valueNoise(x / 70, z / 70, 307) > 0.58 && terrainHeight(x, z) < 30;
  /** Turned at random, leaning a touch, scaled, seated on the ground. */
  const pose = (i: number, x: number, z: number, s: number, salt: number): void => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, salt) * Math.PI * 2);
    tilt.setFromEuler(e.set((hash2(i, salt + 1) - 0.5) * 0.1, 0, (hash2(i, salt + 2) - 0.5) * 0.1));
    q.premultiply(tilt);
    m.compose(p.set(x, seat(x, z, 0.6 * s), z), q, sv.set(s, s * (0.85 + hash2(i, salt + 3) * 0.4), s));
  };
  /** A point in the band [inner, outer] past the valley edge (uniform over the square ring). */
  const ringPoint = (i: number, salt: number, outer: number): [number, number] => [-outer + hash2(i, salt) * (SPAN + 2 * outer), -outer + hash2(i, salt + 1) * (SPAN + 2 * outer)];

  // Near woods: full trees, stumps where the settlers have been felling near the edge.
  for (let i = 0; pines.count + oaks.count < NEAR_TREES && i < NEAR_TREES * 12; i++) {
    const [x, z] = ringPoint(i, 401, NEAR_REACH);
    const d = edgeDistance(x, z);
    if (d < 3 || d > NEAR_REACH) continue;
    const f = forestDensity(x, z);
    if (d < 16 && f < 0.5 && hash2(i, 403) < 0.06 && stumps.count < NEAR_TREES) {
      pose(i, x, z, 0.8 + hash2(i, 404) * 0.5, 405);
      put(stumps);
      continue;
    }
    if (hash2(i, 406) > f * f * 0.95 + 0.012) continue;
    // Young, smaller trees at a wood's edge; old, big ones deep inside.
    const s = (0.6 + hash2(i, 407) * 0.55) * (0.8 + f * 0.55);
    pose(i, x, z, s, 408);
    if (oakish(x, z) ? hash2(i, 412) < 0.7 : hash2(i, 412) < 0.1) {
      put(oaks);
      put(oakTrunks);
    } else {
      put(pines);
      put(pineTrunks);
    }
  }

  // Far woods: one simple mesh a tree, a little bigger so the canopy reads through the haze.
  for (let i = 0; farPines.count + farOaks.count < FAR_TREES && i < FAR_TREES * 14; i++) {
    const [x, z] = ringPoint(i, 501, FAR_REACH);
    const d = edgeDistance(x, z);
    if (d <= NEAR_REACH || d > FAR_REACH) continue;
    const f = forestDensity(x, z);
    if (hash2(i, 503) > f * f) continue;
    const s = (0.8 + hash2(i, 504) * 0.6) * (0.85 + f * 0.5);
    pose(i, x, z, s, 505);
    put(oakish(x, z) ? (hash2(i, 509) < 0.7 ? farOaks : farPines) : hash2(i, 509) < 0.08 ? farOaks : farPines);
  }

  // Bushes: thick along the woods' edges, a few out in the meadows.
  for (let i = 0; bushes.count < BUSHES && i < BUSHES * 14; i++) {
    const [x, z] = ringPoint(i, 601, 120);
    const d = edgeDistance(x, z);
    if (d < 2 || d > 120) continue;
    const f = forestDensity(x, z);
    const edge = f > 0.08 && f < 0.6 ? 1 - Math.abs(f - 0.3) / 0.3 : 0;
    if (hash2(i, 603) > edge * 0.8 + 0.03) continue;
    const s = 0.55 + hash2(i, 604) * 0.8;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(i, 605) * Math.PI * 2);
    m.compose(p.set(x, seat(x, z, 0.5 * s), z), q, sv.set(s, s * (0.75 + hash2(i, 606) * 0.4), s));
    put(bushes);
  }
  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  return {
    counts: { near: pines.count + oaks.count, far: farPines.count + farOaks.count, bushes: bushes.count },
    setSeason(season) {
      crownMat.color.setHex(SEASON_PINES[season]);
      oakMat.color.setHex(SEASON_OAKS[season]);
      bushMat.color.setHex(SEASON_BUSHES[season]);
      oaks.visible = farOaks.visible = season !== 'winter';
    },
    setKit(kit) {
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = buildGeometry(kinds[i]![0](), kit, kinds[i]![4]);
      });
    },
  };
}

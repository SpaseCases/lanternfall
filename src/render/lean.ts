import * as THREE from 'three';
import type { Casters } from './stillShadows.ts';
import { veil } from './veil.ts';

// 13: one walk over the scene before each frame, for what three.js would otherwise do the long way:
// - a mesh with no instances still costs a full draw's setup, twice with its shadow: it's put on no layer;
// - a changed instance buffer is sent whole, room for hundreds and all: only the instances in use are;
// - shadows share one material, set up anew whenever instanced and plain meshes take turns: one of each kind instead;
// - a mesh marked `keepInView` is skipped when none of its instances can be seen;
// - land and far woods are cut in squares (`splitLand`, `inSections`), and only the squares in view are drawn.
// - 13b: things are placed (`placeScene`) in the same walk, and only those that moved: three.js works every one out anew.
// It also puts the fog of war's veil on anything new. Nothing here changes the picture.

/** The shared shadow materials: plain, instanced, instanced with colours. */
const depths = [0, 1, 2].map(() => {
  const m = new THREE.MeshDepthMaterial();
  m.userData.still = true;
  return m;
});
/** Meshes that were taken off their layer for having no instances. */
const emptied = new WeakMap<THREE.Object3D, number>();
/** Per buffer: the version last looked at, and how many of its instances the card has as they are now. */
const seen = new WeakMap<THREE.InstancedBufferAttribute, { version: number; n: number }>();
/** Meshes skipped out of view that haven't been drawn yet: each is drawn once wherever it is, so it reaches the card while loading and not when the camera first turns to it. */
const fresh = new WeakSet<THREE.Object3D>();
let drawnOnce: THREE.Object3D[] = [];
/** Empty meshes being drawn this frame with one instance of no size (`warm`). */
let warmed: { mesh: THREE.InstancedMesh; was: Float32Array }[] = [];
/** Metres round a mesh's instances that parts moved by their shader (flags, sails) may reach. */
const REACH = 4;
/** 13b: the kinds of empty mesh (`visit`) that have been drawn once, or have shown by themselves. */
const met = new WeakMap<THREE.Material, number>();

/** Only the first `n` instances of a buffer waiting to be sent go to the graphics card. Exported for its test. */
export function trim(a: THREE.InstancedBufferAttribute, n: number): void {
  const s = seen.get(a);
  // The first time all of it is sent (three.js makes the buffer).
  if (!s) return void seen.set(a, { version: a.version, n: a.count });
  if (s.version === a.version) {
    if (n <= s.n) return;
    // More are shown than were sent (more grass at a higher quality).
    a.needsUpdate = true;
  }
  s.version = a.version;
  // A builder that sent only a part from the middle on knows what it is doing.
  if (a.updateRanges.length > 1 || (a.updateRanges[0] && a.updateRanges[0].start > 0)) return void (s.n = Math.max(s.n, n));
  // A range still here was never sent (the mesh was out of sight): keep what it covered.
  const want = Math.min(a.array.length, Math.max(a.updateRanges[0]?.count ?? 0, n * a.itemSize));
  a.clearUpdateRanges();
  if (want > 0) a.addUpdateRange(0, want);
  s.n = n;
}

/** Lets a mesh be skipped while none of its instances are in view (its instances' matrices must mark their changes). */
export function keepInView(mesh: THREE.InstancedMesh): void {
  mesh.frustumCulled = true;
  mesh.userData.at = -1;
  fresh.add(mesh);
}

/** A big land mesh as squares `cell` metres wide, sharing its vertices (a change to its colours shows in all). The mesh itself is only the parent. */
export function splitLand(geo: THREE.BufferGeometry, mat: THREE.Material, cell: number): THREE.Group {
  const pos = geo.getAttribute('position'), index = geo.index!.array;
  const bins = new Map<string, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!, b = index[i + 1]!, c = index[i + 2]!;
    const key = `${Math.floor((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 / cell)},${Math.floor((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 / cell)}`;
    let list = bins.get(key);
    if (!list) bins.set(key, (list = []));
    list.push(a, b, c);
  }
  const group = new THREE.Group(), v = new THREE.Vector3(), box = new THREE.Box3();
  for (const list of bins.values()) {
    const g = new THREE.BufferGeometry();
    for (const [name, at] of Object.entries(geo.attributes)) g.setAttribute(name, at);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1));
    box.makeEmpty();
    for (const k of list) box.expandByPoint(v.fromBufferAttribute(pos, k));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    fresh.add(mesh);
    group.add(mesh);
  }
  return group;
}

const SECTION = 160;
/**
 * A mesh with thousands of instances all over the land, drawn as one mesh per square instead. The builder goes on filling
 * the mesh it knows; whenever that changes its instances are dealt out again. For meshes that throw no shadow.
 */
export function inSections(mesh: THREE.InstancedMesh): void {
  mesh.userData.sections = { at: -1, n: -1, parts: new Map<number, THREE.InstancedMesh>() } satisfies Sections;
}
interface Sections { at: number; n: number; parts: Map<number, THREE.InstancedMesh> }

function deal(mesh: THREE.InstancedMesh, s: Sections): void {
  const src = mesh.instanceMatrix.array as Float32Array, tint = mesh.instanceColor?.array as Float32Array | undefined;
  const bins = new Map<number, number[]>();
  for (let i = 0; i < mesh.count; i++) {
    if (src[i * 16 + 15] === 0) continue; // taken out in place
    const key = Math.floor(src[i * 16 + 12]! / SECTION) * 1000 + Math.floor(src[i * 16 + 14]! / SECTION);
    let list = bins.get(key);
    if (!list) bins.set(key, (list = []));
    list.push(i);
  }
  for (const [key, part] of s.parts) if (!bins.has(key)) part.count = 0;
  for (const [key, list] of bins) {
    let part = s.parts.get(key);
    if (!part || part.instanceMatrix.count < list.length) {
      if (part) {
        mesh.remove(part);
        part.dispose();
      }
      part = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.ceil(list.length * 1.3) + 8);
      if (tint) part.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(part.instanceMatrix.count * 3), 3);
      part.receiveShadow = mesh.receiveShadow;
      keepInView(part);
      s.parts.set(key, part);
      mesh.add(part);
    }
    const m = part.instanceMatrix.array as Float32Array, c = part.instanceColor?.array as Float32Array | undefined;
    // Most squares hold what they held: those aren't sent or measured again.
    let moved = part.count !== list.length, dyed = false;
    for (let n = 0; n < list.length; n++) {
      const i = list[n]!;
      for (let k = 0; k < 16; k++) if (m[n * 16 + k] !== src[i * 16 + k]) (m[n * 16 + k] = src[i * 16 + k]!), (moved = true);
      if (c && tint) for (let k = 0; k < 3; k++) if (c[n * 3 + k] !== tint[i * 3 + k]) (c[n * 3 + k] = tint[i * 3 + k]!), (dyed = true);
    }
    part.count = list.length;
    if (moved) part.instanceMatrix.needsUpdate = true;
    if (dyed) part.instanceColor!.needsUpdate = true;
  }
}

/**
 * Has an empty mesh drawn once, unseen (one instance of no size), soon after it's made: its shader and buffers are
 * then ready before the first one of it shows. Without it, the first look through the general's eyes stopped the game.
 */
export function warm(mesh: THREE.InstancedMesh): void {
  mesh.userData.warm = true;
  mesh.instanceMatrix.array.fill(0, 0, 16);
}

/** 13b: empties the meshes that were drawn unseen this frame again: right after the drawing, so no builder ever finds the one in them. */
export function unwarm(): void {
  for (const { mesh, was } of warmed) {
    // (A real first instance has a 1 in its matrix's corner.)
    if (mesh.instanceMatrix.array[15] !== 0) continue;
    if (mesh.count === 1) mesh.count = 0;
    mesh.instanceMatrix.array.set(was);
    mesh.instanceMatrix.needsUpdate = true;
  }
  warmed = [];
}

/** 13b: where this frame's shadow throwers go (stillShadows.ts), if anyone asked. */
let casting: Casters | undefined;

export function leanScene(scene: THREE.Object3D, casters?: Casters): void {
  unwarm();
  for (const o of drawnOnce) o.frustumCulled = true;
  drawnOnce = [];
  casting = casters;
  casters?.start();
  scene.traverseVisible(visit);
  casters?.end();
  casting = undefined;
}

/** 13b: `leanScene` for the town's scene, placing everything on the way. Gives back the scene's children with anything to draw: most of the others are empty meshes. */
export function placeScene(scene: THREE.Scene, casters?: Casters): THREE.Object3D[] {
  unwarm();
  for (const o of drawnOnce) o.frustumCulled = true;
  drawnOnce = [];
  casting = casters;
  casters?.start();
  place(scene, false);
  casters?.end();
  casting = undefined;
  return scene.children.filter((o) => o.visible && (o.layers.mask !== 0 || o.children.length > 0));
}

/** Where a thing stood when it was last placed: position, turn and size. */
type Placed = THREE.Object3D & { placedAt?: Float64Array; placedIn?: THREE.Object3D | null };
const plain = THREE.Object3D.prototype.updateMatrixWorld;

/** Empty, off its layer and with nothing left to make ready. */
const settled = (o: THREE.Object3D): boolean => (o as THREE.InstancedMesh).count === 0 && o.layers.mask === 0 && o.userData.warm === false;

function place(o: Placed, force: boolean): void {
  if (o.children.length === 0 && settled(o)) {
    if (force) o.matrixWorldNeedsUpdate = true;
    return;
  }
  if (o.updateMatrixWorld !== plain) o.updateMatrixWorld(force); // (one that does more than be placed, such as a camera)
  else {
    if (!o.matrixAutoUpdate) force = true; // whoever sets its matrix by hand needn't say so
    else if (moved(o)) o.updateMatrix();
    if (o.matrixWorldNeedsUpdate || force) {
      if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
      else o.matrixWorld.copy(o.matrix);
      o.matrixWorldNeedsUpdate = false;
      force = true;
    }
  }
  visit(o);
  const list = o.children;
  for (let i = 0; i < list.length; i++) {
    const c = list[i]!;
    if (c.visible) place(c, force);
    else if (force) c.matrixWorldNeedsUpdate = true; // for when it shows
  }
}

function moved(o: Placed): boolean {
  const p = o.position, q = o.quaternion, s = o.scale;
  let a = o.placedAt;
  if (!a) a = o.placedAt = new Float64Array(10).fill(NaN);
  if (o.placedIn === o.parent && a[0] === p.x && a[1] === p.y && a[2] === p.z && a[3] === q.x && a[4] === q.y && a[5] === q.z && a[6] === q.w && a[7] === s.x && a[8] === s.y && a[9] === s.z) return false;
  o.placedIn = o.parent;
  a[0] = p.x; a[1] = p.y; a[2] = p.z; a[3] = q.x; a[4] = q.y; a[5] = q.z; a[6] = q.w; a[7] = s.x; a[8] = s.y; a[9] = s.z;
  return true;
}

function visit(o: THREE.Object3D): void {
  const mesh = o as THREE.InstancedMesh;
  if (!mesh.isMesh || !mesh.material) return;
  if (settled(mesh)) return;
  if (Array.isArray(mesh.material)) for (const m of mesh.material) veil(m);
  else veil(mesh.material);
  if (mesh.isInstancedMesh) {
    const s = mesh.userData.sections as Sections | undefined;
    if (s) {
      const at = mesh.instanceMatrix.version + (mesh.instanceColor?.version ?? 0);
      if (s.at !== at || s.n !== mesh.count) {
        s.at = at;
        s.n = mesh.count;
        deal(mesh, s);
      }
      // The builder may have swapped the model (another look or quality).
      for (const part of s.parts.values()) part.geometry = mesh.geometry;
      mesh.layers.mask = 0;
      return;
    }
    // 13b: the first empty mesh of each material is drawn so too: otherwise its shader is set up when the first one shows
    // (a damaged house in a siege), a frame of 50 to 200 ms.
    if (mesh.count === 0 && mesh.userData.warm === undefined && !Array.isArray(mesh.material)) {
      const as = 1 << ((mesh.instanceColor ? 2 : 0) + (mesh.castShadow ? 1 : 0)), had = met.get(mesh.material) ?? 0;
      mesh.userData.warm = !(had & as);
      met.set(mesh.material, had | as);
    }
    if (mesh.count === 0 && mesh.userData.warm && warmed.length < 3) {
      const a = mesh.instanceMatrix;
      warmed.push({ mesh, was: a.array.slice(0, 16) as Float32Array });
      a.array.fill(0, 0, 16);
      a.needsUpdate = true;
      mesh.count = 1;
    }
    if (mesh.count > 0) mesh.userData.warm = false;
    if (mesh.count === 0) {
      if (mesh.layers.mask !== 0) {
        emptied.set(mesh, mesh.layers.mask);
        mesh.layers.mask = 0;
      }
      return;
    }
    if (mesh.layers.mask === 0) {
      const was = emptied.get(mesh);
      if (was !== undefined) mesh.layers.mask = was;
    }
    if (mesh.userData.at !== undefined) {
      const at = mesh.instanceMatrix.version * 4096 + mesh.count;
      if (mesh.userData.at !== at) {
        mesh.userData.at = at;
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius += REACH;
      }
    }
    trim(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) trim(mesh.instanceColor, mesh.count);
  }
  if (fresh.delete(mesh)) {
    mesh.frustumCulled = false;
    drawnOnce.push(mesh);
  }
  if (mesh.castShadow && !mesh.customDepthMaterial) mesh.customDepthMaterial = depths[!mesh.isInstancedMesh ? 0 : mesh.instanceColor ? 2 : 1]!;
  // Shadow materials of their own mean a shape that moves (people, sails), except those marked as still (cut walls, worn houses).
  if (casting && mesh.castShadow && mesh.layers.mask & 1) casting.add(mesh, !(mesh.customDepthMaterial as THREE.Material).userData.still);
}

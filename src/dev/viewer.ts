// 7b: the asset viewer (viewer.html, dev only, not in the build; replaces cast.html). Every
// model in src/dev/catalog.ts, drawn with the game's own geometry (buildGeometry, the crowd
// renderer, createViewModel), its materials and its looks (createPixelPass), never lookalikes.
//
// The address holds the view, so a link or a screenshot script can open it again:
//   m=<id>              the model (catalog id: tower, prop:well, tree:oak, gear:sword, unit:knight, fp:sword)
//   yaw, pitch, dist    the camera, in degrees and metres (tx, ty, tz: where it looks)
//   look=lowpoly|pixel|pixel-fine|voxel   season=spring|summer|autumn|winter   night=1   wire=1
//   spin=1  grid=0  figure=0 (the 1.8 m person for scale)
//   people: clip=idle|walk|run|chop|death|interact (more: src/data/villagerClips.ts, armyClips.ts)  phase=0..1  play=1
//           clips=idle,run,chop (a gallery: each clip a row)  ang=0,45,90,180 (degrees, a column each)
//           tint=N (the colours unit id N wears)  crest=22408c,dec460
//   general: pose=rest|block|swing0|swing1|half|full   eye=1 (his own view: fov 72, near 0.3)
// window.viewerReady turns true after the first full frame; window.__viewer has show(id),
// ids(), info() for scripted checks.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { tintFor } from '../render/castLooks.ts';
import { SEASON_GRASS } from '../render/city/terrain.ts';
import { setCrest } from '../render/crest.ts';
import { createCrowd, loadCrowd } from '../render/crowd.ts';
import { HORSE_COATS, horseBody } from '../data/horseCoats.ts';
import { horseClip } from '../data/riders.ts';
import { ARMY_CLIPS } from '../data/armyClips.ts';
import { VILLAGER_CLIPS } from '../data/villagerClips.ts';
import { createViewModel, VIEW_LAYER } from '../render/general/viewModel.ts';
import { createGlow, createPixelPass, LOOK_NAMES, LOOKS, type LookName } from '../render/look.ts';
import { modelGeometry } from '../render/hidden.ts';
import { createTownMaterials, tickTown } from '../render/city/townMaterial.ts';
import { tickWind } from '../render/city/wind.ts';
import { BOW, MELEE, type Season } from '../sim/config.ts';
import type { General } from '../sim/types.ts';
import { ANIMALS, ANIMAL_CLIPS, CATALOG, closestIds, findEntry, GROUPS, RIDERS, tintOf, type Source } from './catalog.ts';

/** The clips a body's file holds, in its order: the army's (src/data/armyClips.ts) or the villagers', whose first six everyone has. */
const clipsOf = (name: string): readonly string[] => (/^(raider|knight|general)/.test(name) ? ARMY_CLIPS.filter((c) => /^raider(-scout)?(-[bc])?(-far)?$/.test(name) || !c.endsWith('-torch')) : RIDERS.includes(name) ? ['', '-low'].flatMap((l) => Object.values(ANIMAL_CLIPS).map((c) => c + l)) : (ANIMALS as readonly string[]).includes(name) ? Object.values(ANIMAL_CLIPS) : VILLAGER_CLIPS);
/** 7g: animal motion names (gallop, graze, fall, rear) → the crowd's clip slots; other names pass through. */
const slotOf = (c: string): string => { const [, m, low] = /^(.*?)(-low)?$/.exec(c)!; return ((ANIMAL_CLIPS as Record<string, string>)[m!] ?? m!) + (low ?? ''); };

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const POSES = ['rest', 'block', 'swing0', 'swing1', 'half', 'full'] as const;
type Pose = (typeof POSES)[number];
const EYE = 1.7; // the general's eye height: his first-person model stands this high over the grid

// ---------- state from the address ----------

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
const flag = (k: string, d: boolean): boolean => (q.has(k) ? q.get(k) !== '0' : d);
const S = {
  m: q.get('m') ?? 'keep',
  look: (LOOK_NAMES.includes(q.get('look') as LookName) ? q.get('look') : 'lowpoly') as LookName,
  season: (SEASONS.includes(q.get('season') as Season) ? q.get('season') : 'summer') as Season,
  night: flag('night', false),
  wire: flag('wire', false),
  spin: flag('spin', false),
  grid: flag('grid', true),
  figure: flag('figure', true),
  clip: slotOf(q.get('clip') ?? 'idle'),
  phase: num('phase', 0.35),
  play: flag('play', false),
  clips: q.get('clips') ?? '',
  ang: q.get('ang') ?? '',
  tint: num('tint', 1),
  crest: q.get('crest') ?? '',
  pose: (POSES.includes(q.get('pose') as Pose) ? q.get('pose') : 'rest') as Pose,
  eye: flag('eye', false),
};
// The camera from the address applies to the first model only; later ones are framed to fit.
let camFromUrl = q.has('yaw') || q.has('pitch') || q.has('dist');
if (S.crest) {
  const c = S.crest.split(',');
  setCrest({ field: `#${c[0]}`, charge: `#${c[1] ?? c[0]}` });
}

// ---------- renderer and the world (values as src/render/scene.ts sets them) ----------

const host = document.getElementById('view')!;
const errBox = document.getElementById('err')!;
const statsBox = document.getElementById('stats')!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9; // scene.ts EXPOSURE
renderer.info.autoReset = false;
host.appendChild(renderer.domElement);
const pixel = createPixelPass(renderer);

const scene = new THREE.Scene();
const BG_DAY = new THREE.Color(0x15171a);
const BG_NIGHT = new THREE.Color(0x0b0e16);
scene.background = BG_DAY.clone();
const hemi = new THREE.HemisphereLight(0xb8c4d2, 0x968760, 1.3); // scene.ts setClock at day
hemi.layers.enable(VIEW_LAYER);
const sun = new THREE.DirectionalLight(0xffe3bd, 2.65);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.04;
sun.layers.enable(VIEW_LAYER);
scene.add(hemi, sun, sun.target);
const glow = createGlow(scene, 64);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: SEASON_GRASS[S.season] }));
ground.position.y = -0.005;
ground.receiveShadow = true;
scene.add(ground);
let grid: THREE.GridHelper | null = null;

/** A plain 1.8 m person for scale. */
const figure = new THREE.Group();
{
  const mat = new THREE.MeshLambertMaterial({ color: 0x8c939c });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 1.5, 10).translate(0, 0.75, 0), mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8).translate(0, 1.67, 0), mat);
  figure.add(body, head);
  figure.traverse((o) => (o.castShadow = true));
}
scene.add(figure);

const camera = new THREE.PerspectiveCamera(45, 1, 0.02, 2000);
camera.layers.enable(VIEW_LAYER);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.autoRotateSpeed = 3;

function resize(): void {
  const w = host.clientWidth;
  const h = host.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- building one model ----------

interface Built {
  root: THREE.Object3D;
  box: THREE.Box3;
  tris: number;
  parts: string;
  lights: THREE.Vector3[];
  note?: string;
  fp?: boolean;
  /** A clips × angles grid of one person: framed from the front. */
  gallery?: boolean;
  update?(t: number): void;
  dispose(): void;
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
  });
}

/** Bounds of the visible meshes only (the general's arms keep the other weapons, hidden). */
function visibleBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const visit = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return box;
}

function trisOf(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}

function buildParts(src: Extract<Source, { kind: 'parts' }>): Built {
  const root = new THREE.Group();
  let tris = 0;
  let parts = 0;
  let hidden = 0;
  for (const p of src.pieces) {
    if (p.only && p.only !== S.season) continue;
    const colour = tintOf(p, S.season);
    if (colour === 0) {
      hidden++;
      continue;
    }
    const geo = modelGeometry(p.parts, LOOKS[S.look].kit);
    // The game's building and forest material: flat-shaded Lambert over vertex colours, the
    // season tint as the material colour (townView.ts, forest.ts).
    const mat = createTownMaterials().of(geo);
    mat.color.setHex(colour);
    const mesh = new THREE.Mesh(geo, mat);
    if (p.at) mesh.applyMatrix4(p.at);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    tris += trisOf(geo);
    parts += p.parts.length;
  }
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  return {
    root,
    box,
    tris,
    parts: String(parts),
    lights: (src.lights ?? []).map((l) => new THREE.Vector3(...l)),
    note: hidden ? `crown hidden in ${S.season} (bare), as in the game` : undefined,
    dispose: () => disposeTree(root),
  };
}

async function buildCrowd(name: string, note?: string): Promise<Built> {
  const data = await loadCrowd(`./units/${name}.bin`);
  const all = clipsOf(name);
  const asked = (S.clips ? S.clips.split(',').map(slotOf) : [S.clip]).filter((c) => all.includes(c));
  const clips = asked.length ? asked : ['idle'];
  const angs = S.ang ? S.ang.split(',').map((a) => THREE.MathUtils.degToRad(Number(a))) : [0];
  const tint = tintFor(name.replace(/-far$/, ''), S.tint);
  const crowd = createCrowd(scene, data, Math.max(1, clips.length * angs.length), true, { smooth: /^(villager|raider|knight|general)/.test(name) });
  // 7g: a lance rider comes with a horse under him, its coat by the tint number, in the same movement from the same start.
  const mount = RIDERS.includes(name) ? createCrowd(scene, await loadCrowd(`./units/${horseBody(HORSE_COATS[S.tint % HORSE_COATS.length]!)}.bin`), Math.max(1, clips.length * angs.length), true) : null;
  const m = new THREE.Matrix4();
  const box = new THREE.Box3();
  data.geometry.computeBoundingBox();
  const one = data.geometry.boundingBox!;
  // 7g: animals are longer than a person; space the gallery by the model's size.
  const sz = one.getSize(new THREE.Vector3());
  const CELL = Math.max(2.3, Math.max(sz.x, sz.z) + 0.6);
  let i = 0;
  clips.forEach((clip, r) => {
    const info = data.clips[all.indexOf(clip)] ?? data.clips[0]!;
    angs.forEach((yaw, c) => {
      // As cast.html did: each clip a row, stacked downward; each angle a column.
      m.makeRotationY(yaw).setPosition(c * CELL, -r * CELL, 0);
      // The crowd's clock runs from 0; a start of -t shows time t into the clip.
      mount?.set(i, m, horseClip(all.indexOf(clip)), -S.phase * info.seconds, !clip.startsWith('death'), 1);
      crowd.set(i++, m, all.indexOf(clip), -S.phase * info.seconds, !mount || !clip.startsWith('death'), 1, tint);
      box.union(one.clone().applyMatrix4(m));
    });
  });
  crowd.finish(i);
  crowd.setTime(0);
  mount?.finish(i);
  mount?.setTime(0);
  const root = mount ? new THREE.Group().add(crowd.mesh, mount.mesh) : crowd.mesh;
  return {
    root,
    box,
    tris: data.triangles + (mount?.data.triangles ?? 0),
    parts: clips.length * angs.length > 1 ? `${clips.length} clips × ${angs.length} angles` : `clip ${clips[0]} at ${S.phase}`,
    lights: [],
    note,
    gallery: clips.length * angs.length > 1,
    update: (t) => {
      crowd.setTime(S.play ? t : 0);
      mount?.setTime(S.play ? t : 0);
    },
    dispose: () => {
      crowd.dispose();
      mount?.dispose();
      data.geometry.dispose();
    },
  };
}

/** A general as the view model reads it (as tools/weapon-preview.ts fakeGeneral). */
function fakeGeneral(over: Partial<General>): General {
  return { weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over } as unknown as General;
}

function buildFp(weapon: 'sword' | 'axe' | 'bow'): Built {
  const vm = createViewModel();
  const settle = fakeGeneral({ weapon });
  for (let i = 0; i < 60; i++) vm.update(settle, 0, 0.05, 0, false);
  let pose = S.pose;
  if (weapon === 'bow' && !['half', 'full'].includes(pose)) pose = 'rest';
  if (weapon !== 'bow' && ['half', 'full'].includes(pose)) pose = 'rest';
  if (weapon === 'axe' && pose === 'block') pose = 'rest';
  if (pose === 'block') for (let i = 0; i < 60; i++) vm.update(fakeGeneral({ weapon, blocking: true }), 0, 0.05, 0, false);
  if (pose === 'half' || pose === 'full') {
    const g = fakeGeneral({ weapon, draw: pose === 'full' ? BOW.fullDraw : Math.round(BOW.fullDraw * 0.5) });
    for (let i = 0; i < 60; i++) vm.update(g, 0, 0.05, 0, false);
  }
  if (pose === 'swing0' || pose === 'swing1') {
    const combo = pose === 'swing0' ? 0 : 1;
    const t = MELEE[weapon as 'sword' | 'axe'].windup[combo]! + 1;
    vm.update(fakeGeneral({ weapon, swing: Math.floor(t), combo }), t, 0, 0, false);
  }
  vm.group.position.y = EYE;
  vm.group.updateMatrixWorld(true);
  let tris = 0;
  let meshes = 0;
  vm.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.visible) {
      tris += trisOf(mesh.geometry);
      meshes++;
    }
  });
  const box = visibleBox(vm.group);
  return { root: vm.group, box, tris, parts: `${meshes} meshes, pose ${pose}`, lights: [], fp: true, dispose: () => disposeTree(vm.group) };
}

async function build(src: Source): Promise<Built> {
  if (src.kind === 'parts') return buildParts(src);
  if (src.kind === 'crowd') return buildCrowd(src.name);
  if (src.kind === 'fp') return buildFp(src.weapon);
  return buildCrowd(src.on, `${src.gear} shown on ${src.on}; alone: node tools/asset-shot.ts gear:${src.gear}`);
}

// ---------- showing it ----------

let current: Built | null = null;
let shownId = '';
let token = 0;

function setGrid(box: THREE.Box3, show: boolean): void {
  if (grid) {
    scene.remove(grid);
    grid.geometry.dispose();
    (grid.material as THREE.Material).dispose();
    grid = null;
  }
  if (!S.grid || !show) return;
  const size = box.getSize(new THREE.Vector3());
  // 2 m cells (one game tile), at least 4 tiles past the model on each side.
  const cells = Math.max(4, Math.ceil((Math.max(size.x, size.z) + 8) / 4) * 2);
  grid = new THREE.GridHelper(cells * 2, cells, 0x6a717a, 0x3a3f46);
  grid.position.set(Math.round(((box.min.x + box.max.x) / 2) / 2) * 2, 0.003, Math.round(((box.min.z + box.max.z) / 2) / 2) * 2);
  scene.add(grid);
}

function frame(b: Built, refit: boolean): void {
  const box = b.box;
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const r = Math.max(0.3, size.length() / 2);
  // Shadows sized to the model.
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -(r + 3);
  sc.right = sc.top = r + 3;
  sc.near = 0.5;
  sc.far = 4 * r + 40;
  sc.updateProjectionMatrix();
  sun.target.position.copy(c);
  sun.position.copy(c).add(new THREE.Vector3(S.night ? -0.45 : 0.55, 0.9, S.night ? -0.3 : 0.4).normalize().multiplyScalar(2 * r + 15));
  figure.visible = S.figure && !b.fp && !b.gallery;
  figure.position.set(box.max.x + 0.8, 0, c.z);
  ground.visible = !(b.fp && S.eye) && !b.gallery;
  setGrid(box, !b.gallery);
  if (b.fp && S.eye) {
    // His own view: the game's first-person camera (fov 72, near 0.3) at his eyes.
    controls.enabled = false;
    camera.fov = 72;
    camera.near = 0.3;
    camera.position.set(0, EYE, 0);
    camera.lookAt(0, EYE, -1);
    camera.updateProjectionMatrix();
    return;
  }
  controls.enabled = true;
  camera.fov = 45;
  camera.near = b.fp ? 0.02 : Math.max(0.02, r / 200);
  camera.updateProjectionMatrix();
  if (!refit) return;
  const target = camFromUrl && q.has('tx') ? new THREE.Vector3(num('tx', c.x), num('ty', c.y), num('tz', c.z)) : c;
  const y0 = b.gallery ? 0 : 35;
  const p0 = b.gallery ? 6 : 18;
  const yaw = THREE.MathUtils.degToRad(camFromUrl ? num('yaw', y0) : y0);
  const pitch = THREE.MathUtils.degToRad(camFromUrl ? num('pitch', p0) : p0);
  const dist = camFromUrl ? num('dist', r * 3 + 0.5) : r / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.15 + 0.3;
  camFromUrl = false;
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist));
  controls.update();
}

function applyLooks(): void {
  scene.background = (S.night ? BG_NIGHT : BG_DAY).clone();
  hemi.intensity = S.night ? 1.55 : 1.3; // scene.ts setClock: night fill 1.55, day 1.3
  hemi.color.setHex(S.night ? 0x3d5688 : 0xb8c4d2);
  sun.color.setHex(S.night ? 0x9fb4ff : 0xffe3bd); // the moon at night
  sun.intensity = S.night ? 1.25 : 2.65;
  (ground.material as THREE.MeshLambertMaterial).color.setHex(SEASON_GRASS[S.season]);
  controls.autoRotate = S.spin;
  current?.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) (mat as THREE.MeshLambertMaterial).wireframe = S.wire;
  });
  glow.update([current?.lights ?? []], S.night ? 1 : 0);
}

async function show(id: string, keepCamera = false): Promise<void> {
  const my = ++token;
  const entry = findEntry(id);
  if (!entry) {
    errBox.textContent = `no model "${id}". Closest: ${closestIds(id).join(', ')}`;
    return;
  }
  errBox.textContent = '';
  let b: Built;
  try {
    b = await build(entry.build());
  } catch (e) {
    errBox.textContent = `${id}: ${(e as Error).message}`;
    console.error(e);
    return;
  }
  if (my !== token) {
    b.dispose();
    return;
  }
  if (current) {
    scene.remove(current.root);
    current.dispose();
  }
  current = b;
  scene.add(b.root);
  const refit = !keepCamera || id !== shownId;
  shownId = id;
  S.m = id;
  frame(b, refit);
  applyLooks();
  drawBar(entry.build().kind);
  markList();
  syncUrl();
  // One full frame now, so a caller (and viewerReady) sees it drawn even in a hidden tab,
  // where animation frames stop.
  draw(0);
}

// ---------- the address ----------

function syncUrl(): void {
  const p = new URLSearchParams();
  p.set('m', S.m);
  if (controls.enabled) {
    const off = camera.position.clone().sub(controls.target);
    const dist = off.length();
    p.set('yaw', THREE.MathUtils.radToDeg(Math.atan2(off.x, off.z)).toFixed(0));
    p.set('pitch', THREE.MathUtils.radToDeg(Math.asin(off.y / dist)).toFixed(0));
    p.set('dist', dist.toFixed(2));
    p.set('tx', controls.target.x.toFixed(2));
    p.set('ty', controls.target.y.toFixed(2));
    p.set('tz', controls.target.z.toFixed(2));
  }
  if (S.look !== 'lowpoly') p.set('look', S.look);
  if (S.season !== 'summer') p.set('season', S.season);
  for (const k of ['night', 'wire', 'spin', 'play', 'eye'] as const) if (S[k]) p.set(k, '1');
  for (const k of ['grid', 'figure'] as const) if (!S[k]) p.set(k, '0');
  const kind = findEntry(S.m)?.build().kind;
  if (kind === 'crowd' || kind === 'gear') {
    if (S.clips) p.set('clips', S.clips);
    else if (S.clip !== 'idle') p.set('clip', S.clip);
    if (S.ang) p.set('ang', S.ang);
    if (S.phase !== 0.35) p.set('phase', String(S.phase));
    if (S.tint !== 1) p.set('tint', String(S.tint));
    if (S.crest) p.set('crest', S.crest);
  }
  if (kind === 'fp' && S.pose !== 'rest') p.set('pose', S.pose);
  history.replaceState(null, '', `?${p.toString().replace(/%2C/g, ',')}`);
}
controls.addEventListener('end', syncUrl);

// ---------- the list and the controls ----------

const list = document.getElementById('list')!;
const search = document.getElementById('search') as HTMLInputElement;
const bar = document.getElementById('bar')!;

function drawList(): void {
  const f = search.value.trim().toLowerCase();
  list.textContent = '';
  for (const g of GROUPS) {
    const items = CATALOG.filter((e) => e.group === g && e.id.toLowerCase().includes(f));
    if (!items.length) continue;
    const h = document.createElement('h4');
    h.textContent = `${g} (${items.length})`;
    list.appendChild(h);
    for (const e of items) {
      const d = document.createElement('div');
      d.textContent = e.id;
      d.dataset.id = e.id;
      d.onclick = () => void show(e.id);
      list.appendChild(d);
    }
  }
  markList();
}

function markList(): void {
  for (const d of list.querySelectorAll<HTMLDivElement>('div')) {
    d.classList.toggle('on', d.dataset.id === S.m);
    if (d.dataset.id === S.m) d.scrollIntoView({ block: 'nearest' });
  }
}

function step(dir: number): void {
  const ids = [...list.querySelectorAll<HTMLDivElement>('div')].map((d) => d.dataset.id!);
  if (!ids.length) return;
  const i = ids.indexOf(S.m);
  void show(ids[(i + dir + ids.length) % ids.length]!);
}

search.oninput = drawList;
addEventListener('keydown', (e) => {
  if (e.target === search) {
    if (e.key === 'Escape') search.blur();
    if (e.key === 'Enter') step(0);
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    search.focus();
  } else if (e.key === ']') step(1);
  else if (e.key === '[') step(-1);
});

function select<T extends string>(label: string, options: readonly T[], value: T, set: (v: T) => void): HTMLElement {
  const l = document.createElement('label');
  l.append(label);
  const s = document.createElement('select');
  for (const o of options) s.add(new Option(o, o, false, o === value));
  s.onchange = () => set(s.value as T);
  l.appendChild(s);
  return l;
}

function check(label: string, value: boolean, set: (v: boolean) => void): HTMLElement {
  const l = document.createElement('label');
  const c = document.createElement('input');
  c.type = 'checkbox';
  c.checked = value;
  c.onchange = () => set(c.checked);
  l.append(c, label);
  return l;
}

/** Rebuilds the shown model (look, season, clip and pose changes), keeping the camera. */
const rebuild = (): void => void show(S.m, true);

function drawBar(kind: Source['kind']): void {
  bar.textContent = '';
  bar.append(
    select('look', LOOK_NAMES, S.look, (v) => ((S.look = v), rebuild())),
    select('season', SEASONS, S.season, (v) => ((S.season = v), rebuild())),
    check('night', S.night, (v) => ((S.night = v), rebuild())),
    check('wire', S.wire, (v) => ((S.wire = v), applyLooks(), syncUrl())),
    check('spin', S.spin, (v) => ((S.spin = v), applyLooks(), syncUrl())),
    check('grid', S.grid, (v) => ((S.grid = v), rebuild())),
    check('person', S.figure, (v) => ((S.figure = v), rebuild())),
  );
  if (kind === 'crowd' || kind === 'gear') {
    const src = findEntry(S.m)!.build();
    const body = src.kind === 'crowd' ? src.name : src.kind === 'gear' ? src.on : '';
    bar.append(
      select('clip', [...clipsOf(body)], S.clip, (v) => ((S.clip = v), (S.clips = ''), rebuild())),
      check('all clips', !!S.clips, (v) => ((S.clips = v ? VILLAGER_CLIPS.slice(0, 6).join(',') : ''), (S.ang = v ? '0,45,90,180' : ''), rebuild())),
      check('play', S.play, (v) => ((S.play = v), syncUrl())),
    );
    const l = document.createElement('label');
    l.append('phase');
    const n = document.createElement('input');
    n.type = 'number';
    n.min = '0';
    n.max = '1';
    n.step = '0.05';
    n.value = String(S.phase);
    n.style.width = '58px';
    n.onchange = () => ((S.phase = Math.min(1, Math.max(0, Number(n.value) || 0))), rebuild());
    l.appendChild(n);
    bar.appendChild(l);
  }
  if (kind === 'fp') bar.append(select('pose', POSES, S.pose, (v) => ((S.pose = v), rebuild())), check('his eyes', S.eye, (v) => ((S.eye = v), rebuild())));
}

// ---------- the loop ----------

addEventListener('error', (e) => (errBox.textContent = String(e.message)));
addEventListener('unhandledrejection', (e) => (errBox.textContent = String((e.reason as Error)?.message ?? e.reason)));

const t0 = performance.now();
function loop(): void {
  requestAnimationFrame(loop);
  const t = (performance.now() - t0) / 1000;
  // Flags, cloth, fires and working parts move, and at night the windows light up, as in the game.
  tickWind(t);
  tickTown(t, S.night ? 0 : 1, S.night ? 19 : 12);
  draw(t);
}

function draw(t: number): void {
  if (controls.enabled) controls.update();
  current?.update?.(t);
  renderer.info.reset();
  const lk = LOOKS[S.look];
  if (lk.pixel > 0) pixel.render(scene, camera, lk.pixel, lk.steps);
  else renderer.render(scene, camera);
  if (current) {
    const s = current.box.getSize(new THREE.Vector3());
    const mem = renderer.info.memory;
    statsBox.textContent =
      `${S.m}\n${current.tris.toLocaleString()} tris   ${s.x.toFixed(2)} × ${s.y.toFixed(2)} × ${s.z.toFixed(2)} m   parts ${current.parts}\n` +
      `draws ${renderer.info.render.calls}   geometries ${mem.geometries}   textures ${mem.textures}` +
      (current.note ? `\n${current.note}` : '');
  }
}

declare global {
  interface Window {
    viewerReady?: boolean;
    __viewer?: { show(id: string): Promise<void>; ids(): string[]; info(): { geometries: number; textures: number; calls: number; id: string; error: string } };
  }
}

window.__viewer = {
  show: (id) => show(id),
  ids: () => CATALOG.map((e) => e.id),
  info: () => ({ ...renderer.info.memory, calls: renderer.info.render.calls, id: shownId, error: errBox.textContent ?? '' }),
};

drawList();
loop();
await show(S.m);
window.viewerReady = true;

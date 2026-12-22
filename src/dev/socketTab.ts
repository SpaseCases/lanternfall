// 7b B4: the socket viewer (viewer.html?tab=sockets, dev only, not in the build). The owner moves
// and turns the general's shield while the animation plays, then saves it to src/data/sockets.json
// through the dev server (tools/vite/socketSink.ts). (Raiders' and soldiers' holds are solved in
// code since the new models: tools/people/army/.)
//
// - The general (first person): the shield's three keys (rest, tuck, block). Drag it with the
//   gizmo in the outside view; the fist and arm are solved to it by the view model (never a typed
//   hand angle, holds.md rule 2). His eyes' view on the left, outside on the right. The hold
//   checks (src/dev/holdChecks.ts, the same code as test/viewModel.test.ts) run on every frame.
//
// window.__sockets: { draft(), state(), nudge(dx, dy, dz), save() } for scripted checks.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { setSockets, sockets, FP_KNOWN, type Place, type SocketFile } from '../data/sockets.ts';
import { createViewModel, keyReach, shieldDefault, VIEW_LAYER, type ViewModel } from '../render/general/viewModel.ts';
import { MELEE, TICK_HZ } from '../sim/config.ts';
import type { General } from '../sim/types.ts';
import { frameProblems } from './holdChecks.ts';

type Key = 'rest' | 'tuck' | 'block';
type Anim = 'rest' | 'block' | 'swing0' | 'swing1';
const FPS = 60;
const KEY_ANIM: Record<Key, Anim> = { rest: 'rest', tuck: 'swing0', block: 'block' };

// ---------- the page ----------
const side = document.getElementById('list')!;
document.getElementById('search')!.style.display = 'none';
const view = document.getElementById('view')!;
const bar = document.getElementById('bar')!;
const stats = document.getElementById('stats')!;
const errBox = document.getElementById('err')!;
addEventListener('error', (e) => (errBox.textContent = String(e.message)));
addEventListener('unhandledrejection', (e) => (errBox.textContent = String((e.reason as Error)?.message ?? e.reason)));

const canvases = { eye: document.createElement('canvas'), out: document.createElement('canvas') };
for (const c of Object.values(canvases)) {
  c.style.cssText = 'position:absolute;top:0;height:100%;display:block';
  view.appendChild(c);
}
const mk = (c: HTMLCanvasElement): THREE.WebGLRenderer => {
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.setClearColor(0x15171a);
  return r;
};
const rEye = mk(canvases.eye);
const rOut = mk(canvases.out);

const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xb8c4d2, 0x968760, 1.3);
const sun = new THREE.DirectionalLight(0xffe3bd, 2.65);
sun.position.set(3, 6, 4);
// Lights are culled by the camera's layers: light both, since his eyes see only the view model's.
for (const l of [hemi, sun]) l.layers.enable(VIEW_LAYER);
scene.add(hemi, sun);
const grid = new THREE.GridHelper(4, 16, 0x3a4048, 0x2a2f35);
scene.add(grid);

// His eyes: at the view model's origin, looking down -Z (fov 72, near 0.3, as the game's camera).
const eyeCam = new THREE.PerspectiveCamera(72, 1, 0.3, 50);
eyeCam.layers.set(VIEW_LAYER);
const outCam = new THREE.PerspectiveCamera(40, 1, 0.02, 100);
outCam.layers.enable(VIEW_LAYER);
const orbit = new OrbitControls(outCam, canvases.out);
orbit.enableDamping = true;
const gizmo = new TransformControls(outCam, canvases.out);
gizmo.setSize(0.8);
const gizmoHelper = gizmo.getHelper();
scene.add(gizmoHelper);
gizmo.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !(e as unknown as { value: boolean }).value;
  if (!(e as unknown as { value: boolean }).value) {
    commit();
    drawPanel(); // the "at" and "turn" numbers
  }
});
const proxy = new THREE.Object3D();
scene.add(proxy);

// ---------- state ----------
const params = new URLSearchParams(location.search);
const S = {
  key: (params.get('key') ?? 'rest') as Key,
  anim: 'rest' as Anim,
  frame: 0,
  playing: false,
  space: 'local' as 'local' | 'world',
  mode: 'translate' as 'translate' | 'rotate',
};
S.anim = KEY_ANIM[S.key];
let draft: SocketFile = JSON.parse(JSON.stringify(sockets())) as SocketFile;
let saved = JSON.stringify(draft);
const undo: string[] = [];
const redo: string[] = [];
let lastCommitted = JSON.stringify(draft);
const dirty = (): boolean => JSON.stringify(draft) !== saved;
addEventListener('beforeunload', (e) => {
  if (dirty()) e.preventDefault();
});

/** Records the draft as one undo step (after a drag or a typed change) and applies it live. */
function commit(): void {
  const now = JSON.stringify(draft);
  if (now === lastCommitted) return;
  undo.push(lastCommitted);
  redo.length = 0;
  lastCommitted = now;
  apply();
}
function restore(json: string): void {
  draft = JSON.parse(json) as SocketFile;
  lastCommitted = json;
  apply();
  placeProxy();
  drawPanel();
}
/** The draft goes live: the view model reads the store every frame. */
function apply(): void {
  setSockets(draft);
  pose();
  markDirty();
}
function markDirty(): void {
  document.title = `${dirty() ? '● ' : ''}Lanternfall sockets`;
  const s = document.getElementById('save');
  if (s) s.textContent = dirty() ? 'Save ●' : 'Saved';
}

// ---------- the general ----------
const general = (over: Partial<General>): General => ({ weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over }) as unknown as General;
let vm: ViewModel | null = null;
/** Frames in each animation (60 a second): rest and block a second each, a stroke its ticks. */
function frames(a: Anim): number {
  if (a === 'swing0' || a === 'swing1') return Math.ceil((MELEE.sword.total[a === 'swing0' ? 0 : 1]! * FPS) / TICK_HZ) + 1;
  return FPS;
}
/** The view model at frame `f` of the animation: settled at rest, then stepped as the game does. */
function poseFrame(f: number): void {
  if (!vm) return;
  for (let i = 0; i < 60; i++) vm.update(general({}), 0, 0.05, 0, false);
  for (let i = 0; i <= f; i++) {
    if (S.anim === 'block') vm.update(general({ blocking: true }), 0, 1 / FPS, 0, false);
    else if (S.anim === 'rest') vm.update(general({}), 0, 1 / FPS, 0, false);
    else {
      const t = (i * TICK_HZ) / FPS;
      vm.update(general({ swing: Math.floor(t), combo: S.anim === 'swing0' ? 0 : 1 }), t, 1 / FPS, 0, false);
    }
  }
  vm.group.updateMatrixWorld(true);
}
let problems: string[] = [];
function pose(): void {
  poseFrame(S.frame);
  problems = vm ? frameProblems(vm, 'sword') : [];
  showChecks();
}
/** Runs every frame of the animation; jumps to the first bad one. */
function checkAll(): void {
  const n = frames(S.anim);
  for (let f = 0; f < n; f++) {
    poseFrame(f);
    if (vm && frameProblems(vm, 'sword').length) {
      S.frame = f;
      pose();
      drawPanel();
      return;
    }
  }
  pose();
  checksBox.textContent = `✓ all ${n} frames of ${S.anim} pass`;
  checksBox.style.color = '#8bd17c';
}
const fpPlaceOf = (key: Key): Place => draft.fp.shield?.[key] ?? shieldDefault(key);
function placeProxy(): void {
  const p = fpPlaceOf(S.key);
  proxy.position.set(...p.p);
  proxy.quaternion.set(...p.q);
}
gizmo.addEventListener('objectChange', () => {
  ((draft.fp.shield ??= {}) as Record<string, Place>)[S.key] = { p: proxy.position.toArray() as Place['p'], q: proxy.quaternion.toArray() as Place['q'] };
  setSockets(draft);
  pose();
  markDirty();
});

// ---------- switching ----------
function choose(): void {
  if (vm) {
    scene.remove(vm.group);
    vm.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    vm = null;
  }
  gizmo.detach();
  vm = createViewModel();
  scene.add(vm.group);
  S.anim = KEY_ANIM[S.key];
  S.frame = S.key === 'tuck' ? Math.round((MELEE.sword.windup[0]! * FPS) / TICK_HZ) : S.key === 'block' ? frames('block') - 1 : 0;
  placeProxy();
  gizmo.attach(proxy);
  pose();
  outCam.position.set(-1.5, 0.6, -2.3);
  orbit.target.set(-0.15, -0.35, -0.4);
  grid.position.y = -1.7;
  layout();
  drawPanel();
}

// ---------- the panel ----------
const checksBox = document.createElement('pre');
checksBox.style.cssText = 'margin:8px 10px;white-space:pre-wrap;font:12px ui-monospace,monospace';
function showChecks(): void {
  // 7b C: the arm is solved from the shield. A key the arm can't reach as placed turns the shield
  // about its bar, so it isn't where the gizmo put it: red (judged at the key, shoulder at rest;
  // blending between keys may turn it a degree or two, which is fine).
  const k = keyReach(fpPlaceOf(S.key));
  const off = Math.abs(k.turn) > (0.5 * Math.PI) / 180 || !k.reached;
  const deg = Math.round((k.turn * 180) / Math.PI);
  const keyNote = off ? `\n✗ ${S.key} key: not where you put it: the arm can't reach${k.reached ? `; turned ${deg}° about the bar` : ` even turned ${deg}° about the bar`}` : '';
  checksBox.textContent = (problems.length ? `✗ frame ${S.frame}: ${problems.join('\n  ')}` : `✓ frame ${S.frame}: no clipping, wrists and turn in range, nothing cut by the near plane, forearm in the straps`) + keyNote;
  checksBox.style.color = problems.length || off ? '#ff8a80' : '#8bd17c';
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const row = (label: string, ...kids: (Node | string)[]): HTMLElement => {
  const r = el('div', {}, el('span', { textContent: label }), ...kids);
  r.style.cssText = 'display:flex;gap:6px;align-items:center;padding:4px 10px;flex-wrap:wrap';
  return r;
};
function selectEl<T extends string>(options: readonly T[], value: T, set: (v: T) => void): HTMLSelectElement {
  const s = el('select');
  for (const o of options) s.append(el('option', { value: o, textContent: o, selected: o === value }));
  s.onchange = () => set(s.value as T);
  return s;
}
const btn = (text: string, on: () => void, id?: string): HTMLButtonElement => {
  const b = el('button', { textContent: text, onclick: on });
  if (id) b.id = id;
  return b;
};

function drawPanel(): void {
  side.replaceChildren();
  side.append(row('holds', 'shield (first person)'));
  side.append(row('key', selectEl(FP_KNOWN.shield as readonly Key[], S.key, (v) => ((S.key = v), choose()))));
  side.append(row('anim', selectEl(['rest', 'block', 'swing0', 'swing1'] as const, S.anim, (v) => ((S.anim = v), (S.frame = 0), pose(), drawPanel()))));
  const p = fpPlaceOf(S.key);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...p.q));
  side.append(row(`at (m)`, ...p.p.map((v) => el('code', { textContent: v.toFixed(3) }))));
  side.append(row(`turn (°)`, ...[e.x, e.y, e.z].map((v) => el('code', { textContent: THREE.MathUtils.radToDeg(v).toFixed(1) }))));
  side.append(row('drag', btn(S.mode === 'translate' ? '● move' : 'move', () => ((S.mode = 'translate'), gizmo.setMode('translate'), drawPanel())), btn(S.mode === 'rotate' ? '● turn' : 'turn', () => ((S.mode = 'rotate'), gizmo.setMode('rotate'), drawPanel())), btn(S.space === 'local' ? 'its axes' : 'view axes', () => ((S.space = S.space === 'local' ? 'world' : 'local'), gizmo.setSpace(S.space), drawPanel()))));
  side.append(row('', btn('Mirror (to the right)', mirror), btn('Reset key', reset)));
  side.append(row('', btn('Check all frames', checkAll)));
  side.append(el('p', { textContent: `${draft.fp.shield?.[S.key] ? 'Saved entry' : 'Built pose (no entry)'} · W move · E turn · Q axes. Drag in the right view.` }));
  side.append(row('', btn('Undo', () => undo.length && (redo.push(JSON.stringify(draft)), restore(undo.pop()!))), btn('Redo', () => redo.length && (undo.push(JSON.stringify(draft)), restore(redo.pop()!))), btn('Saved', () => void save(), 'save')));
  side.append(checksBox);
  for (const p of side.querySelectorAll('p')) (p as HTMLElement).style.cssText = 'margin:6px 10px;color:#7d8590;font-size:12px';
  showChecks();
  markDirty();
  drawBar();
}

function drawBar(): void {
  const n = frames(S.anim);
  const slider = el('input', { type: 'range', min: '0', max: String(n - 1), value: String(Math.min(S.frame, n - 1)) });
  slider.style.width = '260px';
  slider.oninput = () => {
    S.frame = Number(slider.value);
    pose();
    label.textContent = `${S.frame + 1}/${n}`;
  };
  const label = el('span', { textContent: `${S.frame + 1}/${n}` });
  label.id = 'frameLabel';
  const step = (d: number): void => {
    S.playing = false;
    S.frame = (S.frame + d + n) % n;
    pose();
    drawBar();
  };
  bar.replaceChildren(btn(S.playing ? 'Pause' : 'Play', () => ((S.playing = !S.playing), drawBar())), btn('◀', () => step(-1)), btn('▶', () => step(1)), slider, label);
}

function mirror(): void {
  const p = fpPlaceOf(S.key);
  ((draft.fp.shield ??= {}) as Record<string, Place>)[S.key] = { p: [-p.p[0], p.p[1], p.p[2]], q: [p.q[0], -p.q[1], -p.q[2], p.q[3]] };
  placeProxy();
  commit();
  drawPanel();
}
function reset(): void {
  if (draft.fp.shield) delete draft.fp.shield[S.key];
  if (draft.fp.shield && !Object.keys(draft.fp.shield).length) delete draft.fp.shield;
  placeProxy();
  commit();
  drawPanel();
}

async function save(): Promise<void> {
  const body = JSON.stringify(draft);
  const r = await fetch('/__sockets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  const j = (await r.json()) as { ok: boolean; errors?: string[] };
  if (!j.ok) {
    errBox.textContent = `Not saved (${r.status}):\n${(j.errors ?? []).join('\n')}`;
    return;
  }
  errBox.textContent = problems.length ? `Saved, but frame ${S.frame} fails: ${problems.join('; ')}` : '';
  saved = body;
  markDirty();
  showChecks();
}

addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if (e.key === 'w') (S.mode = 'translate'), gizmo.setMode('translate');
  else if (e.key === 'e') (S.mode = 'rotate'), gizmo.setMode('rotate');
  else if (e.key === 'q') (S.space = S.space === 'local' ? 'world' : 'local'), gizmo.setSpace(S.space);
  else if (e.key === ' ') (S.playing = !S.playing), drawBar();
  else return;
  drawPanel();
});

// ---------- drawing ----------
function layout(): void {
  const w = view.clientWidth;
  const h = view.clientHeight;
  const we = Math.floor(w / 2);
  // His eyes keep the game's 16:10 (fov 72 tall), letterboxed in their half.
  const he = Math.min(h, Math.round(we / 1.6));
  canvases.eye.style.left = '0';
  canvases.eye.style.width = `${we}px`;
  canvases.eye.style.height = `${he}px`;
  canvases.eye.style.top = `${Math.round((h - he) / 2)}px`;
  canvases.out.style.left = `${we}px`;
  canvases.out.style.width = `${w - we}px`;
  rEye.setSize(we, he, false);
  rOut.setSize(w - we, h, false);
  eyeCam.aspect = we / he || 1;
  eyeCam.updateProjectionMatrix();
  outCam.aspect = (w - we) / h;
  outCam.updateProjectionMatrix();
}
addEventListener('resize', layout);

let last = performance.now();
let acc = 0;
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (S.playing) {
    acc += dt * FPS;
    const n = frames(S.anim);
    while (acc >= 1) {
      acc -= 1;
      S.frame = (S.frame + 1) % n;
    }
    pose();
    const l = document.getElementById('frameLabel');
    if (l) l.textContent = `${S.frame + 1}/${n}`;
  }
  orbit.update();
  rEye.render(scene, eyeCam);
  rOut.render(scene, outCam);
  stats.textContent = `the general's shield ${S.key}, ${S.anim} · frame ${S.frame}${dirty() ? ' · unsaved' : ''}`;
  requestAnimationFrame(loop);
}

(window as unknown as { __sockets: unknown }).__sockets = {
  draft: () => draft,
  state: () => ({ ...S, problems, dirty: dirty() }),
  /** Moves the shield as a gizmo drag would (metres, in the view's axes), as one undo step. */
  nudge: (dx: number, dy: number, dz: number) => {
    proxy.position.add(new THREE.Vector3(dx, dy, dz));
    gizmo.dispatchEvent({ type: 'objectChange' } as never);
    commit();
  },
  save,
  /** Metres between the gizmo and the shield it moves (0 when the shown frame is the key's). */
  gap: () => (vm ? proxy.position.distanceTo(new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName('shield')!.matrixWorld)) : -1),
  choose: (key: Key) => {
    S.key = key;
    choose();
  },
};
choose();
requestAnimationFrame(loop);

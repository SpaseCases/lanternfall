// Dev-only cast gallery (cast.html, not part of the build): one baked character drawn with the
// game's own crowd renderer, every clip in a row, each row from several angles, frozen at one
// phase of the clip. For model checks: grips, gaps, clipping.
//   ?c=<name>  vox=1  phase=0..1  ang=yaw,yaw,..  clips=idle,run,..  zoom=1  cy=0.9 (look-at height)
//   cx=0 (look-at x offset within a cell)  pitch=0.15
//   tint=N (4b part 2: the person's colours, as unit id N would wear them)  crest=22408c,dec460

import * as THREE from 'three';
import { CLIP, createCrowd, loadCrowd, type ClipName } from '../render/crowd.ts';
import { tintFor } from '../render/castLooks.ts';
import { setCrest } from '../render/crest.ts';

const q = new URLSearchParams(location.search);
const name = q.get('c') ?? 'raider';
const vox = q.get('vox') === '1';
const phase = Number(q.get('phase') ?? 0.35);
const angs = (q.get('ang') ?? `0,${Math.PI / 4},${Math.PI / 2},${Math.PI}`).split(',').map(Number);
const clips = (q.get('clips') ?? 'idle,walk,run,chop,death,interact').split(',') as ClipName[];
const zoom = Number(q.get('zoom') ?? 1);
const cy = Number(q.get('cy') ?? 0.95);
const cx = Number(q.get('cx') ?? 0);
const pitch = Number(q.get('pitch') ?? 0.12);
const bright = Number(q.get('bright') ?? 1);
const tint = tintFor(name.replace(/-torch$/, ''), Number(q.get('tint') ?? 1));
const crest = q.get('crest')?.split(',');
if (crest) setCrest({ field: `#${crest[0]}`, charge: `#${crest[1] ?? crest[0]}` });

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a9aa8);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4a3a, 1.6 * bright));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.2 * bright);
sun.position.set(3, 6, 5);
scene.add(sun);

const data = await loadCrowd(`./units/${name}${vox ? '-voxel' : ''}.bin`);
const crowd = createCrowd(scene, data, clips.length * angs.length, false);
const CELL = 2.2; // metres per cell
const m = new THREE.Matrix4();
let i = 0;
clips.forEach((clip, r) => {
  const info = data.clips[CLIP[clip]]!;
  angs.forEach((yaw, c) => {
    m.makeRotationY(yaw).setPosition(c * CELL, -r * CELL, 0);
    // crowdTime stays 0; a start of -t shows time t into the clip.
    crowd.set(i++, m, CLIP[clip], -phase * info.seconds, true, tint);
  });
});
crowd.finish(i);
crowd.setTime(0);

// Orthographic, looking along -Z (the characters' yaw turns them), slightly from above.
const w = angs.length * CELL;
const h = clips.length * CELL;
const aspect = innerWidth / innerHeight;
let vw = w / zoom;
let vh = h / zoom;
if (vw / vh < aspect) vw = vh * aspect;
else vh = vw / aspect;
const cam = new THREE.OrthographicCamera(-vw / 2, vw / 2, vh / 2, -vh / 2, 0.1, 100);
// zoom 1: the whole grid (row 0 stands at y 0, rows go down by CELL); otherwise centre on (cx, cy) of cell (0, 0).
const target = zoom === 1 ? new THREE.Vector3((w - CELL) / 2, (2.0 - (clips.length - 1) * CELL - 0.1) / 2, 0) : new THREE.Vector3(cx, cy, 0);
cam.position.copy(target).add(new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(20));
cam.lookAt(target);
renderer.render(scene, cam);
document.getElementById('l')!.textContent = `${name}${vox ? ' voxel' : ''}  ${data.triangles} tris  phase ${phase}\nrows: ${clips.join(' ')}   cols: ${angs.map((a) => a.toFixed(2)).join(' ')}`;
(window as unknown as { castReady: boolean }).castReady = true;

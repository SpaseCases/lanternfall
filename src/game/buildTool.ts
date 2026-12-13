// Build mode: pick a tool (1-7 or the build bar), see a green or red ghost
// on the grid, left-click to place. Walls: hold the left button and drag a
// line. Gates go onto a wall segment. Esc puts the tool down. It only ever
// queues commands; the sim decides what actually gets built.

import * as THREE from 'three';
import { BUILDINGS, TILE, type BuildableKind } from '../sim/config.ts';
import { buildProblem, wallPlan } from '../sim/build.ts';
import { buildingAt, inGrid, tileOfMetres } from '../sim/grid.ts';
import type { Command, SimState } from '../sim/types.ts';

export type Tool = BuildableKind | 'demolish';
export const TOOLS: Tool[] = ['house', 'woodcutter', 'quarry', 'wall', 'gate', 'tower', 'demolish'];

const OK = new THREE.Color(0x58e06a);
const BAD = new THREE.Color(0xff4a3d);

export class BuildTool {
  tool: Tool | null = null;
  private mouse = new THREE.Vector2();
  private mouseIn = false;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hit = new THREE.Vector3();
  private hover: [number, number] | null = null;
  private dragStart: [number, number] | null = null;
  private ghost: THREE.Mesh;
  private ghostMat = new THREE.MeshBasicMaterial({ color: OK, transparent: true, opacity: 0.45, depthWrite: false });
  private wallGhost: THREE.InstancedMesh;
  private camera: THREE.PerspectiveCamera;
  private queue: (c: Command) => void;
  private getState: () => SimState;
  onChange: () => void = () => {};

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, el: HTMLElement, getState: () => SimState, queue: (c: Command) => void) {
    this.camera = camera;
    this.queue = queue;
    this.getState = getState;
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.ghostMat);
    this.ghost.visible = false;
    scene.add(this.ghost);
    const wg = new THREE.BoxGeometry(TILE * 0.96, 3.2, TILE * 0.96).translate(0, 1.6, 0);
    this.wallGhost = new THREE.InstancedMesh(wg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), 256);
    this.wallGhost.frustumCulled = false;
    this.wallGhost.count = 0;
    this.wallGhost.setColorAt(0, OK);
    scene.add(this.wallGhost);

    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.mouseIn = true;
    });
    el.addEventListener('pointerleave', () => (this.mouseIn = false));
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.tool) return;
      this.pick();
      if (!this.hover) return;
      if (this.tool === 'wall') {
        this.dragStart = this.hover;
        el.setPointerCapture(e.pointerId);
        return;
      }
      const [x, y] = this.anchor(this.hover);
      this.queue(this.tool === 'demolish' ? { t: 'demolish', x: this.hover[0], y: this.hover[1] } : { t: 'build', kind: this.tool, x, y });
    });
    el.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !this.dragStart) return;
      this.pick();
      const end = this.hover ?? this.dragStart;
      this.queue({ t: 'wall', x0: this.dragStart[0], y0: this.dragStart[1], x1: end[0], y1: end[1] });
      this.dragStart = null;
    });
  }

  select(tool: Tool | null): void {
    this.tool = this.tool === tool ? null : tool;
    this.dragStart = null;
    this.onChange();
  }

  /** A footprint's corner tile, centred on the hovered tile. */
  private anchor([x, y]: [number, number]): [number, number] {
    if (!this.tool || this.tool === 'demolish') return [x, y];
    const s = BUILDINGS[this.tool].size;
    const off = Math.floor((s - 1) / 2);
    return [x - off, y - off];
  }

  private pick(): void {
    this.hover = null;
    if (!this.mouseIn) return;
    this.ray.setFromCamera(this.mouse, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return;
    const tx = Math.floor(this.hit.x / TILE);
    const ty = Math.floor(this.hit.z / TILE);
    if (inGrid(tx, ty)) this.hover = [tileOfMetres(this.hit.x), tileOfMetres(this.hit.z)];
  }

  /** Called every frame: moves the ghost and colours it by whether the sim would accept it. */
  update(): void {
    const s = this.getState();
    this.pick();
    this.ghost.visible = false;
    this.wallGhost.count = 0;
    if (!this.tool || !this.hover) return;
    if (this.tool === 'wall') {
      const from = this.dragStart ?? this.hover;
      const plan = wallPlan(s, from[0], from[1], this.hover[0], this.hover[1]);
      let wood = s.wood;
      const m = new THREE.Matrix4();
      let n = 0;
      for (const [x, y] of plan) {
        if (n >= 256) break;
        m.makeTranslation((x + 0.5) * TILE, 0, (y + 0.5) * TILE);
        this.wallGhost.setMatrixAt(n, m);
        const ok = wood >= BUILDINGS.wall.wood;
        wood -= BUILDINGS.wall.wood;
        this.wallGhost.setColorAt(n++, ok ? OK : BAD);
      }
      if (n === 0) {
        m.makeTranslation((this.hover[0] + 0.5) * TILE, 0, (this.hover[1] + 0.5) * TILE);
        this.wallGhost.setMatrixAt(0, m);
        this.wallGhost.setColorAt(0, BAD);
        n = 1;
      }
      this.wallGhost.count = n;
      this.wallGhost.instanceMatrix.needsUpdate = true;
      if (this.wallGhost.instanceColor) this.wallGhost.instanceColor.needsUpdate = true;
      return;
    }
    if (this.tool === 'demolish') {
      const b = buildingAt(s, this.hover[0], this.hover[1]);
      if (!b || b.kind === 'keep') return;
      this.placeGhost(b.x, b.y, BUILDINGS[b.kind].size, 4, BAD, 0.35);
      return;
    }
    const [x, y] = this.anchor(this.hover);
    const size = BUILDINGS[this.tool].size;
    const ok = buildProblem(s, this.tool, x, y) === null;
    this.placeGhost(x, y, size, this.tool === 'tower' ? 7.5 : 3, ok ? OK : BAD, 0.45);
  }

  private placeGhost(x: number, y: number, size: number, h: number, color: THREE.Color, opacity: number): void {
    const w = size * TILE;
    this.ghost.scale.set(w * 0.98, h, w * 0.98);
    this.ghost.position.set(x * TILE + w / 2, 0.02, y * TILE + w / 2);
    this.ghostMat.color.copy(color);
    this.ghostMat.opacity = opacity;
    this.ghost.visible = true;
  }
}

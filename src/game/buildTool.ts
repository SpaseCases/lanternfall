// Build mode: pick a tool (a key or the build bar; M5 keys in TOOL_KEYS), see a green or red ghost
// on the grid, left-click to place. Walls: hold the left button and drag a
// line. Gates go onto a wall segment. Esc puts the tool down. It only ever
// queues commands; the sim decides what actually gets built.
// Round 2: roads (drag a line, like a wall), and the land: the mouse picks the ground under it
// and ghosts sit on it.

import * as THREE from 'three';
import { BUILDINGS, TILE, type BuildableKind } from '../sim/config.ts';
import { buildProblem, PROBLEM_SAY, wallPlan } from '../sim/build.ts';
import { buildingAt, inGrid, tileIndex, tileOfMetres } from '../sim/grid.ts';
import { isRoad, roadPlan } from '../sim/roads.ts';
import { groundAt } from '../render/city/terrain.ts';
import { footingSpan } from '../render/townView.ts';
import type { Command, SimState } from '../sim/types.ts';

export type Tool = BuildableKind | 'road' | 'demolish';
export const TOOLS: Tool[] = ['house', 'farm', 'woodcutter', 'forester', 'quarry', 'mine', 'storehouse', 'smelter', 'smithy', 'wall', 'gate', 'tower', 'outpost', 'barracks', 'road', 'demolish'];
/** M5: the key for each tool (key codes), shown on the build bar: 1–9, 0, then G (6e), T, O, B (M7), R, X. */
export const TOOL_KEYS: Record<Tool, { code: string; label: string }> = {
  house: { code: 'Digit1', label: '1' },
  farm: { code: 'Digit2', label: '2' },
  woodcutter: { code: 'Digit3', label: '3' },
  forester: { code: 'KeyG', label: 'G' },
  quarry: { code: 'Digit4', label: '4' },
  mine: { code: 'Digit5', label: '5' },
  storehouse: { code: 'Digit6', label: '6' },
  smelter: { code: 'Digit7', label: '7' },
  smithy: { code: 'Digit8', label: '8' },
  wall: { code: 'Digit9', label: '9' },
  gate: { code: 'Digit0', label: '0' },
  tower: { code: 'KeyT', label: 'T' },
  outpost: { code: 'KeyO', label: 'O' },
  barracks: { code: 'KeyB', label: 'B' },
  road: { code: 'KeyR', label: 'R' },
  demolish: { code: 'KeyX', label: 'X' },
};
/** The tool a key picks, if any. */
export function toolForKey(code: string): Tool | null {
  for (const t of TOOLS) if (TOOL_KEYS[t].code === code) return t;
  return null;
}
/** Tools you drag out as a line. */
const LINE_TOOLS = new Set<Tool>(['wall', 'road']);

const OK = new THREE.Color(0x58e06a);
const BAD = new THREE.Color(0xff4a3d);

export class BuildTool {
  tool: Tool | null = null;
  /** M5: why the hovered spot won't take the building (shown beside the build bar), or null. */
  problem: string | null = null;
  private mouse = new THREE.Vector2();
  private mouseIn = false;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hit = new THREE.Vector3();
  private hover: [number, number] | null = null;
  /** M6: the tile under the mouse (the HUD names its region), or null. */
  get hovered(): [number, number] | null {
    return this.hover;
  }
  /** M7: the ground point under the mouse (metres), or null; army orders aim with it. */
  get point(): [number, number] | null {
    return this.hover ? [this.hit.x, this.hit.z] : null;
  }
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
      if (LINE_TOOLS.has(this.tool)) {
        this.dragStart = this.hover;
        el.setPointerCapture(e.pointerId);
        return;
      }
      const [x, y] = this.anchor(this.hover);
      if (this.tool === 'demolish') this.queue({ t: 'demolish', x: this.hover[0], y: this.hover[1] });
      else if (this.tool !== 'road') this.queue({ t: 'build', kind: this.tool, x, y });
    });
    el.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !this.dragStart) return;
      this.pick();
      const end = this.hover ?? this.dragStart;
      this.queue({ t: this.tool === 'road' ? 'road' : 'wall', x0: this.dragStart[0], y0: this.dragStart[1], x1: end[0], y1: end[1] });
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
    if (!this.tool || this.tool === 'demolish' || this.tool === 'road') return [x, y];
    const s = BUILDINGS[this.tool].size;
    const off = Math.floor((s - 1) / 2);
    return [x - off, y - off];
  }

  private pick(): void {
    this.hover = null;
    if (!this.mouseIn) return;
    this.ray.setFromCamera(this.mouse, this.camera);
    // Meet the land: intersect a level plane, move it to the ground found there, repeat.
    this.plane.constant = 0;
    for (let i = 0; i < 6; i++) {
      if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return;
      const h = groundAt(this.hit.x, this.hit.z);
      if (Math.abs(h + this.plane.constant) < 0.01) break;
      this.plane.constant = -h;
    }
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
    this.problem = null;
    if (!this.tool || !this.hover) return;
    if (LINE_TOOLS.has(this.tool)) {
      const road = this.tool === 'road';
      const from = this.dragStart ?? this.hover;
      const plan = road ? roadPlan(s, from[0], from[1], this.hover[0], this.hover[1]) : wallPlan(s, from[0], from[1], this.hover[0], this.hover[1]);
      let wood = s.wood;
      const m = new THREE.Matrix4();
      let n = 0;
      // A road ghost is a flat slab on the ground; a wall's a block.
      const sy = road ? 0.06 : 1;
      for (const [x, y] of plan) {
        if (n >= 256) break;
        m.makeScale(1, sy, 1).setPosition((x + 0.5) * TILE, footingSpan(x * TILE, y * TILE, TILE)[0], (y + 0.5) * TILE);
        this.wallGhost.setMatrixAt(n, m);
        const ok = road || wood >= BUILDINGS.wall.wood;
        if (!road) wood -= BUILDINGS.wall.wood;
        this.wallGhost.setColorAt(n++, ok ? OK : BAD);
      }
      if (n === 0) {
        m.makeScale(1, sy, 1).setPosition((this.hover[0] + 0.5) * TILE, footingSpan(this.hover[0] * TILE, this.hover[1] * TILE, TILE)[0], (this.hover[1] + 0.5) * TILE);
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
      if (!b && isRoad(s, tileIndex(this.hover[0], this.hover[1]))) {
        this.placeGhost(this.hover[0], this.hover[1], 1, 0.15, BAD, 0.45);
        return;
      }
      if (!b || b.kind === 'keep') return;
      this.placeGhost(b.x, b.y, BUILDINGS[b.kind].size, 4, BAD, 0.35);
      return;
    }
    if (this.tool === 'road') {
      this.placeGhost(this.hover[0], this.hover[1], 1, 0.08, OK, 0.45);
      return;
    }
    const [x, y] = this.anchor(this.hover);
    const size = BUILDINGS[this.tool].size;
    const problem = buildProblem(s, this.tool, x, y);
    this.problem = problem ? PROBLEM_SAY[problem] : null;
    this.placeGhost(x, y, size, this.tool === 'tower' ? 7.5 : 3, problem === null ? OK : BAD, 0.45);
  }

  private placeGhost(x: number, y: number, size: number, h: number, color: THREE.Color, opacity: number): void {
    const w = size * TILE;
    this.ghost.scale.set(w * 0.98, h, w * 0.98);
    this.ghost.position.set(x * TILE + w / 2, footingSpan(x * TILE, y * TILE, w)[0] + 0.02, y * TILE + w / 2);
    this.ghostMat.color.copy(color);
    this.ghostMat.opacity = opacity;
    this.ghost.visible = true;
  }
}

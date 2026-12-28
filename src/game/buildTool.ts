// Build mode: pick a tool (a key or the build bar; the list is src/data/tools.ts), see a green or red ghost
// on the grid, left-click to place. Walls: hold the left button and drag a
// line. Gates go onto a wall segment. Esc puts the tool down. It only ever
// queues commands; the sim decides what actually gets built.
// Round 2: roads (drag a line, like a wall), and the land: the mouse picks the ground under it
// and ghosts sit on it.
// 7c: the ghost is a see-through copy of the real model, turned with Z (the last turn is kept per
// kind); a stone wall tool (V) beside the palisade; the gate tool on a timber gate builds it up
// into a gatehouse; the road and wall ghosts show the gates their crossings will leave.
// 17: a road goes from click to click: each click lays the piece shown and the next starts at its
// end, until a right-click or Esc (a drag still lays one piece too). A building's ghost shows the
// piece of road it will lay itself, and its door faces the road until Z turns it.
// 18: a ghost is gray where the site would have to wait (the stores are short, or others wait before
// it): the click still places it. Taking down a site that waits works as for a building.
// 25: demolish says what comes back and takes two clicks for a finished building; the 'buildup' tool
// drags a box over houses and shows what building them all up costs; a woodcutter's ghost counts its trees.

import { PASTURE_SAY, pasturePlan } from '../sim/pastures.ts';
import { pastureGhostSays } from '../ui/herdWords.ts';
import { yardPlan, YARD_SAY } from '../sim/yards.ts';
import { morgueNear, yardGhostSays } from '../ui/burialWords.ts';
import { FIELD_SAY, fieldAt, fieldPlan, fieldGround } from '../sim/fields.ts';
import { homesOf, inArea } from '../sim/happiness.ts';
import { groundSays } from '../ui/foodWords.ts';
import { LAND_SAY } from '../sim/landWords.ts';
import * as THREE from 'three';
import { AREA, BUILDINGS, GRID, LIGHT, ROADLESS, ROAD, STONE_GRADE, TILE, type BuildableKind, type EngineKind } from '../sim/config.ts';
import { mustWait, PROBLEM_SAY, roadTrip, ROAD_SAY, siteProblem, stepCost, wallPlan } from '../sim/build.ts';
import { isSite } from '../sim/build.ts';
import { ruinAt } from '../sim/repairs.ts';
import { buildingAt, inGrid, tileIndex, tileOfMetres } from '../sim/grid.ts';
import { isRoad } from '../sim/roads.ts';
import { besideJoined, doorTurn, missingPiece, reachesTown, type Way } from '../sim/roadWay.ts';
import { upgradeProblem, UPGRADE_SAY } from '../sim/walls.ts';
import { planAt } from '../sim/stairs.ts';
import { costOf } from '../sim/seat.ts';
import { waitingAt } from '../sim/waiting.ts';
import { waitSays } from '../ui/waitWords.ts';
import { demolishSays } from '../ui/demolishWords.ts';
import { streetSays } from '../ui/streetWords.ts';
import { streetPlan } from '../sim/upgrades.ts';
import { treesInReach } from '../sim/work.ts';
import { pastureAt } from '../sim/pastures.ts';
import { yardAt } from '../sim/yards.ts';
import { TwoClicks } from './twoClicks.ts';
import { defenceAt, enginePieces, gateTurn, ghostModel, stairPieces, type SitePiece } from '../render/siteModels.ts';
import { WAIT_GRAY } from '../render/waitingSites.ts';
import { groundAt } from '../render/city/terrain.ts';
import { footingSpan, townOf } from '../render/townView.ts';
import { BRAZIER_LIFT, MODELS, type ModelName } from '../render/city/buildings.ts';
import { visibleGeometry } from '../render/hidden.ts';
import { towerLook, wallPieces, type RunTile } from '../render/wallRuns.ts';
import { addCut, cutting, isSpan, pieceMatrix } from '../render/city/wallCut.ts';
import { terrainHeight } from '../render/city/terrain.ts';
import { jettyTurn } from '../sim/wildlife.ts';
import { gameSays } from '../ui/gameWords.ts';
import type { Building, Command, SimState } from '../sim/types.ts';
import type { Reacher } from '../sim/reach.ts';
import type { Tool } from '../data/tools.ts';
import { ENGINE_SAY, engineProblem } from '../sim/engines.ts';
import { engineFloor } from '../render/engineView.ts';
import { engineGeometry } from '../render/engineModels.ts';

/** Tools you drag out as a line. */
const LINE_TOOLS = new Set<Tool>(['wall', 'stonewall', 'field', 'wheat', 'barley', 'flax', 'sheep', 'cow', 'yard', 'buildup']);
/** 17: tools laid from click to click. */
const ROAD_TOOLS = new Set<Tool>(['road', 'cobble']);
/** A right press that moves less than this (px) is a click, not a turn of the camera. */
const CLICK_PX = 6;
/** Tools Z doesn't turn: lines, the round tower, a gate and a stair tower (they line up with their walls). */
const NO_TURN = new Set<Tool>(['wall', 'stonewall', 'road', 'cobble', 'field', 'wheat', 'barley', 'flax', 'sheep', 'cow', 'yard', 'buildup', 'demolish', 'gate', 'tower', 'stairtower', 'enginetower', 'lamp', 'torch', 'brazier', 'ballista', 'catapult']);
/** 9u: land that has to lie near a building: what shows its reach while the land is dragged out. */
const LAND_NEEDS: Partial<Record<Tool, Building['kind']>> = { field: 'farm', wheat: 'farm', barley: 'farm', flax: 'farm', sheep: 'byre', cow: 'byre', yard: 'morgue' };
/** 9u: what lights the streets and walls: shown while another light is placed. */
const LIGHTS = (b: Building): boolean => b.kind === 'lamp' || b.torch || b.brazier;
const isEngine = (t: Tool): t is EngineKind => t === 'ballista' || t === 'catapult';

const OK = new THREE.Color(0x58e06a);
const BAD = new THREE.Color(0xff4a3d);
/** A gate a line will leave (where a road and a wall cross). */
const GATE_TINT = new THREE.Color(0xf2c14e);
/** 18: what will have to wait. */
const WAIT = new THREE.Color(WAIT_GRAY);
const LINE_CAP = 1024; // 25: a box over a long street

export class BuildTool {
  tool: Tool | null = null;
  /** M5: why the hovered spot won't take the building (shown beside the build bar), or null. */
  problem: string | null = null;
  /** 25: are those words only good to know? They get plain paper; anything not marked so is a problem, in red. */
  calm = false;
  private mouse = new THREE.Vector2();
  private mouseIn = false;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hit = new THREE.Vector3();
  private hover: [number, number] | null = null;
  /** 7c: the last turn (0–3) given to each kind, kept for the next one (17: only for what needs no road). */
  private turns = new Map<Tool, number>();
  /** 17: the turn Z gave the building in hand, until it's placed; null: its door faces the road. */
  private turned: number | null = null;
  /** 17: the turn that puts its door on the road where it's held. */
  private facing = 0;
  /** 17: where the next piece of road starts, or null before the first click. */
  private node: [number, number] | null = null;
  /** The first click of a road is still held down (dragged off it, letting go lays the piece). */
  private nodeHeld = false;
  private rightAt: [number, number] | null = null;
  /** 25: a finished building comes down at the second click. */
  private twice = new TwoClicks();
  /** The last way worked out, and what it was worked out from. */
  private trip: { key: string; of: SimState | null; way: Way | null } = { key: '', of: null, way: null };
  /** M6: the tile under the mouse (the HUD names its region), or null. */
  get hovered(): [number, number] | null {
    return this.hover;
  }
  /** M7: the ground point under the mouse (metres), or null; army orders aim with it. */
  get point(): [number, number] | null {
    return this.hover ? [this.hit.x, this.hit.z] : null;
  }
  /** 7d: the ground point under a screen point (client pixels), found now rather than at the next frame. */
  pointAt(clientX: number, clientY: number): [number, number] | null {
    const r = this.el.getBoundingClientRect();
    this.mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.mouseIn = true;
    this.pick();
    return this.point;
  }
  /** 9u: the building being placed where it would stand (null off the map, or for a tool that isn't one), and which standing ones show their reach with it: faintly beside a ghost, in full while land is dragged near them. */
  get placing(): { ghost: Reacher | null; others: (b: Building) => boolean } | null {
    const t = this.tool;
    if (!t) return null;
    const near = LAND_NEEDS[t];
    if (near) return { ghost: null, others: (b) => b.kind === near };
    const at = this.hover;
    if (t === 'torch' || t === 'brazier') {
      const on = at && buildingAt(this.getState(), at[0], at[1]);
      const ok = on && (on.kind === 'wall' || (t === 'brazier' && on.kind === 'tower'));
      return { ghost: ok ? { kind: 'wall', x: on.x, y: on.y, [t]: true } : null, others: LIGHTS };
    }
    if (isEngine(t)) {
      const on = at && buildingAt(this.getState(), at[0], at[1]);
      return { ghost: on?.kind === 'enginetower' && !on.engine ? { kind: on.kind, x: on.x, y: on.y, engine: { kind: t } } : null, others: (b) => !!b.engine };
    }
    if (LINE_TOOLS.has(t) || ROAD_TOOLS.has(t) || t === 'demolish') return null;
    const kind = t as BuildableKind;
    if (!at) return { ghost: null, others: (b) => b.kind === kind };
    const [x, y] = this.anchor(at);
    const turn = kind === 'fisher' ? Math.max(0, jettyTurn(this.getState(), x, y, this.turn)) : 0; // its jetty picks its water
    return { ghost: { kind, x, y, turn }, others: kind === 'lamp' ? LIGHTS : (b) => b.kind === kind };
  }
  /** 7c: where the grid lines gather (the mouse, while a tool is picked), or null. */
  get gridFocus(): [number, number] | null {
    return this.tool && this.hover ? [this.hit.x, this.hit.z] : null;
  }
  /** 7c: the turn the next building of the picked kind will get. */
  get turn(): number {
    if (!this.tool) return 0;
    return this.facesRoad ? (this.turned ?? this.facing) : (this.turns.get(this.tool) ?? 0);
  }
  /** 17: does the picked building's door turn to the road? (A jetty finds its water.) */
  private get facesRoad(): boolean {
    const t = this.tool;
    return !!t && !NO_TURN.has(t) && t !== 'fisher' && !ROADLESS.has(t as BuildableKind);
  }
  /** 17: is a road being laid from click to click? */
  get laying(): boolean {
    return this.node !== null;
  }
  /** 17: ends the road being laid (Esc, a right-click); the tool stays in hand. */
  endRoad(): void {
    this.node = null;
    this.nodeHeld = false;
  }
  private dragStart: [number, number] | null = null;
  /** The box ghost: demolish, and a road tile before a drag. */
  private ghost: THREE.Mesh;
  private ghostMat = new THREE.MeshBasicMaterial({ color: OK, transparent: true, opacity: 0.45, depthWrite: false });
  /** 7c: the model ghost (one building), and see-through copies for the tiles of a line. */
  private modelGhost: THREE.Mesh;
  private modelMat = new THREE.MeshBasicMaterial({ color: OK, transparent: true, opacity: 0.42, depthWrite: false });
  private lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false });
  /** 7m: the wall spans' ghosts, whose ends are cut to meet. */
  private cutMat = cutting(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }), 'Ghost');
  private lineGhosts = new Map<string, THREE.InstancedMesh>();
  private geos = new Map<ModelName, THREE.BufferGeometry>();
  private engineGeos = new Map<EngineKind, THREE.BufferGeometry>();
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private queue: (c: Command) => void;
  private getState: () => SimState;
  onChange: () => void = () => {};

  private el: HTMLElement;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, el: HTMLElement, getState: () => SimState, queue: (c: Command) => void) {
    this.el = el;
    this.scene = scene;
    this.camera = camera;
    this.queue = queue;
    this.getState = getState;
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.ghostMat);
    this.ghost.visible = false;
    scene.add(this.ghost);
    this.modelGhost = new THREE.Mesh(new THREE.BufferGeometry(), this.modelMat);
    this.modelGhost.visible = false;
    this.modelGhost.renderOrder = 2;
    scene.add(this.modelGhost);

    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.mouseIn = true;
    });
    el.addEventListener('pointerleave', () => (this.mouseIn = false));
    el.addEventListener('pointerdown', (e) => {
      // A right-click ends the road being laid; a right-drag turns the camera, as ever. (Ctrl and a click is a Mac's right-click.)
      if (e.button === 2) this.rightAt = [e.clientX, e.clientY];
      if (e.button === 0 && e.ctrlKey && this.laying) return this.endRoad();
      if (e.button !== 0 || !this.tool) return;
      this.pick();
      if (!this.hover) return;
      if (ROAD_TOOLS.has(this.tool)) {
        el.setPointerCapture(e.pointerId);
        return this.roadClick(this.hover);
      }
      if (LINE_TOOLS.has(this.tool)) {
        this.dragStart = this.hover;
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (isEngine(this.tool)) return this.queue({ t: 'engine', kind: this.tool, x: this.hover[0], y: this.hover[1] });
      const [x, y] = this.anchor(this.hover);
      if (this.tool === 'demolish') {
        const b = buildingAt(this.getState(), this.hover[0], this.hover[1]);
        if (b && b.kind !== 'keep' && !isSite(b) && !this.twice.click(b.id, performance.now())) return;
        this.queue({ t: 'demolish', x: this.hover[0], y: this.hover[1] });
      }
      else if (this.tool === 'torch') {
        const b = buildingAt(this.getState(), this.hover[0], this.hover[1]);
        this.queue({ t: 'torch', x: this.hover[0], y: this.hover[1], on: !(b?.kind === 'wall' && b.torch) });
      }
      else if (this.tool === 'brazier') {
        const b = buildingAt(this.getState(), this.hover[0], this.hover[1]);
        this.queue({ t: 'brazier', x: this.hover[0], y: this.hover[1], on: !b?.brazier });
      }
      else if (this.tool === 'gate' && this.timberGateAt(this.hover)) this.queue({ t: 'upgrade', x: this.hover[0], y: this.hover[1] });
      else {
        this.queue({ t: 'build', kind: this.tool as BuildableKind, x, y, ...(this.facesRoad && this.turned === null ? {} : { turn: this.turn }) });
        // 17: the next one faces its road again (kept if this one can't go there).
        if (siteProblem(this.getState(), this.tool as BuildableKind, x, y) === null) this.turned = null;
      }
    });
    el.addEventListener('pointerup', (e) => {
      if (e.button === 2) {
        const at = this.rightAt;
        this.rightAt = null;
        if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) <= CLICK_PX) this.endRoad();
        return;
      }
      if (e.button === 0 && this.nodeHeld) {
        // Dragged from its first spot: letting go is the second click.
        this.nodeHeld = false;
        this.pick();
        const n = this.node;
        if (n && this.hover && Math.abs(this.hover[0] - n[0]) + Math.abs(this.hover[1] - n[1]) > 1) this.roadClick(this.hover);
        return;
      }
      if (e.button !== 0 || !this.dragStart) return;
      this.pick();
      const end = this.hover ?? this.dragStart;
      const line = { x0: this.dragStart[0], y0: this.dragStart[1], x1: end[0], y1: end[1] };
      if (this.tool === 'field' || this.tool === 'wheat' || this.tool === 'barley' || this.tool === 'flax') {
        // 9b: begun on a field, it changes that field's crop instead.
        const crop = this.tool === 'field' ? 'veg' : this.tool;
        const on = fieldAt(this.getState(), tileIndex(line.x0, line.y0));
        this.queue(on ? { t: 'crop', id: on.id, crop } : { t: 'field', ...line, crop });
      } else if (this.tool === 'sheep' || this.tool === 'cow') this.queue({ t: 'pasture', ...line, animal: this.tool }); // 9p
      else if (this.tool === 'yard') this.queue({ t: 'yard', ...line });
      else if (this.tool === 'buildup') {
        const ids = this.boxed(this.getState(), this.dragStart, end).map((b) => b.id);
        if (ids.length) this.queue({ t: 'upgradeHouses', ids });
      }
      else this.queue({ t: 'wall', ...line, grade: this.tool === 'stonewall' ? 1 : 0 });
      this.dragStart = null;
    });
  }

  select(tool: Tool | null): void {
    this.tool = this.tool === tool ? null : tool;
    this.dragStart = null;
    this.turned = null;
    this.twice.forget();
    this.endRoad();
    this.onChange();
  }

  /** 7c: Z: turns the next building of the picked kind by 90° (17: from the way it faces its road, for this one). */
  rotate(): void {
    if (!this.tool || NO_TURN.has(this.tool)) return;
    const next = (this.turn + 1) % 4;
    if (this.facesRoad) this.turned = next;
    else this.turns.set(this.tool, next);
  }

  /** 17: the way a road would go between two tiles, worked out again only when something has changed. */
  private wayTo(s: SimState, a: [number, number], b: [number, number]): Way | null {
    const cobble = this.tool === 'cobble';
    const key = [...a, ...b, cobble, s.roadRev, s.gridRev, s.ruins.length, Math.floor(s.wood / BUILDINGS.gate.wood), cobble && Math.floor(s.stone / ROAD.cobbleStone)].join();
    if (this.trip.key !== key || this.trip.of !== s) this.trip = { key, of: s, way: roadTrip(s, a[0], a[1], b[0], b[1], cobble) };
    return this.trip.way;
  }

  /** 17: a click with a road tool: the first sets where it starts; each after it lays the piece shown, and the next starts at its end. */
  private roadClick(at: [number, number]): void {
    const s = this.getState();
    const from = this.node;
    if (!from) {
      if (this.wayTo(s, at, at) === null) return; // the ghost says why
      this.node = at;
      this.nodeHeld = true;
      return;
    }
    const same = from[0] === at[0] && from[1] === at[1];
    const way = this.wayTo(s, from, at);
    this.queue({ t: 'road', x0: from[0], y0: from[1], x1: at[0], y1: at[1], ...(this.tool === 'cobble' ? { cobble: true } : {}) });
    if (same) this.endRoad(); // twice on one spot: a single tile, or the end of the road
    else if (way) this.node = way.end;
  }

  private timberGateAt([x, y]: [number, number]): boolean {
    const b = buildingAt(this.getState(), x, y);
    return !!b && b.kind === 'gate' && b.grade === 0;
  }

  /** A footprint's corner tile, centred on the hovered tile. */
  private anchor([x, y]: [number, number]): [number, number] {
    if (!this.tool || LINE_TOOLS.has(this.tool) || ROAD_TOOLS.has(this.tool) || this.tool === 'demolish') return [x, y];
    const s = BUILDINGS[this.tool as BuildableKind].size;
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

  private geo(name: ModelName): THREE.BufferGeometry {
    let g = this.geos.get(name);
    if (!g) {
      g = visibleGeometry(MODELS[name].parts);
      this.geos.set(name, g);
    }
    return g;
  }

  /** A see-through instanced copy of a model (or a flat road slab), for the tiles of a line. */
  private lineGhost(name: ModelName | 'slab'): THREE.InstancedMesh {
    let m = this.lineGhosts.get(name);
    if (!m) {
      const g = name === 'slab' ? new THREE.BoxGeometry(TILE * 0.96, 0.12, TILE * 0.96).translate(0, 0.06, 0) : isSpan(name) ? this.geo(name as ModelName).clone() : this.geo(name as ModelName);
      if (isSpan(name)) addCut(g, LINE_CAP);
      m = new THREE.InstancedMesh(g, isSpan(name) ? this.cutMat : this.lineMat, LINE_CAP);
      m.frustumCulled = false;
      m.renderOrder = 2;
      m.count = 0;
      m.setColorAt(0, OK);
      this.scene.add(m);
      this.lineGhosts.set(name, m);
    }
    return m;
  }

  /** Called every frame: moves the ghost and colours it by whether the sim would accept it. */
  update(): void {
    const s = this.getState();
    this.pick();
    this.ghost.visible = false;
    this.modelGhost.visible = false;
    for (const m of this.lineGhosts.values()) m.count = 0;
    this.problem = null;
    this.calm = false;
    if (!this.tool || !this.hover) return;
    if (LINE_TOOLS.has(this.tool)) {
      this.updateLine(s);
      return;
    }
    if (ROAD_TOOLS.has(this.tool)) return this.updateRoad(s);
    if (this.tool === 'demolish') {
      const armed = this.twice.armed(buildingAt(s, this.hover[0], this.hover[1])?.id ?? -1, performance.now());
      this.problem = demolishSays(s, this.hover[0], this.hover[1], armed);
      const w = waitingAt(s, this.hover[0], this.hover[1]);
      if (w) {
        // 18: a site that waits, all of it if it's a wall.
        if (w.kind === 'wall') for (const t of w.tiles) this.putTile('slab', t % GRID, Math.floor(t / GRID), 0, BAD);
        else this.placeBox(w.x, w.y, BUILDINGS[w.kind].size, 4, BAD, 0.35);
        return this.flushLines();
      }
      const b = buildingAt(s, this.hover[0], this.hover[1]);
      if (!b && !ruinAt(s, this.hover[0], this.hover[1]) && isRoad(s, tileIndex(this.hover[0], this.hover[1]))) {
        this.placeBox(this.hover[0], this.hover[1], 1, 0.15, BAD, 0.45);
        return;
      }
      // 7p: rubble is cleared away.
      const r = b ? null : ruinAt(s, this.hover[0], this.hover[1]);
      if (r) return this.placeBox(r.x, r.y, BUILDINGS[r.kind].size, 1.2, BAD, 0.4);
      // 25: all of a field, pasture or graveyard that goes.
      const t = tileIndex(this.hover[0], this.hover[1]);
      const land = b ? null : fieldAt(s, t) ?? pastureAt(s, t) ?? yardAt(s, t);
      if (land) {
        for (let y = land.y; y < land.y + land.h; y++) for (let x = land.x; x < land.x + land.w; x++) this.putTile('slab', x, y, 0, BAD);
        return this.flushLines();
      }
      if (!b || b.kind === 'keep') return;
      this.placeBox(b.x, b.y, BUILDINGS[b.kind].size, 4, BAD, armed ? 0.7 : 0.35);
      return;
    }
    if (this.tool === 'torch') {
      // 7i: a torch goes on a wall; on one that has a torch, the click takes it off.
      const b = buildingAt(s, this.hover[0], this.hover[1]);
      if (!b || b.kind !== 'wall') {
        this.problem = 'A torch goes on a wall';
        this.placeBox(this.hover[0], this.hover[1], 1, 0.15, BAD, 0.45);
        return;
      }
      const short = !b.torch && s.wood < LIGHT.wallTorch;
      this.problem = b.torch ? 'Click to take the torch off' : short ? 'Not enough wood' : null;
      this.placeModel('wallTorch', b.x, b.y, 1, 0, b.torch || short ? BAD : OK);
      return;
    }
    if (this.tool === 'brazier') {
      // 7i: a brazier goes on a wall (a stone pillar through it) or on a tower's top; on one that has a brazier, the click takes it off.
      const b = buildingAt(s, this.hover[0], this.hover[1]);
      if (!b || (b.kind !== 'wall' && b.kind !== 'tower')) {
        this.problem = 'A brazier goes on a wall or a tower';
        this.placeBox(this.hover[0], this.hover[1], 1, 0.15, BAD, 0.45);
        return;
      }
      const short = !b.brazier && (s.wood < LIGHT.brazier.wood || s.stone < LIGHT.brazier.stone);
      this.problem = b.brazier ? 'Click to take the brazier off' : short ? 'Not enough wood or stone' : null;
      const colour = b.brazier || short ? BAD : OK;
      if (b.kind === 'wall') this.placeModel('brazierWall', b.x, b.y, 1, 0, colour);
      else {
        const look = towerLook((tx, ty) => (inGrid(tx, ty) ? buildingAt(s, tx, ty) ?? undefined : undefined), b.x, b.y);
        this.placeModel('brazierTop', b.x, b.y, 1, 0, colour, 0, BRAZIER_LIFT[look.model] ?? 6);
      }
      return;
    }
    if (isEngine(this.tool)) return this.updateEngine(s, this.tool, this.hover);
    const kind = this.tool as BuildableKind;
    if (kind === 'stairtower' || kind === 'enginetower') return this.updateTower(s, kind);
    // The gate tool on a timber gate: build it up into a stone gatehouse.
    if (kind === 'gate' && this.timberGateAt(this.hover)) {
      const problem = upgradeProblem(s, this.hover[0], this.hover[1]);
      this.problem = problem ? UPGRADE_SAY[problem] : `A gatehouse: ${STONE_GRADE.gate.stone} stone`;
      this.calm = !problem;
      this.placeModel('gate', this.hover[0], this.hover[1], 1, gateTurn(s, ...this.hover), problem === null ? OK : BAD);
      return;
    }
    const [x, y] = this.anchor(this.hover);
    const size = BUILDINGS[kind].size;
    const problem = siteProblem(s, kind, x, y);
    const waits = problem ? null : this.waits(s, kind, x, y);
    const reaches = problem ? null : this.reaches(s, x, y);
    this.problem = problem ? PROBLEM_SAY[problem] : [waits, reaches?.says].filter(Boolean).join('. ') || null;
    this.calm = !problem && !waits && !reaches?.none;
    const colour = problem ? BAD : waits ? WAIT : OK;
    if (this.facesRoad) this.facing = doorTurn(s, x, y, size) ?? this.facing;
    // 17: the piece of road it lays itself.
    if (problem === null && s.territory && !ROADLESS.has(kind) && !besideJoined(s, x, y, size)) {
      for (const [tx, ty] of missingPiece(s, x, y, size)?.lay ?? []) this.putTile('slab', tx, ty, 0, OK);
      this.flushLines();
    }
    const turn = kind === 'gate' ? gateTurn(s, ...this.hover) : kind === 'tower' ? 0 : kind === 'fisher' && problem !== 'noWater' ? Math.max(0, jettyTurn(s, x, y, this.turn)) : this.turn; // 9d: a jetty goes over the water
    // 7c round 3: a tower's ghost is the look it will have where it stands (lookout, log or stone).
    const look = kind === 'tower' ? towerLook((tx, ty) => defenceAt(s, tx, ty), x, y) : null;
    this.placeModel(look ? look.model : ghostModel(kind, s.nextId), x, y, size, turn, colour, look?.ry);
  }

  /** 18: why a site placed here would have to wait, in words, or null if it's paid for at once. */
  private waits(s: SimState, kind: BuildableKind, x: number, y: number): string | null {
    const why = mustWait(s, kind, x, y);
    return why && waitSays(why, s.waiting.length, costOf(s, kind, x, y));
  }

  /** 7m, 7n: a stair or engine tower as it will stand, model by model. */
  private updateTower(s: SimState, kind: 'stairtower' | 'enginetower'): void {
    const [x, y] = this.anchor(this.hover!);
    const problem = siteProblem(s, kind, x, y);
    const waits = problem ? null : this.waits(s, kind, x, y);
    const crowded = kind === 'stairtower' && !problem && planAt(s, x, y).crowded ? 'Too many walls meet here: one gets no doorway' : null;
    this.problem = problem ? PROBLEM_SAY[problem] : crowded ?? waits;
    const list: SitePiece[] = kind === 'stairtower' ? stairPieces(s, x, y) : enginePieces(s, x, y);
    for (const p of list) {
      const mesh = this.lineGhost(p.model);
      mesh.setMatrixAt(mesh.count, p.m);
      mesh.setColorAt(mesh.count++, problem ? BAD : waits ? WAIT : OK);
    }
    this.flushLines();
  }

  /** 7n: a ballista or catapult on the engine tower under the pointer, facing out of the town as it will. */
  private updateEngine(s: SimState, kind: EngineKind, [x, y]: [number, number]): void {
    const problem = engineProblem(s, kind, x, y);
    this.problem = problem ? ENGINE_SAY[problem] : null;
    const b = buildingAt(s, x, y);
    if (!b || b.kind !== 'enginetower' || b.engine) {
      const size = b ? BUILDINGS[b.kind].size : 1;
      this.placeBox(b ? b.x : x, b ? b.y : y, size, 0.15, BAD, 0.45);
      return;
    }
    let geo = this.engineGeos.get(kind);
    if (!geo) this.engineGeos.set(kind, (geo = engineGeometry(kind)));
    const at = engineFloor(b, footingSpan);
    this.modelGhost.geometry = geo;
    this.modelGhost.rotation.y = Math.atan2(at.x - (GRID * TILE) / 2, at.z - (GRID * TILE) / 2);
    this.modelGhost.position.copy(at);
    this.modelMat.color.copy(problem ? BAD : OK);
    this.modelGhost.visible = true;
  }

  /** 9c: how many homes a well, church or tavern put here would serve (null for the rest). `none`: it would have nothing to do here. */
  private reaches(s: SimState, x: number, y: number): { says: string; none: boolean } | null {
    const kind = this.tool;
    if (kind === 'hunter' || kind === 'fisher') {
      const says = gameSays(s, kind, x, y); // 9d
      return says ? { says, none: /: 0\b/.test(says) } : null;
    }
    if (kind === 'woodcutter') {
      const n = treesInReach(s, x, y).length;
      return { says: n ? `${n} ${n === 1 ? 'tree' : 'trees'} in reach` : 'No trees in reach: nobody would work here', none: !n };
    }
    if (kind !== 'well' && kind !== 'church' && kind !== 'tavern') return null;
    const homes = homesOf(s);
    const n = homes.filter((h) => inArea({ kind, x, y }, h.b, AREA[kind])).length;
    return { says: `Reaches ${n} of ${homes.length} homes`, none: !n };
  }

  /** One tile of a line's ghost: a see-through model, or a slab of road or field. */
  private putTile = (name: ModelName | 'slab', x: number, y: number, ry: number, col: THREE.Color): void => {
    const mesh = this.lineGhost(name);
    if (mesh.count >= LINE_CAP) return;
    this.m.makeRotationY(ry).setPosition((x + 0.5) * TILE, footingSpan(x * TILE, y * TILE, TILE)[0] + 0.02, (y + 0.5) * TILE);
    mesh.setMatrixAt(mesh.count, this.m);
    mesh.setColorAt(mesh.count++, col);
  };
  private m = new THREE.Matrix4();

  /** 17: the road the next click would lay, from the last one (or the first tile, before any), with its gates. */
  private updateRoad(s: SimState): void {
    const hover = this.hover!;
    const from = this.node ?? hover;
    const way = this.wayTo(s, from, hover);
    const cobble = this.tool === 'cobble';
    if (this.node) this.placeBox(from[0], from[1], 1, 0.5, way ? OK : GATE_TINT, 0.55); // where it starts
    if (!way) {
      this.putTile('slab', hover[0], hover[1], 0, BAD);
      this.problem = this.node ? ROAD_SAY.noWay : 'No road can lie there';
      return this.flushLines();
    }
    for (const [x, y] of way.lay) this.putTile('slab', x, y, 0, OK);
    // Each wall the road goes through becomes a timber gate, paid for in wood.
    for (const [x, y] of way.gates) this.putTile('gateTimber', x, y, gateTurn(s, x, y) * (Math.PI / 2), GATE_TINT);
    if (!way.lay.length && !way.gates.length) this.putTile('slab', hover[0], hover[1], 0, way.short ? BAD : OK);
    if (way.short === 'wood') this.problem = `Not enough wood for a gate (${BUILDINGS.gate.wood} wood): the road stops at the wall`;
    else if (way.short) this.problem = way.lay.length ? `Stone for ${way.lay.length} of ${way.want} tiles` : `Not enough stone: cobblestone takes ${ROAD.cobbleStone} stone a tile`;
    else if (way.gates.length) this.problem = `${way.gates.length > 1 ? `${way.gates.length} gates` : 'A gate'} in the wall: ${way.gates.length * BUILDINGS.gate.wood} wood`, (this.calm = true);
    else if (!this.node) this.problem = 'Click where the road starts', (this.calm = true);
    else if (s.territory && !reachesTown(s, way.path)) this.problem = 'Not joined to your main building yet: nothing can be built on it until it is';
    else this.problem = `Click to lay it${cobble && way.lay.length ? ` (${way.lay.length * ROAD.cobbleStone} stone)` : ''}; right-click or Esc to stop`, (this.calm = true);
    this.flushLines();
  }

  /** A line ghost: wall or stone wall (with the gates and upgrades it makes), or land. */
  private updateLine(s: SimState): void {
    const hover = this.hover!;
    const from = this.dragStart ?? hover;
    const m = new THREE.Matrix4();
    const put = this.putTile;
    if (this.tool === 'buildup') return this.updateStreet(s, from, hover);
    if (this.tool === 'field' || this.tool === 'wheat' || this.tool === 'barley' || this.tool === 'flax') {
      const on = fieldAt(s, tileIndex(from[0], from[1]));
      const plan = on ? { ...on, problem: null, wood: 0 } : fieldPlan(s, from[0], from[1], hover[0], hover[1]);
      const ok = plan.problem === null;
      for (let y = plan.y; y < plan.y + plan.h; y++) for (let x = plan.x; x < plan.x + plan.w; x++) put('slab', x, y, 0, ok ? OK : BAD);
      this.calm = ok || (plan.problem === 'small' && !this.dragStart);
      if (on) this.problem = `Change this field to ${this.tool === 'field' ? 'vegetables' : this.tool}`;
      else if (plan.problem) this.problem = plan.problem === 'small' && !this.dragStart ? 'Drag a field near a farmhouse' : { ...LAND_SAY, ...FIELD_SAY }[plan.problem];
      else this.problem = `${plan.w} × ${plan.h} field: ${plan.wood ? `${plan.wood} wood` : 'free'}. ${groundSays(fieldGround(s, plan)) || 'Open ground: a full crop'}`;
      this.flushLines();
      return;
    }
    if (this.tool === 'sheep' || this.tool === 'cow') {
      const plan = pasturePlan(s, from[0], from[1], hover[0], hover[1]);
      for (let y = plan.y; y < plan.y + plan.h; y++) for (let x = plan.x; x < plan.x + plan.w; x++) put('slab', x, y, 0, plan.problem ? BAD : OK);
      this.calm = !plan.problem || (plan.problem === 'small' && !this.dragStart);
      if (!plan.problem) this.problem = pastureGhostSays(plan, this.tool);
      else this.problem = plan.problem === 'small' && !this.dragStart ? 'Drag a pasture near a byre' : { ...LAND_SAY, ...PASTURE_SAY }[plan.problem];
      this.flushLines();
      return;
    }
    if (this.tool === 'yard') {
      const plan = yardPlan(s, from[0], from[1], hover[0], hover[1]);
      for (let y = plan.y; y < plan.y + plan.h; y++) for (let x = plan.x; x < plan.x + plan.w; x++) put('slab', x, y, 0, plan.problem ? BAD : OK);
      this.calm = plan.problem ? plan.problem === 'small' && !this.dragStart : morgueNear(s, plan);
      if (!plan.problem) this.problem = yardGhostSays(s, plan);
      else this.problem = plan.problem === 'small' && !this.dragStart ? 'Drag a graveyard on free ground' : { ...LAND_SAY, ...YARD_SAY }[plan.problem];
      this.flushLines();
      return;
    }
    const grade = this.tool === 'stonewall' ? 1 : 0;
    const plan = wallPlan(s, from[0], from[1], hover[0], hover[1], grade);
    let wood = s.wood;
    let stone = s.stone;
    let waits = s.waiting.length ? plan.length : 0;
    const run: RunTile[] = [];
    const colours = new Map<number, THREE.Color>();
    for (const [i, step] of plan.entries()) {
      // 18: paid piece by piece from its start: the first one the stores are too short for waits, and all after it.
      const cost = stepCost(step, grade);
      if (!waits && (wood < cost.wood || stone < cost.stone)) waits = plan.length - i;
      if (!waits) {
        wood -= cost.wood;
        stone -= cost.stone;
      }
      const col = waits ? WAIT : step.what === 'gate' ? GATE_TINT : OK;
      colours.set(step.x * 100000 + step.y, col);
      if (step.what === 'gate') put('gateTimber', step.x, step.y, gateTurn(s, step.x, step.y) * (Math.PI / 2), col);
      run.push({ x: step.x, y: step.y, kind: step.what === 'gate' ? 'gate' : 'wall', grade });
    }
    // The wall as it will be drawn: straight runs of spans (each span takes its own tile's colour).
    for (const w of wallPieces(run, terrainHeight, townOf(s))) {
      const mesh = this.lineGhost(w.model);
      if (mesh.count >= LINE_CAP) break;
      mesh.setMatrixAt(mesh.count, pieceMatrix(w, 0.02, m));
      if (isSpan(w.model)) (mesh.geometry.getAttribute('cut') as THREE.InstancedBufferAttribute).setXY(mesh.count, w.cut0, w.cut1).needsUpdate = true;
      mesh.setColorAt(mesh.count++, colours.get(run[w.tile]!.x * 100000 + run[w.tile]!.y)!);
    }
    if (!plan.length) put(grade === 1 ? 'wallCore' : 'palisadeCore', hover[0], hover[1], 0, BAD);
    if (waits) {
      const total = plan.map((st) => stepCost(st, grade)).reduce((a, c) => ({ wood: a.wood + c.wood, stone: a.stone + c.stone }));
      this.problem = waits < plan.length ? `The stores can pay for ${plan.length - waits} of ${plan.length} pieces now: the rest wait` : waitSays(s.waiting.length ? 'line' : grade ? 'stone' : 'wood', s.waiting.length, total);
    }
    this.flushLines();
  }

  /** 25: the houses standing (even partly) in a box from tile a to tile b. */
  private boxed(s: SimState, a: [number, number], b: [number, number]): Building[] {
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    const n = BUILDINGS.house.size;
    return s.buildings.filter((h) => h.kind === 'house' && h.x <= x1 && h.x + n > x0 && h.y <= y1 && h.y + n > y0);
  }

  /** 25: the box dragged over a street: green where a house will be built up, gray where the stores can't pay, and the price. */
  private updateStreet(s: SimState, from: [number, number], hover: [number, number]): void {
    const houses = this.boxed(s, from, hover);
    const plan = streetPlan(s, houses.map((h) => h.id));
    const now = new Set(plan.now);
    const n = BUILDINGS.house.size;
    for (const h of houses) for (let y = h.y - 1; y <= h.y + n; y++) for (let x = h.x - 1; x <= h.x + n; x++) if (x < h.x || y < h.y || x >= h.x + n || y >= h.y + n) this.putTile('slab', x, y, 0, now.has(h) ? OK : WAIT);
    const [x0, x1] = [Math.min(from[0], hover[0]), Math.max(from[0], hover[0])];
    const [y0, y1] = [Math.min(from[1], hover[1]), Math.max(from[1], hover[1])];
    for (let x = x0; x <= x1; x++) this.putTile('slab', x, y0, 0, GATE_TINT), y1 > y0 && this.putTile('slab', x, y1, 0, GATE_TINT);
    for (let y = y0 + 1; y < y1; y++) this.putTile('slab', x0, y, 0, GATE_TINT), x1 > x0 && this.putTile('slab', x1, y, 0, GATE_TINT);
    this.problem = streetSays(plan, houses.length, !!this.dragStart);
    this.calm = plan.now.length > 0 || (!houses.length && !this.dragStart);
    this.flushLines();
  }

  private flushLines(): void {
    for (const mesh of this.lineGhosts.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** The see-through model ghost of one building, turned by `turn` quarter turns. */
  private placeModel(name: ModelName, x: number, y: number, size: number, turn: number, color: THREE.Color, ry = 0, lift = 0): void {
    const w = size * TILE;
    this.modelGhost.geometry = this.geo(name);
    this.modelGhost.rotation.y = (turn * Math.PI) / 2 + ry;
    this.modelGhost.position.set(x * TILE + w / 2, footingSpan(x * TILE, y * TILE, w)[0] + 0.02 + lift, y * TILE + w / 2);
    this.modelMat.color.copy(color);
    this.modelGhost.visible = true;
  }

  private placeBox(x: number, y: number, size: number, h: number, color: THREE.Color, opacity: number): void {
    const w = size * TILE;
    this.ghost.scale.set(w * 0.98, h, w * 0.98);
    this.ghost.position.set(x * TILE + w / 2, footingSpan(x * TILE, y * TILE, w)[0] + 0.02, y * TILE + w / 2);
    this.ghostMat.color.copy(color);
    this.ghostMat.opacity = opacity;
    this.ghost.visible = true;
  }
}

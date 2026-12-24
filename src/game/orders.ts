// 7d: choosing squads and giving them orders with the mouse or a trackpad.
// - A click on a soldier chooses his squad (Shift adds or takes it away); a left-drag on open
//   ground draws a box, and every squad with a man inside it is chosen (Shift adds).
// - With squads chosen, a right-click sends them there (on raiders: attack); a right-drag lays
//   their line, with a dot for every man's place while dragging.
// - On a trackpad, Move (button or M) and then a one-finger drag does the same as a right-drag.
//   M10: a click on raiders attacks them that way too, and the key can be held down instead of tapped.
//   The panel's other orders (attack, walls, gate, camp; 9v: charge, volley) wait for a click as before.
// Render and input only: it sends commands and never touches the sim.

import * as THREE from 'three';
import { groundAt } from '../render/city/terrain.ts';
import { canDo, isTactic } from '../sim/tactics.ts';
import type { Command, SimState, SquadCall } from '../sim/types.ts';
import { layLine, lineCommands, lineDots, lineSquad, MIN_LINE, type LinePlace } from './lineOrder.ts';

/** Screen pixels a press may move and still be a click. */
const CLICK_PX = 5;
/** Metres from a click to a soldier that picks him. */
const PICK_M = 1.6;
/** Metres from a right-click to a raider that makes it an attack. */
const ATTACK_M = 3.5;

export interface OrderHooks {
  canvas: HTMLCanvasElement;
  /** Where the box is drawn. */
  hud: HTMLElement;
  camera: THREE.Camera;
  state(): SimState;
  /** The ground under the mouse now (metres), or null. */
  hover(): [number, number] | null;
  /** The ground under a screen point (client pixels), or null. */
  ground(clientX: number, clientY: number): [number, number] | null;
  queue(c: Command): void;
  /** True while a build tool or first person owns the mouse. */
  busy(): boolean;
  /** M10: is the key that sends squads held down? */
  ordering(): boolean;
  /** Is this spot (metres) a building a soldier can't stand on? */
  blocked(x: number, z: number): boolean;
  /** A plain left-click that picked no soldier (main.ts opens a gate's panel). */
  clickGround(p: [number, number]): void;
}

type Drag =
  | { kind: 'press'; id: number; sx: number; sy: number; shift: boolean }
  | { kind: 'box'; id: number; sx: number; sy: number; shift: boolean }
  | { kind: 'line'; id: number; button: number; a: [number, number] };

export class OrderInput {
  /** The chosen squads, in the order they were chosen. */
  chosen: number[] = [];
  /** An order from the panel waiting for a click on the ground. */
  pending: SquadCall | null = null;
  /** While laying a line: every man's place, [x0, z0, ...]. */
  dots: number[] | null = null;
  private places: LinePlace[] = [];
  private drag: Drag | null = null;
  private box: HTMLDivElement;
  private h: OrderHooks;

  constructor(h: OrderHooks) {
    this.h = h;
    this.box = document.createElement('div');
    this.box.className = 'select-box';
    this.box.hidden = true;
    h.hud.appendChild(this.box);
    const c = h.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', () => this.cancel());
  }

  /** Does a right-drag starting now turn the camera? Not while squads are chosen. */
  rightOrbits = (e: PointerEvent): boolean => this.h.busy() || this.chosen.length === 0 || e.altKey;

  /** The order's spot while one waits or a line is being laid (for the cursor ring). */
  get cursor(): [number, number] | null {
    if (this.drag?.kind === 'line') return this.drag.a;
    return this.pending !== null ? this.h.hover() : null;
  }

  get laying(): boolean {
    return this.drag?.kind === 'line';
  }

  /** Drops squads that are gone; no squads, no order waiting. */
  prune(s: SimState): void {
    if (this.chosen.length && this.chosen.some((id) => !s.squads.some((q) => q.id === id))) this.chosen = this.chosen.filter((id) => s.squads.some((q) => q.id === id));
    if (!this.chosen.length) this.pending = null;
  }

  cancel(): void {
    this.drag = null;
    this.dots = null;
    this.places = [];
    this.box.hidden = true;
  }

  private down(e: PointerEvent): void {
    if (this.h.busy() || this.drag) return;
    if (e.button === 0) {
      if (this.pending === null && this.chosen.length && this.h.ordering()) this.pending = 'move';
      if (this.pending !== null) {
        const a = this.h.ground(e.clientX, e.clientY);
        if (!a) return;
        this.drag = { kind: 'line', id: e.pointerId, button: 0, a };
      } else this.drag = { kind: 'press', id: e.pointerId, sx: e.clientX, sy: e.clientY, shift: e.shiftKey };
    } else if (e.button === 2 && !this.rightOrbits(e)) {
      const a = this.h.ground(e.clientX, e.clientY);
      if (!a) return;
      this.drag = { kind: 'line', id: e.pointerId, button: 2, a };
    } else return;
    try {
      this.h.canvas.setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser doesn't know (a scripted test): fine without capture.
    }
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (d.kind === 'press' && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > CLICK_PX) this.drag = { ...d, kind: 'box' };
    const b = this.drag!;
    if (b.kind === 'box') {
      const r = this.h.hud.getBoundingClientRect();
      Object.assign(this.box.style, {
        left: `${Math.min(b.sx, e.clientX) - r.left}px`,
        top: `${Math.min(b.sy, e.clientY) - r.top}px`,
        width: `${Math.abs(e.clientX - b.sx)}px`,
        height: `${Math.abs(e.clientY - b.sy)}px`,
      });
      this.box.hidden = false;
    } else if (b.kind === 'line' && this.lineOrder()) {
      const end = this.h.ground(e.clientX, e.clientY) ?? b.a;
      this.places = this.layout(b.a, end);
      const long = Math.hypot(end[0] - b.a[0], end[1] - b.a[1]) >= MIN_LINE;
      this.dots = long ? lineDots(this.places) : null;
    }
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const s = this.h.state();
    if (d.kind === 'press') {
      const p = this.h.ground(e.clientX, e.clientY);
      const pick = p ? this.soldierAt(s, p) : null;
      if (pick !== null) {
        if (!d.shift) this.chosen = [pick];
        else if (this.chosen.includes(pick)) this.chosen = this.chosen.filter((id) => id !== pick);
        else this.chosen = [...this.chosen, pick];
      } else if (p) this.h.clickGround(p);
    } else if (d.kind === 'box') {
      const got = this.inBox(s, d.sx, d.sy, e.clientX, e.clientY);
      this.chosen = d.shift ? [...this.chosen, ...got.filter((id) => !this.chosen.includes(id))] : got;
    } else this.send(s, d.a, this.h.ground(e.clientX, e.clientY) ?? d.a, d.button);
    this.cancel();
  }

  /** Does the line being laid move the squads (a right-drag, or Move from the panel)? */
  private lineOrder(): boolean {
    const d = this.drag;
    return d?.kind === 'line' && (d.button === 2 || this.pending === 'move');
  }

  private layout(a: [number, number], b: [number, number]): LinePlace[] {
    const s = this.h.state();
    const men = new Map<number, number>();
    for (const u of s.units) if (u.kind === 'soldier' && u.hp > 0) men.set(u.squad, (men.get(u.squad) ?? 0) + 1);
    const qs = s.squads.filter((q) => this.chosen.includes(q.id) && q.state !== 'broken');
    return layLine(
      qs.map((q) => lineSquad(q, men.get(q.id) ?? 0)),
      a,
      b,
      this.h.blocked,
    );
  }

  private send(s: SimState, a: [number, number], b: [number, number], button: number): void {
    const ids = this.chosen.filter((id) => s.squads.some((q) => q.id === id && q.state !== 'broken'));
    const pending = this.pending;
    this.pending = null;
    if (!ids.length) return;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const long = Math.hypot(dx, dz) >= MIN_LINE;
    if (button === 0 && pending !== null && pending !== 'move') {
      // The panel's other orders: at the click, facing the drag (as before 7d), for each squad.
      // 9v: a tactic only to the squads whose men can do it.
      const able = isTactic(pending) ? ids.filter((id) => canDo(s.squads.find((q) => q.id === id)!.type, pending)) : ids;
      for (const squad of able) this.h.queue(long ? { t: 'order', squad, order: pending, x: a[0], z: a[1], fx: dx, fz: dz } : { t: 'order', squad, order: pending, x: a[0], z: a[1] });
      return;
    }
    if (!long && this.raiderNear(s, a)) {
      for (const squad of ids) this.h.queue({ t: 'order', squad, order: 'attack', x: a[0], z: a[1] });
      return;
    }
    for (const c of lineCommands(this.layout(a, b))) this.h.queue(c);
  }

  private soldierAt(s: SimState, p: [number, number]): number | null {
    let best = PICK_M;
    let pick: number | null = null;
    for (const u of s.units) {
      if (u.kind !== 'soldier' || u.hp <= 0) continue;
      const d = Math.hypot(u.x - p[0], u.z - p[1]);
      if (d < best) {
        best = d;
        pick = u.squad;
      }
    }
    return pick;
  }

  private raiderNear(s: SimState, p: [number, number]): boolean {
    return s.units.some((u) => (u.kind === 'raider' || u.kind === 'ram') && u.hp > 0 && Math.hypot(u.x - p[0], u.z - p[1]) < ATTACK_M);
  }

  /** Squads with a man inside the screen box, in the order of their ids. */
  private inBox(s: SimState, x0: number, y0: number, x1: number, y1: number): number[] {
    const r = this.h.canvas.getBoundingClientRect();
    const [l, t, rr, b] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
    const v = new THREE.Vector3();
    const got = new Set<number>();
    for (const u of s.units) {
      if (u.kind !== 'soldier' || u.hp <= 0 || got.has(u.squad)) continue;
      v.set(u.x, groundAt(u.x, u.z) + 0.9, u.z).project(this.h.camera);
      if (v.z > 1) continue; // behind the camera
      const sx = r.left + ((v.x + 1) / 2) * r.width;
      const sy = r.top + ((1 - v.y) / 2) * r.height;
      if (sx >= l && sx <= rr && sy >= t && sy <= b) got.add(u.squad);
    }
    return s.squads.filter((q) => got.has(q.id)).map((q) => q.id);
  }
}

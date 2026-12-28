// The overhead camera: WASD or arrows pan, Q/E or a right-drag turn, a
// right-drag up and down tilts, the wheel zooms from high overhead down to
// street level. It eases toward its targets so it never jumps.
// 7d: a trackpad: two fingers pan, a pinch zooms, Option + two fingers turn
// and tilt (`wheel.ts`); the middle button turns too.

import type * as THREE from 'three';
import { PointerOrbit } from '../core/pointerOrbit.ts';
import type { Settings } from '../core/settings.ts';
import { groundAt, terrainHeight } from '../render/city/terrain.ts';
import { SPAN } from '../render/scene.ts';
import { MAX_DIST, minPitchFor, panInsetFor } from './cameraLimits.ts';
import type { Spot } from './homeKey.ts';
import type { Keys } from './keys.ts';
import { readWheel, type WheelSeen } from './wheel.ts';

export { MAX_DIST };

const MIN_DIST = 5;
export class OverheadCamera {
  private tx = SPAN / 2;
  private tz = SPAN / 2 + 6;
  private yaw = 0.55;
  private pitch = 0.95;
  private dist = 70;
  /** The ground under the look-at point, eased so the view glides over hills instead of jumping. */
  private gy = 0;
  private gyReady = false;
  private goal = { tx: this.tx, tz: this.tz, yaw: this.yaw, pitch: this.pitch, dist: this.dist };
  /** 27: the slow pull-back over a new town: how far along (s), and the goal it left; a goal moved by anyone else ends it. */
  private pull: { from: number; to: number; seconds: number; t: number; goal: string } | null = null;
  private orbit = new PointerOrbit();
  /** 7d: has this visit shown a trackpad yet (a pinch or a sideways scroll)? */
  readonly seen: WheelSeen = { trackpad: false };
  private drag = { x: 0, y: 0 };
  private camera: THREE.PerspectiveCamera;
  private keys: Keys;
  private settings: Settings;

  constructor(camera: THREE.PerspectiveCamera, el: HTMLElement, keys: Keys, settings: Settings) {
    this.camera = camera;
    this.keys = keys;
    this.settings = settings;
    this.orbit.attach(el);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const a = readWheel(e, this.settings.scrollMode, this.seen);
        const g = this.goal;
        const speed = this.settings.cameraSpeed;
        // 6d: a little quicker than before (0.0012), for the much longer reach.
        if (a.kind === 'zoom') this.zoomBy(a.factor);
        else if (a.kind === 'pan') this.panBy(-a.dy, a.dx, Math.max(10, g.dist) * 0.0016 * speed);
        else {
          g.yaw -= a.dx * 0.004 * speed * (this.settings.invertOrbit ? -1 : 1);
          g.pitch += a.dy * 0.003 * speed;
        }
      },
      { passive: false },
    );
    // Safari sends a trackpad pinch as gesture events (with a scale) instead of ctrl + wheel.
    let scale = 1;
    const gesture = (e: Event & { scale?: number }, start: boolean): void => {
      e.preventDefault();
      const now = e.scale ?? 1;
      if (!start && now > 0) this.zoomBy(scale / now);
      scale = now;
      this.seen.trackpad = true;
    };
    el.addEventListener('gesturestart', (e) => gesture(e, true), { passive: false });
    el.addEventListener('gesturechange', (e) => gesture(e, false), { passive: false });
  }

  /** 7d: does a right-drag starting now turn the camera? (main.ts: not while squads are chosen.) */
  set rightOrbits(f: (e: PointerEvent) => boolean) {
    this.orbit.rightOrbits = f;
  }

  /** M10: is the turn key held, so that a left-drag turns the camera? */
  set leftOrbits(f: () => boolean) {
    this.orbit.leftOrbits = f;
  }

  private zoomBy(factor: number): void {
    const g = this.goal;
    g.dist = Math.min(MAX_DIST, Math.max(MIN_DIST, g.dist * factor));
  }

  /** Moves the look-at point forward f and right r, times `m` metres, as the camera faces. */
  private panBy(f: number, r: number, m: number): void {
    const g = this.goal;
    const sy = Math.sin(g.yaw);
    const cy = Math.cos(g.yaw);
    g.tx += (-sy * f + cy * r) * m;
    g.tz += (-cy * f - sy * r) * m;
  }

  /** Jumps straight to a pose (dev hook camera presets for look screenshots). */
  setPose(p: Partial<{ tx: number; tz: number; yaw: number; pitch: number; dist: number }>): void {
    Object.assign(this.goal, p);
    this.tx = this.goal.tx;
    this.tz = this.goal.tz;
    this.yaw = this.goal.yaw;
    this.pitch = this.goal.pitch;
    this.dist = this.goal.dist;
    this.gyReady = false;
  }

  /** 27: starts close over a place and draws slowly back, until the player touches the camera. */
  pullBack(x: number, z: number, from: number, to: number, seconds: number): void {
    this.setPose({ tx: x, tz: z, dist: from });
    this.pull = { from, to, seconds, t: 0, goal: '' };
  }

  /** Where the camera looks and how far out it is (6d: haze, far plane, shadows and tree detail follow it). */
  view(): { tx: number; tz: number; dist: number; yaw: number } {
    return { tx: this.tx, tz: this.tz, dist: this.dist, yaw: this.yaw };
  }

  /** Drops any right-drag that built up while the overhead camera wasn't in use (M4: first person). */
  discardInput(): void {
    this.orbit.take(this.drag);
  }

  /** Looks at a point on the ground (used to jump to a raid). */
  focus(x: number, z: number): void {
    this.goal.tx = x;
    this.goal.tz = z;
    this.goal.dist = Math.min(this.goal.dist, 60);
  }

  /** 24: where it is going (it eases there), and off to such a place. */
  aim(): Spot {
    return { tx: this.goal.tx, tz: this.goal.tz, dist: this.goal.dist };
  }
  glide(p: Spot): void {
    Object.assign(this.goal, p);
  }

  private stepPull(dt: number): void {
    const p = this.pull, g = this.goal;
    if (!p) return;
    const now = (): string => Object.values(g).join();
    if (p.goal && p.goal !== now()) return void (this.pull = null);
    p.t = Math.min(p.seconds, p.t + dt);
    const k = p.t / p.seconds;
    g.dist = p.from + (p.to - p.from) * k * k * (3 - 2 * k);
    p.goal = now();
    if (k === 1) this.pull = null;
  }

  update(dt: number): void {
    const g = this.goal;
    const k = this.keys;
    const speed = this.settings.cameraSpeed;
    // Pan relative to where the camera faces, faster when zoomed out.
    let f = 0;
    let r = 0;
    if (k.down('KeyW') || k.down('ArrowUp')) f += 1;
    if (k.down('KeyS') || k.down('ArrowDown')) f -= 1;
    if (k.down('KeyD') || k.down('ArrowRight')) r += 1;
    if (k.down('KeyA') || k.down('ArrowLeft')) r -= 1;
    if (f || r) {
      const pan = Math.max(10, g.dist * 0.9) * speed * dt * (k.down('ShiftLeft') || k.down('ShiftRight') ? 2.2 : 1);
      const len = Math.hypot(f, r);
      const sy = Math.sin(g.yaw);
      const cy = Math.cos(g.yaw);
      g.tx += ((-sy * f + cy * r) / len) * pan;
      g.tz += ((-cy * f - sy * r) / len) * pan;
    }
    if (k.down('KeyQ')) g.yaw += 1.6 * speed * dt;
    if (k.down('KeyE')) g.yaw -= 1.6 * speed * dt;
    this.orbit.take(this.drag);
    const inv = this.settings.invertOrbit ? -1 : 1;
    g.yaw -= this.drag.x * 0.006 * speed * inv;
    g.pitch += this.drag.y * 0.004 * speed;
    // Close in, the camera may tilt down to look along the streets; far out it may not look over the mountains (7e).
    const minPitch = minPitchFor(g.dist);
    g.pitch = Math.min(1.45, Math.max(minPitch, g.pitch));
    const inset = panInsetFor(g.dist);
    g.tx = Math.min(SPAN - inset, Math.max(inset, g.tx));
    g.tz = Math.min(SPAN - inset, Math.max(inset, g.tz));

    this.stepPull(dt);
    const ease = 1 - Math.exp(-dt * 12);
    this.tx += (g.tx - this.tx) * ease;
    this.tz += (g.tz - this.tz) * ease;
    this.yaw += (g.yaw - this.yaw) * ease;
    this.pitch += (g.pitch - this.pitch) * ease;
    this.dist += (g.dist - this.dist) * ease;

    const cp = Math.cos(this.pitch);
    // 6d: look at the ground under the target (the land has mountains now), eased.
    const ground = groundAt(this.tx, this.tz);
    if (!this.gyReady) {
      this.gy = ground;
      this.gyReady = true;
    }
    this.gy += (ground - this.gy) * (1 - Math.exp(-dt * 4));
    const lookY = this.gy + Math.max(0, 1.6 - this.dist * 0.04);
    const c = this.camera;
    c.position.set(this.tx + this.dist * cp * Math.sin(this.yaw), lookY + this.dist * Math.sin(this.pitch), this.tz + this.dist * cp * Math.cos(this.yaw));
    // Never inside the hills beyond the valley (M3c terrain).
    const floorY = Math.max(1.2, terrainHeight(c.position.x, c.position.z) + 2.5);
    if (c.position.y < floorY) c.position.y = floorY;
    c.lookAt(this.tx, lookY, this.tz);
  }
}

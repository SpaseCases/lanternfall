// The overhead camera: WASD or arrows pan, Q/E or a right-drag turn, a
// right-drag up and down tilts, the wheel zooms from high overhead down to
// street level. It eases toward its targets so it never jumps.

import type * as THREE from 'three';
import { PointerOrbit } from '../core/pointerOrbit.ts';
import type { Settings } from '../core/settings.ts';
import { groundAt, terrainHeight } from '../render/city/terrain.ts';
import { SPAN } from '../render/scene.ts';
import type { Keys } from './keys.ts';

const MIN_DIST = 5;
/** 6d (owner's pick): out far enough to see the whole 768 m valley (150 before). */
export const MAX_DIST = 850;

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
  private orbit = new PointerOrbit();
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
        const g = this.goal;
        // 6d: a little quicker than before (0.0012), for the much longer reach.
        g.dist = Math.min(MAX_DIST, Math.max(MIN_DIST, g.dist * Math.exp(e.deltaY * 0.0015)));
      },
      { passive: false },
    );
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

  /** Where the camera looks and how far out it is (6d: haze, far plane, shadows and tree detail follow it). */
  view(): { tx: number; tz: number; dist: number } {
    return { tx: this.tx, tz: this.tz, dist: this.dist };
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
    // Close in, the camera may tilt down to look along the streets.
    const minPitch = g.dist < 20 ? 0.06 : 0.25;
    g.pitch = Math.min(1.45, Math.max(minPitch, g.pitch));
    g.tx = Math.min(SPAN + 20, Math.max(-20, g.tx));
    g.tz = Math.min(SPAN + 20, Math.max(-20, g.tz));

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

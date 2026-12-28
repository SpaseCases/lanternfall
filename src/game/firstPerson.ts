// First person as the general (M4): pointer-lock mouse look, WASD, left click swing (hold to
// keep swinging; on the bow, hold to draw and let go to loose), right button block, Shift
// sprint (M10: keys strike and block too, for a trackpad), 1 to 6 or Q for weapons, T for the torch, E on and off his horse, F back to the overhead view. The look runs every frame here;
// the sim gets one 'gen' command per tick with the facing as a direction (no angles in the sim).

import * as THREE from 'three';
import { ENGINE, GENERAL, HORSEBACK, WEAPON_ORDER, type WeaponName } from '../sim/config.ts';
import { groundAt } from '../render/city/terrain.ts';
import type { Command, GeneralInput, SimState } from '../sim/types.ts';
import { canHold, handsFull } from '../sim/gear.ts';
import type { StepOutPlace } from '../sim/stepOut.ts';
import { yawTo } from './compass.ts';
import type { Keys } from './keys.ts';
import { raidBands } from './raidBands.ts';

const SENSITIVITY = 0.0022;
const FOV = 72;
const TURN = 9; // 30: how fast N turns his head to the raiders.
/** 9: his eye while he works a ballista: this far over its stock and behind its pivot (m), tilting with it. */
const SIGHT = { up: ENGINE.hand.sight, back: 1.05 };
/** 7k: how long the view takes to go down with him (s). */
const FALL_SECONDS = 1.6;
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** 9: his calls to the squads round him: come with me, charge, hold. */
const CALL_KEYS: Record<string, 'follow' | 'charge' | 'hold' | undefined> = { KeyC: 'follow', KeyV: 'charge', KeyX: 'hold' };

export class FirstPerson {
  active = false;
  yaw = Math.PI;
  pitch = 0;
  /** Dev hook: fields that override the player's input every tick (browser checks without a mouse). */
  dev: Partial<GeneralInput> | null = null;
  /** Seconds of camera shake left and its size (hit feedback). */
  shake = 0;
  private click = false;
  private hold = false;
  private block = false;
  private want: WeaponName | null = null;
  /** The weapon in his hands as the sim last had it, and the one before (Q swaps back). */
  private seen: WeaponName = 'sword';
  private last: WeaponName = 'sword';
  /** 8b: E and T, pressed since the last tick. */
  private use = false;
  private quick = false;
  private torch = false;
  /** 30: N: look for the raiders at the next tick; then the way his head is turning, until the mouse moves. */
  private face = false;
  private turnTo: number | null = null;
  /** His eyes over his feet as drawn: they rise into the saddle and come down again (m); the hooves' beat (metres ridden). */
  private eye = GENERAL.eye;
  private tilt = 0;
  private beat = 0;
  private el: HTMLElement;
  private keys: Keys;
  private queue: (c: Command) => void;
  private prev = { x: 0, z: 0, y: 0 };
  private fovSaved = 50;

  constructor(el: HTMLElement, keys: Keys, queue: (c: Command) => void) {
    this.el = el;
    this.keys = keys;
    this.queue = queue;
    document.addEventListener('mousemove', (e) => {
      if (!this.active || document.pointerLockElement !== el) return;
      this.yaw -= e.movementX * SENSITIVITY;
      this.turnTo = null;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - e.movementY * SENSITIVITY));
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement !== el) {
        void this.lock();
        return;
      }
      if (e.button === 0) {
        this.click = true;
        this.hold = true;
      } else if (e.button === 2) this.block = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.hold = false;
      else if (e.button === 2) this.block = false;
    });
    window.addEventListener('blur', () => {
      this.hold = false;
      this.block = false;
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.el;
  }

  private async lock(): Promise<void> {
    try {
      await this.el.requestPointerLock();
    } catch {
      // Browsers refuse a lock right after one was let go; the next click asks again.
    }
  }

  /** Can he come out? (Not while he's a captive.) */
  static ready(s: SimState): boolean {
    return !s.general.captive && s.buildings.some((b) => b.kind === 'keep') && s.outcome === 'playing';
  }

  enter(s: SimState, camera: THREE.PerspectiveCamera, place: StepOutPlace = {}, from: { x: number; z: number } | null = null): void {
    if (this.active || !FirstPerson.ready(s)) return;
    this.queue({ t: 'general', on: true, ...place });
    this.active = true;
    // Already out (walking home)? Pick up his facing; otherwise he steps out (`from`: about where) facing the nearest
    // raiders anybody has seen (30), or south.
    const g = s.general;
    const band = g.unit < 0 && from ? raidBands(s.units, from.x, from.z, s.raids)[0] : undefined;
    this.yaw = g.unit >= 0 ? Math.atan2(-g.fx, -g.fz) : band ? yawTo(from!.x, from!.z, band.x, band.z) : Math.PI;
    this.face = false;
    this.turnTo = null;
    this.pitch = 0;
    this.hold = this.block = this.click = this.use = this.torch = false;
    this.fovSaved = camera.fov;
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    void this.lock();
  }

  /** Back to the overhead view. `release`: also let go of the general (he walks back into the keep). */
  exit(camera: THREE.PerspectiveCamera, release = true): void {
    if (!this.active) return;
    if (release) this.queue({ t: 'general', on: false });
    this.active = false;
    this.dying = -1;
    camera.fov = this.fovSaved;
    camera.updateProjectionMatrix();
    if (this.locked) document.exitPointerLock();
  }

  /** 7k: he's been killed: seconds since, or -1. The view goes down with him, then back overhead. */
  dying = -1;
  /** One frame of it, from where his eyes last were; returns how dark it is (0..1), or -1 when it's over. */
  fall(camera: THREE.PerspectiveCamera, dt: number): number {
    if (this.dying < 0) {
      this.dying = 0;
      this.shake = 0;
    }
    this.dying += dt;
    const t = this.dying / FALL_SECONDS;
    if (t >= 1) {
      this.dying = -1;
      return -1;
    }
    // His knees give, then he tips onto his side; a small bounce as his head meets the ground.
    const k = Math.min(1, t / 0.62), down = k * k, bounce = t > 0.62 ? Math.sin(Math.min(1, (t - 0.62) / 0.16) * Math.PI) * 0.05 : 0;
    camera.position.set(this.prev.x, this.prev.y - (GENERAL.eye - 0.22) * down + bounce, this.prev.z);
    camera.rotation.set(this.pitch * (1 - down) + 0.12 * down, this.yaw + 0.25 * down, 1.25 * down * (3 - 2 * k) * 0.95, 'YXZ');
    return Math.max(0, Math.min(1, (t - 0.45) / 0.5));
  }

  /** Keys while in first person; returns true if the key was used. */
  onKey(code: string): boolean {
    const n = Number(code.replace('Digit', ''));
    if (code.startsWith('Digit') && n >= 1 && n <= WEAPON_ORDER.length) {
      this.want = WEAPON_ORDER[n - 1]!;
      return true;
    }
    if (code === 'KeyQ') {
      this.want = this.last;
      this.quick = true;
      return true;
    }
    if (code === 'KeyG') return (this.click = true);
    if (code === 'KeyE') return (this.use = true);
    const call = CALL_KEYS[code];
    if (call) {
      this.queue({ t: 'call', order: call });
      return true;
    }
    if (code === 'KeyT') return (this.torch = true);
    if (code === 'KeyN') return (this.face = true);
    return false;
  }

  /** This tick's command for the sim. */
  command(s: SimState): Command {
    const k = this.keys;
    // 9n: out of a tool or a load, Q draws what he had before it.
    if (this.quick && handsFull(s.general)) this.want = s.general.weapon;
    this.quick = false;
    if (s.general.weapon !== this.seen) {
      this.last = this.seen;
      this.seen = s.general.weapon;
    }
    // What he can't take up now (not his, or not in the saddle) isn't asked for again later.
    if ((this.want === s.general.weapon && !handsFull(s.general)) || (this.want && !canHold(s.general, this.want))) this.want = null;
    if (this.face) {
      this.face = false;
      const u = s.units.find((o) => o.id === s.general.unit);
      const band = u && raidBands(s.units, u.x, u.z, s.raids)[0];
      if (band) this.turnTo = yawTo(u.x, u.z, band.x, band.z);
    }
    let f = 0;
    let r = 0;
    if (k.down('KeyW') || k.down('ArrowUp')) f += 1;
    if (k.down('KeyS') || k.down('ArrowDown')) f -= 1;
    if (k.down('KeyD') || k.down('ArrowRight')) r += 1;
    if (k.down('KeyA') || k.down('ArrowLeft')) r -= 1;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    let mx = -sy * f + cy * r;
    let mz = -cy * f - sy * r;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const cp = Math.cos(this.pitch);
    const input: GeneralInput = {
      mx: r4(mx),
      mz: r4(mz),
      fx: r4(-sy * cp),
      fy: r4(Math.sin(this.pitch)),
      fz: r4(-cy * cp),
      click: this.click,
      hold: (this.hold || k.down('KeyG')) && this.locked,
      block: (this.block || k.down('KeyR')) && this.locked,
      sprint: k.down('ShiftLeft') || k.down('ShiftRight'),
      weapon: this.want,
      use: this.use,
      torch: this.torch,
      held: k.down('KeyE'),
      nx: 0,
      nz: 0,
    };
    this.click = this.use = this.torch = false;
    if (this.dev) Object.assign(input, this.dev);
    return { t: 'gen', input };
  }

  /**
   * Puts the camera in his head: his position between the last two ticks, on the land, plus
   * the eye height; a small kick when he's hurt or lands a blow. `mounted`: he's in the saddle, and rises and falls
   * with the horse. Returns metres moved (for the bob).
   */
  updateCamera(camera: THREE.PerspectiveCamera, x: number, z: number, dt: number, feet?: number, mounted = false, engine: { x: number; z: number; slope: number } | null = null): number {
    if (this.turnTo !== null) {
      const left = Math.atan2(Math.sin(this.turnTo - this.yaw), Math.cos(this.turnTo - this.yaw));
      const k = Math.min(1, dt * TURN);
      this.yaw += left * k;
      this.pitch -= this.pitch * k;
      if (Math.abs(left) < 0.005) this.turnTo = null;
    }
    // 7j: `feet`: up on a wall walk or a tower's floor (or on its ladder), where he stands.
    const moved = Math.hypot(x - this.prev.x, z - this.prev.z);
    this.eye += ((mounted ? HORSEBACK.eye : GENERAL.eye) - this.eye) * Math.min(1, dt * 7);
    const pace = dt > 0 && moved < 1 ? moved / dt : 0;
    this.beat += mounted && moved < 1 ? moved : 0;
    const bob = mounted ? Math.sin(this.beat * (pace > 5 ? 2.1 : 3.4)) * Math.min(0.05, pace * 0.008) : 0;
    const y = (feet ?? groundAt(x, z)) + this.eye + bob;
    this.prev = { x, z, y };
    camera.position.set(x, y, z);
    if (engine) {
      // 9: he looks along the ballista, so it never swings up in front of his eyes.
      this.tilt += (engine.slope - this.tilt) * Math.min(1, dt * 20);
      const [ax, az] = [engine.x - x, engine.z - z], d = Math.hypot(ax, az) || 1, c = 1 / Math.hypot(1, this.tilt), s = c * this.tilt;
      const out = -SIGHT.back * c - SIGHT.up * s;
      camera.position.set(engine.x + (ax / d) * out, (feet ?? groundAt(x, z)) + ENGINE.ballista.height + SIGHT.up * c - SIGHT.back * s, engine.z + (az / d) * out);
    } else this.tilt = 0;
    let sx = 0;
    let sy = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.12;
      sx = Math.sin(performance.now() * 0.09) * a;
      sy = Math.cos(performance.now() * 0.11) * a;
    }
    camera.rotation.set(this.pitch + sy, this.yaw + sx, 0, 'YXZ');
    return moved < 1 ? moved : 0;
  }
}

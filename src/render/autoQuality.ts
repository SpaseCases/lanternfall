// From ski-game (Park Laps) src/render/autoQuality.ts (2026-12-24), adapted for Lanternfall.
import { QUALITIES, type Quality } from './quality.ts';

/** How Auto graphics judges (times in seconds of play). */
export const AUTO = {
  /** Frames are judged this many seconds at a time. */
  window: 4,
  /** A frame longer than this is a miss (ms): one screen refresh at 60 a second, with room for uneven ones. */
  budgetMs: 22,
  /** This share of misses or more steps down; just after a step up, a smaller share does. */
  missShare: 0.15,
  probeShare: 0.06,
  /** This many windows in a row with hardly a miss step up. */
  upShare: 0.02,
  upWindows: 6,
  /** Nothing is judged this long after a step, a load, a pause or a change of view. */
  settle: 3,
  /** A level that was too slow is tried again after this long, then after twice as long, and so on. */
  again: 300,
} as const;

/**
 * 13: Auto graphics (owner, 2026-12-24): steps a level down when frames come late, and back up when they have long been
 * on time. The browser holds frames to the screen's refresh, so spare time can't be seen: a step up is a try, taken back
 * if the first window after it is late. It never steps up in a raid (a change of level is itself a long frame).
 */
export class AutoQuality {
  private at: number;
  /** A step up not judged yet. */
  private trying = false;
  private clean = 0;
  private elapsed = 0;
  private frames = 0;
  private misses = 0;
  private settling: number = AUTO.settle;
  /** The highest level it may try, how long until the next one up may be, and how long it waits after the next failure. */
  private top = QUALITIES.length - 1;
  private wait = 0;
  private nextWait: number = AUTO.again;

  constructor(from: Quality) {
    this.at = QUALITIES.indexOf(from);
  }

  get level(): Quality {
    return QUALITIES[this.at]!;
  }

  /** What a frame costs has just changed for another reason: don't judge for a while. */
  hold(): void {
    this.settling = AUTO.settle;
    this.elapsed = this.frames = this.misses = 0;
  }

  /** One frame, `dt` real seconds after the last. True when the level changed (the caller applies `level`). */
  frame(dt: number, playing: boolean, calm: boolean): boolean {
    // A very long frame is a load or a hidden tab, not the frame rate.
    if (!playing || dt >= 0.25) {
      this.hold();
      return false;
    }
    if (this.wait > 0 && (this.wait -= dt) <= 0) this.top = QUALITIES.length - 1;
    if (this.settling > 0) {
      this.settling -= dt;
      return false;
    }
    this.elapsed += dt;
    this.frames++;
    if (dt * 1000 > AUTO.budgetMs) this.misses++;
    if (this.elapsed < AUTO.window) return false;
    const share = this.misses / this.frames, tried = this.trying;
    this.elapsed = this.frames = this.misses = 0;
    this.trying = false;
    if (this.at > 0 && (share >= AUTO.missShare || (tried && share > AUTO.probeShare))) {
      this.at--;
      this.top = this.at;
      this.wait = this.nextWait;
      this.nextWait *= 2;
      this.clean = 0;
      this.hold();
      return true;
    }
    this.clean = share <= AUTO.upShare ? this.clean + 1 : 0;
    if (calm && this.clean >= AUTO.upWindows && this.at < this.top) {
      this.at++;
      this.trying = true;
      this.clean = 0;
      this.hold();
      return true;
    }
    return false;
  }
}

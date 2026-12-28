// 24: the key that goes to the main building and, pressed again there, back to where the player was looking.

/** What the overhead camera looks at (m), and from how far. */
export interface Spot { tx: number; tz: number; dist: number }

/** How near the main building (m) still counts as being there. */
const THERE = 4;
/** No further out than this when it gets there. */
const NEAR = 60;

export class HomeKey {
  private back: Spot | null = null;

  /** Off to the main building, remembering where the camera was, unless it is there already. */
  go(now: Spot, home: readonly [number, number]): Spot {
    if (Math.hypot(now.tx - home[0], now.tz - home[1]) > THERE) this.back = { ...now };
    return { tx: home[0], tz: home[1], dist: Math.min(now.dist, NEAR) };
  }

  /** Another town: nowhere to go back to. */
  forget(): void {
    this.back = null;
  }

  /** The key: there, or back again. */
  press(now: Spot, home: readonly [number, number]): Spot {
    const back = this.back;
    if (!back || Math.hypot(now.tx - home[0], now.tz - home[1]) > THERE) return this.go(now, home);
    this.back = null;
    return back;
  }
}

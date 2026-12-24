// From ski-game (Park Laps) src/core/pointerOrbit.ts (2026-12-13), adapted for Lanternfall:
// it orbits on the right button (the left one builds), and the right-click
// menu is turned off on the game view. 7d: the middle button orbits too, and the right one only
// when `rightOrbits` says so (with squads chosen, a right-drag lays their line instead).

// M10: with the turn key held (`leftOrbits`) a left-drag does it too, before anything else sees the press.

/**
 * Right-drag on the game view to swing the camera. There is no pointer
 * lock: the cursor stays free for building.
 */
export class PointerOrbit {
  private dx = 0;
  private dy = 0;
  private pointer: number | null = null;
  private lastX = 0;
  private lastY = 0;

  /** 7d: does a right-drag starting now orbit? */
  rightOrbits: (e: PointerEvent) => boolean = () => true;

  /** M10: does a left-drag starting now orbit? */
  leftOrbits: () => boolean = () => false;

  attach(el: HTMLElement): void {
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null) return;
      if (e.button === 1) e.preventDefault(); // no autoscroll
      else if (e.button === 0 && this.leftOrbits()) e.stopImmediatePropagation();
      else if (e.button !== 2 || !this.rightOrbits(e)) return;
      this.pointer = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
      el.style.cursor = 'grabbing';
    }, true);
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      this.dx += e.clientX - this.lastX;
      this.dy += e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = null;
      el.style.cursor = '';
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  get dragging(): boolean {
    return this.pointer !== null;
  }

  /** Writes the pixels dragged since the last call into `out` and resets them. */
  take(out: { x: number; y: number }): void {
    out.x = this.dx;
    out.y = this.dy;
    this.dx = 0;
    this.dy = 0;
  }
}

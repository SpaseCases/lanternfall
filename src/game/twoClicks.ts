// 25: pulling down a finished building takes two clicks on it, a few seconds apart at most; going over
// to another building starts again. No undo. Pure: the caller gives the time (ms).

/** How long the first click counts (ms). */
export const SECOND_CLICK = 4000;

export class TwoClicks {
  private id = -1;
  private at = 0;

  /** A click on building `id`: true if it's the second one, so it comes down. */
  click(id: number, now: number): boolean {
    const second = this.armed(id, now);
    this.id = second ? -1 : id;
    this.at = now;
    return second;
  }

  /** The pointer is over building `id` (-1: over none). Is the next click the one that takes it down? Another building than the one clicked forgets the click. */
  armed(id: number, now: number): boolean {
    if (id < 0) return false;
    if (id !== this.id || now - this.at > SECOND_CLICK) this.id = -1;
    return this.id === id;
  }

  /** Another tool, or none. */
  forget(): void {
    this.id = -1;
  }
}

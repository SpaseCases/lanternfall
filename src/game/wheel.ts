// 7d: what a wheel event does to the overhead camera. A pinch on a trackpad arrives as a wheel
// event with ctrlKey and small deltas (Chrome, Edge, Firefox); two-finger scrolling as plain
// wheel events, often with some sideways movement. A mouse wheel scrolls straight up and down.
// So: a pinch always zooms; once a pinch or a sideways scroll shows a trackpad, scrolling pans;
// Option (Alt) + scroll turns and tilts. The player's setting can fix scrolling to pan or zoom.
// Pure (no DOM), so it's tested on recorded event shapes.

export type ScrollMode = 'auto' | 'pan' | 'zoom';
export const SCROLL_MODES: readonly ScrollMode[] = ['auto', 'pan', 'zoom'];
export const isScrollMode = (v: unknown): v is ScrollMode => typeof v === 'string' && (SCROLL_MODES as readonly string[]).includes(v);

/** The parts of a WheelEvent this reads. */
export interface WheelIn {
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. */
  deltaMode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export type WheelAct =
  /** Multiply the camera's distance by this. */
  | { kind: 'zoom'; factor: number }
  /** Screen pixels to move the view by: right and down. */
  | { kind: 'pan'; dx: number; dy: number }
  /** Pixels of turn (sideways) and tilt (up and down). */
  | { kind: 'turn'; dx: number; dy: number };

/** What the game has seen so far this visit (kept by the caller). */
export interface WheelSeen {
  trackpad: boolean;
}

/** A pinch's deltas stay small; a Ctrl + mouse wheel notch is about 100 px. */
const PINCH_MAX = 50;

export function readWheel(e: WheelIn, mode: ScrollMode, seen: WheelSeen): WheelAct {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  const dx = e.deltaX * unit;
  const dy = e.deltaY * unit;
  if (e.ctrlKey) {
    const pinch = Math.abs(dy) < PINCH_MAX && e.deltaMode === 0;
    if (pinch) seen.trackpad = true;
    return { kind: 'zoom', factor: Math.exp(dy * (pinch ? 0.012 : 0.0015)) };
  }
  // Shift + wheel scrolls sideways on some mice, so only an unshifted sideways scroll counts.
  if (dx !== 0 && !e.shiftKey && e.deltaMode === 0) seen.trackpad = true;
  if (e.altKey) return { kind: 'turn', dx, dy };
  const pan = mode === 'pan' || (mode === 'auto' && seen.trackpad);
  if (pan) return { kind: 'pan', dx, dy };
  return { kind: 'zoom', factor: Math.exp(dy * 0.0015) };
}

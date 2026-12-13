// From OnlineDefuse (Saltline) src/sim/rng.js (2026-12-13), ported to TypeScript for Lanternfall.
// Seeded RNG (mulberry32). The generator state lives on the sim state as a
// single uint32 (`state.rng`), so it serialises with everything else.

export interface RngState {
  rng: number;
}

export function rand(state: RngState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(state: RngState, a: number, b: number): number {
  return a + (b - a) * rand(state);
}

export function randInt(state: RngState, n: number): number {
  return Math.floor(rand(state) * n);
}

export function chance(state: RngState, p: number): boolean {
  return rand(state) < p;
}

/** Stateless hash for decorative variation that must not disturb the sim RNG. */
export function hash2(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

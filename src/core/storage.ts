// From ski-game (Park Laps) src/core/storage.ts (2026-12-13), adapted for Lanternfall (prefix).
// localStorage can throw (blocked site data, private windows, sandboxed
// iframes) or be wiped at any time. Every read and write goes through here,
// and the game works the same without it.

const PREFIX = 'lanternfall.';
/** Typed by hand: tests load this file without the browser's types. */
const store = () => globalThis as unknown as { localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void } };

export function readStored(key: string): string | null {
  try {
    return store().localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    store().localStorage.setItem(PREFIX + key, value);
  } catch {
    // Not saved; the setting still applies for this visit.
  }
}

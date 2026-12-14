// From ski-game (Park Laps) src/core/settings.ts (2026-12-13), cut down for Lanternfall M1.
// Player settings, saved locally as one versioned JSON entry. Anything
// missing or malformed falls back to its default, so wiped or blocked
// storage just means the defaults. A new field gets its default in older
// saves; a changed meaning gets a new key (settings.v2) and a migration.

import { readStored, writeStored } from './storage.ts';
import { DEFAULT_QUALITY, isQuality, type Quality } from '../render/quality.ts';

export interface Settings {
  /** The frame-rate readout in the corner. */
  showFps: boolean;
  /** Camera pan and orbit speed, 0.25..3. */
  cameraSpeed: number;
  /** Turn the camera the other way on a right-drag. */
  invertOrbit: boolean;
  /** Graphics quality (round 4): low, medium or high. */
  quality: Quality;
}

const KEY = 'settings.v1';

export function defaultSettings(): Settings {
  return { showFps: true, cameraSpeed: 1, invertOrbit: false, quality: DEFAULT_QUALITY };
}

export function loadSettings(): Settings {
  const out = defaultSettings();
  let saved: Record<string, unknown> = {};
  try {
    const raw = readStored(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') saved = parsed as Record<string, unknown>;
  } catch {
    // Corrupt entry: keep the defaults.
  }
  if (typeof saved.showFps === 'boolean') out.showFps = saved.showFps;
  if (typeof saved.cameraSpeed === 'number' && Number.isFinite(saved.cameraSpeed)) out.cameraSpeed = Math.min(3, Math.max(0.25, saved.cameraSpeed));
  if (typeof saved.invertOrbit === 'boolean') out.invertOrbit = saved.invertOrbit;
  if (isQuality(saved.quality)) out.quality = saved.quality;
  return out;
}

export function saveSettings(s: Settings): void {
  writeStored(KEY, JSON.stringify(s));
}

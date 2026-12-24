// From ski-game (Park Laps) src/core/settings.ts (2026-12-13), cut down for Lanternfall M1.
// Player settings, saved locally as one versioned JSON entry. Anything
// missing or malformed falls back to its default, so wiped or blocked
// storage just means the defaults. A new field gets its default in older
// saves; a changed meaning gets a new key (settings.v2) and a migration.

import { readStored, writeStored } from './storage.ts';
import { DEFAULT_QUALITY, isQuality, type Quality } from '../render/quality.ts';
import { isScrollMode, type ScrollMode } from '../game/wheel.ts';

export interface Settings {
  /** The frame-rate readout in the corner. */
  showFps: boolean;
  /** Camera pan and orbit speed, 0.25..3. */
  cameraSpeed: number;
  /** Turn the camera the other way on a right-drag. */
  invertOrbit: boolean;
  /** Graphics quality (round 4): low, medium or high. */
  quality: Quality;
  /** 7d: what two-finger scrolling / the wheel does: auto (pan once a trackpad shows itself), pan, or zoom. */
  scrollMode: ScrollMode;
  /** 7d: draw the day's light at every hour (night still counts in the game). */
  alwaysDay: boolean;
  /** 9h: draw the weather (off: clear skies; its rules still run). */
  weather: boolean;
  /** 7k: blood: the spray in the general's fights and the pools under the fallen. */
  blood: boolean;
}

const KEY = 'settings.v1';

export function defaultSettings(): Settings {
  return { showFps: true, cameraSpeed: 1, invertOrbit: false, quality: DEFAULT_QUALITY, scrollMode: 'auto', alwaysDay: false, weather: true, blood: true };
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
  if (isScrollMode(saved.scrollMode)) out.scrollMode = saved.scrollMode;
  if (typeof saved.alwaysDay === 'boolean') out.alwaysDay = saved.alwaysDay;
  if (typeof saved.weather === 'boolean') out.weather = saved.weather;
  if (typeof saved.blood === 'boolean') out.blood = saved.blood;
  return out;
}

export function saveSettings(s: Settings): void {
  writeStored(KEY, JSON.stringify(s));
}

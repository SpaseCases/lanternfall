// From ski-game (Park Laps) src/core/settings.ts (2026-12-13), cut down for Lanternfall M1.
// Player settings, saved locally as one versioned JSON entry. Anything
// missing or malformed falls back to its default, so wiped or blocked
// storage just means the defaults. A new field gets its default in older
// saves; a changed meaning gets a new key (settings.v2) and a migration.

import { readStored, writeStored } from './storage.ts';
import { AS_DETAIL, DEFAULT_QUALITY, isQuality, LIGHT_PICKS, PLANT_PICKS, SHADOW_PICKS, type Picks, type Quality } from '../render/quality.ts';
import { readBinds, type Binds } from '../game/binds.ts';
import { isScrollMode, type ScrollMode } from '../game/wheel.ts';

/** 22: `shadows`, `plants` and `lights` (Picks) go beside `quality`. */
export interface Settings extends Picks {
  /** The frame-rate readout in the corner. */
  showFps: boolean;
  /** Camera pan and orbit speed, 0.25..3. */
  cameraSpeed: number;
  /** Turn the camera the other way on a right-drag. */
  invertOrbit: boolean;
  /** Graphics quality (round 4): low, medium or high, or 13: auto, which finds the level by the frame times. */
  quality: Quality | 'auto';
  /** 13: the level Auto was at last (it starts there next time). */
  autoAt: Quality;
  /** 7d: what two-finger scrolling / the wheel does: auto (pan once a trackpad shows itself), pan, or zoom. */
  scrollMode: ScrollMode;
  /** 7d: draw the day's light at every hour (night still counts in the game). */
  alwaysDay: boolean;
  /** 9h: draw the weather (off: clear skies; its rules still run). */
  weather: boolean;
  /** 7k: blood: the spray in the general's fights and the pools under the fallen. */
  blood: boolean;
  /** M10: draw the world in big pixels; off, the plain models at full sharpness. */
  pixels: boolean;
  /** M10: what the player points with: the controls page and the hints speak of that one. */
  pointer: 'mouse' | 'trackpad';
  /** 24: the game drops to 1× when a band is first seen and when the main building is first hit. */
  slowForRaids: boolean;
  /** M10: the first-time hints. */
  hints: boolean;
  /** M12: how loud, 0..1: the music; battle, building and the town; wind, water, weather and birds. */
  music: number;
  effects: number;
  nature: number;
  /** M10: the keys the player changed (src/game/binds.ts). */
  keys: Binds;
}

const KEY = 'settings.v1';

export function defaultSettings(): Settings {
  return { showFps: false, cameraSpeed: 1, invertOrbit: false, quality: 'auto', autoAt: DEFAULT_QUALITY, ...AS_DETAIL, scrollMode: 'auto', alwaysDay: false, weather: true, blood: true, pixels: true, pointer: 'mouse', slowForRaids: true, hints: true, music: 0.8, effects: 0.8, nature: 0.8, keys: {} };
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
  // 13: settings from before Auto always held a level, picked or not: those start on Auto.
  if (isQuality(saved.autoAt)) {
    out.autoAt = saved.autoAt;
    if (isQuality(saved.quality)) out.quality = saved.quality;
  }
  out.shadows = SHADOW_PICKS.find((p) => p === saved.shadows) ?? out.shadows;
  out.plants = PLANT_PICKS.find((p) => p === saved.plants) ?? out.plants;
  out.lights = LIGHT_PICKS.find((p) => p === saved.lights) ?? out.lights;
  if (isScrollMode(saved.scrollMode)) out.scrollMode = saved.scrollMode;
  if (typeof saved.alwaysDay === 'boolean') out.alwaysDay = saved.alwaysDay;
  if (typeof saved.weather === 'boolean') out.weather = saved.weather;
  if (typeof saved.blood === 'boolean') out.blood = saved.blood;
  if (typeof saved.pixels === 'boolean') out.pixels = saved.pixels;
  if (saved.pointer === 'trackpad') out.pointer = 'trackpad';
  if (typeof saved.slowForRaids === 'boolean') out.slowForRaids = saved.slowForRaids;
  if (typeof saved.hints === 'boolean') out.hints = saved.hints;
  for (const k of ['music', 'effects', 'nature'] as const) {
    const v = saved[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(1, Math.max(0, v));
  }
  out.keys = readBinds(saved.keys);
  return out;
}

export function saveSettings(s: Settings): void {
  writeStored(KEY, JSON.stringify(s));
}

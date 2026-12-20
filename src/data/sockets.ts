// 7b B1: held things' places, saved by the socket viewer (viewer.html, dev only) into
// sockets.json. Read by the first-person view model (fp) and the crowd bake (crowd), in the
// browser and in plain Node. A missing entry means today's code path, skipped entirely, not an
// offset of zero (a zero offset could still change a last digit and a baked file's checksum).
//
//   fp[item][pose]       the held thing's place in camera space (metres, quaternion x y z w)
//   crowd[name][item]    a change from today's built hold, in the bone's own space; the item
//                        then rides `bone` (any bone: hats, a rider's seat, tools fit later)
//
// The page edits a live copy (setSockets) before it saves, so the store, not the imported JSON
// (which goes stale once the dev server stops reloading the page on a save), is the source.
import raw from './sockets.json' with { type: 'json' };

export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];
export interface Place {
  p: V3;
  q: Q4;
}
export interface CrowdPlace extends Place {
  bone: string;
}
export interface SocketFile {
  version: 1;
  fp: Record<string, Record<string, Place>>;
  crowd: Record<string, Record<string, CrowdPlace>>;
}

/** First-person items and their poses the view model reads. Add a row to let the page edit more. */
export const FP_KNOWN: Record<string, readonly string[]> = { shield: ['rest', 'tuck', 'block'] };
/** How far an fp place may sit from the eye, and a crowd offset from today's hold (metres). */
export const FP_MAX = 1.2;
export const CROWD_MAX = 0.5;
/** Larger requests are refused before parsing. */
export const MAX_BYTES = 64 * 1024;

const clone = (s: SocketFile): SocketFile => JSON.parse(JSON.stringify(s)) as SocketFile;
let current: SocketFile = clone(raw as unknown as SocketFile);

export function sockets(): SocketFile {
  return current;
}
/** Replaces the live copy (the page's unsaved edits, a test's entries). */
export function setSockets(s: SocketFile): void {
  current = clone(s);
}
export function fpPlace(item: string, pose: string): Place | undefined {
  return current.fp[item]?.[pose];
}
export function crowdPlace(name: string, item: string): CrowdPlace | undefined {
  return current.crowd[name]?.[item];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const nums = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every((v) => typeof v === 'number' && Number.isFinite(v));
const BONE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

/**
 * Why a socket file would be refused, or [] if it is fine. `names` are the crowd's characters
 * and items (the bake's CAST and GEAR_KINDS; passed in, since this file runs in the browser too).
 */
export function checkSockets(x: unknown, names: { crowd: readonly string[]; items: readonly string[] }): string[] {
  const err: string[] = [];
  if (!isObj(x)) return ['not an object'];
  for (const k of Object.keys(x)) if (!['version', 'fp', 'crowd'].includes(k)) err.push(`unknown key "${k}"`);
  if (x.version !== 1) err.push('version must be 1');
  const place = (at: string, v: unknown, max: number, bone: boolean): void => {
    if (!isObj(v)) return void err.push(`${at}: not an object`);
    for (const k of Object.keys(v)) if (!['p', 'q', ...(bone ? ['bone'] : [])].includes(k)) err.push(`${at}: unknown key "${k}"`);
    if (!nums(v.p, 3)) err.push(`${at}.p: three finite numbers`);
    else if (Math.hypot(...v.p) > max) err.push(`${at}.p: ${Math.hypot(...v.p).toFixed(2)} m, over ${max} m`);
    if (!nums(v.q, 4)) err.push(`${at}.q: four finite numbers`);
    else if (Math.abs(Math.hypot(...v.q) - 1) > 1e-4) err.push(`${at}.q: length ${Math.hypot(...v.q).toFixed(5)}, not 1`);
    if (bone && (typeof v.bone !== 'string' || !BONE.test(v.bone))) err.push(`${at}.bone: a bone name`);
  };
  if (!isObj(x.fp)) err.push('fp: not an object');
  else
    for (const [item, poses] of Object.entries(x.fp)) {
      const known = FP_KNOWN[item];
      if (!known) err.push(`fp: unknown item "${item}"`);
      else if (!isObj(poses)) err.push(`fp.${item}: not an object`);
      else for (const [pose, v] of Object.entries(poses)) known.includes(pose) ? place(`fp.${item}.${pose}`, v, FP_MAX, false) : err.push(`fp.${item}: unknown pose "${pose}"`);
    }
  if (!isObj(x.crowd)) err.push('crowd: not an object');
  else
    for (const [name, items] of Object.entries(x.crowd)) {
      if (!names.crowd.includes(name)) err.push(`crowd: unknown character "${name}"`);
      else if (!isObj(items)) err.push(`crowd.${name}: not an object`);
      else for (const [item, v] of Object.entries(items)) names.items.includes(item) ? place(`crowd.${name}.${item}`, v, CROWD_MAX, true) : err.push(`crowd.${name}: unknown item "${item}"`);
    }
  return err;
}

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

import type { SocketFile, Place, CrowdPlace } from './socketCheck.ts';
export * from './socketCheck.ts';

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

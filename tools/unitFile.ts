// 12a: reading and writing the packed files in public/units (src/data/unitPack.ts) under Node.
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packCrowd, packedBody, packFrames, unpack, wrapPacked } from '../src/data/unitPack.ts';

/** A unit file as writeCrowdFile laid it out (a plain file is read as it is). */
export function readUnit(file: string | URL): Buffer<ArrayBuffer> {
  const b = fs.readFileSync(file), body = packedBody(b);
  if (!body) return b;
  const u = unpack(gunzipSync(body));
  // Its own ArrayBuffer at offset 0: callers hand `.buffer` to readers.
  return Buffer.from(u.buffer, u.byteOffset, u.byteLength);
}

const write = (file: string, payload: Uint8Array): number => {
  const out = wrapPacked(gzipSync(payload, { level: 9 }));
  fs.writeFileSync(file, out);
  return out.length;
};

export const writeUnit = (file: string, crowd: Uint8Array): number => write(file, packCrowd(crowd));

/** `stride` = bones × 12 for Float16 frames, 0 for Float32. */
export const writeFrames = (file: string, bytes: Uint8Array, stride: number): number => write(file, packFrames(bytes, stride));

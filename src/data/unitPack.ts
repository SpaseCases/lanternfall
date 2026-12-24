// 12a: how public/units/*.bin are stored: 'LFZ1' then a gzipped payload. Vertex positions are
// 16-bit and normals 8-bit in it, and shared frames are kept as the change from the frame before.
// Unpacking gives back the layout writeCrowdFile wrote (Float32 again), so readers don't change.
// Gzip itself is the caller's: DecompressionStream in the browser, node:zlib in tools/unitFile.ts.

const MAGIC = 0x315a464c; // 'LFZ1'

interface Meta {
  /** Frames files only: halves per frame (bones × 12). 0 = stored as they are. */
  stride?: number;
  /** Crowd files only: the header's length, and the size positions were scaled by. */
  head?: number;
  scale?: number;
}

/** A plain Uint8Array over the same bytes: a Node Buffer's slice() shares them instead of copying. */
const plain = (b: Uint8Array): Uint8Array<ArrayBuffer> => new Uint8Array(b.buffer as ArrayBuffer, b.byteOffset, b.byteLength);

/** The gzipped part of a packed file, or null for a file stored plain. */
export function packedBody(file: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  return file.byteLength > 4 && v.getUint32(0, true) === MAGIC ? plain(file).subarray(4) : null;
}

export function wrapPacked(gz: Uint8Array): Uint8Array {
  const out = new Uint8Array(gz.length + 4);
  new DataView(out.buffer).setUint32(0, MAGIC, true);
  out.set(gz, 4);
  return out;
}

/** Low bytes together, then high bytes: neighbours look alike, so gzip does far better. */
function split(a: Uint8Array): Uint8Array<ArrayBuffer> {
  const half = a.length >> 1, out = new Uint8Array(a.length);
  for (let i = 0; i < half; i++) (out[i] = a[i * 2]!), (out[half + i] = a[i * 2 + 1]!);
  return out;
}

function join(a: Uint8Array): Uint8Array<ArrayBuffer> {
  const half = a.length >> 1, out = new Uint8Array(a.length);
  for (let i = 0; i < half; i++) (out[i * 2] = a[i]!), (out[i * 2 + 1] = a[half + i]!);
  return out;
}

function withMeta(meta: Meta, body: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const m = new TextEncoder().encode(JSON.stringify(meta));
  const out = new Uint8Array(4 + m.length + body.reduce((n, b) => n + b.length, 0));
  new DataView(out.buffer).setUint32(0, m.length, true);
  out.set(m, 4);
  let at = 4 + m.length;
  for (const b of body) (out.set(b, at), (at += b.length));
  return out;
}

/** A shared frames file, ready to gzip. `stride` = bones × 12 for Float16 frames, 0 for Float32. */
export function packFrames(raw: Uint8Array, stride: number): Uint8Array {
  if (!stride) return withMeta({ stride: 0 }, [raw]);
  const a = new Uint16Array(plain(raw).slice().buffer);
  for (let i = a.length - 1; i >= stride; i--) a[i] = a[i]! - a[i - stride]!;
  return withMeta({ stride }, [split(new Uint8Array(a.buffer))]);
}

interface CrowdHead {
  layout: Record<string, [number, number, string]>;
}

const headOf = (b: Uint8Array): CrowdHead => JSON.parse(new TextDecoder().decode(b.subarray(4))) as CrowdHead;

/** A crowd file (writeCrowdFile's layout), ready to gzip. */
export function packCrowd(bytes: Uint8Array): Uint8Array {
  const file = plain(bytes);
  const hlen = new DataView(file.buffer, file.byteOffset).getUint32(0, true), base = 4 + hlen;
  const head = file.slice(0, base);
  const { layout } = headOf(head);
  const floats = (k: string): Float32Array => new Float32Array(file.slice(base + layout[k]![0], base + layout[k]![0] + layout[k]![1]).buffer);
  let scale = 0;
  for (const v of floats('positions')) scale = Math.max(scale, Math.abs(v));
  scale ||= 1;
  const body = [head];
  for (const [k, [off, bytes]] of Object.entries(layout)) {
    if (k === 'positions') body.push(split(new Uint8Array(Int16Array.from(floats(k), (v) => Math.round((v / scale) * 32767)).buffer)));
    else if (k === 'normals') body.push(new Uint8Array(Int8Array.from(floats(k), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)).buffer));
    else body.push(file.subarray(base + off, base + off + bytes));
  }
  return withMeta({ head: base, scale }, body);
}

/** The gunzipped payload back to the file the readers know. */
export function unpack(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const payload = plain(bytes);
  const mlen = new DataView(payload.buffer, payload.byteOffset).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(payload.subarray(4, 4 + mlen))) as Meta;
  let at = 4 + mlen;
  if (meta.head === undefined) {
    if (!meta.stride) return payload.slice(at);
    const a = new Uint16Array(join(payload.subarray(at)).buffer);
    for (let i = meta.stride; i < a.length; i++) a[i] = a[i]! + a[i - meta.stride]!;
    return new Uint8Array(a.buffer);
  }
  const head = payload.slice(at, (at += meta.head));
  const { layout } = headOf(head);
  const end = Math.max(...Object.values(layout).map(([off, bytes]) => off + bytes));
  const out = new Uint8Array(head.length + end).fill(0x20);
  out.set(head);
  const take = (n: number): Uint8Array => payload.slice(at, (at += n));
  for (const [k, [off, bytes]] of Object.entries(layout)) {
    let b: Uint8Array;
    if (k === 'positions') b = new Uint8Array(Float32Array.from(new Int16Array(join(take(bytes / 2)).buffer), (v) => (v / 32767) * meta.scale!).buffer);
    else if (k === 'normals') b = new Uint8Array(Float32Array.from(new Int8Array(take(bytes / 4).buffer), (v) => v / 127).buffer);
    else b = take(bytes);
    out.set(b, head.length + off);
  }
  return out;
}

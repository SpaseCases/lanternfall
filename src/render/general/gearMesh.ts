// The general's first-person pieces as geometry: unpacks src/data/generalGear.ts (written by
// tools/bake-general-gear.ts). Corners are kept apart, three a face, as the hold checks read them.

import * as THREE from 'three';
import { GEAR } from '../../data/generalGear.ts';

const bytes = (s: string): DataView => {
  const b = atob(s), a = new Uint8Array(b.length);
  for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i);
  return new DataView(a.buffer);
};

export function gearGeometry(name: string): THREE.BufferGeometry {
  const g = GEAR[name];
  if (!g) throw new Error(`no first-person piece named ${name}`);
  const v = bytes(g.v), idx = bytes(g.i), n = idx.byteLength / 2;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let c = 0; c < n; c++) {
    const at = idx.getUint16(c * 2, true) * 12;
    for (let k = 0; k < 3; k++) {
      pos[c * 3 + k] = (v.getInt16(at + k * 2, true) / 32767) * g.size;
      nor[c * 3 + k] = v.getInt8(at + 6 + k) / 127;
      col[c * 3 + k] = (v.getUint8(at + 9 + k) / 255) ** 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

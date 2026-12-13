// Prints what a glTF/GLB holds: meshes with triangle counts and materials, skins with
// joint names, animations with lengths. Reads JSON only (plus the GLB header).
//
//   node tools/inspect-gltf.ts <file.gltf|file.glb> [--joints] [--anims]

import fs from 'node:fs';

const file = process.argv[2]!;
const flags = new Set(process.argv.slice(3));
let json: any;
if (file.endsWith('.glb')) {
  const buf = fs.readFileSync(file);
  json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
} else json = JSON.parse(fs.readFileSync(file, 'utf8'));

const mats = (json.materials ?? []).map((m: any) => {
  const pbr = m.pbrMetallicRoughness ?? {};
  const tex = pbr.baseColorTexture ? ` tex${pbr.baseColorTexture.index}` : '';
  const f = pbr.baseColorFactor ? ` [${pbr.baseColorFactor.map((x: number) => x.toFixed(2)).join(',')}]` : '';
  return `${m.name}${f}${tex}`;
});
console.log(`nodes ${json.nodes?.length ?? 0}, meshes ${json.meshes?.length ?? 0}, skins ${json.skins?.length ?? 0}, anims ${json.animations?.length ?? 0}, images ${(json.images ?? []).map((i: any) => i.uri ?? i.name ?? 'embedded').join(' ')}`);
let total = 0;
(json.nodes ?? []).forEach((n: any, i: number) => {
  if (n.mesh === undefined) return;
  const m = json.meshes[n.mesh];
  let tris = 0;
  const pm: string[] = [];
  for (const p of m.primitives) {
    const c = p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count;
    tris += c / 3;
    pm.push(`${mats[p.material] ?? '-'}${p.attributes.TEXCOORD_0 != null ? ' uv' : ''}${p.attributes.COLOR_0 != null ? ' vcol' : ''}`);
  }
  total += tris;
  console.log(`  node ${i} "${n.name}" mesh ${n.mesh} skin ${n.skin ?? '-'} tris ${tris} morph ${m.primitives[0].targets?.length ?? 0} | ${pm.join(' ; ')}`);
});
console.log(`  total tris ${total}`);
(json.skins ?? []).forEach((s: any, i: number) => {
  console.log(`skin ${i}: ${s.joints.length} joints`);
  if (flags.has('--joints')) console.log('  ' + s.joints.map((j: number) => json.nodes[j].name).join(', '));
});
if (flags.has('--anims')) {
  for (const a of json.animations ?? []) {
    let len = 0;
    for (const s of a.samplers) len = Math.max(len, json.accessors[s.input].max?.[0] ?? 0);
    process.stdout.write(`${a.name} ${len.toFixed(2)}s | `);
  }
  console.log();
}

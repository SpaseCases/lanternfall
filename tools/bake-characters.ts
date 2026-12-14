// Bakes the crowd characters into Lanternfall's crowd format (tools/bake/crowdFile.ts):
// one merged geometry with vertex colours, two bone influences per vertex, and a bone-matrix
// texture holding every frame of the six clips. The renderer skins it on the GPU per instance
// (src/render/crowd.ts). A voxelized copy <name>-voxel.bin rides the same bones.
//
//   node tools/bake-characters.ts             the M3b cast (Quaternius, CC0): public/units/
//   node tools/bake-characters.ts --kaykit    M3's KayKit cast into reference/baked-kaykit/
//
// Needs reference/packs/quaternius (or kaykit-adventurers), gitignored.

import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import { voxelize, writeCrowdFile, type Baked } from './bake/crowdFile.ts';
import { bakeKaykit, KAYKIT_BAKES } from './bake/kaykit.ts';
import { BASE_MALE, bakeQuaternius, hair, outfit, type Paint, type QuaterniusBake } from './bake/quaternius.ts';

type RGB = [number, number, number];
const ramp = (a: RGB, b: RGB): [RGB, RGB] => [a, b];

// ---------- the cast ----------

const HEAD = ['Head', 'neck_01'];
const FOREARMS = ['lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];
const RANGER = outfit('Male_Ranger');
const PEASANT = outfit('Male_Peasant');

/** Raiders: hooded reavers. Near-black cloth, black-brown leather, dull iron, faces in shadow. */
const RAIDER_CLOTH: Paint = { mode: 'classes', map: { cloth: ramp([16, 14, 16], [52, 46, 46]), leather: ramp([26, 18, 14], [70, 50, 36]), metal: ramp([52, 52, 56], [104, 102, 100]), other: ramp([30, 26, 24], [70, 60, 54]) } };
const RAIDER_TUNIC: Paint = { mode: 'classes', map: { cloth: ramp([34, 14, 12], [84, 34, 28]), leather: ramp([26, 18, 14], [70, 50, 36]), metal: ramp([52, 52, 56], [104, 102, 100]), other: ramp([30, 26, 24], [70, 60, 54]) } };
const RAIDER_FUR: Paint = { mode: 'all', ramp: ramp([34, 28, 24], [96, 82, 66]) };

/** Knights: steel plate over a blue tabard. */
const KNIGHT_TABARD: Paint = { mode: 'classes', map: { cloth: ramp([22, 36, 86], [62, 92, 176]), leather: ramp([60, 40, 26], [124, 90, 58]), metal: ramp([150, 156, 166], [228, 232, 240]), other: ramp([90, 90, 96], [180, 182, 190]) } };
const KNIGHT_MAIL: Paint = { mode: 'all', ramp: ramp([70, 74, 82], [170, 176, 188]) };
const KNIGHT_PLATE: Paint = { mode: 'all', ramp: ramp([112, 118, 128], [222, 226, 234]) };

export const CAST: QuaterniusBake[] = [
  {
    name: 'raider',
    skeleton: RANGER,
    parts: [
      { file: BASE_MALE, node: 'SuperHero_Male', tris: 300, paint: { mode: 'keep', scale: 0.45 }, keepBones: HEAD },
      { file: RANGER, node: 'Male_Ranger_Head_Hood', tris: 700, paint: RAIDER_CLOTH },
      { file: RANGER, node: 'Male_Ranger_Body', tris: 850, paint: RAIDER_TUNIC },
      { file: RANGER, node: 'Male_Ranger_Arms', tris: 600, paint: RAIDER_CLOTH },
      { file: RANGER, node: 'Male_Ranger_Legs', tris: 400, paint: RAIDER_CLOTH },
      { file: RANGER, node: 'Male_Ranger_Feet_Boots', tris: 450, paint: RAIDER_CLOTH },
      { file: RANGER, node: 'Male_Ranger_Body_Belts', tris: 250, paint: RAIDER_CLOTH },
      { file: RANGER, node: 'Male_Ranger_Acc_Pauldron', tris: 350, paint: RAIDER_FUR },
    ],
    gear: [{ kind: 'axe', joint: 'hand_r' }],
  },
  {
    // M3c: a raider carrying a torch in the left fist (arm pinned raised); drawn at night for
    // every third raider. Same parts as the raider.
    name: 'raider-torch',
    skeleton: RANGER,
    parts: [],
    gear: [
      { kind: 'axe', joint: 'hand_r' },
      { kind: 'torch', joint: 'hand_l' },
    ],
    pinArm: 'torch',
  },
  {
    name: 'knight',
    skeleton: RANGER,
    parts: [
      { file: BASE_MALE, node: 'SuperHero_Male', tris: 250, paint: { mode: 'keep' }, keepBones: HEAD },
      { file: RANGER, node: 'Male_Ranger_Body', tris: 850, paint: KNIGHT_TABARD },
      { file: RANGER, node: 'Male_Ranger_Arms', tris: 500, paint: KNIGHT_MAIL },
      { file: RANGER, node: 'Male_Ranger_Arms_Bracer', tris: 450, paint: KNIGHT_PLATE },
      { file: RANGER, node: 'Male_Ranger_Legs', tris: 400, paint: KNIGHT_MAIL },
      { file: RANGER, node: 'Male_Ranger_Feet_Boots', tris: 450, paint: KNIGHT_PLATE },
      { file: RANGER, node: 'Male_Ranger_Feet_KneePads', tris: 150, paint: KNIGHT_PLATE },
      { file: RANGER, node: 'Male_Ranger_Body_Belts', tris: 200, paint: KNIGHT_TABARD },
      { file: RANGER, node: 'Male_Ranger_Acc_Pauldron', tris: 350, paint: KNIGHT_PLATE },
    ],
    gear: [
      { kind: 'helm', joint: 'Head' },
      { kind: 'sword', joint: 'hand_r' },
      { kind: 'shield', joint: 'lowerarm_l' },
    ],
  },
  {
    name: 'villager',
    skeleton: PEASANT,
    parts: [
      { file: BASE_MALE, node: 'SuperHero_Male', tris: 600, paint: { mode: 'keep' }, keepBones: HEAD },
      { file: hair('Hair_SimpleParted'), node: 'Hair_SimpleParted', tris: 250, paint: { mode: 'all', ramp: ramp([40, 26, 16], [110, 76, 44]) } },
      { file: hair('Hair_Beard'), node: 'Hair_Beard', tris: 200, paint: { mode: 'all', ramp: ramp([40, 26, 16], [110, 76, 44]) } },
      { file: BASE_MALE, node: 'SuperHero_Male', tris: 450, paint: { mode: 'keep' }, keepBones: FOREARMS },
      { file: PEASANT, node: 'Male_Peasant_Body', tris: 900, paint: { mode: 'keep' } },
      { file: PEASANT, node: 'Male_Peasant_Arms', tris: 600, paint: { mode: 'keep' } },
      { file: PEASANT, node: 'Male_Peasant_Legs', tris: 400, paint: { mode: 'keep' } },
      { file: PEASANT, node: 'Male_Peasant_Feet', tris: 450, paint: { mode: 'keep' } },
    ],
    gear: [{ kind: 'hatchet', joint: 'hand_r' }],
  },
];

// M4: the general, built in code on the knight's skeleton (owner: "a look of his own",
// "make the model with 3 js"). One bake per weapon in his hands.
const GENERAL_SHIELD = { field: [128, 20, 26] as RGB, cross: [214, 170, 70] as RGB };
CAST.push(
  { name: 'general', skeleton: RANGER, parts: [], body: 'general', gear: [{ kind: 'sword', joint: 'hand_r' }, { kind: 'shield', joint: 'lowerarm_l', colours: GENERAL_SHIELD }] },
  { name: 'general-axe', skeleton: RANGER, parts: [], body: 'general', gear: [{ kind: 'axe', joint: 'hand_r' }, { kind: 'shield', joint: 'lowerarm_l', colours: GENERAL_SHIELD }] },
  { name: 'general-bow', skeleton: RANGER, parts: [], body: 'general', quiver: true, gear: [{ kind: 'bow', joint: 'hand_l' }] },
);

// The torch-bearer wears the raider's parts.
CAST.find((b) => b.name === 'raider-torch')!.parts = CAST.find((b) => b.name === 'raider')!.parts;

// ---------- run ----------

await MeshoptSimplifier.ready;
const kaykit = process.argv.includes('--kaykit');
const OUT = kaykit ? 'reference/baked-kaykit' : 'public/units';
fs.mkdirSync(OUT, { recursive: true });

function write(name: string, baked: Baked): string {
  const size = writeCrowdFile(path.join(OUT, `${name}.bin`), baked);
  const vox = voxelize(baked);
  const vs = writeCrowdFile(path.join(OUT, `${name}-voxel.bin`), vox);
  return `${name.padEnd(12)} ${baked.positions.length / 3} verts, ${baked.index.length / 3} tris, ${baked.boneCount} bones, ${baked.frames.length / 12 / baked.boneCount} frames, ${(size / 1024).toFixed(0)} KB | voxel ${vox.index.length / 3} tris, ${(vs / 1024).toFixed(0)} KB`;
}

if (kaykit) {
  for (const b of KAYKIT_BAKES) console.log(write(b.name, bakeKaykit(b)));
} else {
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  for (const b of CAST) {
    if (only && b.name !== only) continue;
    const r = bakeQuaternius(b);
    console.log(write(b.name, r.baked));
    console.log(`  parts: ${r.parts.length > 12 ? `${r.parts.length} pieces, ${r.parts.reduce((n, p) => n + p.to, 0)} tris` : r.parts.map((p) => `${p.node.replace(/^Male_(Ranger|Peasant)_/, '')} ${p.from}→${p.to}`).join(', ')}`);
    if (r.torchTip) console.log(`  torch tip (model space, run + chop average): [${r.torchTip.join(', ')}]  → TORCH_TIP in src/render/unitView.ts`);
    console.log(`  skin check (2 vs 4 influences, 3 frames per clip): median ${r.skinCheck.medianCm.toFixed(2)} cm, max ${r.skinCheck.maxCm.toFixed(2)} cm (${r.skinCheck.worstClip})`);
  }
}

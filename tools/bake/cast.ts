// The baked cast (M3b, M3c, M4): each character's downloaded parts, paint and gear. Read by
// tools/bake-characters.ts (writes public/units/) and tools/cast-check.ts (measures).

import { BASE_MALE, hair, outfit, type Paint, type QuaterniusBake } from './quaternius.ts';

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

// The baked cast: each character's body, gear and clip options. Read by tools/bake-characters.ts
// (writes public/units/) and tools/cast-check.ts (measures).
//
// 4b part 2: every crowd character is built in code (tools/bake/castBodies.ts) on the Quaternius
// skeleton (Male_Ranger's, CC0) and plays the Universal Animation Library clips. The variants
// per role and their colours are picked at draw time (src/render/castLooks.ts). M3b's downloaded
// outfits (Male_Ranger, Male_Peasant, Superhero_Male parts) are no longer baked.

import { RANGER_SKELETON, type QuaterniusBake } from './quaternius.ts';
import { SLOT, T, type GearSpec, type RGB } from './gear.ts';

const RANGER = RANGER_SKELETON;

const AXE: GearSpec = { kind: 'axe', joint: 'hand_r' };
const TORCH: GearSpec = { kind: 'torch', joint: 'hand_l' };
const HATCHET: GearSpec = { kind: 'hatchet', joint: 'hand_r' };
const SWORD: GearSpec = { kind: 'sword', joint: 'hand_r' };
/** The knights' shields wear the player's crest (src/render/crest.ts). */
const CREST_SHIELD: GearSpec = { kind: 'shield', joint: 'lowerarm_l', colours: { field: T(SLOT.field), cross: T(SLOT.charge) } };

/**
 * One code-built character. `carryAim`: the held weapon points this many degrees below level in
 * idle, walk and run. 4c (owner): 45° read as dangling, so raiders and knights carry at 30° and
 * villagers at 40° (the general has none: his clips aim his weapons).
 */
const cast = (name: string, body: QuaterniusBake['body'], gear: GearSpec[], extra: Partial<QuaterniusBake> = {}): QuaterniusBake => ({ name, skeleton: RANGER, parts: [], body, gear, carryAim: 30, ...extra });

export const CAST: QuaterniusBake[] = [
  cast('raider', 'reaver', [AXE]),
  // M3c: a raider carrying a torch in the left fist (arm pinned raised); drawn at night for every third raider.
  cast('raider-torch', 'reaver', [AXE, TORCH], { pinArm: 'torch' }),
  cast('raider-brute', 'brute', [{ kind: 'greataxe', joint: 'hand_r' }]),
  cast('raider-scout', 'scout', [{ kind: 'seax', joint: 'hand_r' }]),
  cast('raider-scout-torch', 'scout', [{ kind: 'seax', joint: 'hand_r' }, TORCH], { pinArm: 'torch' }),
  cast('raider-chief', 'chief', [AXE, { kind: 'roundshield', joint: 'lowerarm_l', colours: { field: T(SLOT.clothA, 0.9), cross: [70, 70, 76] } }]),
  cast('knight', 'knight', [SWORD, CREST_SHIELD]),
  cast('knight-sergeant', 'sergeant', [SWORD, CREST_SHIELD]),
  cast('knight-captain', 'captain', [SWORD, CREST_SHIELD]),
  // M7: the army's spearmen and archers, on the sergeant's body. The spearman levels his spear
  // (carried low and forward) and thrusts with a jab; the archer holds the bow in his left fist.
  cast('knight-spear', 'sergeant', [{ kind: 'spear', joint: 'hand_r' }, CREST_SHIELD], { carryAim: -30, clips: { chop: 'Punch_Jab' } }),
  cast('knight-archer', 'sergeant', [{ kind: 'bow', joint: 'hand_l' }, { kind: 'quiver', joint: 'spine_03' }], { clips: { chop: 'Spell_Simple_Shoot' } }),
  cast('villager', 'man', [HATCHET], { carryAim: 40 }),
  cast('villager-woman', 'woman', [HATCHET], { carryAim: 40 }),
  cast('villager-old', 'old', [HATCHET], { carryAim: 40, stoop: 14 }),
  cast('villager-girl', 'girl', [HATCHET], { carryAim: 40 }),
];

// M4: the general, built in code on the knight's skeleton (owner: "a look of his own",
// "make the model with 3 js"). One bake per weapon in his hands. His colours are his own.
const GENERAL_SHIELD = { field: [128, 20, 26] as RGB, cross: [214, 170, 70] as RGB };
CAST.push(
  { name: 'general', skeleton: RANGER, parts: [], body: 'general', gear: [{ kind: 'sword', joint: 'hand_r' }, { kind: 'shield', joint: 'lowerarm_l', colours: GENERAL_SHIELD }] },
  // Weapons rework (owner: "only carry the shield with the sword not the axe"; round 3: "you should
  // be holding the bow with your left hand but pulling it back with your right"): the axe goes
  // without the shield, and the bow rides the left fist (he draws with the right, so the quiver's
  // arrows show at his right shoulder).
  { name: 'general-axe', skeleton: RANGER, parts: [], body: 'general', gear: [{ kind: 'axe', joint: 'hand_r' }], carryAim: 10 },
  { name: 'general-bow', skeleton: RANGER, parts: [], body: 'general', quiver: true, gear: [{ kind: 'bow', joint: 'hand_l' }] },
);

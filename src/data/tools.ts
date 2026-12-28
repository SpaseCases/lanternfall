// The build tools as the player sees them: what there is, their names, their usual keys and the build bar's
// tabs. Shared by the bar, the build tool, the key binds and the hints.

import type { BuildableKind, EngineKind } from '../sim/config.ts';
import { BUILDING_NAMES } from '../ui/repairWords.ts';

export type Tool = BuildableKind | 'stonewall' | 'torch' | 'brazier' | EngineKind | 'road' | 'cobble' | 'field' | 'wheat' | 'barley' | 'flax' | 'sheep' | 'cow' | 'yard' | 'buildup' | 'demolish';
export const TOOLS: Tool[] = ['house', 'farm', 'field', 'wheat', 'barley', 'flax', 'gatherer', 'hunter', 'fisher', 'smokehouse', 'coop', 'pigpen', 'byre', 'sheep', 'cow', 'windmill', 'bakery', 'granary', 'well', 'church', 'brewery', 'tavern', 'morgue', 'yard', 'woodcutter', 'forester', 'builder', 'quarry', 'mine', 'storehouse', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'market', 'tradepost', 'wall', 'stonewall', 'gate', 'tower', 'stairtower', 'enginetower', 'ballista', 'catapult', 'lamp', 'torch', 'brazier', 'scoutpost', 'outpost', 'barracks', 'stable', 'road', 'cobble', 'buildup', 'demolish'];

export const TOOL_NAMES: Record<Tool, string> = {
  ...BUILDING_NAMES,
  torch: 'Wall torch', brazier: 'Brazier', ballista: 'Ballista', catapult: 'Catapult', road: 'Gravel road', cobble: 'Cobblestone', field: 'Vegetable field', wheat: 'Wheat field', barley: 'Barley field', flax: 'Flax field', yard: 'Graveyard', sheep: 'Sheep pasture', cow: 'Cow pasture', buildup: 'Build up houses', demolish: 'Demolish',
};

/** The usual key of each tool that has one (key codes); the player can change them and give keys to the rest (src/game/binds.ts). */
export const TOOL_KEYS: Partial<Record<Tool, string>> = {
  house: 'Digit1', farm: 'Digit2', woodcutter: 'Digit3', forester: 'KeyG', builder: 'KeyP', quarry: 'Digit4', mine: 'Digit5', storehouse: 'Digit6', smelter: 'Digit7', smithy: 'Digit8', wall: 'Digit9', stonewall: 'KeyV', gate: 'Digit0', tower: 'KeyT', stairtower: 'KeyY', enginetower: 'KeyH', outpost: 'KeyO', barracks: 'KeyB', scoutpost: 'Comma', stable: 'Period', lamp: 'KeyL', torch: 'KeyK', brazier: 'KeyJ', ballista: 'KeyU', catapult: 'KeyI', road: 'KeyR', cobble: 'KeyC', demolish: 'KeyX',
};

/** M10: the build bar's tabs, one row of tools each. Demolish stands beside them. */
export const TABS: { name: string; tools: Tool[] }[] = [
  { name: 'Homes', tools: ['house', 'buildup', 'well', 'church', 'tavern', 'storehouse', 'morgue', 'yard'] },
  { name: 'Farming', tools: ['farm', 'field', 'wheat', 'barley', 'flax', 'windmill', 'bakery', 'granary', 'brewery'] },
  { name: 'Food', tools: ['gatherer', 'hunter', 'fisher', 'smokehouse', 'coop', 'pigpen', 'byre', 'sheep', 'cow'] },
  { name: 'Work', tools: ['woodcutter', 'forester', 'quarry', 'mine', 'smelter', 'builder'] },
  { name: 'Crafts', tools: ['smithy', 'forge', 'coppersmith', 'weaver', 'mint', 'market', 'tradepost'] },
  { name: 'Walls', tools: ['wall', 'stonewall', 'gate', 'tower', 'stairtower', 'enginetower', 'ballista', 'catapult', 'torch', 'brazier'] },
  { name: 'Army', tools: ['barracks', 'stable', 'scoutpost', 'outpost'] },
  { name: 'Roads', tools: ['road', 'cobble', 'lamp'] },
];
export const tabOf = (t: Tool): number => TABS.findIndex((x) => x.tools.includes(t));

// 8b: the first-person moments worth looking at, one list for the asset viewer (src/dev/viewer.ts),
// tools/asset-shot.ts and tools/weapon-preview.ts. No Node and no DOM.
import { BOW, CROSSBOW, HANDWORK, LANCE, MELEE, WEAPON_ORDER, type WeaponName } from '../sim/config.ts';
import type { General } from '../sim/types.ts';
import type { ViewModel } from '../render/general/viewModel.ts';

/** What the viewer lists: the weapons, the torch (held with the sword), and 9n's tools and loads. */
export type FpId = WeaponName | 'torch' | 'hammer' | 'rod' | 'fish' | 'deer' | 'hatchet' | 'logs';
export const FP_IDS: FpId[] = [...WEAPON_ORDER, 'torch', 'hammer', 'rod', 'fish', 'deer', 'hatchet', 'logs'];

/** A general as the view model reads it. */
export function fakeGeneral(over: Partial<General>): General {
  return { weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, torch: false, load: 0, couch: 0, mounted: false, tool: null, deer: -1, fish: 0, logs: 0, blow: -1, line: null, ...over } as unknown as General;
}
/** The general at rest with it. */
export const holding = (id: FpId): Partial<General> => (id === 'hammer' || id === 'rod' || id === 'hatchet' ? { tool: id } : id === 'logs' ? { logs: 12 } : id === 'fish' ? { fish: 5 } : id === 'deer' ? { deer: 1 } : id === 'torch' ? { weapon: 'sword', torch: true } : id === 'lance' ? { weapon: id, mounted: true } : { weapon: id });

/** `t`: frozen that many ticks into a swing; else settled there. */
type Moment = { g: Partial<General>; t?: number };
const swing = (w: 'sword' | 'mace' | 'axe', combo: number): Moment => ({ g: { swing: MELEE[w].windup[combo]! + 1, combo }, t: MELEE[w].windup[combo]! + 1 });
const loading = (share: number): Moment => ({ g: { load: Math.round(CROSSBOW.reload * (1 - share)) } });
const MOMENTS: Record<FpId, Record<string, Moment>> = {
  sword: { block: { g: { blocking: true } }, swing0: swing('sword', 0), swing1: swing('sword', 1) },
  mace: { block: { g: { blocking: true } }, swing0: swing('mace', 0), swing1: swing('mace', 1) },
  axe: { swing0: swing('axe', 0), swing1: swing('axe', 1) },
  bow: { half: { g: { draw: Math.round(BOW.fullDraw * 0.5) } }, full: { g: { draw: BOW.fullDraw } } },
  crossbow: { slack: loading(0.12), string: loading(0.22), pull: loading(0.36), bolt: loading(0.66), lay: loading(0.8) },
  lance: { half: { g: { couch: Math.round(LANCE.ready / 2) } }, full: { g: { couch: LANCE.ready } } },
  torch: { swing0: swing('sword', 0), swing1: swing('sword', 1) },
  hammer: { up: { g: { blow: Math.round(HANDWORK.blow * 0.42) }, t: 0 }, hit: { g: { blow: Math.round(HANDWORK.blow * 0.6) }, t: 0 } },
  rod: { back: { g: { line: { x: 0, z: 0, w: 0, t: 5, bite: 99 } }, t: 0 }, cast: { g: { line: { x: 0, z: 0, w: 0, t: 11, bite: 99 } }, t: 0 }, bite: { g: { line: { x: 0, z: 0, w: 0, t: 104, bite: 99 } }, t: 0 }, fish: { g: { fish: 3 } } },
  fish: { one: { g: { fish: 1 } } },
  deer: {},
  hatchet: { up: { g: { blow: Math.round(HANDWORK.blow * 0.42) }, t: 0 }, hit: { g: { blow: Math.round(HANDWORK.blow * 0.6) }, t: 0 } },
  logs: {},
};
export const posesOf = (id: FpId): string[] => ['rest', ...Object.keys(MOMENTS[id])];
/** Puts a fresh view model in one of its poses (an unknown one is rest). */
export function poseFp(vm: ViewModel, id: FpId, pose: string): void {
  const rest = fakeGeneral(holding(id));
  for (let i = 0; i < 60; i++) vm.update(rest, 0, 0.05, 0, false);
  const m = MOMENTS[id][pose];
  if (!m) return void vm.group.updateMatrixWorld(true);
  const g = fakeGeneral({ ...holding(id), ...m.g });
  if (m.t !== undefined) vm.update(g, m.t, 0, 0, false);
  else for (let i = 0; i < 60; i++) vm.update(g, 0, 0.05, 0, false);
  vm.group.updateMatrixWorld(true);
}

// The player's crest (4b part 2): the colours the town's knights wear on their tabards, cloaks
// and shields. Render-only: the knights' baked bodies mark those faces with crest slots
// (tools/bake/gear.ts SLOT.field / SLOT.charge) and the crowd shader paints them from these two
// uniforms, so changing the crest needs no rebake. The crest picker UI comes later (owner).

import * as THREE from 'three';

export interface Crest {
  /** The shield's field and the tabard's main colour, '#rrggbb'. */
  field: string;
  /** The charge (cross, trim, emblem), '#rrggbb'. */
  charge: string;
}

/** The town's blue and gold, until the player picks a crest. */
export const DEFAULT_CREST: Crest = { field: '#22408c', charge: '#dec460' };

/** Shared by every crowd material (src/render/crowd.ts). Linear colours. */
export const crestUniforms = {
  crestField: { value: new THREE.Color(DEFAULT_CREST.field) },
  crestCharge: { value: new THREE.Color(DEFAULT_CREST.charge) },
};

let current: Crest = { ...DEFAULT_CREST };

export function setCrest(c: Partial<Crest>): Crest {
  current = { ...current, ...c };
  crestUniforms.crestField.value.set(current.field);
  crestUniforms.crestCharge.value.set(current.charge);
  return { ...current };
}

export function getCrest(): Crest {
  return { ...current };
}

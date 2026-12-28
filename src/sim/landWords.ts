// Why a building or an outpost can't go somewhere, and the words for it. On its own so that no import cycle can reach it half loaded.

export type LandProblem = 'water' | 'mountain' | 'steep' | 'creek' | 'unclaimed' | 'straddle' | 'claimed' | 'pending' | 'camp' | 'far' | 'hidden' | 'nearCamp' | 'cap' | null;

export const LAND_SAY: Record<Exclude<LandProblem, null>, string> = {
  water: 'Nothing can be built on the river or its fords.',
  mountain: 'Nothing can be built on the mountain.',
  steep: 'The ground is too steep to build on.',
  creek: 'Only walls can be built across a creek.',
  unclaimed: 'That land is not yours yet: build an outpost to claim the region first.',
  straddle: 'An outpost has to stand inside one region.',
  claimed: 'This region is already yours.',
  pending: 'An outpost is already going up in this region.',
  camp: 'Bandits hold this region: clear their camp first.',
  hidden: 'Nobody has scouted this land yet: send a scout from a scout post, or march a squad there.',
  far: 'You can only claim a region next to your land.',
  nearCamp: 'Too close to the bandit camp.',
  cap: 'Your main building can hold no more regions: raise it a level to hold more.',
};

/** 28: what a workplace on lost land says. */
export const NOT_YOURS = 'Not your land any more.';

// 7g: the farm animals built in code (tools/bake/farm.ts), each in four colours. A colour is a body of its own
// (public/units/<body>.bin); colours of one shape share their movements.
export const FARM_COLOURS = {
  pig: ['pink', 'rusty', 'saddleback', 'spotted'],
  sheep: ['white', 'black-face', 'brown', 'ram'],
  chicken: ['brown', 'white', 'speckled', 'cock'],
} as const;
export type FarmKind = keyof typeof FARM_COLOURS;
/** The body file of a colour; the first of each kind has the plain name. */
export const farmBody = (kind: FarmKind, colour: string): string => (colour === FARM_COLOURS[kind][0] ? kind : `${kind}-${colour}`);
export const FARM_BODIES: readonly string[] = (Object.keys(FARM_COLOURS) as FarmKind[]).flatMap((k) => FARM_COLOURS[k].map((c) => farmBody(k, c)));

// 7g: the lance riders (built in tools/people/army, moved in ridden.ts, baked by tools/bake-riders.ts). Each file holds the
// man, his lance and shield, and all his horse wears: saddle, bridle, reins, stirrups and, in the war bodies, its armour.
// The horse is not in it: draw a horse body of any coat (src/data/horseCoats.ts) at the same place, turned the same way,
// size 1, in the same movement from the same start at the same rate, and the two fit in every frame.
//
// Fourteen clips: the horse's seven slots in its own order with the lance upright, then the same seven with it lowered.
// So a rider plays clip `riderClip(slot, low)` while his horse plays `slot`. He doesn't graze (that slot is his idle).
// The fall is played once: he is thrown clear and lies still after 100 frames, the horse after 60; each holds its last.

/** Three outfits, plain and with the horse in armour. */
export const LANCERS: readonly string[] = ['lancer', 'lancer-b', 'lancer-c'];
export const WAR_LANCERS: readonly string[] = ['lancer-war', 'lancer-war-b', 'lancer-war-c'];
/** 8: the raiders' horsemen, two outfits, on the plain lancers' frames. */
export const RAIDER_RIDERS: readonly string[] = ['raider-rider', 'raider-rider-b'];
export const RIDERS: readonly string[] = [...LANCERS, ...WAR_LANCERS, ...RAIDER_RIDERS];
/** The horse's slots in file order, and the rider's: his second seven carry the lance low. */
export const HORSE_SLOTS = ['idle', 'walk', 'gallop', 'graze', 'fall', 'rear', 'trot'] as const;
export type HorseSlot = (typeof HORSE_SLOTS)[number];
export const RIDER_CLIPS: readonly string[] = [...HORSE_SLOTS, ...HORSE_SLOTS.map((s) => `${s}-low`)];
export const riderClip = (slot: number, low: boolean): number => slot + (low ? HORSE_SLOTS.length : 0);
/** The horse's clip that goes with a rider's. */
export const horseClip = (clip: number): number => clip % HORSE_SLOTS.length;

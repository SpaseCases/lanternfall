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
/** 34: the Red Rider in the saddle, on the same frames. */
export const LORD_RIDER = 'raider-rider-lord';
export const LORD_COAT = 'horse-black';
/**
 * 8b: the general on his war horse, on the war lancers' frames: with a sword or a lance in his hand; what he sees of
 * himself in first person (legs and saddlery, with the hand on the reins or without it); and the saddlery on a horse
 * that waits for him. His horse is always the same one.
 */
export const GENERAL_RIDER = { sword: 'general-rider', lance: 'general-rider-lance', eyes: 'general-eyes', eyesFree: 'general-eyes-free', tack: 'general-tack' } as const;
export const GENERAL_RIDERS: readonly string[] = Object.values(GENERAL_RIDER);
export const GENERAL_COAT = 'horse-white';
export const RIDERS: readonly string[] = [...LANCERS, ...WAR_LANCERS, ...RAIDER_RIDERS, LORD_RIDER, ...GENERAL_RIDERS];
/** The horse's slots in file order, and the rider's: his second seven carry the lance low. */
export const HORSE_SLOTS = ['idle', 'walk', 'gallop', 'graze', 'fall', 'rear', 'trot'] as const;
export type HorseSlot = (typeof HORSE_SLOTS)[number];
export const RIDER_CLIPS: readonly string[] = [...HORSE_SLOTS, ...HORSE_SLOTS.map((s) => `${s}-low`)];
export const riderClip = (slot: number, low: boolean): number => slot + (low ? HORSE_SLOTS.length : 0);
/** The horse's clip that goes with a rider's. */
export const horseClip = (clip: number): number => clip % HORSE_SLOTS.length;

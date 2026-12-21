// The raiders', soldiers' and general's clips, in the order their files hold them. The first six
// match the clips every other character has (src/render/crowd.ts CLIP); the rest only they have.
// The baker (tools/bake-army.ts) and the game both read this list; test/army-models.test.ts checks the files.

export const ARMY_CLIPS = [
  'idle', 'walk', 'run', 'chop', 'death', 'interact',
  /** On guard; moving with the guard up; running at the enemy; running away. */
  'guard', 'advance', 'charge', 'flee',
  /** Hiding low; standing easy; cheering a win; knocked back. */
  'crouch', 'rest', 'cheer', 'stagger',
  // Reavers and scouts only: the same with a lit torch in the left hand.
  'idle-torch', 'walk-torch', 'run-torch', 'chop-torch', 'guard-torch', 'charge-torch', 'stagger-torch',
] as const;
export type ArmyClip = (typeof ARMY_CLIPS)[number];
/** Each clip's number in an army file. */
export const ACLIP = Object.fromEntries(ARMY_CLIPS.map((c, i) => [c, i])) as Record<ArmyClip, number>;
/** The torch bearer's version of a clip (the nearest one, where there's none of its own). */
const TORCH: Partial<Record<ArmyClip, ArmyClip>> = {
  idle: 'idle-torch', walk: 'walk-torch', run: 'run-torch', chop: 'chop-torch', guard: 'guard-torch', charge: 'charge-torch', stagger: 'stagger-torch',
  advance: 'walk-torch', flee: 'run-torch', crouch: 'idle-torch', rest: 'idle-torch', cheer: 'idle-torch', interact: 'idle-torch',
};
export const withTorch = (clip: number): number => ACLIP[TORCH[ARMY_CLIPS[clip]!] ?? 'idle-torch'];

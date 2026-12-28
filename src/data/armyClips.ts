// The raiders', soldiers' and general's clips, in the order their files hold them. The first six
// match the clips every other character has (src/render/crowd.ts CLIP); the rest only they have.
// The baker (tools/bake-army.ts) and the game both read this list; test/army-models.test.ts checks the files.

export const ARMY_CLIPS = [
  'idle', 'walk', 'run', 'chop', 'death', 'interact',
  /** On guard; moving with the guard up; running at the enemy; running away. */
  'guard', 'advance', 'charge', 'flee',
  /** Hiding low; standing easy; cheering a win; knocked back. */
  'crouch', 'rest', 'cheer', 'stagger',
  /** 7k: killed (besides `death`, a crumple): knocked on his back, down on his face, dropped on his side by an arrow. */
  'fall-back', 'fall-front', 'fall-side',
  /** 8a: up a ladder, his weapon in one hand (the raiders who carry axes; the others stand idle in it). */
  'climb',
  // Reavers and scouts only: the same with a lit torch in the left hand.
  'idle-torch', 'walk-torch', 'run-torch', 'chop-torch', 'guard-torch', 'charge-torch', 'stagger-torch',
  /** 34: a warlord's heavy blow, the warlords only. */
  'heavy',
] as const;
/** Its length and when it lands (s); then he is slow to come up again. */
export const HEAVY = { seconds: 2.3, impact: 1.05 };
export type ArmyClip = (typeof ARMY_CLIPS)[number];
/** Each clip's number in an army file. */
export const ACLIP = Object.fromEntries(ARMY_CLIPS.map((c, i) => [c, i])) as Record<ArmyClip, number>;
/** 7k: the clips that end with him lying dead. */
export const FALLS = ['death', 'fall-back', 'fall-front', 'fall-side'] as const satisfies readonly ArmyClip[];
export type Fall = (typeof FALLS)[number];
export const isFall = (clip: string): clip is Fall => (FALLS as readonly string[]).includes(clip);
/** The torch bearer's version of a clip (the nearest one, where there's none of its own). */
const TORCH: Partial<Record<ArmyClip, ArmyClip>> = {
  idle: 'idle-torch', walk: 'walk-torch', run: 'run-torch', chop: 'chop-torch', guard: 'guard-torch', charge: 'charge-torch', stagger: 'stagger-torch',
  advance: 'walk-torch', flee: 'run-torch', crouch: 'idle-torch', rest: 'idle-torch', cheer: 'idle-torch', interact: 'idle-torch',
};
export const withTorch = (clip: number): number => ACLIP[TORCH[ARMY_CLIPS[clip]!] ?? 'idle-torch'];

/**
 * Where the torch's flame is in each torch clip, on average, for a person of size 1 (x is their left, y up, z ahead),
 * for the glow and the light. `test/army-models.test.ts` measures the baked raider again and says when these are stale.
 */
export const TORCH_TIPS: Partial<Record<number, readonly [number, number, number]>> = {
  [ACLIP['idle-torch']]: [0.26, 1.7, 0.4],
  [ACLIP['walk-torch']]: [0.34, 1.71, 0.35],
  [ACLIP['run-torch']]: [0.17, 1.54, 0.32],
  [ACLIP['chop-torch']]: [0.15, 1.5, 0.09],
  [ACLIP['guard-torch']]: [0.03, 1.41, 0.4],
  [ACLIP['charge-torch']]: [0.18, 1.52, 0.36],
  [ACLIP['stagger-torch']]: [0.18, 1.62, 0.3],
};

/** The armed roles, by file name (test/army-models.test.ts holds the raiders' to the sim's list), and the endings of each one's three outfits. */
export const ARMED = ['raider', 'raider-brute', 'raider-scout', 'raider-chief', 'raider-archer', 'raider-slinger', 'knight', 'knight-sergeant', 'knight-captain', 'knight-spear', 'knight-archer', 'knight-bearer'] as const;
/** 34: the warlords' bodies, one each: 'raider-lord-' and his id. */
export const LORD_BODIES = ['raider-lord-torch', 'raider-lord-widow', 'raider-lord-hammer', 'raider-lord-rider'] as const;
/** Which clips a body's file lists: only reavers and scouts carry torches, only a warlord has the heavy blow. */
export const clipsOf = (body: string): ArmyClip[] => ARMY_CLIPS.filter((c) => (c === 'heavy' ? /lord/.test(body) : !c.endsWith('-torch') || /lord/.test(body) || /^raider(-scout)?(-[bc])?(-far)?$/.test(body)));
/** The colour of the streamer over a squad's banner: what kind of men they are (horsemen fly their lances' pennons). */
export const STREAMER = { pike: '#2f5d8a', knight: '#8c1e1e', archer: '#3d6b2f' } as const;
export const OUTFITS = ['', '-b', '-c'] as const;

// The villagers' own clips, in the order their files hold them. The first six match the clips
// every other character has (src/render/crowd.ts CLIP); the rest only villagers have. The baker
// (tools/people/rig.ts) and the game both read this list; test/villagers.test.ts checks the files.

export const VILLAGER_CLIPS = ['idle', 'walk', 'run', 'chop', 'death', 'interact', 'carry', 'carryrun', 'hold', 'pull', 'pullrun', 'pullstand', 'hoe', 'dig', 'reap', 'hammer', 'pick', 'smith', 'sit', 'chat', 'warm', 'stretch', 'flee', 'cower', 'wind', 'climb', 'shoot', 'dress', 'angle', 'knead', 'stir', 'beat', 'sweep', 'tip', 'weave', 'feed', 'gather'] as const;
export type VillagerClip = (typeof VILLAGER_CLIPS)[number];
/** Each clip's number in a villager's file. */
export const VCLIP = Object.fromEntries(VILLAGER_CLIPS.map((c, i) => [c, i])) as Record<VillagerClip, number>;
/** 9d: how far into the hunter's shot (s, at rate 1) the arrow leaves the string. */
export const LOOSE_AT = 1.62;
/** Slow motions, kept at 15 frames a second: play them at half rate. */
export const SLOW_CLIPS: ReadonlySet<VillagerClip> = new Set(['sit', 'chat', 'warm', 'stretch', 'cower', 'knead', 'stir', 'sweep', 'tip', 'weave', 'feed', 'gather']);

# 33: Warlords in person, the rules

Row in `GAME_DESIGN.md`. Branch `m33-warlords-rules`. Opus 5.6, medium effort. Either Duet or the PC, after 29 (it changes the same files), on its own. From the reviewers' F1 (`milestones/23-three-reviewers.md`). His body, the duel and the dungeon in cut paper are 34.

## The owner asked for
On 2026-12-27: "Do the full version, make sure it's not too easy, and have him in a dungeon with the paper art. If you hold them too long they escape."

## Scope
1. **Each warlord is a real fighter,** worth 4 or 5 raiders. He stands in his stronghold, leads one raid a year, and leads his own men in the Great Siege.
2. **Not too easy:** he has guards, keeps behind his men, and arrows and towers hurt him less. If he falls, only part of his band runs.
3. **If the general puts him down:** ransom him, free him for a truce, or hold him in the dungeon.
4. **Held:** no raids of his meanwhile. After a while there are signs that he is working his way out; if you do nothing, he escapes.
5. **Only his stronghold's fall ends him for good.**
6. Drawn as a plain chief until 34.

## Open questions (ask first, recommended answer first)
1. **How long can you hold him?** A: about a year, with signs from the third season on; the exact day comes from the seed. B: half a year.
2. **What happens when he escapes?** A: his next raid is bigger. B: he only goes back to raiding as before.
3. **Where is the dungeon?** A: under the main building from the manor on; before that you can only ransom or free him. B: a building of its own.
4. **How many games may the raid check play?** (The same raid with him and without him.) A: about 24 raids on one saved town, a few minutes. B: 24 whole games, 10 minutes or more.

## Where things are
- **Who he is now:** `src/sim/warlords.ts`: `Warlord` (id, region, beaten), `lordOfRaid` (whose turn), `nextPlan`, `siegeHosts` (his men in the Great Siege), `holdFell` (his end), `addHoldMen`, `holdBrain`. `src/sim/config.ts`: `LORD`, `LORDS`, `lordMix`.
- **His band:** `src/sim/raids.ts`: `spawnFrontierRaid`, `enlist` (a lord's own men: `Raid.hosts`, unit ids first to last), `endRaid`. `src/sim/raiderTactics.ts`: `stepBand` (when a band breaks), `bandBrain`. Since 28 a band is `near` or not and sets out earlier (`raids.ts`); since 29 a leaving band's men go to `grabBrain` in `plunder.ts` first.
- **In the Great Siege (32):** it has two camps, two raids tied by `Raid.twin`. `shareMen` in `raids.ts` puts each warlord's men whole into one of them; he belongs with them.
- **Taken alive:** `src/sim/capture.ts` does this for the general (`capture`, `ransomPrice`, `payRansom`): look there before writing another.
- **Talking:** `src/sim/parley.ts` (`nextLord`, `truceLord`, `truceHolds`), `src/sim/lordWord.ts` `speak`: none of them may speak for a man in your dungeon.

## Notes
- A raid he leads must be lost at least as often as the same raid without him. `tools/plunder-check.ts` (29) and `tools/two-camps-check.ts` show how to compare fairly: play one town up to the raid, then go on twice from the same state.
- He counts as a man of his band (`raid.men`, `raid.alive`), so check what a strong man does to the breaking point.
- `SIM_VERSION` is 55 after 29.
- **29 gives you a pattern for a held man:** `src/sim/plunder.ts` keeps a captive's unit out of `s.units`, inside his own record, and `src/ui/plunderPanel.ts` has a small panel with a price and a button. A warlord's band brings what it takes to his stronghold (`lairOf`), and its fall gives it back (`freeHoard`), so his fall there must still call `clearCamp`.
- **When he leads, he takes nothing himself** (29): leave him out of `grabBrain`, or he drops behind his men with a sack.
- **What 29's check showed:** on Normal most bands of 17 to 21 men break before they get what they want, so his staying behind his men is what decides whether a raid he leads is harder.

## Out of scope
His look, weapon and duel, the cut-paper dungeon (34), new warlords, tuning beyond the one check.

## Done when
- Tests: each choice, the signs before the escape, the escape, his fall in a raid, in the siege and in the stronghold, parleys agreeing with where he is; state hash, save and purity.
- `lord-check` once; the raid check of question 4.
- `npm test`, typecheck and build once at the end.
- `milestones/34-*.md` written, with its questions.
- **Owner playtest:** beat a warlord's raid with the general in it, and hold him.

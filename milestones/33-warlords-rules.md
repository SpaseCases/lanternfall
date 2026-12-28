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

## Answered (owner, 2026-12-27)
1. **Half a year** in the dungeon (not the recommended year); signs first, the exact day from the seed.
2. When he escapes, **his next raid is bigger**.
3. The dungeon is **under the main building from the manor on**; before that he can only be ransomed or freed for a truce.
4. The raid check: **about 24 raids** on saved towns, with him and without him.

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

## Result
Built 2026-12-27 on the PC. Save version 56; saves from 45 on still open. The rules are in `src/sim/chiefs.ts`, the numbers in `CHIEF`.
- **He is there:** by the fire of his stronghold, one more than its men, with his banner on his back. 150 health (five raiders), a blow 2.5 times a raider's at soldiers and 1.6 times at the general. Arrows, bolts, stones and the general's bow do 40% to him, and only heavy blows stagger him.
- **He leads** one raid a year from the second on, and his men in the Great Siege. He keeps 10 m behind his men with two guards until half the band is down, then goes in. The horn says so if you have scouts.
- **He falls:** a third of the band runs. If the general struck him in the last 10 seconds he is yours; otherwise his men drag him off and he is laid up for a season.
- **Yours:** a ransom of 100 gold; or free, for a truce of two raids with half the usual chance to break it; or do nothing and he stays in the dungeon. Without a manor he is only tied up for a day, then slips away.
- **Held:** his turn is a small band of the wild. A sign after 3 days, another a day before the end, and after 5 to 7 days (from the seed) he breaks out: his next raid is a quarter bigger, once. Nobody escapes or is let go while a raid is on.
- **His stronghold's fall** ends him wherever he is; away with his band he fights on, and can then be killed.
- The bot mayor frees one at the first sign.

**The raid check** (`tools/chief-check.ts`, Normal, 12 lands, the last raid of year 2's autumn, once without him and once with him):

| | Towns lost | Left with what they came for | Buildings | Villagers | Soldiers |
|---|---|---|---|---|---|
| without him | 0 of 12 | 2 | 24 | 6 | 3 |
| with him | 0 of 12 | 2 | 29 | 8 | 11 |

So a raid he leads is somewhat harder, not a different class of raid. No town was lost either way, so it says nothing about lost towns. He went down in 6 of the 12. No number was changed.

**Tests:** 14 new in `test/chiefs.test.ts`. Older tests changed because the numbers did: `warlords.test.ts` (he isn't one of the stronghold's men; 7 instead of 10 a warlord in the Great Siege) and `hold-view.test.ts` (his own banner).

Two more needed a nudge because the warlords take three unit ids on a town's first tick: `sim.test.ts` steps once before it counts ids, and the town-life test in `villagers.test.ts` moved from seed 3 to 6 (it needs somebody to sit down before the raid; `main` fails it on 4 of 5 other seeds too).

**Checked:** all 918 tests, types, build, `lord-check` 4 of 4. In the browser (dev build): the prisoner panel, its words and the truce button, with his fall set up by script.

**Not checked:** a whole raid of his in the browser, a fight with him as the general (feel), the Great Siege's balance with the three of them in it, frame time.

**Owner playtest:** beat a warlord's raid with the general in it, and hold him. Was he easy to find? Was he too easy to bring down?

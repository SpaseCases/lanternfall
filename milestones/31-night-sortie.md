# 31: The night before the assault

Row in `GAME_DESIGN.md`. Branch `m31-night-sortie`. Opus 5.6, medium effort. PC only (first-person feel), beside 28 on Duet (`GAME_DESIGN.md`, "Two at a time"); starts once 25, 26 and 30 are merged. Finding behind it: `milestones/23-three-reviewers.md`, entry F5.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: F5. The besiegers camp for 22 hours and there is nothing for one man to do. Three blows took a catapult from 260 to 196, then he was dead in seconds (by day).

## Scope
1. **By night the camp sleeps:** the men lie by their fires; a few guards stand or walk round.
2. **What a guard sees:** him near a light, or with his torch lit, or very close; otherwise not.
3. **E at an engine sets it alight.** It burns down and is missing in the morning. The camp wakes and he runs.
4. **One engine a trip.** To burn another he has to be home first.
5. **Caught, he is a captive as now, and gone for the assault.**

## Open questions (ask first, recommended answer first)
1. **What does he need to set an engine alight?** A: his torch, which he may light at the engine itself: the light gives him away as he does it. B: nothing, E is enough. C: a pot of pitch bought at home first.
2. **How long does it take?** A: hold E about 3 seconds, so there is a moment to be caught in. B: at once.
3. **What if a guard sees him before that?** A: that guard shouts, and the whole camp wakes a few seconds later, so he can still run. B: only the guards come after him; the rest sleep on.
4. **How does the player know whether he can be seen?** A: a small eye by the crosshair that opens as he is lit or near a guard. B: nothing on the screen; he reads the firelight. (Show drawn pictures.)

## Where things are
- **The camp:** `src/sim/siege.ts`: `startCamp` (engines go up round `raid.gx, raid.gz`), `engineBrain` (`u.timer > 0`: still being built). `src/sim/raids.ts`: `raid.phase === 'gather'` until `raid.until`. `SIEGE` in `config.ts`: it camps at 13:00 for 22 hours, so there is one whole night; `guard: 14` is how near a foe draws an axe from the camp.
- **Who goes for him:** `src/sim/sim.ts`: the raiders' branch (`raiderFoe` with `SIEGE.guard`, then `raiderVsGeneral` in `general.ts`). Bandit camps already have `woke`: look there before writing another.
- **Light:** `src/sim/lights.ts`: `isLit`, `canSee`, `torches` (his own torch counts: `LIGHT.generalTorch`), `carriesTorch`. The camp's fires are only drawn (`campFires` in `src/render/townView.ts`, `src/render/siegeCamp.ts` `campPlan`): the sim needs a light of its own at `gx, gz`.
- **E:** `src/sim/general.ts` `generalAct` (the `inp.use` part: engine, hands, horse in that order); `src/ui/handWords.ts` `handSays` for the prompt.
- **Fire:** `src/sim/fire.ts` burns buildings, not units; engines are units of kind `ram` with `Unit.engine`.
- **Caught:** `src/sim/capture.ts` `capture`.
- **From 30:** `src/sim/stepOut.ts` (he can step out at a manned gate, much nearer the camp); `src/ui/compassStrip.ts` marks the camp as the nearest band.

## Notes
- The army must not get weaker by itself: with nobody sneaking out, a siege goes exactly as before. Hold that with a test on the state hash or on who attacks and when.
- Tested with squads too: a squad riding out at night must not find a camp that can't fight back. Decide what wakes it, and test it.
- What a guard sees is the sim's: distance and light, no angles from the renderer.
- Lying men need a pose; look at `src/render/` for the fallen before making a new one.
- `SIM_VERSION` was 48 after 30. New state (asleep, alight, one a trip) bumps it.
- No `siege-check` here: 32 ends with one for both.

## Out of scope
Two camps (32), squads sneaking, killing sleepers silently as a system, new sounds beyond those that exist, balance.

## Done when
- Tests: what a guard sees by light and distance; an engine burnt is missing at the assault; one a trip; being caught; a siege left alone is unchanged; state hash, save and purity tests.
- `npm test`, typecheck and build once at the end.
- 📷 The camp asleep from above and from his eyes; an engine burning.
- `milestones/32-*.md` written, with its questions.
- **Owner playtest:** burn a catapult and get home.

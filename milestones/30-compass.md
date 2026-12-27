# 30: The general finds the fight

Row in `GAME_DESIGN.md`. Branch `m30-compass`. Opus 5.6, medium effort. Planned for the PC, beside 25 on Duet (`GAME_DESIGN.md`, "Two at a time"); starts once 24 and 27 are merged. Finding behind it: `milestones/23-three-reviewers.md`, entry A5.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: A5. The general steps out at the keep door with no compass; one raid was over 300 m away and he walks 3.4 m/s; N does nothing in first person; from above, a band on unexplored land is nearly black.

## Scope
1. **A thin compass** at the top of the screen in first person: the points of the compass, the keep, his squads, and the nearest band already seen with its distance.
2. **He steps out facing the band** if one has been seen, otherwise facing south as now.
3. **He may step out elsewhere:** at a squad or a manned gate, as well as the keep.
4. **The fog lifts round a band that has been spotted,** seen from above. Drawing only: the land isn't discovered by it.

## Open questions (ask first, recommended answer first)
1. **How does he get to a squad or a gate?** A: pick it from above, press F, and he is there at once. B: the same, but not while raiders are within 40 m of it. C: he rides there by himself while you watch.
2. **What does the compass show of the enemy?** A: only the nearest band seen, with metres. B: every band seen, the nearest with metres.
3. **What does N do in first person?** A: turns his head to the nearest band. B: nothing; the compass is enough.
4. **The compass's look** (show drawn pictures): A: a strip of inked paper. B: plain letters and marks with no strip.

## Where things are
- **Bands:** `src/game/raidBands.ts`: `raidBands` (already leaves out raids nobody has seen; gives x, z, men, metres from a point: pass his own position for the compass). `src/main.ts`: `nextBand` (N from above).
- **Stepping out:** `src/game/firstPerson.ts`: `FirstPerson.ready`, `enter` (sets `yaw`; he faces south unless he is already out). `src/main.ts`: `enterFirstPerson`. `src/sim/general.ts`: `commandGeneral` (the keep's door), `spawnGeneral` (puts him at x, z). `src/sim/sim.ts`: `case 'general'` passes only `c.on`: a place needs a new field on the command in `src/sim/types.ts`.
- **On screen:** `src/ui/generalHud.ts`: `mountGeneralHud`, its `update`.
- **Fog:** `src/render/veil.ts`: `updateVeil` (how veiled each region is drawn), `blur`, `KEEP` (how dark a veiled place is).
- **Raids:** `src/sim/raids.ts`: `raid.seen`, `spotted`.

## Notes
- Directions: `yaw` is `atan2(-fx, -fz)`; keep the compass maths in a pure function with its own test.
- Where he may step out is the sim's decision, not the screen's: `commandGeneral` checks the squad or gate and otherwise uses the keep.
- He can't come out while captive, or with no main building.
- `raidBands` compares raiders in pairs: don't run it every frame in a big raid; a few times a second is enough.
- If the command or the state changes shape, bump `SIM_VERSION`; 25 may do the same, and the one merged second takes the next number.
- The first-person drawing is the PC's to feel: mouse and speed can't be checked headlessly.

## Out of scope
The night sortie and what guards see (31), a map screen, new horses or speeds, balance.

## Done when
- Tests: directions and distances all the way round; a band nobody has seen is never marked; where he may step out and where he may not; state hash, save and purity tests.
- `npm test`, typecheck and build once at the end.
- 📷 The compass with a band ahead and one behind; a spotted band on dark land from above.
- `milestones/31-*.md` written, with its questions.
- **Owner playtest:** a raid far from the keep, as the general. Do you find it without going back up?

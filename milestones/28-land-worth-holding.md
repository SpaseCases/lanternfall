# 28: Land worth holding

Row in `GAME_DESIGN.md`. Branch `m28-land-worth-holding` (Duet's has `-s17eu5` behind it). Opus 5.6, medium effort. Built by Duet **beside 26 on the PC, and merged before 26** (owner, 2026-12-27). Findings behind it: `milestones/23-three-reviewers.md`, entries A3 and A4.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: A3 (losing land costs nothing: a mine in a lost region went on working) and A4 (the Hammer's 14 men appeared 47 m from an outpost, and could start inside a wall ring 65 tiles out). Also open since 6: "Should lost regions keep their buildings, or should they burn or go to the bandits?" (question 1).

## Scope
1. **Lost land stops working (A3).** A workplace in a region you no longer hold lets its workers go, makes nothing, and says "Not your land any more". Take the region back and it starts again by itself.
2. **After a season it falls to ruin (A3).** Three days after the loss, what stopped is a ruin. A region taken back in time loses nothing.
3. **Bands start outside (A4).** No band appears on land you hold or inside a closed ring of walls, however big the town. It never starts nearer than it does today.
4. **The horn allows for the march (A4).** A band with further to walk gives more warning.
5. **The bot mayor takes lost land back**, before it claims anything new.

## Open questions (ask first, recommended answer first)
1. **You lose a region. What there stops, and falls to ruin after a season?** A: every place where people work (mines, farms, woodcutters, smithies); houses, storehouses, walls and towers stay yours and go on as before. B: everything but walls and towers, so the people living there also lose their homes. C: everything, walls and towers too.
2. **What can you do with those ruins once the land is yours again?** A: your builders put them up again by themselves for half the price, as they do with burnt buildings now. B: the same, at the full price. C: nothing: they are gone, and you build new ones.
3. **What does taking a region back cost?** A: a new outpost at the usual price. B: a new outpost at half price while the old buildings still stand (the first season).
4. **A big town makes the raiders' march longer. When do they reach you?** A: at the hour they do now: they set out earlier, and the horn blows earlier by the same time. B: later than now: horn and setting out stay as they are, so a night raid can arrive in the morning.

Why A each time. 1: losing a mine hurts, but one lost outpost can't empty the town of homes. 2: it is the rule players already know from fires. 3: no new rule to learn, and the ruin is the cost. 4: night raids stay night raids, and the Grey Widow still comes in the dark.

## Settled here (not asked)
- **The season** is `DAYS_PER_SEASON` (3 days, 12 minutes at 1×) counted from the moment of the loss, not from the calendar's next season. Taking the region back clears it; losing it again starts a new count.
- **Taking down your own outpost is losing the region too.** Otherwise it would be a way round the rule. The second click that 25 asks for on a finished outpost says so.
- **Which land a building is on** goes by its middle, with the same `regionAt` as everything else.
- **Sites** on lost land wait, as if they had no builder, and fall with the rest. What was in the building's own store goes with it; the town's stores are untouched.
- **You may still demolish on lost land** for the usual half back.
- **Messages:** one at the loss, naming how many places stopped and how long you have; one the day before the ruin; one when it happens. Never one per building.
- The places also stand in 25's list of stuck workplaces, since the player can put it right.
- **Bands of the wild** follow the same rule as the warlords'. A siege camps where it does now (it always was outside), but gets the same test. The first small raid too.
- Test towns without regions (`territory` off) are unchanged.

## For 26, on the PC
26's notes file is in use there, so this stands here:
- **28 takes `SIM_VERSION` 53. 26 takes 54**, with its step as `53:` in `STEPS` (`migrate.ts`), and says so in its notes, version test and `DECISIONS.md`.
- **28 is merged first**; 26 then merges `main` in. 28 leaves the `emit` lines that exist as they are, apart from the wording of `regionLost`. The new ones are in `territory.ts`: give them a place (the region's middle).
- 26 no longer writes 28's notes (its "Done when" still says so).

## Where things are
Read with `tools/outline.ts`.
- **Losing and claiming:** `src/sim/territory.ts`: `onRemoved` (outpost gone: `claimed` off, message `regionLost`; a demolished one comes here too), `onFinished` (claimed), `claimProblem`, `claimedAt`, `regionAt`, `frontierRegions`. `RegionState` in `types.ts` gets the tick of the loss.
- **Stopping work:** `src/sim/work.ts`: `spent` (a reason, or '') and `slots` (no hands for what is spent, burning or a site): the new reason goes here. `assignJobs`, `setNote` and `SPENT_NOTES` in `economy.ts` release the workers and set `b.note`; `buildingPanel.ts` shows it. `stuckPlaces` in `work.ts` is 25's list.
- **Places that make things without workers of their own** (fields, pastures, ponds) hang on a workplace; check each stops with it.
- **Ruins:** `src/sim/repairs.ts`: `addRuin(s, b, burnt)`, `ruinPrice`, `ruinBlocked` (a ruin on lost land already waits), `rebuild`. `burnDown` in `fire.ts` is the pattern: `removeBuilding`, `retarget`, `addRuin`. Drawn by `ruinOf` in `src/render/townView.ts`.
- **Where a band starts:** `src/sim/raids.ts`: `pickSide` and `lordSide` choose the side and the far tile, `approach` walks the raiders' path back from the target by `RAID_APPROACH` (60 tiles, `config.ts`; a siege 75), and `spawnFrontierRaid` uses it. It has to go on back until the tile is off held land and out of the ring.
- **Inside a ring:** `walledIn(s)` in `src/sim/enclosed.ts`, kept until a building changes.
- **The horn:** `stepSchedule` and `warn` in `raids.ts` (`RAID_WARNING`, a day), `s.coming` (`Coming` in `types.ts`), `ticksToNextRaid`. Also read by `quiet` in `townEvents.ts`, `BOT_AHEAD` in `bot.ts`, `raidLine` in `src/ui/siegeWords.ts` and the parley (`truceHolds`).
- **The mayor:** `claimNext` in `src/sim/bot.ts`.
- **Words:** `src/ui/helpWords.ts` ("Claiming a region"), `tipWords.ts` (the outpost's), the region card in `hud.ts`.
- **Tests to extend:** `test/territory.test.ts`, `raids.test.ts`, `warlords.test.ts`, `warnings.test.ts`, `bot.test.ts`.

## Notes
- A raider walks 1.7 m/s, so today's 120 m take 70 seconds, about 7 hours of a day. A band from 300 m is on its way for 17. That is why question 4 matters.
- The march is only known once the side is chosen. Choose it once, early enough for the longest march, and keep it in `s.coming`: never search the path every tick.
- A camp's stronghold can stand close to your land. If no tile on the path is outside, the band starts at its far end, the stronghold's gate or the wild's edge, which is never held land.
- A saved town may already have lost regions with working mines: they stop when it is opened, and their season starts then.
- The clock in the corner counts to the hour the raid is due. With 4A that stays right.

## Out of scope
Raiders taking goods or people (29), bandits moving into lost land, raids aiming at outposts more often, balance (29's small check).

## Done when
- Tests: a lost mine stops, says why, and starts again; ruin after a season and not before; a region taken back in time loses nothing; ruins go up again as answered in 2; an old save opens; over 20 seeds no band starts on held land or inside a closed ring, and every band still arrives, at the hour answered in 4; the horn's lead grows with the march; the mayor takes lost land back before new.
- `npm test`, typecheck and build, once at the end; same-seed, save and purity tests among them.
- 📷 A stopped workplace with its words, the stuck list, a ruined mine, the messages.
- 29's notes file written (`milestones/29-plunder.md`), with its questions.
- **Owner playtest:** lose an outpost and take it back.

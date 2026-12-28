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

## Open questions (answered 2026-12-27: "A for all")
1. **You lose a region. What there stops, and falls to ruin after a season?** A: every place where people work (mines, farms, woodcutters, smithies); houses, storehouses, walls and towers stay yours and go on as before. B: everything but walls and towers, so the people living there also lose their homes. C: everything, walls and towers too.
2. **What can you do with those ruins once the land is yours again?** A: your builders put them up again by themselves for half the price, as they do with burnt buildings now. B: the same, at the full price. C: nothing: they are gone, and you build new ones.
3. **What does taking a region back cost?** A: a new outpost at the usual price. B: a new outpost at half price while the old buildings still stand (the first season).
4. **A big town makes the raiders' march longer. When do they reach you?** A: at the hour they do now: they set out earlier, and the horn blows earlier by the same time. B: later than now: horn and setting out stay as they are, so a night raid can arrive in the morning.

Why A each time. 1: losing a mine hurts, but one lost outpost can't empty the town of homes. 2: it is the rule players already know from fires. 3: no new rule to learn, and the ruin is the cost. 4: night raids stay night raids, and the Grey Widow still comes in the dark.

## Settled here (not asked)
- **The season** is `DAYS_PER_SEASON` (3 days, 12 minutes at 1×) counted from the moment of the loss, not from the calendar's next season. Taking the region back clears it; losing it again starts a new count.
- **Taking down your own outpost is losing the region too.** Otherwise it would be a way round the rule. The second click that 25 asks for on a finished outpost says so.
- **Which land a building is on** goes by its middle, with the same `regionAt` as everything else.
- **Sites of workplaces** on lost land wait, as if they had no builder, and vanish with the season (a half-finished site leaves no ruin). Sites of houses and walls go on. What was in the building's own store goes with it; the town's stores are untouched.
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
- **Lost workplaces:** `src/sim/lostLand.ts` (new): `isLost`, `stoppedIn`, `daysLeft`, `worthBack` (for the mayor), `onLostLand` (a ruin), `lossSays`, and `stepLost`, once a tick from `sim.ts`: the warning a day before, then the ruins. `LOST` in `config.ts`, `RegionState.lost` and `Ruin.left` in `types.ts`. The words "Not your land any more." are `NOT_YOURS` in `landWords.ts`.
- **Who stops:** `spent` in `work.ts` (no hands), `assignJobs` and `planBuild` in `economy.ts`, `hutBy` in `handwork.ts` (the general's own work), `pickRepair` in `repairs.ts`, the upgrade checks in `upgrades.ts` and `grand.ts`.
- **Losing and claiming:** `onRemoved` and `onFinished` in `territory.ts`.
- **Where a band sets out:** `setOut` in `raids.ts` (back along its path until it is `outside`), `freeEdge` and `edgesOutside` (the map's edge, off held land). `MARCH` in `config.ts`.
- **When:** `stepSchedule` in `raids.ts`: `muster` chooses the side and works out the march once, two and a half days before the raid's hour (`SimState.muster`); the horn goes `Coming.early` sooner; `Raid.due` is the hour it should be there, `Raid.near` turns true then, or when it comes within sight of a building. Until then the town works on (`raidOn` in `sim.ts`).
- **The mayor:** `claimNext` in `bot.ts`.
- **Words:** `buildingPanel.ts`, `repairWords.ts` (`ruinSays`), `demolishWords.ts` (your own outpost), `hud.ts` (the region under the pointer), `siegeWords.ts` (`raidLine`), `helpWords.ts`, `tipWords.ts`. A ruin left by neglect doesn't glow or smoke: `fireView.ts`.
- **Tests:** `test/lost-land.test.ts`.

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

## Result
Built as answered. Save version 53; saves from 45 on still open.
- **Losing a region:** its workplaces let their people go and say "Not your land any more." The message counts them and gives you three days; the region under the pointer, the stuck list and each panel say the same. An outpost in time starts everything again. After three days they are ruins, and with the land back the builders put them up again for half the price. Houses, storehouses, walls and towers go on.
- **Taking down your own outpost** counts as losing the region: the demolish words name the region and how many workplaces stop.
- **Raiders** set out from outside your land, out of sight of your buildings and never inside a ring of walls. They still reach you at the hour they did before: they start earlier, and the horn blows earlier by the same time. Until they are near, the town works on.
- **The bot mayor** takes lost land with workplaces on it back before it claims anything new.

**Tried in a real browser** (headless Chromium on Duet's machine, the production build, software 3D, in a bot town of 12 days): the demolish words on the outpost, the loss, the panel of a stopped mine, the stuck list, the ruins after three days and their panel. No errors in the browser's log. The pictures in `28-shots/` are the real game, at 1280×800, pixel ratio 1 and low graphics; for them the outpost was taken down by command and the clock put forward to the third day. The look found one thing, fixed since: a stopped place still said when builders would come and offered "Repair this first".

**Checked:** the whole test run, types and build. Only `viewModel` ("generalGear.ts is what its builder makes") fails, as it does on `main` on Duet's machine. Five older tests expected the horn or the raid at the old hour, or people working on land the town didn't hold, and were changed: `raids`, `sim`, `territory`, `seat`, `happiness`. New: `test/lost-land.test.ts`, with raids in 20 lands. A longer check by script (8 to 10 lands, several raids each, towns with 0 to 9 more regions): no band on held land, in a ring or in sight of a building; every band arrived, nearly always within about a minute of the hour. The horn blew earlier by up to 0.8 of a day, usually by 0.03 to 0.3. A few Riders came close to a town without extra land only after more than two days; Riders keep away from walls, and nothing there stood outside them (my reading, not checked further). Choosing where a band starts takes up to 62 ms, once a raid.

**Not checked:** frame time, a real graphics card, how hard raids are now (29's small check), a raid from the horn to its end in the browser.

**Owner playtest:** lose an outpost and take it back. Also: is three days long enough to get it back, and does an earlier horn feel like a warning or like waiting?

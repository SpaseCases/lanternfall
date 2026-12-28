# 32: Two camps

Row in `GAME_DESIGN.md`. Branch `m32-two-camps`. Opus 5.6, medium effort. Built on the PC after 31, beside 25 on Duet: it no longer waits for 28 and 29 (owner, 2026-12-27), which come after it and start from its `raids.ts`. From the reviewers' F4 (`milestones/23-three-reviewers.md`); the owner picked only the two camps.

## The owner asked for
Picked on 2026-12-27: two siege camps. They also balance 31's night sortie, which makes sieges easier (`DECISIONS.md`, "Planning after the reviewers").

## Scope
1. **From a later year, some winters the besiegers camp on two sides** of the town, each with its own fire, tents, engines and guards.
2. **A scout can find out which sides.** Without one, the town knows only that a siege is coming, as now.
3. **Both camps attack** on the morning of the assault.
4. **The bot mayor splits its army** between the two.
5. **One small siege check for 31 and 32 together,** at the end.

## Open questions (answered 2026-12-27: A to all four)
1. **From which year, and how often?** A: from year 3, about every second winter by the seed, and the Great Siege always. B: only the Great Siege. C: every winter from year 3.
2. **How are the men shared?** A: about 60 and 40, the siege towers and trebuchets with the bigger camp. B: half and half.
3. **When do they attack?** A: both at once. B: the smaller camp a minute later, when your men are busy on the other side.
4. **How many games may the siege check play?** A: about 24 on Normal, some 10 minutes. B: 48. (The owner found batches of 144 too long.)

## Where things are
- **The band:** `src/sim/raids.ts`: `pickSide` (region, edge tile, side), `warn` (sets `s.coming`, says the side if `scoutsKnow`), `spawnFrontierRaid`, `layRaid` (men, engines, ladders, warlords' men), `planFrom`. `src/sim/types.ts`: `Coming`, `Raid`.
- **The camp:** `src/sim/raiderTactics.ts`: `planBand` (sets `raid.gx, gz`, one place), `stepBand` (gather until `raid.until`, then `attack`), `gatherR`. `src/sim/siege.ts`: `startCamp`, `planClimbs`. `src/sim/config.ts`: `SIEGE`, `siegeForce`.
- **The night (31):** `src/sim/nightCamp.ts` works on one `Raid` and its `gx, gz`; `campNear` and `kindleAt` already look through all raids.
- **Drawn:** `src/render/siegeView.ts` keeps a camp per raid (`camps`, `pitch`); `src/render/siegeCamp.ts` `campPlan`.
- **Words:** `src/ui/siegeWords.ts` `raidLine` takes the first siege it finds; `comingFrom`; `src/game/raidBands.ts` (N, the compass).
- **Winning:** `endRaid` and `stepBand`'s breaking point count one raid's men: look for `great` and `siege > 0`.
- **The bot:** `src/sim/bot.ts` (`BOT_AHEAD`, the biggest band due); find where it posts its squads.

## Notes
- The simplest way looks like two `Raid`s with the same `siege` year and the same `until`, because the camp, the night, the drawing and the engines are all per raid. Then what counts one siege must count both: the Great Siege is won when both are beaten, the raid panel adds them up, and the breaking point is each camp's own.
- The two sides must not be next to each other's way in: ask for camps at least a quarter turn apart round the keep, and fall back to one camp where the land gives only one way in (say so in the test).
- One sortie burns one engine, not one in each camp: `General.burnt` already holds for both.
- With nobody near, 31's camp sleeps and attacks exactly as before; keep `test/night-camp.test.ts` passing.
- `SIM_VERSION` was 50 after 31 and is 51 here (if 25 takes 51 first, the one merged second takes the next).

## Out of scope
The rest of F4, warlords in person (33), new engines, new camp models, any tuning beyond what the siege check asks for.

## Done when
- Tests: two camps on two sides on every seed tried; both assault; the same seed gives the same plan; the Great Siege is won only when both are beaten; state hash, save and purity tests.
- `siege-check` once; the small siege check of question 4: Normal towns are lost about as often as before 31, or the men are fewer.
- Frame time read once with both camps in view (4x CPU slowdown).
- `npm test`, typecheck and build once at the end.
- 📷 Both camps from above, by day and asleep.
- `milestones/33-*.md` written, with its questions (some are in `milestones/23-three-reviewers.md`, "F1, the owner's answers").
- **Owner playtest:** a winter with two camps.

## Result (2026-12-27)
- **Built:** the Great Siege always, and about every second winter from year 3 by the town's seed, comes as two camps at least a quarter turn apart round the main building. About 60 and 40 of the men; siege towers and trebuchets with the bigger camp, rams and catapults shared, each warlord's men whole in one camp. Both attack on the same tick. Won when both are beaten, and counted as one siege.
- **What the town is told:** with a scout post (or a deserter's word), the horn names both sides a day ahead. Without, it hears that a second camp has been pitched, but not where. The raid panel adds up the camps that have been seen ("89 men on two sides"); its tooltip names the sides. One line in Help.
- **The bot mayor** shares his squads out by their men, each lot 12 m from the main building toward its camp; a side with nobody near helps the other.
- **Files:** `raids.ts` (`twoCamps`, `pickSides`, `spawnSiege`, `shareMen`, `shareEngines`, `spotted`, `endRaid`), `raiderTactics.ts` (`campTile`, the messages), `siege.ts` (`twinOf`, `startCamp`), `nightCamp.ts` (`campNear` takes the nearer camp), `bot.ts` (`shareSquads`, `muster`), `siegeWords.ts` (`raidLine`), `siegeView.ts` (the second camp is laid out differently). State: `Raid.twin`, `Coming.second`; `SIM_VERSION` 51 with a small migration. New: `test/two-camps.test.ts`, `tools/two-camps-check.ts`; `sortie-shots` and `bench.mjs` take a saved town with two camps.
- **The siege check** (24 bot towns on Normal, each played on twice from just before its first siege with two camps): **21 of 24 held against two camps, 20 of 24 against one**, so the men stay as they are. Two camps cost more buildings (Great Siege 32 against 23, year 3 16 against 12) and fewer people (15 against 24). It doesn't measure 31's sortie, because the bot mayor never goes on one: a player who does has it easier than these numbers.
- **Frame time,** both camps in view, production build, 4x CPU slowdown, 1280x800 at pixel ratio 2: 15.3 ms on average, 95% under 19.6 ms.
- **Checked:** `npm test` (one old test expected all the warlords' men in one camp; changed, then run again by itself), typecheck, build, `siege-check` (all as expected, every engine did its job). Pictures in `milestones/32-shots/`.
- **Not checked:** how it feels to defend two sides by hand; a second camp pitched among outlying huts (camps keep clear of walls, towers and the main building only, as before).

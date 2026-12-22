# 8 · Raids and raiders

Branch `m8-raids`. Row: `GAME_DESIGN.md`, 8 (read it whole: it lists what each raider does). Opus 5.6, high. The siege is 8a, not here. Merge 7h first.

## Answers (owner, 2026-12-22)
1. **Warning:** a horn and a message a day ahead; the side it comes from only if a scout post stands.
2. **Raider horsemen:** from year 3.
3. **Fire arrows:** from year 3, a few archers per band.
4. **What horsemen go after:** "Mostly men in the open, but they can pillage sometimes". So most bands charge archers and loose squads outside the walls; now and then one rides for farms, workers and outlying buildings.
5. **Difficulty** was already settled (2026-12-21, `DECISIONS.md`): raid size, raid growth, starting goods and food spoilage. Spoilage waits for 9b; the table holds its number now.

## Seam
Part A: rules and tests (types, tactics, schedule, difficulty table). Part B: bodies, UI, pictures.

## Design (part A)
- **Roles** (`Unit.role`): axe, sling, bow, firebow, torch, rider; '' for everyone else, bandits are axes. Numbers in `RAIDERS` (`config.ts`).
- **Schedule** (`raidPlan(i, level)`): year 1 has two autumn raids (5 by day, then a night raid); later years summer, autumn day, autumn night, from year 4 spring too. Winter is left to 8a's siege. Size grows by year, not by raid.
- **Warning:** the side is picked a day ahead (`SimState.coming`); a finished scout post names it. Without one the side is told when the band comes in sight of the town (`Raid.seen`).
- **A band** (`Raid.phase`): march, gather out of tower range, assault, then home. Axes split between the best way in, the gate and a weak stretch (`Raid.goals`); shooters and torch-bearers hang back from a closed wall; riders charge men in the open, one band in four pillages. It breaks at about a third of its men.
- **Test towns** (territory off) keep the old march with axes only unless the raid command asks for `mix` or `tactics`, so M2's checks compare.
- **Cover:** a shot at a man up top hits less often than one at a man in the open; men on the ground behind a wall can't be shot at.
- **The M2 ram stall:** when a band's men are all gone its rams are left behind and the raid ends.

## Where things are
- `src/sim/raids.ts`: `stepSchedule`, `spawnRaid`, `spawnFrontierRaid`, `approach`, `stepRaids`; new `endRaid`, `pickSide`.
- `src/sim/raiderTactics.ts` (new): `planBand`, `stepBand`, `bandBrain` and the shooter, torch and rider brains.
- `src/sim/units.ts`: `raiderBrain` (takes a goal building), `applyInput` (speeds). `src/sim/sim.ts`: `step` (raider order of business, the fallen).
- `src/sim/army.ts`: `raiderFoe`, `raiderVsSoldier`, `blow` (pikes against riders). `src/sim/combat.ts`: `stepArrows` (raiders' shots, fire arrows, thrown torches).
- `src/sim/fire.ts`: `setAlight`, the one call every fire goes through (`DECISIONS.md`, 7r). `src/sim/lights.ts`: `raiderBody`, `carriesTorch`.
- `src/sim/config.ts`: `RAIDER`, `RAIDER_MELEE`, `RAIDER_VS_SOLDIER`, `VS`; new `RAIDERS`, `BAND`, `LEVELS`, `raidPlan`, `bandMix`.

## Part A: done (`fcb7080`), checked 2026-12-22
- Typecheck clean; `test/raids.test.ts` 13 of 13; the existing suite all passed (run in 4 parts, no existing test changed).
- `node tools/raid-check.ts --seeds=1-20 --years=1,2,4` (run split into processes, `--sum=files` adds them up): PASS. Mean cost easy 229, normal 470, hard 826; no raid failed to end; the keep fell once (hard, year 4).
- `raid-check --live=14`, seeds 1 and 2: every level is lost on day 6 to the first raid, because the bot mayor builds no towers or squads. For 8a, whose row needs the bot to win some games.
- **Not run yet:** `npm run build`, `headless-raid`, `squad-check`, `siege-check`, `army-motion check`, any browser look.

## Part B: plan (nothing edited yet)
Start: "Continue Milestone 8, part B, from milestones/8-raids.md". The questions are answered; don't ask again.

**1. Bodies** (`tools/people/army/`; bake with `node tools/bake-army.ts --only=<kind>`)
- `clips.ts`: `Kind`, `KINDS`, `BONES_OF`, `things` (the bow bones: line 429 lets only `archer` and `general-bow` through). `files.ts`: `ARMY_FILES`. The archer's `chop` starts at the release, 1.6 s loop.
- **Archer:** new kind `hunter`, 3 scouts with `force {right: null, left: 'bow', quiver: true}`, files `raider-archer`, `-b`, `-c`; add it wherever `archer` is tested for bow bones. `cast.ts` lines 117 and 350 give every rigged reaver and scout a torch: leave out those with a quiver, a sling or a horse.
- **Slinger:** new kind `slinger` (reaver kit 1, scout kit 1, reaver kit 2) with `force {right: 'sling', left: null}`, files `raider-slinger` x3. New `Held` `'sling'` with a `HOLD` (about 0.0135) and mesh in `weapons.ts` (`buildHeld`, beside `torch`): cords and pouch about 0.5 m on their own bone `sling`, hanging straight down in `things`, whirled overhead in `chop` (2 s loop, release at t = 0). `kitOf` falls to 'onehand'.
- **Torch-bearer:** the `raider` and `raider-scout` bodies with their torch clips; no new model.
- **Horseman:** `raider-rider`, 2 outfits: a reaver, `right: 'lance'`, round shield, `mounted: true`, height 1. In `cast.ts` the raider branch needs `splitTail` instead of `tail` when mounted (knights: lines 253 to 260). Built by `figure` (`ridden.ts`) and `rider.ts`; only bones in `boneList(false)`, so it shares the plain lancers' frames file. Add to `tools/bake-riders.ts` (about 40 s) and `RIDERS` in `src/data/riders.ts`; `test/catalog.test.ts:26` matches files on `/^lancer/`, so widen it. The tack's crest slots 5 and 6 take the town's colours: raiders need dark red and brown (`crowd.ts`, `crest.ts`).
- Lists: `ARMED` in `src/data/armyClips.ts` (`raider-archer`, `raider-slinger`); `BODY_SCALE`, `roleOf`, `outfitOf`, `bodyFor` in `src/render/castLooks.ts`; `test/army-models.test.ts`.

**2. Screen**
- `src/render/unitView.ts`: `lookOf` (about 160) picks the body by `u.role`. Raider branch (560 to 583): shooters play `chop` when `attackCd` jumps, like archers (`SHOT_SECONDS`), and face their mark; a broken band flees. Riders (`u.role === 'rider'`) use the cavalry branch (clips 503 to 526, drawing about 625: `rideOf`, `riding`, `fallen`) with raider bodies. `won` (about 401) counts `!r.leaving || r.broke`. Arrows (about 684): stones, fire arrows and thrown torches (`Arrow.by`), flame glow through `torchPoints`. New bodies in `FILES`/`LAZY` (line 92).
- `src/ui/hud.ts` 331 to 346: the raid line always shows a countdown now (`ticksToNextRaid`); show it only once the horn has gone (`s.coming`), with the side from `comingFrom(s)`, otherwise "no raid in sight". Toasts for `raidWarning`, `raidBroken`, `villagerKilled`.
- `src/game/raidBands.ts`: the N key and raid button jump to bands; keep unseen bands (`Raid.seen`) out of it.
- `src/main.ts`: `?level=` and `newTown(seed, level)` (`createState` at 64, `newTown` about 610; the on-screen choice is M10); the `spawnRaid` dev hook (about 490) passes `mix` and `tactics`.

**3. Checks, once at the end** (independent ones side by side)
- `army-motion check --kinds=hunter,slinger`, `tack-check` for the rider, `npm test`, typecheck, build, `headless-raid`, `squad-check`, `siege-check` (compare with M2), then one browser look on the production build.
- Pictures to `milestones/8-shots/` and into chat (the owner is on their phone): each new raider close up, and a band shooting at a manned wall.

**4. Docs:** `CODE_MAP.md` rows (`raiderTactics.ts`, `raids.ts`, `raid-check.ts`, `raids.test.ts`, the new kinds), a `TOOLS.md` line for `raid-check`, a `DECISIONS.md` entry, `GAME_DESIGN.md` status and row 8, open item 1 in `milestones/2-siege-pathing.md` (fixed), a Result section here with the owner playtest (an early raid and a year-4 raid), and 8a's notes with its open questions. Then commit, and ask before pushing.

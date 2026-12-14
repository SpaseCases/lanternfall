# Milestone 4: spike, the general

## Goal
Drop into the general in first person during a raid. Fight with a sword or axe and a shield, or a bow, and swap between them. Leave again without the town's simulation noticing anything but the general's own commands. This is the spike for risk 3 (melee feel) and risk 4 (overhead ↔ general switch on one simulation).

**The owner asked for** (question round, 2026-12-14):
- **Look:** "A look of his own", and "make the model with 3 js": the general is code-built in three.js, not a downloaded character.
- **Melee:** "simple plus stamina, include blood".
- **Leaving first person:** "Walks back to the keep".
- **M3c checks:** "Speed test + first-person look": M3c's speed test at Low/Medium/High as M4's frame baseline, plus a first-person look at the houses, yards and walls. The torch bake, breeze and night checks stay open in `3c-polish.md`.

## Read first
- `GAME_DESIGN.md` "The general (first person)" (`grep -n "The general" GAME_DESIGN.md`), the M4 row.
- `src/sim/types.ts`, `sim.ts`, `units.ts` (`applyInput`, `raiderBrain`), `crowd.ts`, `combat.ts`, `migrate.ts`.
- `src/main.ts` (input routing, loop), `src/render/unitView.ts`, `src/render/look.ts` (pixel pass), `src/render/scene.ts` (`draw`).
- `tools/bake-characters.ts` (cast), `tools/bake/gear.ts` (code-built gear on bones), `tools/bake/quaternius.ts` (`bakeQuaternius`).

## Decisions (made here, not asked)
- **Tick stays 30 Hz.** Changing `TICK_HZ` rewrites every hash and the day length. The camera and mouse look run per frame; swings are timed in ticks (33 ms steps), and the view model animates per frame from the swing's tick and the interpolation alpha.
- **The general is a sim unit of kind `'general'`,** spawned at the keep's door when you first drop in. A new town has no general unit, so a town where nobody drops in runs exactly as before (outcome numbers per seed unchanged; the hashes change only because the save version and the state shape change).
- **Taking and leaving control are commands** (`{t: 'general', on}`): they change what the general does (leaving sends him walking back into the keep), so they belong in the command log. The camera switch itself sends nothing: the state hash test replays one command log with and without view switches.
- **His inputs** are a command per tick (`{t: 'gen', input}`): move, facing (yaw, pitch), swing, block, draw, weapon. Yaw and pitch are rounded to 1e-4 rad so saves and logs stay short.
- **Weapons:** 1 sword and shield (fast), 2 axe and shield (slow, hits harder, wider arc, more knockback), 3 bow (hold to draw, release; arrows drop and can miss). Q swaps to the last weapon. Swing → wind-up → strike tick (hits every raider in reach and arc) → recovery; a second click in the recovery chains the combo.
- **Block:** hold right mouse; stops hits from the front ±70° for stamina; with no stamina left the guard breaks (a short stagger).
- **Stamina:** swings, blocked hits and sprinting (Shift) use it; it comes back after a short pause.
- **Raiders fight him:** a raider within 7 m of the general (and not on the other side of a building) leaves the wall and goes for him; it leashes back at 12 m. Their hit has a visible wind-up (0.45 s), uses the raider's free `timer` field (positive = wind-up, negative = stagger), so the unit shape stays the same.
- **Hit feedback** is render-only: weapon flash, a 60 ms freeze of the view model, camera kick, blood spray and ground splats that fade (owner asked for blood), a red edge when he's hurt. The render finds hits by watching hp drop between frames; blocks and hurt come from tick stamps on `state.general`.
- **Death:** he falls, the view goes back overhead, and he waits 20 s in the keep before you can drop in again.
- **Time:** in first person the game runs at 1× (the speed buttons are locked); pause still works.
- **Model:** a commander in burnished steel plate with gold trim, a crimson tabard and a long crimson cloak (the shape you spot from above), a great helm with a gold crown band and a crimson crest. Every piece is built in code from three.js primitives in the bake tool and rides one bone of the UE skeleton, so the UAL clips animate him like the rest of the cast (`general.bin`, plus `general-axe` and `general-bow` for the weapon in his hands). The first-person arms and weapons are built at runtime in the same palette (`src/render/general/`).
- **View model** draws in the same pixel pass as the world (same look), in a second pass on its own layer after clearing depth, so a sword never clips into a wall.
- **Arrows in the sim fly over flat ground** (the sim has no terrain); the render lifts them by the ground height. Fine for the spike; noted for M9.

## Scope
- Sim: general unit, inputs, melee, block, stamina, bow arrows, raiders fighting him, death and respawn, walk back to the keep; save v4 with migration and tests; a switch test.
- Render: code-built general (three variants), first-person camera with pointer lock, view model (arms, sword, axe, shield, bow, arrow), HUD (crosshair, health, stamina, weapon, hints), hit feedback and blood.
- M3c speed test (Low/Medium/High) as the frame baseline; first-person look at houses, yards, walls.

## Out of scope
Squads and calling them (M7, M9), respawn tuning and hero balance (M9), sound (M12), terrain in the sim, ladders and walking on walls.

## Baseline (before any sim change)
- `npm test`: 33 pass. `headless-raid 6`: hashes 9837464d 37bf344e 4fbc76ff bb7d996b b23236f3 9c397e2b; keep hp 588 604 988 944 988 956; killed 12/12 each; avg wall damage 406.0, 64.7 s. Night (`6 12 --night`): avg wall damage 420.0, keep hp 743.3, 68.7 s. `siege-check 4 40 --quick`: 12/12 as expected.
- **M3c speed test** (preview build, Chrome, 4× CPU, 1280×800, pixel ratio 2, pixel-fine, test town at noon, paused; `stats()` over 4.5 s; crowd = 500 render-only raiders):

| quality | camera | crowd | fps | avg ms | p95 ms | JS ms | draws | tris |
|---|---|---|---|---|---|---|---|---|
| low | overhead | 0 | 65 | 15.5 | 29.4 | 13.9 | 72 | 0.93M |
| low | overhead | 500 | 66 | 15.2 | 34.1 | 11.0 | 74 | 4.88M |
| low | street | 0 | 54 | 18.5 | 35.3 | 15.3 | 72 | 0.93M |
| low | street | 500 | 55 | 18.3 | 31.9 | 14.3 | 74 | 4.88M |
| medium | overhead | 0 | 57 | 17.6 | 32.7 | 14.3 | 81 | 1.72M |
| medium | overhead | 500 | 53 | 18.8 | 35.3 | 15.0 | 83 | 5.67M |
| medium | street | 0 | 63 | 16.0 | 29.3 | 13.9 | 81 | 1.72M |
| medium | street | 500 | 65 | 15.4 | 29.5 | 14.5 | 83 | 5.67M |
| high | overhead | 0 | 54 | 18.5 | 35.4 | 14.1 | 81 | 1.88M |
| high | overhead | 500 | 48 | 21.0 | 40.7 | 14.9 | 83 | 5.83M |
| high | street | 0 | 36 | 27.5 | 43.9 | 10.4 | 81 | 1.88M |
| high | street | 500 | 31 | 32.6 | 47.3 | 9.4 | 83 | 5.83M |

  Reading: **High does not hold 60** (31–54 fps, worst at street level), so `DEFAULT_QUALITY` stays `'medium'`. Medium is at the edge (53–65 fps), Low barely better, because **the JS frame is ~14 ms at 4× slowdown even paused**: the CPU side, not the GPU, is the limit on the stand-in. M4 must add little per-frame JS. (gpuMs from the timer query read 0.2–4 ms, so the GPU has room.)

## Done when
- `npm test`, typecheck and build pass; the switch hash test passes; headless-raid and siege-check per-seed outcomes unchanged (hashes change with the version, explained).
- 60 fps target on the preview build at 4× CPU, 1280×800, pixel ratio 2, in first person mid-raid.
- Screenshot QA of the general model and the first-person view.
- **Owner playtest:** drop in (F) during a raid and fight 10 raiders with each weapon (`__lanternfall.spawnRaid({size: 10})`); report what feels floaty or unfair: swing speed, reach, block, stamina, raider wind-up, bow drop, blood.

## Open questions
- None blocking. For later (M9, hero balance): should a held swing still chain forever on a full bar, or should combos cap at two?

## Result
Built and checked on the PC, 2026-12-13. Not pushed.
- **Sim:** the general is unit 0 of kind `'general'`, driven by `{t:'general', on}` and a `{t:'gen', input}` per tick (`src/sim/general.ts`). Sword and axe with shield, bow with drop, block from the front for stamina, guard break, stagger, raiders who leave the wall within 7 m and wind up before they hit, death and a 20 s wait in the keep, a walk home when you let go. Save v4 with a migration and its test. **45 tests pass** (12 new), typecheck and build pass. headless-raid (day and night) and siege-check: every per-seed number is the same as the baseline; only the hashes changed, because of the version (listed under Working notes).
- **Late fix:** a swing now needs its whole stamina cost (it needed only more than 0, so a tired general swung again every ~16 ticks, nearly as fast as a fresh one at 13, and the 14-tick raider wind-up never finished against a held sword). Test: holding the swing for 12 s must give under 80% of a fresh arm's 28 swings (the old rule gave 26 and fails it).
- **Model:** code-built commander baked in three variants (`general`, `general-axe`, `general-bow`, about 2,150 tris, 19 bones, skin check 0.00 cm). Screenshot check front and back: great helm with crest and gold band, steel plate, crimson tabard and cloak, crimson shield with a gold cross. The cloak is one stiff panel on the upper spine (no cloth motion).
- **View model:** arms, sword, axe, shield, bow and arrow are built at runtime and drawn after the world in the same pixel pass, so they match the look and never clip into walls. Checked by screenshot at rest, mid-swing, blocking, with the axe and at full draw. Fixed on the way: the weapons sat too low, the block hid the crosshair (it now tops out just under it), and at full draw the nock went behind the near plane (the bow is now held at 0.85 m with a 0.3 m pull).
- **First-person look (M3c to-do item 3):** sunlit houses, yards, the market and the keep read well at eye level. **Shaded wall faces read nearly black** (the inside face of the south wall, grey about 25 of 255): they get only the hemisphere fill, and the filmic curve crushes it. Fixed in `scene.ts`: a warmer, brighter ground bounce (0x5c5436 → 0x968760) and day fill 1.1 → 1.3 (night stays 1.55). The wall now reads as grey stone (about 55–60); the overhead view at noon looks the same apart from slightly lighter shaded sides. **Raiders in the gate's shade still read as dark silhouettes** against the bright opening (dark clothes, back to the sun); their poses and wind-ups still show. Left for the owner to judge.
- **Speed (preview build, Chrome, 4× CPU, 1280×800×2, pixel-fine, Medium):** this PC gave two different states on the same build: after a fresh page load everything ran at the 170 fps cap with JS ~4–6 ms; after a reload JS was 12–17 ms. So first person is compared with the M3c Medium rows measured in the same state:

| state | scene | fps | avg ms | p95 ms | JS ms | draws |
|---|---|---|---|---|---|---|
| fast | Medium town, paused (4 rows) | 170 (cap) | 5.9 | 6 | 4.0–4.6 | 81–83 |
| fast | first person, sim running, 10 raiders, no contact | 169–170 | 5.9 | 6 | 5.8 | 95 |
| slow | Medium town, paused (4 rows) | 37–67 | 14.9–27.1 | 29–46 | 12.1–14.8 | 81–83 |
| slow | first person, fighting 10 raiders, facing the town | 53 | 19.0 | 36 | 16.6 | 95 |
| slow | first person, same fight, facing the gate | 58 | 17.4 | 35 | 15.5 | 94 |

  Reading: first person adds about **1.5–2 ms of JS a frame** at 4× (this includes the sim now running at 30 Hz) and 12–14 draw calls; GPU time stays at 0.5–3.6 ms. It sits at the same edge as M3c Medium: **60 fps on the stand-in is not confirmed**, and this PC's swings are bigger than M4's cost. The real check is the MacBook Neo.
- **Not checked by Claude:** mouse-look feel with real pointer lock, swing timing by hand, the hit-stop and camera kick in motion, blood in motion. These are the owner playtest.

**Owner playtest:** `npm run build`, `npm run preview`, open http://localhost:4180. Start a raid (`__lanternfall.spawnRaid({size: 10})` in the console), press F, click to lock the mouse. Fight 10 raiders with each weapon (1 sword, 2 axe, 3 bow; Q swaps back). Report what feels floaty or unfair: swing speed, reach, how the block feels, running out of stamina, how readable the raider wind-up is, bow drop, blood, the camera kick. Also: let go (F) and watch him walk home; die once and wait out the 20 s. And say whether the shaded walls now read well enough, and whether raiders in shade are too dark.

## Working notes
- **Sim done (step 3–4):** `src/sim/general.ts` (commands, `generalAct`, swings, block, bow `stepBolts`, `raiderVsGeneral`, `hitGeneral`); config `GENERAL`, `MELEE`, `BOW`, `RAIDER_MELEE`, `STAGGER_SPEED`, `ARROW_STOP_HEIGHT`, `CROWD.generalRadius`; state v4 (`bolts`, `general` after `arrows`); `moveBy` split out of `applyInput` (same arithmetic); the general walks through gates; towers skip him; `applyCommands` now returns `{units, general}`. General id is 0 and spawning him draws no random number, so dropping in uses no id.
- **Checks after the sim change:** 44 tests pass (11 new). headless-raid day and night and siege-check: every per-seed number identical to the baseline; new hashes (version 4): 1 f63aea5a, 2 76230863, 3 d8ffc09e, 4 985b18c8, 5 49cd51da, 6 57fc1ff6.
- **Facing has no trig in the sim:** the client sends a direction (fx, fy, fz); arcs and the block cone are cosines. Keeps replays the same across browsers.
- **Render checks (step 5):** view-model poses tuned by screenshot (`fp-pose` script: set `state.general` fields while paused). While paused the view model still eases (guard, draw), so a check can set a pose and look; the bob uses no movement while paused.
- **Light change:** `scene.ts` hemisphere ground 0x968760 and day intensity 1.3; see Result.

# Milestone 7d: Controls

🖥 PC only · Opus 5.5 · branch `m7d-controls` (from `plan-7b`, which holds 7b and merged main with 7e, 7f, 7i).

## Goal (from `GAME_DESIGN.md`)
Trackpad (two fingers pan, pinch zooms, a Move button), drag-box select of squads, right-drag to set their line with a dot per man, marching together; a key that jumps to the nearest raiders (again for the next band); a setting that always shows daylight.

**Done when:** order tests (dots match the men's final places; mixed squads arrive together); played with a mouse and a trackpad. Owner playtest **on a Mac trackpad**: select three squads and line them up behind a wall.

Feedback rows (2026-12-16): "RCS drag people ... units being able to move together and going to little dots"; "turn off day night ... visually"; "easier to find raiders with a key button"; "Add trackpad controls".

Also: the short look at what Duet merged (6e forester, 7c walls; since then 7e, 7f, 7i): loads, no errors, frame time.

## Owner's answers (question round, 2026-12-20, all the recommended ones)
1. **Trackpad: auto, with a setting.** Pinch always zooms. Two-finger scroll pans once the game sees a trackpad (a pinch or a sideways scroll); a mouse wheel keeps zooming. Option + two-finger scroll turns and tilts. A setting "Scroll: auto / pan / zoom" overrides the guess.
2. **Orders: box + right-drag; Move on a trackpad.** Left-drag on open ground draws a box round soldiers (Shift adds). Right-click sends the chosen squads; right-drag lays their line, a dot for each man's place. With no squad chosen, right-drag still turns the camera. Trackpad: Move (or M), then a one-finger drag lays the line.
3. **N jumps to raiders,** the band nearest the keep first; again for the next nearest, round and round.
4. **Always daylight: light only, night still shown.** Off by default. Sky and sun stay at midday, seasons still change; the clock still shows the moon, and lit torches and braziers still glow a little.

## Plan
- Sim (`army.ts`, `types.ts`): `Squad.cols` (line width in men, 0 = the type's default), `Squad.group` (squads sent together pace their march so they arrive together), `Squad.placed` (archers moved by the player stay where put instead of screening). Order command gets `cols`, `group`. SIM_VERSION 13 → 14 with a migration step.
- `src/game/lineOrder.ts` (pure): lays the chosen squads along a dragged line (or round a click), returns each squad's order and every man's dot.
- `src/game/wheel.ts` (pure): wheel event → zoom / pan / turn, with the trackpad guess.
- `src/game/raidBands.ts` (pure): raider bands by distance from the keep, for N and the raid button.
- `main.ts`: many chosen squads, box select, right-drag/Move-drag orders with dots, N key, M key; `squadMarks.ts` draws the dots; `armyPanel.ts` works on several squads; settings menu: scroll mode and always daylight.

## Progress
- **Short look (start):** preview build loads with no errors (only a missing favicon.ico). Start camp and the test town draw (palisade ring, gates, towers, keep). Frame cost at 4× CPU slowdown, 1280×800: JS work 2–7 ms, GPU 2–4 ms (RX 6800 XT, not the Neo). The DevTools Chrome window here throttles its frame rate to 1 per second (off screen), so fps itself wasn't measurable; the built-in pane can't throttle the CPU.
- **Baselines before 7d:** `npm test` green; `squad-check` 9/9 PASS; `headless-raid 6` hashes 25079a1c ab545fe9 36e957fe 37dfe354 c44bedd3 edbf9aa6.
- **Sim done:** `formation(type, n, width)`, `Squad.cols/group/placed`, `groupPace`, SIM_VERSION 14 with a v13 step. After: `squad-check` 9/9 PASS; `headless-raid 6` stats identical per seed, hashes moved only with the version (d4830c55 779b04c6 c2f81d55 56eae2c1 23781798 8a3aeaf7).
- **Order tests** (`test/lineOrder.test.ts`): 3 mixed squads (12 spears, 8 archers, 10 swords) at 15–55 m from a drawn line, seeds 1–3: all arrive within 2 s of each other, every man within 0.6 m of his dot; sent without a group they arrive > 5 s apart.
- **Input done:** `src/game/orders.ts` (box, right-drag/Move-drag lines with dots, right-click on raiders charges), `wheel.ts` (+ `test/controls.test.ts`), `raidBands.ts` (N), settings menu (Scrolling: Auto/Pans/Zooms; Always daylight), squad marks (ring per chosen squad, dots), army panel (several squads; Shift + card adds).

## Open questions for later

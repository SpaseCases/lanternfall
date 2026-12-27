# 18: Placing and waiting

Row in `GAME_DESIGN.md`. Branch `m18-placing-waiting`. Opus 5.6, medium effort. Either Duet or the PC. Built by Duet 2026-12-27 on `m18-placing-waiting-mv9vmb` (the only branch its session could push to).

## The owner asked for
- "Be able to build stuff you can't afford but you have to wait on the resources"
- "gray out buildings you can't afford"
- "when you have a building that has nodes, when you select it, all of those nodes in your screen show up so you know where to place it"

## Decided already (owner, 2026-12-25; `DECISIONS.md`, "Planning after the beta")
- Waiting sites are paid **oldest first, each in full** once the stores have enough. Not bit by bit.
- Gray in the build bar means "will have to wait". It can still be picked.
- **One small bot-town run at the end** (Normal, 8 seeds; the owner OK'd it), for 15, 17 and 18 together. If most towns no longer reach the keep by year 4, lower the people numbers.

## The owner's answers (2026-12-27: "A for all five")
1. The line holds back **only other new sites:** repairs, soldiers and upgrades still spend as they like.
2. A waiting site is **its see-through shape in gray, with its place in the line over it**.
3. **As many as you like** may wait.
4. **Walls wait too:** a dragged wall takes one place in the line and is paid piece by piece.
5. **Every spot in view** lights up, fainter on land you don't own yet.

## Where things are
- **The line:** `src/sim/waiting.ts` (new): `joinLine`, `leaveLine`, `waitingAt`, `keptFrom`, `keptFromRoad` (the ground a site keeps). The state is `s.waiting` (`Waiting` in `types.ts`).
- **Placing and paying:** `src/sim/build.ts`: `siteProblem` (what makes a spot impossible), `buildProblem` (that and the stores), `mustWait`, `placeSite`, `placeWall`, `payLine` (each tick), `paySite`, `payWall`, `wallTile`, `demolish`.
- **At once, as before:** the `now` mark on the build and wall commands (`src/sim/bot.ts`), so the bot mayor never fills the line.
- **What the player holds:** `src/game/buildTool.ts` (green goes up now, gray waits, red can't).
- **Drawn:** `src/render/siteModels.ts` (every kind's shape, the ghost uses it too), `waitingSites.ts` (the gray shapes and the numbers).
- **The spots:** `src/render/nodeSpots.ts` (which tiles), `spotView.ts` (the glow), `bankTiles` in `src/sim/wildlife.ts`.
- **Words and the bar:** `src/ui/waitWords.ts`, `toolTip` in `tipWords.ts`, `.waits` in `src/style.css`.
- **Tests:** `test/waiting.test.ts` (the rules), `test/waiting-view.test.ts` (what is shown).

## Notes
- The answer to 1 changes the sim most: settle it before any code.
- A waiting site keeps its ground: nothing else can go there, and people walk round it or through it (pick one and test it).
- A waiting site taken down gives nothing back. A raid can't hurt what isn't there yet.
- `buildProblem` splits in two: what makes a spot impossible, and what only has to wait. A missing road is the first kind.
- The spots are worked out once when a tool is picked or the town changes, not each frame.
- The bot-town run is `tools/year-runner.ts` with 8 seeds, one seed at a time side by side; its line is in `TOOLS.md`.

## Out of scope
Dust, sounds and animations for placing (19).

## Done when
- Tests: the line's order, each site paid in full, a site taken down while waiting, a save with waiting sites, the bot still builds a town.
- The bot-town run: most towns still reach the keep by year 4, or the people numbers are lowered.
- `npm test`, typecheck and build, once at the end.
- 📷 Three sites waiting in line, the build bar with grayed buildings, the spots lit up for a quarry.
- 19's notes file written, with its questions.
- **Owner playtest:** queue three buildings with empty stores.

## Result
**What you asked for**
- **Place it now, pay later:** a building or wall you can't pay for joins a line. When the stores have enough, the oldest site is paid in full and builders start on it. If a cheap one stands behind a dear one, it waits its turn.
- **How a waiting site looks:** its see-through shape in gray, with its place in the line over it. Point at it, and the line at the bottom says what it waits for.
- **Gray in the build bar** means "will have to wait". You can still pick it, and its tooltip says why it waits. Buildings your main building is too low for stay pale, with "needs a hall" in red.
- **Before you click:** green goes up now, gray will wait, red can't stand there. A dragged wall shows which pieces are paid for now and which wait.
- **Resource spots:** pick a quarry, mine, gatherer's hut, hunting hut or fishing hut, and every place it can live off glows yellow, through the trees too; fainter on land you don't own. Land you haven't explored shows nothing.

**The rules' small print**
- A waiting site keeps its ground: nothing else can be placed there. People walk over it, trees stay until it is paid for, and raiders can't hurt it.
- Take one down with Demolish: it gives nothing back, since nothing was paid. For a dragged wall that takes the whole waiting rest of it.
- If its ground is lost while it waits (the region falls), it drops out when its turn comes and a message says so. A road cut meanwhile is no reason: it goes up with 17's mark over it.
- A tower or gate can wait on a wall that waits.
- **What can't wait, and is still refused if the stores are short:** engines on towers, torches, braziers, lamps, fields and pastures; cobbles stop where the stone runs out. None of these turn gray.

**Older towns:** towns saved since 15 open as before, with nothing in line (`SIM_VERSION` 46, `OLDEST` stays 45).

**Bot-town run** (`year-runner`, 8 seeds, 4 years, raids off): **7 of 8 reached the keep**, on days 13 to 38 of 48, and nobody left hungry. The eighth (seed 5) had its manor on day 14 and stopped at 27 people of the 30 a keep needs, short of wood. The people numbers stay: hall 8, manor 16, keep 30.

**Checks:** typecheck and build pass; `npm test`'s files all pass on Node 24 (787 tests, 15 of them new: `waiting.test.ts`, `waiting-view.test.ts`), same-seed, save and purity tests among them.

**Not checked**
- **No real browser:** Duet's has no 3D. The mouse, the ghosts and the spots were driven and drawn with the game's own code, not by hand.
- **Frame time** wasn't measured (this row doesn't ask). The waiting shapes are one draw for each kind of piece, the numbers and the spots one draw each.

📷 `18-shots/`: `waiting-line`, `wall-part-waits`, `quarry-spots`: the game's own drawing code on a computer without a graphics card (High detail, no villagers, no panels), on the town's own ground. `build-bar`: the bar's own words, sizes and paper, laid out by a program outside the browser, so small distances can be off.

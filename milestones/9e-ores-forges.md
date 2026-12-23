# Milestone 9e: Ores and forges (☁🖥 Duet or PC, branch `m9e-ores-forges`)

Built on the PC from 2026-12-23. Goal and done-when: `GAME_DESIGN.md` row 9e, goods and ores in its "Goods" and "Ores" lines. No `year-runner` here: bot-town runs wait for 9k (`CLAUDE.md`).

## Owner's answers (2026-12-23)
1. **Steel:** a button on the squad ("Arm with steel"), one steel weapon a man from the stores; about 20% harder blows, 15% longer life.
2. **Copper: both.** Homes take the wares they want first and are happier for it; pedlars buy the rest for gold.
3. **The mint needs the manor;** gold ore lies only far out.
4. **Coal burns in the forge and the smelter only.** The smelter uses wood when there's no coal to spare.

## Rules picked while building
- Iron ore keeps the name `ore` in the code; the new ones are `coal`, `copper` and `goldore`. One **mine** digs whatever seam it's on.
- Seams: each ore region has two of iron and one of coal; two of the regions next to home have a copper seam (stone hills first); gold lies in the two farthest regions that don't touch home.
- **Forge:** 2 iron and 2 coal make 1 steel; it leaves 4 iron for the smithy and stops at 30 steel. **Smithy:** with steel in store it makes steel weapons while there are no more of them than plain ones. **Coppersmith:** 3 copper and 1 wood make 2 wares. **Mint:** 4 gold ore and 1 wood make 6 gold.
- Homes use a ware a day for every 4 homes. Pedlars come at dawn, not in a raid, and buy up to 6 at 2 gold each, leaving a day's worth.
- Happiness: wares are 5 points, taken from the tavern's 20.
- Arming a squad sends its plain weapons back to the stores; men who join later need steel ones too.

## Where things are
- `src/sim/config.ts`: `Ore`, `ORES`, `BUILDINGS`, `NODES` (seams), `JOBS`, `RECIPES`, `FORGE`, `WARES`, `STEEL`, `MOOD.parts`.
- `src/sim/nodes.ts`: `placeNodes` (seams), `digTiles(…, 'seam')`, `seamsAt`, `dig`. `src/sim/valley.ts`: `ringsOf`. Checks: `townChecks` in `territory.ts`.
- `src/sim/larder.ts`: `recipeOf` (smelter's fuel, smithy's steel). `src/sim/economy.ts`: `planJob`, `doWork`, `doDeliver` (`Building.batch`).
- `src/sim/happiness.ts`: `waresNeed`; `src/sim/wares.ts` (new): `tradeWares`. `src/sim/army.ts`: `steelProblem`, `armSteel`, `kitOf`, `fullHp`.
- `src/render/city/forges.ts` (new): forge, coppersmith, mint. `src/render/city/rocks.ts`: `orePile(kind)`. `src/render/townView.ts`: `layoutDeposits`.

## Result (2026-12-23)
Built as planned, with one addition from the owner while building: "Redo the forge and make sure it's animated with the fire and smoke". That version (an open hearth) was dropped the same day: "I liked the original design just refine it. Don't worry about the animated fire but keep the smoke". It's now the first design refined: a brick bottle kiln with a deep stone mouth and still, glowing coals, and a slate shed over a trip hammer. It smokes all the time, thicker and with sparks off the anvil while the smith works. Save version 36; older saves are refused.

**Checked:** `npm test`, typecheck and build pass; `clip-check` passes for the forge, coppersmith and mint; `map-render` for seeds 1 to 4 and `townChecks` for seeds 1 to 40 find no problems (copper always beside home, gold only two or three regions out). In the browser (dev build): the forge smokes, the smith works at the anvil, all three new workshops make their goods, and the steel button armed 8 men. Headless (on the open-hearth version; the smith's place is the same), the smith is drawn at the anvil 44% of the time (40% at the old smithy). Pictures: `9e-shots/`.

**Known and left:**
- One-off runs of bot towns with free supplies (before and after the storehouse rule): seed 5 made coal, 5 steel and 3 steel weapons; seed 4 dug copper only. **No bot town dug gold or built a mint by itself,** though a test shows the bot asks for all three when the ores are near. `year-runner` was not run: 9k looks at it, 9l tunes.
- Sparks and dark smoke follow the sim's smith, so they can start a few seconds before the drawn one reaches the anvil (the smithy does the same).
- Not checked: frame time, sound (none yet), `clip-check --town`, `collision-check`, and the production build in a browser.

**Owner playtest:** arm a squad with steel; say whether the button is easy to find, whether steel feels worth its coal, and how the forge looks.

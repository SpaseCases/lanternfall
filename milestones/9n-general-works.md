# Milestone 9n: The general hunts, fishes and builds (🖥 PC only)

Notes written on the PC, 2026-12-22. Goal and done-when: `GAME_DESIGN.md` row 9n. After 8b (he buys the bow there), 9d (deer, fish, ponds and the huts) and 7p (repairs). PC only: the rod, the hammer and the carrying are first-person holds, and fishing has to be played to be judged.

Owner, 2026-12-22: "Is there anyway for the general to fish or hunt or build? If not, you should make that a milestone", then: "Just have it so the general has an interact to put the deer caris or the fish somewhere in there respective huts". Read as: he carries the carcass or the fish himself, and one key puts it down at a spot in the hunting hut or the fishing hut. "Helping to build" (owner, 2026-12-16) moved here from 8b.

## Where things stand (2026-12-22, `main` at `7c53ae7`)
- **He can do none of the three.** `GeneralInput` (`src/sim/types.ts`) has move, look, click, hold, block, sprint and weapon: no "use".
- **His arrows only hit raiders and rams** (`stepBolts` in `src/sim/general.ts`).
- **No deer or fish in the sim yet.** 9d adds them; its row asks for each deer to have a place in the sim and to come out of the same stock the hut uses.
- **A site is paid for when it's placed,** and each builder takes one tick off `work` until `finish` (`economy.ts`). So his help costs only his time.
- **He can't step onto a building:** `steerGeneral` stops him 0.4 m off it. Working and putting things away need a reach, not standing on it.
- **Keys taken in first person:** WASD and arrows, Shift, 1 2 3, Q, F (leave), Space (pause). E is free there (overhead it turns the camera).

## Rules
- **One interact key, E,** with a short prompt when something is in reach: "E · Pick up the deer", "E · Put it in the hut", "E · Fish", "E · Build". It's a player input like the others, so it goes through the sim.
- **Hunting:** shoot a deer with the bow. The herd bolts at a shot or if he runs up close. The carcass lies where it falls.
- **Carrying:** E lifts the carcass onto his shoulders. He walks slower and can't fight, block or sprint with it; E away from a hut sets it down. Fish hang on a line in his left hand.
- **Putting it away:** each hut has one clear spot for it, drawn in the model: a hanging rack at the hunting hut, a table or barrel at the fishing hut. E there takes the load off him and it shows on the spot. The hut's workers then turn it into meat or fish for the stores, as with their own catch. Deer go only to a hunting hut, fish only to a fishing hut.
- **One stock:** a deer or fish he takes comes out of the same stock as the hut's, once. Hunted out is hunted out.
- **Fishing:** at a river bank or a pond, E casts; when the float dips, click in time to land it.
- **Building:** with the hammer out at a site, holding the button takes work off it like a builder does, and the last tick finishes it the same way. At a damaged building he repairs it at 7p's prices.
- **A raid** changes nothing by itself: he drops the load and draws his sword.

## Checks
- Tests: a deer shot, lifted, set down, put away; the wrong hut refused; a full rack; the hut torn down while he carries; he falls or the player leaves first person while carrying (the load drops where he is); one animal counted once between him and the hut; fish landed and missed; a site finished by his tick and by a builder's; a repair.
- Same inputs, same state hash. `year-runner 20 5`, `headless-raid` and `siege-check` unchanged when he isn't used. Save version bump.
- The rod, the hammer, the carcass on his shoulders and the fish line pass the hold checks (`holdChecks.ts`, `holds.md`), in his own view and from outside; the racks pass `clip-check`.
- Frame time in first person with a herd in view.
- Pictures for the owner: each hold from his eyes and from outside, and both huts empty and with a catch on the spot.
- Owner playtest: shoot a deer and carry it to the hut, land three fish, and finish a wall by hand.

## Settled
- **The catch goes home by hand, into its own hut, with an interact** (owner, 2026-12-22).

## Owner's answers (2026-12-23, all as recommended)
1. He doesn't place buildings in first person: from above only.
2. He works like three villagers; a deer or fish is worth the same as the hut's own.
3. With no hut he can still catch things, but the catch spoils after a day, and the prompt says which hut is missing.
4. He carries one deer, or up to five fish.

## Details picked while building
- **E takes the tool out** (hammer at a site or damage, rod at water) and E puts it away; a weapon key (or Q) drops the load, stows the tool and draws. The mouse works the tool: hold to hammer, click to cast and to land.
- The huts' spots are the ones 9d-b modelled: a bench at the hunting hut (2 deer), a clear place on the fishing hut's deck (10 fish).
- Hunters leave a deer he shot alone while he's out; once he's gone in, they fetch it.
- He's never seen from outside with a load or a tool: leaving first person drops the one and stows the other. So there are no outside models for them.
- No load on horseback, nor a deer up a ladder.

## Where things are
- `src/sim/handwork.ts` (new): `reachOf` (what E would do here, for the sim and the prompt), `useHands`, `handsAct` (hammer, rod), `dropLoad`, `stowTool`, `carryLoad`, `scareDeer`. Numbers: `HANDWORK`, `CATCH_SPOT` in `config.ts`.
- `src/sim/general.ts`: `generalAct` (E, the hands instead of a weapon, pace), `commandGeneral` and `generalGone` (drop), `stepBolts` (arrows hit deer).
- `src/sim/wildlife.ts`: `Deer.held`/`his`, `preyOf` (what a hunter may still go for), `pickPrey`, `spook`, `stepWildlife` (spoiling).
- `src/sim/economy.ts`: `planJob`/`doWork` for `hunter` and `fisher` (the hut's bench, `Building.rack`), `finish` (exported).
- `src/ui/generalHud.ts`, `src/ui/handWords.ts` (new): the prompt. `src/game/firstPerson.ts`: `command` (the held weapon's own key).
- `src/render/general/viewModel.ts`: `poseHands`, `rodTip`; the pieces in `tools/people/army/handTools.ts`. `src/render/catchView.ts` (new): float, line, fish on the ground and the deck, `benchDeer` (drawn by `unitView.ts`); `deerLife.ts` (a held deer isn't drawn).

## Result (2026-12-23)
Built as planned, on branch `m9n-general-works`. He shoots, lifts, carries, puts away, fishes, hammers and mends with E and the mouse. Save version 35; older saves are refused.

**Checked:** `npm test`, typecheck, build; `headless-raid` (raiders damaged a wall on 20 of 20 seeds) and `siege-check` (all as expected); the hold checks for hammer, rod, fish, rod with fish, and deer. Played in the production build in a 20-day bot town: one arrow felled a deer, it went to the bench; two fish landed; fish put on the deck; a house hammered. 155 fps in first person at 1280x800 on the PC (1.5 to 2.6 ms of script a frame, not throttled). That was also the short look at 8c, 9a to 9d, 9m and 9p: it loads, and the only console error is a missing favicon. Pictures: `9n-shots/`.

**Not checked:** how casting, the bite and the hammer feel by hand; mending a damaged wall in the browser (unit tests only); fishing in a river and through winter ice in the browser; the Neo's frame time (no throttled reading); `headless-raid` and `siege-check` were not diffed against main's output; the merged milestones' models up close. No `year-runner` (waits for 9k). No outside pictures of the holds: he is never seen from outside with one.

**Owner playtest:** shoot a deer and carry it to the hut, land three fish, finish a wall by hand. Report: is the bite too quick or too slow to catch (0.9 s), is the walk with a deer too slow, does the hammer feel like it helps?

**Later idea:** a deer over the saddle.

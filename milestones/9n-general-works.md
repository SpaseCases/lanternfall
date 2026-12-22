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

## Questions (each has a recommended answer; silence keeps it)
1. **Does "build" also mean placing buildings in first person?** Recommended: no. You place them from above; he helps put them up and repairs them.
2. **How fast does he work?** Recommended: like three villagers on a site, and a deer or fish is worth the same as the hut's own. Worth doing, but it never replaces the huts.
3. **What if there's no hut yet?** Recommended: he can still hunt and fish, but the catch has nowhere to go and spoils after a day. The prompt says which hut is missing.
4. **How many can he carry?** Recommended: one deer, or up to five fish.

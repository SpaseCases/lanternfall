# Milestone 9m: The morgue and burials (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 9m. **Waits for 7k** (today the fallen vanish at once, so there is nobody to bury; 7k waits for the owner's word) **and for 9c** (happiness, and the church).

Owner, 2026-12-21: "add a morgue that you need build to bury bodies".

## Where things stand
- A unit at 0 hp is removed in the same tick. Villagers can't die yet.
- 7k plans fallen bodies as **drawing only, with nothing in the save**. Burying needs the sim to know them. So this milestone adds a small list of the dead (where, whose side, when) to the state, and 7k's drawn bodies follow it. If 7k is built first, tell it this is coming.
- 9c's score already gives out all 100 points, so burials take theirs from safety and church.

## Rules
- **The morgue's workers** fetch the dead with a handcart after a fight, never while raiders are near, and bury them in a **graveyard** marked out nearby. Graves stay on the map.
- **The unburied weigh on people:** happiness falls with each body left near homes.
- Bodies outside your land are left to the wild.
- Keep it sober: covered bodies on the cart, no gore.

## Checks
- Tests: the list of the dead, fetching, burying, a full graveyard, no morgue, bodies out of reach, the happiness effect, save bump.
- Frame time with 100 bodies on the ground (7k's cap still holds).
- `clip-check` on the morgue, cart and graves.
- 📷 the morgue, a loaded cart on the road, a graveyard with 5 and with 50 graves.
- Owner playtest: bury the dead after a big raid.

## Questions (each has a recommended answer; silence keeps it)
1. **Whose bodies?** Recommended: your soldiers get a grave each; raiders go into one mass grave.
2. **What happens if nobody buries them?** Recommended: happiness drops from the second day; after a season the bodies are gone and the drop fades. The other choice is sickness that slows workers near them.
3. **Winter?** Recommended: the ground is frozen, so the dead wait in the morgue until spring. A big siege can fill it (it holds 30).
4. **Cost and unlock?** Recommended: morgue 40 wood + 30 stone, 1 worker, from the manor on; a graveyard is free ground you drag out. A church nearby makes a burial lift spirits a little.
5. **The churchyard?** (Added with 9c, 2026-12-23: the wooden church has a fenced yard with a few drawn graves, and becomes a Gothic church with a few behind it.) Recommended: those stay decoration; real graves go in the graveyard you drag out, and a church of either size within its reach (`areaOf`) gives the lift from question 4.

## Answers (owner, 2026-12-23)
1. "Yours + raiders' pit": your soldiers and villagers get a grave each, raiders one mass grave at the graveyard's edge.
2. "Happiness drops": from the second day, for each body near homes; after a season the bodies are gone and the drop fades.
3. "No, they wait inside": frozen ground in winter, the morgue holds 30.
4. Look (redone, see 6): "Stone dead-house": low rough stone, half sunk, steep shingles, double doors, a bell on the gable, the handcart beside it. Cost and unlock as recommended.
5. Churchyard (not asked, the recommended answer): the church's own graves stay decoration.
6. While it was being built: "Make the graves much better, with varied stuff and gravestones. Also redo the morgue building".

## Where things are
- `sim/types.ts`: `Dead`, `Graveyard`, `SimState.dead`, `.yards`, `mood.funeral`; villager tasks `toDead`, `lift`, `bier`, `toGrave`, `dig`; commands `yard`.
- `sim/yards.ts`: the graveyard: `isYard`, `yardAt`, `yardPlan`, `dragYard`, `graveSpot`, `room`. `isLaid` (field or yard) replaces `isField` where ground is taken (`build.ts`, `roads.ts`, `forester.ts`, `fields.ts` `groundOf`, `forest.ts`, `townProps.ts`, `bot.ts`); `fields.ts` `fenceCuts` takes yards too.
- `sim/burials.ts`: `layDead` (called by `sim.ts`, "The fallen leave"), `stepDead` (carts whose man is gone, dawn), `planBurial` (from `economy.ts` `planJob`), `undertaker` (from `villagerBrain`), `unburied`, `blessed`.
- `sim/happiness.ts`: part `burials`, the lift. Numbers: `config.ts` `MORGUE`, `YARD`, `MOOD`.
- Drawing: `render/fallen.ts` (follows `s.dead`), `villagerLife.ts` (`loadNow`, stops `lift` and `grave`), `haulModels.ts` (goods `bier`, `dead`), `unitView.ts` (parked cart), `townView.ts` `layYards`, `city/morgue.ts` (models).
- UI: `game/buildTool.ts` (tool `yard`), `ui/buildingPanel.ts`, `ui/moodWords.ts`, `ui/burialWords.ts`, `ui/hud.ts`.

## Result (2026-12-23)
- Rules as answered. Morgue 40 wood + 30 stone, 1 worker, from the manor on; the cart takes 4; a graveyard is 3 by 3 to 144 tiles, two graves a tile. Four tiles hold none: two for the raiders' pit, one for a yew and bench, one for the way in, so the least one (3 by 3) has 10 graves.
- Happiness: burials give 10 points, taken from church (now 15) and safety (now 5).
- **Morgue, second version:** a small stone chapel with stepped gables, a pointed doorway, a bell, and a coffin-maker's lean-to with the handcart before it.
- **Graves:** ten kinds of marker (round, pointed and old stones, wheel cross, wreathed and roofed wooden crosses, ledger slab, chest tomb; soldiers get a carved sword or a cross with helmet and shield), five kinds of cover (the newest graves are bare earth, older ones green over), grave lights and flowers. The yard has a coped stone wall with piers, a roofed way in and a tall cross; the pit has the raiders' broken arms on it.
- Save version 32: older saves are refused.
- **Fences changed too:** a field's or graveyard's last tile on a side is never a gap any more, because it left a loose corner (`gapAt`).
- Full `npm test`, typecheck and build pass; `clip-check` finds nothing on the new models.
- Frame time, production build at 4x CPU, 1280x800x2, on the build PC: 140 fps before, 125 fps with 104 dead (p95 13 ms both times). A PC with a big graphics card: it says little about the MacBook's.
- Shots: `9m-shots/`.

## Not checked
- `year-runner` (waits for 9k): no run over years with raids and burials, so the 10 points and the worker's pace are untuned.
- The pictures come from a scripted town with graves and dead put in by hand, not from a raid played through. The loaded cart was shot on grass inside the walls, not on a road.
- On steep ground, stones and piers stand level while the wall slopes.
- **Owner playtest:** bury the dead after a big raid. Report: does the worker keep up, is it clear why he waits (winter, full, raiders near), does the happiness drop feel fair?

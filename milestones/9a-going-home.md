# Milestone 9a: Villagers go home (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 9a. **Before 9b:** it changes how many hours people work, and 9b to 9g are all tuned on that.

Owner, 2026-12-21: "Add animations for villagers going into the house". When: at night and in raids, with work really stopping at night.

## Where things stand
- **Nobody goes home.** Every villager has a `home` (`homeFor` in `economy.ts`), but only the food and firewood rules use it. They work all night: night is 20:00 to 05:00 (`DUSK_HOUR`, `DAWN_HOUR`), 9 of 24 hours.
- **In a raid** everyone runs to the main building (`shelter`, then `sheltered`) and is hidden there. `villagerLife.ts` draws it.
- House doors are drawn shut and can't move (`door()` in `houses.ts`). Moving parts live in the shader (`moving.ts`).
- Recruiting skips anyone `sheltered` (`army.ts`).

## Rules
- **At night** they finish what they carry, walk home, open the door, go in and shut it. The windows are lit while someone is in and awake, then go dark. In the morning they come out a few at a time.
- **In a raid** they run to the nearest house with room, or to the main building if that's closer. If the house falls, they run to the next one. Villagers still can't be hurt.
- **People with no house** sleep in the main building.
- **Work stops at night, so work is re-tuned** to give about the same goods per day as now. Today's numbers are the baseline: run `year-runner 20 5` before changing anything and keep the curves.
- Sleep and shelter are sim states (save bump). The door, the step inside and the windows are drawing only.
- The farm, forester and hauling clocks, and builders on a half-finished site, all need a look.

## Checks
- Tests: everyone with a home is in it by midnight; a night raid wakes and shelters them; a house destroyed or demolished with people inside; a full house; recruiting at night; the same seed gives the same town.
- `year-runner 20 5` passes, and goods per year are within 10% of the baseline or the difference is explained.
- `villager-check` on the new door and step-in clips; `clip-check` on each house with its door open; nobody walks through a shut door.
- 📷 a street at dusk (people arriving, a door open, windows lit), at midnight and at dawn; the run for the houses in a raid; the door close up.
- Owner playtest: watch one street from dusk to morning, then through a night raid.

## Questions (each has a recommended answer; silence keeps it)
1. **When is bedtime?** Recommended: home at about 20:00 to 21:00 and out from 05:00 to 06:00, each at their own moment so the street doesn't empty at once.
2. **Does anyone stay up?** Recommended: soldiers and engine crews do; everyone else sleeps. The tavern (9c) keeps some out until 22:00.
3. **How many fit in a house in a raid?** Recommended: twice the people who live there.

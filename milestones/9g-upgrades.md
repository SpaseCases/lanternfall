# Milestone 9g: Upgrades (☁🖥 Duet or PC, branch `m9g-upgrades`)

Goal and done-when: `GAME_DESIGN.md` row 9g. Sonnet 5.6 medium. No `year-runner` here (`CLAUDE.md`: bot-town runs wait for 9k), but the bot mayor is taught to upgrade.

## What's already there (after 9t)
- **Upgrading in place** exists for the church and tavern: `src/sim/grand.ts` (`grandProblem`, `toGrand`, `enlarge`), numbers in `GRAND` (`config.ts`), the button in `src/ui/buildingPanel.ts`, `Building.grade`. It's the pattern to follow.
- A house holds `VILLAGERS_PER_HOUSE`; `housingCap` and `homeFor` (`economy.ts`) read it, and `bedOf` (`home.ts`). A storehouse adds `STORE_ADD` (`stores.ts` `capacity`).
- 9t: refugees with no bed sleep in the main building, so more room in houses matters more.

## Checks
- Tests: an upgrade never loses goods, workers or people; it can't be paid for twice; it waits for its main-building level; save bump.
- One picture sheet of the new models. `clip-check` on those only.

## Open questions (each has a recommended answer; silence keeps it)
1. **What does a better house give?** Recommended: room for one more person a step (2, 3, 4) and a little happiness.
2. **Do people have to move out while it's rebuilt?** Recommended: no, it keeps working like the church does.
3. **How different should the upgraded workshops look?** Recommended: new models for houses, storehouse and barracks; workshops get stone footings and a better roof.
4. **What do upgraded towers do?** Recommended: more archers' range and hp, not more damage.

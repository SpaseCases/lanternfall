# Milestone 9k: Test the whole game, change nothing (☁🖥 Either, branch `m9k-test-everything`)

Goal and done-when: `GAME_DESIGN.md` row 9k. Opus 5.6 medium.

## What's already there (after 9j)
- `createState(seed, { noble })` founds a town for a house (`src/sim/noble.ts`); without it there is no bonus, which is the baseline to compare with. The bot and `year-runner` don't pass one yet.
- Moved here from 9j: 20 seeds of the bot mayor for each house show none far ahead of the rest.
- Browser checks need `?house=` in the address, or they stop at the house picker.
- `grep -n "Not checked\|left for 9k\|playtest" milestones/*.md` lists what the milestones put off.

## Open questions (each has a recommended answer; silence keeps it)
1. **How long may the bot runs take?** Recommended: 20 seeds, 5 years, on each difficulty, run side by side in the background; houses at 8 seeds each, and 20 only for one that looks off. Or: 20 seeds for all.
2. **What counts as "far ahead" for a house?** Recommended: more than 10% above or below the plain town in people or raids survived.
3. **Pending playtests:** Recommended: list them in the report and leave them for the owner. Or: skip them.

# 8a · The siege

Branch `m8a-siege`. Row: `GAME_DESIGN.md`, 8a. Opus 5.6, high. Merge 8 first.

## Open questions (recommended answer first)
1. **When does the Great Siege come?** (a) Every winter a siege, and the one in year 5 is the Great Siege: survive it and you win. (b) Year 3, for a shorter game. (c) The player calls it when ready.
2. **How long is a siege?** (a) Two or three days: they camp out of range, build engines, then assault, so you can ride out at them. (b) One long assault on one day.
3. **What do ladders do?** (a) Raiders climb onto the wall walk and fight there; your men can push a ladder down while nobody's on it. (b) The same, but ladders can't be pushed down.
4. **How is a trebuchet stopped?** (a) Only by riding out: it stands beyond every engine you own. (b) A catapult on a tower can just reach it.

## From 8
- Bands, roles and phases: `src/sim/raiderTactics.ts`; the year's plan: `raidPlan` in `config.ts` (winter is left empty for this).
- The bot mayor builds no towers or squads and loses every level to the first raid on day 6 (`raid-check --live=14`). The row wants it to win some games, so it has to learn to defend first.
- `siege-check`'s lone-ram runs all say NOT AS EXPECTED, and did on `main` before 8. Look at that before building on the ram.
- Every fire goes through `setAlight` (`fire.ts`): burning pitch too. Things in flight: `src/render/missiles.ts`.

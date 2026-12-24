# Milestone 9v: squad tactics

Row: `GAME_DESIGN.md`, 9v. Branch `m9v-squad-tactics`. Opus 5.6, high effort. Starts after 9u is merged.

## Questions for the owner (recommended answer first)
1. **How long does a tactic last?** Until you give another order, and it costs something while it's on (a shield wall is slow, braced pikemen stand still) / a set time, then a wait before the next / one use a fight.
2. **How is an arrow volley aimed?** Press the button, then click the spot; a ring shows where the arrows land / it always goes at the nearest band.
3. **Do squads ever use a tactic by themselves?** No, only when told / pikemen brace by themselves when horses charge.
4. **Where are the buttons?** On the squad panel beside Hold, only those its men can do, each with a key / a small ring round the squad on the ground.

## What it must do
- Shield wall (knights), arrow volley (archers), charge (knights and cavalry), brace (pikemen); hold sits with them. No squad offers a tactic its men can't do.
- A set piece for each in `tools/squad-check.ts` that shows what it beats. First-guess numbers only: 9l balances.
- The bot is taught to use them. Same seed, same game. A change to the state's shape bumps the save version.

## Where things are
- `src/sim/types.ts`: `SquadOrder`, `Squad`, the `order` command. `src/sim/army.ts`: the order command (the `switch` on `c.order`) and the squad brain; read by range.
- `tools/squad-check.ts`: `field`, `band`, `squadOut`, `runFor`, `duel`, `SCENARIOS`.
- `src/ui/armyPanel.ts`: the squad's buttons. `src/render/squadMarks.ts`: marks on the ground. `src/render/reachView.ts` (9u) can draw a volley's ring.

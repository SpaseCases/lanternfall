# Milestone 9v: squad tactics

Row: `GAME_DESIGN.md`, 9v. Branch `m9v-squad-tactics`. Opus 5.6, high effort. Starts after 9u is merged.

## Owner's answers (2026-12-23)
1. **Attack for all:** the old Charge order is renamed Attack and every squad keeps it. **Charge** is a new button for knights and cavalry: they run in and the first blow hits hard.
2. **A tactic lasts until the next order** and costs something while it's on. A charge ends when they hit.
3. **Volley: click the spot.** A ring shows where the arrows land; all shoot together at whoever is inside.
4. **By themselves:** pikemen who are standing still brace when horsemen ride at them. Nothing else happens without an order.

Not asked, decided here: the buttons sit on the squad panel beside Hold, only those the chosen men can do, each with a Shift + letter key (every plain letter is taken by a building or the camera).

## What it must do
- Shield wall (knights), arrow volley (archers), charge (knights and cavalry), brace (pikemen); hold sits with them. No squad offers a tactic its men can't do.
- A set piece for each in `tools/squad-check.ts` that shows what it beats. First-guess numbers only: 9l balances.
- The bot is taught to use them. Same seed, same game. A change to the state's shape bumps the save version.

## Where things are
- `src/sim/config.ts`: `TACTICS` (which type does what), `SHIELDS`, `BRACE`, `VOLLEY`, `CHARGE`: every number, all first guesses.
- `src/sim/types.ts`: `SquadOrder` (`attack` is the old charge, `charge` the new one), `Stance`, `Squad.stance/own/aimX/aimZ/clock`, `Arrow.by 'volley'` and `vy`, the `order` command.
- `src/sim/tactics.ts` (new): what each tactic does: `tacticProblem`, `takeStance`, `stepStance`, `arrowShare`, `looseVolley`, `landVolley`, `topSpeed`.
- `src/sim/army.ts`: `orderSquad`, `stepSquad`, `slotPos` (closed ranks), `marchBanner`, `groupPace`, `blow`, `soldierBrain`, `callSquads`. `src/sim/combat.ts` `stepArrows`; `src/sim/units.ts` `applyInput`.
- `src/sim/bot.ts` `muster`. `tools/squad-check.ts`: N shield wall, O volley, P charge, Q brace. `test/tactics.test.ts`.
- `src/ui/armyPanel.ts`, `src/game/orders.ts`, `src/main.ts` (keys). `src/render/squadMarks.ts` (the volley's ring), `unitView.ts` (moods), `fallen.ts` (killed by a volley).

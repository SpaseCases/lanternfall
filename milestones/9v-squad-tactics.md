# Milestone 9v: squad tactics

Row: `GAME_DESIGN.md`, 9v. Branch `m9v-squad-tactics`. Opus 5.6, high effort. Merged into main 2026-12-23.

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

## Result (2026-12-23)
Everything in the row is in. Save version 43: older saves are refused cleanly.

**During the build the owner asked for** a small circle under each man of the chosen squads in place of one ring round the squad; orders still go to whole squads. Done.

**What each does now** (`squad-check --only=N,O,P,Q`, 4 seeds, averages):

| Tactic | Good at | Bad at |
|---|---|---|
| Shield wall, 12 knights | 12 archers for 25 s: 167 hp lost, not 699 | 12 axes: 365 hp lost, not 191 |
| Volley, 12 archers, 8 s | a crowd of 24: 11.5 killed, aimed 6; reaches 27 m, aimed arrows 22 | the same men spread out: 1 killed, aimed 7 |
| Charge | 16 axes: knights lose 65 hp, attacking 186; cavalry 47, attacking 52 | pikemen: no hard blow for cavalry, nor for anyone against braced ones |
| Brace, 12 pikemen | 10 horsemen: 19 hp lost (told or by themselves), 113 if they never braced | 10 axes: 126 hp lost, not 72 |

**Checked:** `npm test`, typecheck and build. The 18 older set pieces in `squad-check` give the same results as before the change. In the browser (production build, no console errors): the buttons for each type, Shift + V, aiming and clicking a volley, picking a squad by one man, and the look of all four. Pictures in `milestones/9v-shots/`.

**Assumed:** a volley needs no sight of its spot at night, only an enemy in the ring. The general's call (V in first person) makes knights and cavalry charge and the rest attack.

**Not checked:** whole bot games with tactics, and headless raids (9l); a volley from a wall and tactics at night on screen; frame time (one extra draw for the circles).

**Owner playtest:** do tactics change who wins? Can you tell from overhead which one a squad is using? Is the charge too good?

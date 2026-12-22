# 8 · Raids and raiders

Branch `m8-raids`. Row: `GAME_DESIGN.md`, 8 (read it whole: it lists what each raider does). Opus 5.6, high. The siege is 8a, not here. Merge 7h first.

## Open questions (recommended answer first)
1. **How a player learns a raid is coming:** a horn and a message a day ahead, with the side it comes from only if a scout post stands / always both / no warning at night.
2. **Raider horsemen first appear in:** year 3 / year 2 / year 4.
3. **Fire arrows first appear in:** year 3, a few archers per band / year 2 / only at the winter siege (8a).
4. **What the three levels change:** raid size, raid growth, starting goods and food spoilage, as the row says / raid size only.

## Seam
Part A: rules and tests (types, tactics, schedule, difficulty table). Part B: bodies, UI, pictures.

## Where things are
- `src/sim/raids.ts`: `stepSchedule`, `spawnRaid`, `spawnFrontierRaid`, `approach`, `stepRaids`.
- `src/sim/config.ts`: `RAIDER`, `RAIDER_MELEE`, `RAIDER_VS_SOLDIER`; `VS` (who beats whom, squad types only so far).
- `src/sim/army.ts`: `raiderFoe`, `raiderVsSoldier`; an enemy squad is `Squad.side` 1.
- `src/sim/fire.ts`: the one "set alight" call every fire goes through (`DECISIONS.md`, 7r).
- Horsemen: `unitView.ts` draws any `cavalry` squad's man as a lancer in the town's colours; raiders need a body of their own over the same horses.
- **To fix here:** a ram that outlives its band out of tower reach never ends the raid (`2-siege-pathing.md`, open item 1).

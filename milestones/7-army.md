# Milestone 7: Army and squads (☁ build, 🖥 check)

Goal and done-when: `GAME_DESIGN.md` milestone row 7 (`grep -n "Army and squads" GAME_DESIGN.md`). The owner asked (2026-12-14, "do milestone 7") for: barracks, recruiting with weapons and armour, three squad types, orders (move, hold, charge, man walls, guard gate), marching out to clear camps, and squads that use tactics: hold formation and spacing, keep a front line, archers stay behind it, flank, and fall back when broken.

No PC question round was held: Duet built it straight from the owner's message. The choices below are Duet's defaults, each easy to change; the owner's answers go here when he gives them.

## Choices (Duet's defaults, open to the owner)
1. **Soldiers come from villagers.** A barracks takes a free villager (never below the builders' reserve) and his kit from the stores; the villager leaves the town's workforce and becomes a soldier. New villagers move in to fill the empty house as usual.
2. **Kit per soldier:** spearman 1 weapons; swordsman 1 weapons + 1 iron (his mail and shield); archer 1 weapons (the bow) + 2 wood (arrows). No separate armour good: iron stands for it.
3. **Squads of 6–20, 10 by default** (the design said 10–20; 6 lets a young town field a first squad). Two squads per barracks, a barracks houses its own soldiers (they don't use houses). A squad below its size refills from its barracks between fights.
4. **Upkeep:** each soldier eats FOOD_PER_DAY at dawn from the stores, before villagers' pantries; a soldier who goes two mornings without deserts. Soldiers pay no tax.
5. **Orders:** move (march in formation, then hold), hold, charge (at a point or the nearest band), man the walls (melee hug the inside of the walls nearest the click, archers stand two tiles in), guard a gate (a block just inside it, everyone fights within 6 m), clear a camp (march to the camp, charge when near; hold there once it's cleared).
6. **Tactics:** ranks and spacing per type; front-rank soldiers fight, rear ranks hold their slots unless a raider comes within their reach (spears reach past the front rank); gaps in the front close from the rear; archers keep out of melee (they step back from a raider within 5 m) and stand 6 m behind the nearest friendly melee squad when one is close; a squad charging a band already held by another squad swings round to hit it from the side; a squad that loses half of the men it had when the fight began breaks, runs to the keep, and rallies there after 10 s.
7. **Raiders fight soldiers within 4 m** (the general's 7 m stays) when nothing blocks the line; otherwise they keep at the walls. Towers never shoot soldiers. Bandits wake for soldiers as for the general.
8. **Bodies:** swordsmen wear the knight bodies (sword and crest shield); spearmen and archers are two new baked bodies on the sergeant (`knight-spear`: spear and crest shield; `knight-archer`: bow and quiver).

## Plan
- `src/sim/army.ts`: squads, recruiting at barracks, formation slots, orders, the soldier brain, morale, raiders vs soldiers, archers' arrows (tower arrows with a `dmg`).
- State v7: `squads`; units gain `squad`, `slot`; arrows gain `dmg`. Migration v6 → v7 with a test.
- `barracks` building (3×3), city model, build-bar button. Commands `recruit`, `order`, `disband`, dev `squad` (spawn without the economy).
- `tools/squad-check.ts`: headless fights over seeds (hold the line, archers behind, broken, flank, walls, gate, camp).
- Renderer: soldiers in the crowd, banners per squad, selection rings, order marker; an army panel with recruit buttons, squad cards and order buttons; click a soldier to pick his squad.

## Done when
- Tests pass (incl. purity, v6 → v7, army tests); typecheck and build clean.
- `tools/squad-check.ts` over seeds: every scenario behaves as expected.
- `headless-raid` and `siege-check` outcomes unchanged (no soldiers there); hashes change only from the new keys.
- `year-runner` unchanged (the bot doesn't recruit).
- 🖥 PC: order controls checked in the browser; frame time with 60 soldiers in a fight. Owner playtest: clear a bandit camp with a squad and claim the region.

## Progress log
(updated after each step)
- **Step 1 (done): state v7 and the sim.** `config.ts` (`barracks` 3×3, 450 hp, 60 wood 40 stone; `SOLDIER` per type, `SOLDIER_SPEED` 2.1 for all so mixed squads keep together; `SQUAD` tuning incl. `overWall` 1 m: spears and swords strike over a wall they man; `RAIDER_VS_SOLDIER`), `types.ts` (unit kind `soldier`, unit `squad`/`slot`, arrow `dmg`, `Squad`, `squads`, commands `recruit`/`order`/`resize`/`disband`/dev `squad`), `migrate.ts` (v6 → v7), `army.ts` (new, ~970 lines: read by range), hooks in `sim.ts`, `units.ts` (soldiers pass gates), `crowd.ts` (soldiers push like raiders), `combat.ts` (towers skip soldiers; arrows carry `dmg`), `economy.ts` (soldiers eat at dawn before villagers; two hungry mornings and one deserts). Formations stand at least six abreast (a 3-rank line of 12 let raiders round its ends).
- **Step 2 (done): `tools/squad-check.ts` and `test/army.test.ts`.** Eight set pieces over seeds plus a determinism run (numbers below); 12 army tests. Fixes found by the check: wall posts were pushed off the wall (sign), flank was never planned (ally test too strict, the lock too early; now 5 m ally contact, lock at 8 m, two waypoints out round the line's end), `runFor` stopped before any raid existed.
- **Step 3 (done): bodies.** `knight-spear` (sergeant, spear + crest shield, carried 30° down, `Punch_Jab` for the thrust) and `knight-archer` (sergeant, bow in the left hand, quiver on the back, `Spell_Simple_Shoot` to loose). `gear.ts` builds the spear (2 m ash shaft, leaf blade, butt cap) and the quiver. Swordsmen draw the knight bodies. `cast-check`: no open edges, spear × shield and bow × quiver never pass through each other; clearance 0 in idle, walk and the strikes (only Death01, as on every body, and a 1.4 cm bow-into-head in Jog). public/units 5.2 → 6.3 MB (two bodies, two frames files).
- **Step 4 (done): the renderer and the panel.** Barracks city model (hall on a stone base, spear rack and shields, a straw dummy, archery butts, a banner and a lantern). `unitView.ts` draws soldiers (strike on each blow, face the foe, else their walk, else the squad's front; raiders fighting a soldier swing at him). `squadMarks.ts` (render-only): a banner per squad coloured by type (blue spears, red swords, green archers; it droops when the squad breaks), a ring under the chosen squad, its goal, and the spot under the mouse while an order waits. `ui/armyPanel.ts`: squad size and Raise buttons (shown once a barracks is finished and has room), a card per squad (men/wanted, order or state), and for the chosen squad Hold, Move, Charge, Walls, Gate, Camp, − men, + men, Disband. Hold acts at once; the others wait for a ground click (drag to set which way they face); Esc cancels the order, then drops the choice. Clicking a soldier picks his squad. Fewer men sends the extras home with their kit. Dev hooks `.squads()`, `.recruit(type, size)`, `.order(id, order, x, z)`, `.spawnSquad(type, size, x?, z?)`, `.selectSquad(id)`.
- **Step 5 (done): checks.** `tools/army-render.ts` writes top-down frame strips of four fights (no browser here).

## Check results (2026-12-14, Duet)
- `npm test`: all pass (86). `npm run typecheck`, `npm run build`: clean.
- `node tools/squad-check.ts 6`: 9/9 as expected.
  - A hold the line: 12/12 killed, spears lost 0.8, keep damage 0 (no squad: the keep falls, 1000).
  - B archers: behind the spears 100% of the time, archers lost 0, fight 24 s vs 27 s with spears alone.
  - C outnumbered swords break 6/6, rally 6/6, wiped out 0/6.
  - D flank planned 6/6, swung 5 m+ out 6/6, band destroyed 6/6.
  - E walls: wall damage 179 manned vs 525 bare, 12 vs 0 killed in 90 s, men on their posts 92%, lost 0.
  - F gate: gate and keep stood 6/6, ram killed 6/6, ring and keep damage 162 vs 1423 unguarded (keep fell 6/6 unguarded).
  - G camp cleared 6/6 (about 31 s), the region claimable 6/6. H recruit: full squad, kit paid, reserve kept 6/6.
- `headless-raid 20 12` day and night, `siege-check 8 40 --quick`, `year-runner 6 3`: outcomes identical to main per seed. Raid state hashes change only because v7 adds keys (`squads`, unit `squad`/`slot`, arrow `dmg`).

## 🖥 PC checks (open)
- Order controls in the browser: raise each type, move with a drag for facing, charge, walls, gate, camp; click a soldier to pick his squad; Esc.
- Frame time (`stats()`, production build, 4× slowdown, 1280×800×2) with 3 squads (about 40 soldiers) in a fight with 40 raiders, then `crowdTest(400)` as before.
- The spear and archer bodies and the barracks model in each look; the banners by day and night.
- Owner playtest: raise a squad, clear a bandit camp with it, claim the region.

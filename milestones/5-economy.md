# Milestone 5: Economy v1 (☁ cloud)

Goal and done-when: `GAME_DESIGN.md` milestone row 5 (`grep -n "Economy v1" GAME_DESIGN.md`). This file holds the open questions for M5's question round, which happens on the PC when its cloud prompt is written. The cloud build ships on these answers or on the recommended ones, and records which.

## Open questions (from M4, recommended answer first)
1. **Trees as sim nodes.** Woodcutters fell nearby trees, so trees move into the sim. (a) Only trees inside a radius of the town's buildable area become sim nodes, and the far woods stay render-only *(recommended: keeps the state small and the far forest free)*; (b) every tree becomes a node.
2. **Carts on roads.** (a) Carts are render-only and follow a villager carrying goods, while the sim only moves the villager *(recommended: no new unit kind, no save change for carts)*; (b) carts are sim units that raiders can attack.
3. **The general during the economy.** (a) He stays out of the economy (no jobs, no carrying) *(recommended)*; (b) he can haul or build when you drive him.
4. **Save version.** M5 changes the state shape (resources, nodes, stores): v4 → v5 with a migration and its test, as the rules require. Confirm that old v4 test-town saves only need to load, not keep their exact economy.

# Milestone 9f: Market and trade (☁🖥 Duet or PC, branch `m9f-market-trade`)

Goal and done-when: `GAME_DESIGN.md` row 9f. Opus 5.6 medium. No `year-runner` here (`CLAUDE.md`: bot-town runs wait for 9k). The "no buy-and-resell loop" search is a test of the prices alone, so it can stay.

## What's already there (after 9e)
- **Gold comes in** from taxes, the mint and pedlars: `tradeWares` and `pedlarsBuy` in `src/sim/wares.ts` sell spare copper wares at dawn at a fixed 2 gold each. A market should take this over, not stand beside it.
- **Goods** are plain numbers on the state (`types.ts`), with names in `larder.ts` (`GOOD_WORD`) and `hud.ts`. Wool exists (9p) and has no use yet. Flax doesn't exist.
- **Happiness** has a wares share (`waresNeed` in `happiness.ts`); cloth could join it.
- Workshops with a recipe: `RECIPES` and `JOBS` in `config.ts`, `recipeOf` in `larder.ts`, `planJob`, `doWork`, `doDeliver` in `economy.ts`. The coppersmith is the pattern for the weaver.

## Open questions for the owner (recommended first)
1. **How do you trade?** (a) A caravan comes every few days and you choose what to buy and sell on a card; (b) standing orders ("sell wood over 200") that run by themselves; (c) both.
2. **What does the weaver use?** (a) Wool only, as sheep already exist; (b) wool, and flax as a new crop.
3. **What is cloth for?** (a) Homes want it, like copper wares, and the rest is sold; (b) selling only.
4. **Can raiders rob a caravan?** (a) Yes, if a raid is on the map when it comes, so roads are worth guarding; (b) no, they turn back.

## Checks
- Tests: buying, selling, not enough gold or room, prices that move and come back, and a search over seeds that no buy-and-resell loop makes gold; same seed, same state hash; the bot uses the new buildings.
- `clip-check` on the new buildings; one look in the game.
- Owner playtest: buy your way out of a food shortage.

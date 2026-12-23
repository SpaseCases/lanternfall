# Milestone 9f: Market and trade (☁🖥 Duet or PC, branch `m9f-market-trade`)

Goal and done-when: `GAME_DESIGN.md` row 9f. Opus 5.6 medium. No `year-runner` here (`CLAUDE.md`: bot-town runs wait for 9k). The "no buy-and-resell loop" search is a test of the prices alone, so it can stay.

## What's already there (after 9e)
- **Gold comes in** from taxes, the mint and pedlars: `tradeWares` and `pedlarsBuy` in `src/sim/wares.ts` sell spare copper wares at dawn at a fixed 2 gold each. A market should take this over, not stand beside it.
- **Goods** are plain numbers on the state (`types.ts`), with names in `larder.ts` (`GOOD_WORD`) and `hud.ts`. Wool exists (9p) and has no use yet. Flax doesn't exist.
- **Happiness** has a wares share (`waresNeed` in `happiness.ts`); cloth could join it.
- Workshops with a recipe: `RECIPES` and `JOBS` in `config.ts`, `recipeOf` in `larder.ts`, `planJob`, `doWork`, `doDeliver` in `economy.ts`. The coppersmith is the pattern for the weaver.

## Owner's answers (2026-12-23)
1. **Trading: both.** A card while a caravan is at the post, and standing orders every caravan follows.
2. **The weaver uses wool and flax;** flax is a new crop.
3. **Cloth is for selling only.** Homes don't use it.
4. **Raiders can rob a caravan.**

## Rules picked while building
- Weaver, market square and trading post all need a hall. One market and one post a town.
- **Weaver:** 2 wool or 6 flax make 2 cloth, whichever makes more.
- **Market:** a stall opens for each kind of goods the town has enough of, one for every 2 homes, up to 8. Each pays 1 gold at dawn; none in a raid. The pedlars now need a market: they buy spare cloth and copper wares there. Taxes were already in (9c).
- **Prices** drift by the seed, the season and what you trade, and calm down by themselves. Caravans sell dear and buy cheap (`PRICES.buy`, `PRICES.sell`), so buying to resell never pays.
- **Caravans** come every 2 days or so, always with bread and vegetables and with whatever you ordered. Their purse is limited. They wait at shut gates, and turn back after a day.
- **Robbery:** a raider within 10 m takes it, unless a soldier or the general is within 16 m. The next one takes twice as long.

## Where things are
- `src/sim/config.ts`: `WEAVER`, `PRICES`, `TRADE`, `MARKET`. `src/sim/prices.ts`: `buyPrice`, `sellPrice`, `pushPrice`, `calmPrices`.
- `src/sim/market.ts` (replaces `wares.ts`): `STALLS`, `openStalls`, `marketDay`. `src/sim/trade.ts`: `stepTrade`, `tradeLots`, `setOrder`, `caravanRoad`, `robbers`. `src/sim/bot.ts`: `trading`.
- `src/ui/tradePanel.ts`, `tradeWords.ts`. `src/render/city/trading.ts`: the models. `src/render/wagon.ts`, `caravanView.ts`: the caravan; its horse and trader are `UnitView.train`.

## Result (2026-12-23)
Built as planned. Save version 37, so older saves are refused.

**Checked:** `npm test`, typecheck and build pass; `clip-check` passes for the three buildings and eight stalls. The price search (40 seeds, 5 years, every good, knowing the prices ahead) finds no buy-and-resell loop that makes gold. In Chrome (dev build): stalls stand by goods in store, a caravan came down the road to the post, and buying 10 bread from the card took 10 gold and filled an empty larder. Pictures: `milestones/9f-shots/`.

**Known and left:**
- The keep's old decorative stalls still stand beside it and can be mistaken for the market.
- Not checked: `year-runner` (9k looks, 9l tunes prices and rent), a robbery or standing orders on screen (tests only), a caravan at shut gates on screen, frame time under slowdown, `collision-check`, flax in the field, the production build in a browser.
- No sound yet.

**Owner playtest:** let the food run low, then buy your way out with a caravan. Say whether the card is easy to find and use, whether prices feel fair, and whether guarding a caravan is worth it.

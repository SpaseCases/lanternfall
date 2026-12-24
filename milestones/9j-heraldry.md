# Milestone 9j: Heraldry (☁🖥 Either, branch `m9j-heraldry`, 📷 sends screenshots)

Goal and done-when: `GAME_DESIGN.md` row 9j. Opus 5.6 medium.

## What's already there (after 9i)
- `src/render/city/clanWalls.ts`: `CLANS` (six wall styles with a line on who each people are), `wearClan` (put on before the town is drawn), `DEFAULT_CLAN`.
- `src/render/crest.ts`: `setCrest({ field, charge })`, two colours only, with no screen for it. `src/render/lordBanners.ts`: the warlords' flags (8c), a model for a two-colour field with one big charge.
- Settled (`DECISIONS.md`): six original houses, one bonus each, no drawbacks or special units; the choice is made before the town is drawn and never changes in play.

## Checks
- A test for each perk; same-seed, save and purity tests. A save change bumps the version. **No bot runs:** row 9j asks for 20 seeds of the bot mayor, but `CLAUDE.md` moves all of those to 9k.
- Pictures: the house picker, the crest maker, three crests on a banner, a shield and a squad, close up and from above.

## Decisions (owner, 2026-12-23, asked at the start)
1. **Houses and bonuses:** as proposed: Thornfield (frontier) builds 15% faster; Garrick (bastion) soldiers have 10% more health; Vellacourt (merchant) 15% more gold; Aldermere (royal) 5 more happiness; Craigmoor (highland) 15% more stone and ore; Fenwater (river) 15% more from fields and fishing.
2. **Crest:** the full maker: 6 patterns, 12 symbols, 12 dyes, 2 at a time.
3. **Where:** "One screen before start. Also make it so you can make your own flag and it flies on all of the buildings instead of the default one".

## Where things are
- Rules: `src/sim/noble.ts` (all of it); used in `economy.ts` (`upkeep`, `labour`, `doWork`, `workField`), `trade.ts` (`tradeOne`), `market.ts` (`marketDay`), `army.ts` (`fullHp`), `happiness.ts` (`moodNow`).
- Drawing: `src/render/crestArt.ts` (the pixels), `heraldry.ts` (`Part.arms`), `crest.ts` (`setCrest`, `crested`), `shieldArms.ts`, `squadMarks.ts`.
- Screen: `src/start.ts`, `src/game/newTown.ts`, `src/ui/housePicker.ts`.

## Result (2026-12-23, on the PC)
Built, on branch `m9j-heraldry`. Save version 41 (older saves are refused).
- **A screen before the town:** six houses with ruler, story, bonus and walls, then the crest maker with a live flag and shield. The last choice is offered again.
- **The crest shows on** every town flag, coat of arms and hung banner, the main building's striped cloth, squad banners, soldiers' shields and surcoats, the general's shield and cloth, and in the main building's line on screen (hover: the house and its bonus).

**Checks:** tests, typecheck and build pass, with a test for each bonus, same seed, save and purity. `clip-check` clean on the changed models. In the browser (production build): both screens, three crests from above and close up, "Start a new town" back to the picker, no console errors from the game. Pictures: `milestones/9j-shots/`.

**Not checked:** bot runs with each house (9k); the crest under 4x CPU slowdown; lancers' and the general's shields by eye (a test finds the crest on them).

**Owner playtest:** start a town as Fenwater and another as Garrick, each with a crest of your own. Report: does the flag read from your usual height, and does the bonus feel worth choosing?

**Painted logs** (Vellacourt, Aldermere): walls, towers and their roofs wear the crest's two dyes (owner, 2026-12-23: "Make them follow the crest").

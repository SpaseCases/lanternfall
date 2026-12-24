# Milestone 9j: Heraldry (☁🖥 Either, branch `m9j-heraldry`, 📷 sends screenshots)

Goal and done-when: `GAME_DESIGN.md` row 9j. Opus 5.6 medium.

## What's already there (after 9i)
- `src/render/city/clanWalls.ts`: `CLANS` (six wall styles with a line on who each people are), `wearClan` (put on before the town is drawn), `DEFAULT_CLAN`.
- `src/render/crest.ts`: `setCrest({ field, charge })`, two colours only, with no screen for it. `src/render/lordBanners.ts`: the warlords' flags (8c), a model for a two-colour field with one big charge.
- Settled (`DECISIONS.md`): six original houses, one bonus each, no drawbacks or special units; the choice is made before the town is drawn and never changes in play.

## Checks
- A test for each perk; same-seed, save and purity tests. A save change bumps the version. **No bot runs:** row 9j asks for 20 seeds of the bot mayor, but `CLAUDE.md` moves all of those to 9k.
- Pictures: the house picker, the crest maker, three crests on a banner, a shield and a squad, close up and from above.

## Open questions (each has a recommended answer; silence keeps it)
1. **Which bonus does each house get?** Recommended, one per wall style: frontier: buildings go up 15% faster; bastion: soldiers have 10% more health; merchant: 15% more from trade and taxes; royal: 5 more happiness; highland: 15% more stone and ore; river: 15% more from fields and fishing.
2. **How much can you change on a crest?** Recommended: 6 patterns, 12 symbols and 2 colours, with the house's own crest filled in to start from. Or: only the colours.
3. **Where is it chosen?** Recommended: one screen before a new town, the houses first and then the crest. Milestone 10 builds the full new-town screen round it.

# Milestone 9t: Town events (☁🖥 Duet or PC)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 9t. After 9f (merchants) and 9c (happiness), before 9k.

Owner, 2026-12-21, picked "Town events" from a list: a few choices a year, to fill the quiet seasons between raids.

## Rules
- **Two to four a year,** picked by the seed from those that fit the town now. Never during a raid or the siege, and never two at once.
- **A small card** with one or two sentences and two or three choices, each showing what it costs and gives. It waits a day, then takes the plain default, so ignoring it is safe.
- **A choice is a normal sim command,** so saves, replays and the bot mayor all work.
- **First set (about ten):** refugees at the gate, harvest festival, travelling merchant, sickness, a wedding, a thief in the storehouse, a deserter who knows a warlord's plan, a tribute demand, a hard frost warning, a lost child in the woods (the general can go and look).
- An event only uses systems that exist by then. Nobody dies of one without a choice that could have prevented it.

## Checks
- Tests: each event starts only when it should, each choice does what the card says, the default when ignored, none in a raid, save bump, same seed same events.
- `year-runner 20 5` with the bot mayor choosing: prints how often each event came and what it cost. No single event ruins a town.
- Pictures of the card at 1280×800.
- Owner playtest: a year with events. Are they worth reading, or in the way?

## Owner's answers (2026-12-23)
1. **The card:** a noticeable tag at the side of the screen; clicking it opens the card in the middle, and the game pauses while it's open. ("It should be middle of the screen once you click into it and it should be noticeable on the side")
2. **Sickness:** off work for a few days. Only a hungry or very unhappy town can lose anyone, and a choice on the card prevents it.
3. **Travelling merchant:** a rare one-off offer the caravans don't have.
4. **Turning events off:** an opt-out when you first make the town, for good.

## Rules picked while building
- An event starts by day, only with no raid on and no horn blown. The horn goes a day ahead and a card waits a day, so a card is always over before the raid. If a raid is called in anyway, the card takes its default.
- 3 to 4.5 days between events (a year is 12 days). The same one doesn't come back until four others have.
- Which event comes is worked out from the seed and how many there have been (`hash2`), so the sim's own random numbers are left alone.

## Where things are
- `src/sim/townEvents.ts`: `stepTown`, `choicesOf`, `chooseTown`, `drawEvent`, `EVENTS`, `resting`, `townLift`. `src/sim/config.ts`: `TOWN`.
- Hooks: `economy.ts` `stepEconomy`; `home.ts` `bedtime`; `happiness.ts` `moodNow`; `raids.ts` `scoutsKnow`; `warlords.ts` `nextPlan`; `bot.ts` `choosing`; `sim.ts` `applyCommands`; `state.ts` `FoundOptions.townEvents`.
- `src/ui/townCard.ts`: the tag and the card. `src/render/lostChild.ts`: the child and the ring to search.
## Result (2026-12-23)
All ten events are in. Save version 38, so older saves are refused.

**Checked:** `npm test` (16 tests here), typecheck and build pass. Over 12 seeds and 5 years each, every year had 2 to 4 events, all ten came up, and none came within a day of a raid. In Chrome (dev build): the tag, the card, the pause and picking up again, the ring and the child, finding the child, `B` from first person, and the opt-out on the end screen. Pictures: `milestones/9t-shots/` (`tag.jpg` is from before the tag moved down 26 px, clear of the FPS meter).

**Known and left:**
- **The opt-out** is a tick box beside "Start a new town" on the end screen, and `?events=off`. The game's very first town has no screen before it: milestone 10's new-town screen adds the choice there.
- The child is a grown villager's body at two thirds size. Refugees just appear at the main building, and the sick are only seen as people who stay in bed.
- In first person, answering a card takes you back overhead; F returns you to the general.
- Not checked: `year-runner` (9k; it now prints each town's events), what events do to balance over years (9k, 9l), the production build in a browser, frame time, sickness, frost and tribute on screen (tests only).
- No sound yet.

**Owner playtest:** a year with events. Are they worth reading, or in the way? Is the tag easy to notice? Is finding the child fun?

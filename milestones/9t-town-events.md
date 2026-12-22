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

## Questions (each has a recommended answer; silence keeps it)
1. **Does the game pause for a card?** Recommended: no. It waits at the side of the screen for a day.
2. **How harsh is sickness?** Recommended: sick villagers stop working for a few days. Only a hungry or very unhappy town loses anyone (they go to the morgue, 9m).
3. **Can you turn events off?** Recommended: yes, one setting per town.

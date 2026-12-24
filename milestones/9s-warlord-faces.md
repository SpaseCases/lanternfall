# Milestone 9s: warlord faces and parleys

Row: `GAME_DESIGN.md`, 9s. Branch `m9s-warlord-faces`, built beside 9k with the owner's OK; **it merges only after 9k is in main.**

## Owner's answers (2026-12-23)
- **Style,** after three rounds of samples: cruder scissor-cut faces with no box round them, in the corner of the card with a small shape behind the head ("especially with the sun"), an inked border and inked buttons, on plain yellower paper with no stains. "I choose the layout from the last round with the sun in the background", "With the yellow paper". Milestone 10 carries this to the whole UI.
- **A truce:** "He may break it": cheaper, and the card gives the chance.
- **Tribute** moves out of the town events into the parleys. **About two parleys a year.**
- "Each house should also have a ruler": the six named rulers got faces, on the house picker and on the parley, where they speak your answer.

## The rules
- **Demand:** gold. Pay: his next raid doesn't come. Answer back: +6 happiness, that raid a quarter bigger. Refuse: nothing changes.
- **Threat:** wood or food. Give way: the next band a quarter smaller. Call the bluff: smaller, or bigger if it was none. Say nothing.
- **Truce:** wood or food, from a warlord already met. His next two raids stay home, each with a chance that he breaks it; half the price for 20 points more risk.
- Chance of a bluff / a broken truce: Torchman 50 / 35%, Grey Widow 35 / 20%, Hammer 20 / 10%, Red Rider 60 / 45%.
- Picked while building: one card at a time (never beside a town event); by day, never in a raid or within a day of one; an unanswered card takes its free last answer; sieges can't be bought off; the town-events opt-out leaves parleys on; a kept truce is told when the horn would have gone, and a broken one shows by the horn, with his words when his band is seen.
- **He speaks up** in a note at the side (9 s, click to close): first met (a parley, his band, or his stronghold coming into view), his band seen, a truce broken or kept, after a raid won or lost, and when he falls.

## Where things are
- `src/sim/parley.ts`: `stepParley`, `drawParley`, `parleyChoices`, `chooseParley`, `truceHolds`, `truceRisk`. `src/sim/lordWord.ts`: `freshParley`, `meet`, `speak`. `config.ts`: `PARLEY`. State: `SimState.parley`.
- Hooks: `raids.ts` `stepSchedule`, `spotted`, `endRaid`; `warlords.ts` `nextPlan` (`parley.mark`), `holdFell`; `economy.ts` `stepEconomy`; `bot.ts` `choosing`; `townEvents.ts` `openTo`, `payFor`, `quiet` are shared.
- `src/ui/lordWords.ts`: every line said. `paperFaces.ts`: the ten faces. `paper.ts`: the paper, border and buttons (**start here in 10**). `parleyCard.ts`, `parleyCard.css`: tag, card, your ruler's answer, the note.
- Dev hook: `__lanternfall.parley('demand' | 'threat' | 'truce')`, `.lordSays('widow', 'won')`.

## Result (2026-12-23)
Everything in the row is in, plus the six rulers' faces. Save version 42, so older saves are refused.

**During the build the owner asked:** "Fix the word spacing on the parleys and make it sound not so ai" and "On the hammer there is too much spacing underneath". Every line was rewritten as plain speech, the words keep clear of the face, and the answers follow the words at one distance, so the card is as tall as its words need.

**Checked:** `npm test`, typecheck and build pass (parley tests: every kind and answer, odds over 300 rolls, 1.5 to 2.5 a year over 12 seeds and 5 years, none in a raid, same seed same parleys). After the full run only wording and the card's CSS changed; the two test files that cover them, typecheck and build ran again. In headless Chrome on the production build: tag, all four cards, the pause, "Think again" page, a truce sent, the note, 1024×600 and 700 wide. Pictures: `milestones/9s-shots/`.

**Known and left:**
- The odds and prices are first guesses; 9l tunes them. No bot-town or balance runs.
- The town-event card keeps its old look until 10.
- Not checked: frame time at 4x slowdown, first person on screen (`B`), a real raid's words played out on screen (tests only). No sound.
- `src/sim/bot.ts` (`choosing`) and `GAME_DESIGN.md` may conflict with 9k's branch: merge 9k's main in, and run the full tests again, before merging this.

**Owner playtest:** do you know the four apart, and does an answer matter?

## For 9l: 9k didn't test this (owner, 2026-12-23)
9k ran on a game without parleys, so its results say nothing about them. Check:
- Whole bot games with parleys on, each difficulty: how many come a year, which answers the bot takes, and whether raids skipped by paying or a truce make the game too easy (`stats.town` counts them as `demand 0`, `truce 1` and so on).
- Prices (`PARLEY.each`) against what a town has in years 1, 3 and 5; the odds in `bluffs` and `breaks`; `smaller` and `bigger`.
- Paying for demands and truces one after another: can a rich town go a year with no raid?
- Parleys and town events together: too many cards?
- On screen in a real raid: his note when the band is seen, after a win and a loss, when a truce is kept or broken, when he falls. `B` in first person. Frame time at 4x CPU slowdown with a card and a note up.

## Merging with 9k
Only once 9k is in main, and with the owner's OK: `git fetch`, merge `origin/main` into this branch, run `npm test`, typecheck and build, then merge. Tribute is no longer a town event (`'tribute'` and `town.angry` are gone), so anything new in 9k that names them must use `parley.ts`.

# 34: Warlords in person: body, duel and dungeon

Row in `GAME_DESIGN.md`. Branch `m34-warlords-body`. Opus 5.6, medium effort. PC only (models, feel), after 33, on its own. Likely two sessions: the four bodies and the duel, then the paper dungeon.

## The owner asked for
On 2026-12-27: "Do the full version, make sure it's not too easy, and have him in a dungeon with the paper art. If you hold them too long they escape."

## Scope
1. **A look and a weapon of his own for each of the four,** matching his 9s portrait, easy to find in a crowd from above and as the general.
2. **A hard duel.** 33 gave him health, a heavier blow and no stagger from light blows; he still fights with a raider's one swing.
3. **The card in cut paper** when he is taken: ransom, dungeon or truce.
4. **The dungeon in cut paper:** him behind bars, how long he has been there, the signs that he will escape, and the choice to ransom or free him. It replaces 33's plain panel.

## Open questions (ask first, recommended answer first)
1. **How do the bodies get made?** A: from the cast the game has, with gear built in code (helmet, cloak, weapon), as the raiders are. B: new CC0 models (asks before any download).
2. **What makes the duel hard?** A: two attacks you can tell apart: a quick one to block and a heavy one that breaks a guard, so you must step aside. B: one attack, only faster and harder. C: a different way to fight for each of the four (the most work).
3. **Does the Red Rider fight on horseback?** A: yes, in his raids; on foot in his stronghold. B: on foot everywhere.
4. **How do you get to the dungeon?** A: a button on the main building's panel while somebody is held, and the card opens by itself once, when he is taken. B: only the button.

Show a sample of the dungeon page with one warlord before drawing all four.

## Where things are
- **The rules (33):** `src/sim/chiefs.ts`: `chiefOf` (is this unit a warlord), `prisoners`, `prisonerProblem`, `ransomLord`, `freeLord`, `freedRisk`, `stepChiefs`. State: `Warlord` in `types.ts` (`at`, `unit`, `guards`, `since`, `dungeon`, `signs` 0 to 2, `until`). Numbers: `CHIEF` in `config.ts`. Commands: `lordRansom`, `lordFree`.
- **His fight with the general:** `src/sim/general.ts`: `raiderVsGeneral` (wind-up, reach), `hitGeneral` (`CHIEF.duel`), `hurt` (stagger). Numbers: `RAIDER_MELEE`. `tools/duel-check.ts` plays a scripted man against raiders.
- **33's plain card:** `src/ui/prisonerPanel.ts`, words in `prisonerLines` (`src/ui/siegeWords.ts`).
- **The paper:** `src/ui/paperFaces.ts` (the four faces), `src/ui/parleyCard.ts` (his card), `src/ui/lordWords.ts` (`VOICES`), and the opening's paper pictures (27).
- **His banner:** `bearers` in `src/render/bannerView.ts` puts it on his back.
- He is a unit of kind `raider`, role `axe`: `src/render/unitView.ts` draws him as one.

## Notes
- What he says when taken or let go has no words yet: `speak` keeps quiet for a man in the dungeon.
- A speech card covers the top of the side panels for a few seconds in a small window.

## Out of scope
New rules for holding him, new warlords, sound.

## Done when
- The hold and clipping checks on the four only; one picture sheet beside their portraits; pictures of the dungeon with each of the four.
- `npm test`, typecheck and build once at the end; the state hash, save and purity tests.
- `milestones/35-*.md` written, with its questions.
- **Owner playtest:** find the Hammer in his own raid, take him down, and visit him in the dungeon. Was the duel hard enough?

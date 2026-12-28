# 34: Warlords in person: body, duel and dungeon

Row in `GAME_DESIGN.md`. Branch `m34-warlords-body`. Opus 5.6, medium effort. PC only (models, feel), after 33, on its own. Likely two sessions: the four bodies and the duel, then the paper dungeon.

## The owner asked for
On 2026-12-27: "Do the full version, make sure it's not too easy, and have him in a dungeon with the paper art. If you hold them too long they escape."

## Scope
1. **A look and a weapon of his own for each of the four,** matching his 9s portrait, easy to find in a crowd from above and as the general.
2. **A hard duel.** 33 gave him health, a heavier blow and no stagger from light blows; he still fights with a raider's one swing.
3. **The card in cut paper** when he is taken: ransom, dungeon or truce.
4. **The dungeon in cut paper:** him behind bars, how long he has been there, the signs that he will escape, and the choice to ransom or free him. It replaces 33's plain panel.

## Answered (owner, 2026-12-27)
- **Looks:** "Set A: tools of terror": built in code from the cast. Torchman: wild red hair, soot mask, long iron fire-brand. Grey Widow: dark hood, white hair, moon-bladed glaive. Hammer: iron cap, nose bar, shoulder plates, two-handed hammer. Red Rider: red cap with a gold horsetail, long moustaches, sabre, round shield.
- **Duel:** "Two blows, one twist each": a quick one you block, a slow heavy one that breaks the guard, so you step aside and hit him while he recovers. Widow far reach, Hammer slow and brutal, Rider quick, the Torchman's fire burns through a block a little.
- **Red Rider:** "Mounted in raids": on foot in his stronghold; at half health he is thrown and finishes on foot.
- **Finding him:** "Bigger, in his colours": about 15% taller, his flag's colours, nothing drawn over the world.
- **The dungeon page (4A):** the card opens by itself once, when he is taken; after that a button on the main building's panel while somebody is held.
- **Sample page** (the Hammer in his cell): "Do it, I like this".

## Session 1: built 2026-12-27 (looks, weapons, duel)
- **The four bodies** (4200 triangles near, 960 far) and the Rider in the saddle; 1.4 MB in all, loaded only once a warlord can be met. No downloads. Pictures: `34-shots/looks.jpg` (beside the portraits), `34-shots/duel.jpg` (in the game).
- **The duel** (`src/sim/duel.ts`, numbers in `DUEL`). His guard takes three quarters of a blade's damage; it is down just after his own blow, while he is open (a heavy blow that missed) and when he staggers. Light blows no longer hold him in a stagger.
- **`duel-check --lords`, sword, 16 fights each.** A player who blocks the quick blow and steps round the heavy one wins 15 (Torchman), 16 (Widow), 14 (Hammer), 16 (Rider), with 90, 76, 56, 86 health left, in 10 to 12 s. Only blocking: 0 of 16. Only striking: 0 of 16. The Widow with two guards beside her: 6 of 8.
- **With a bought weapon mashing can work:** the mace beats the Torchman and the Rider 7 of 8 by striking alone, the axe the Widow 6 of 8; the Hammer never. Left as it is.
- Against ordinary axemen the general is still worth 5.
- **Clipping, the four only:** no jumps; shafts and skirts cross 5 to 11 cm in some swings, long weapons dip 6 to 20 cm into the ground when he falls. Left.
- **Found on the way:** the loader turned the Red Rider's red into the town's crest colour (it does that for the general's crimson). Raiders are now left out (`townsOwn` in `crowd.ts`).
- **Not checked:** how it feels with a real mouse, the Rider's fight from the saddle beyond pictures, frame time (at most four more bodies on screen).
- **Owner playtest:** find the Hammer in his own raid and take him down. Can you tell the two blows apart in time? Was it hard enough?

## Session 2: built 2026-12-27 (the card and the dungeon)
- **The day he is taken:** a paper page opens by itself once: he stands bound before the gate, his weapon in the grass; ransom, keep him in the dungeon, or free him. It waits until the raid is over and you are out of first person, because nobody can come for him before that and it pauses the game. Without a manor it says you have a day.
- **The dungeon:** a button on the main building's panel for each warlord you hold, with "(scratches)" or "(bars loose)". Behind bars: a stroke on the wall for each day, scratches and grit round a bar, then the bar bent out of its socket. Four lines of his own for each of the four.
- 33's plain panel is gone. Nothing under `src/sim/` changed.
- **Checked in the game (dev build):** opens once, not in first person; Escape and "Back to town"; ransom pays; both choices are off while a raid is on, and it says why; 1280x800, 1366x657, 900x800. `npm test`, typecheck and build pass. Pictures: `34-shots/dungeon.png` (`tools/dungeon-shots.ts`).
- **Not checked:** a warlord really beaten in play and then the page (the test put him in the dungeon by hand); the slide-in of the picture (the browser pane doesn't run animations); a slow laptop, where the picture (0.4 s to draw here) shows a little after the words.
- **A town just opened** doesn't show the page again for a warlord it already holds; the button is there.

## Open questions (1 to 3 are answered above)
1. **How do the bodies get made?** A: from the cast the game has, with gear built in code (helmet, cloak, weapon), as the raiders are. B: new CC0 models (asks before any download).
2. **What makes the duel hard?** A: two attacks you can tell apart: a quick one to block and a heavy one that breaks a guard, so you must step aside. B: one attack, only faster and harder. C: a different way to fight for each of the four (the most work).
3. **Does the Red Rider fight on horseback?** A: yes, in his raids; on foot in his stronghold. B: on foot everywhere.
4. **How do you get to the dungeon?** A: a button on the main building's panel while somebody is held, and the card opens by itself once, when he is taken. B: only the button.

Show a sample of the dungeon page with one warlord before drawing all four.

## Where things are
- **The rules (33):** `src/sim/chiefs.ts`: `chiefOf` (is this unit a warlord), `prisoners`, `prisonerProblem`, `ransomLord`, `freeLord`, `freedRisk`, `stepChiefs`. State: `Warlord` in `types.ts` (`at`, `unit`, `guards`, `since`, `dungeon`, `signs` 0 to 2, `until`). Numbers: `CHIEF` in `config.ts`. Commands: `lordRansom`, `lordFree`.
- **His fight with the general:** `src/sim/general.ts`: `raiderVsGeneral` (wind-up, reach), `hitGeneral` (`CHIEF.duel`), `hurt` (stagger). Numbers: `RAIDER_MELEE`. `tools/duel-check.ts` plays a scripted man against raiders.
- **The pages (34):** `src/ui/dungeonCard.ts` (`mountDungeonCard`, `scene`), `dungeonArt.ts` (`gateSvg`, `cellSvg`), words in `prisonerLines` (`src/ui/siegeWords.ts`) and `VOICES[id].held` (`lordWords.ts`); the button: `cells` in `buildingPanel.ts`.
- **The paper:** `src/ui/paperFaces.ts` (the four faces), `src/ui/parleyCard.ts` (his card), `src/ui/lordWords.ts` (`VOICES`), and the opening's paper pictures (27).
- **His banner:** `bearers` in `src/render/bannerView.ts` puts it on his back.
- **The duel (34):** `src/sim/duel.ts`: `pick`, `pastGuard`, `lordVsGeneral`; `hitGeneral` and `hurt` in `general.ts`; `unhorse` in `chiefs.ts`. State: `Warlord.blow`, `blows`, `ax`, `az`, `open`.
- **His body (34):** `tools/people/army/lords.ts` (`dressLord`), weapons in `weapons.ts`, the `heavy` clip in `clips.ts` (`chop`), `LORD_BODIES`, `HEAVY`, `clipsOf` in `src/data/armyClips.ts`; the Rider in the saddle: `lordRider` in `rider.ts`, `LORD_RIDER` in `src/data/riders.ts`. Pictures: `tools/lord-shots.ts`.
- **Drawn (34):** `src/render/unitView.ts`: `lordOf`, `lordLooks`, `riderLook`, `duels` (his blows, his fall, his guard), `lordHorse`.
- He is a unit of kind `raider`, role `axe` (`rider` while the Red Rider is mounted).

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

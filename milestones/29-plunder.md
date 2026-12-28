# 29: Plunder and captives

Row in `GAME_DESIGN.md`. Branch `m29-plunder`. Opus 5.6, medium effort. Either Duet or the PC, after 28 and 26, on its own (33 comes next in the same files). From the reviewers' F2 (`milestones/23-three-reviewers.md`). Ends with **one small check of the raids**, for 28 and 29 together.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: F2. "The raiders turn back for the wild with their plunder", but nothing is taken: a raid either breaks buildings or it costs nothing.

## Scope
1. **They take goods.** Raiders who get into a storehouse load up: each man who goes in comes out with a sack, and the stores are that much poorer at once.
2. **They take people.** One or two villagers caught outdoors are led away, never more than two a raid. Whoever is indoors is safe.
3. **Kill the carrier and you get it back.** A sack lies where he fell until a villager brings it in; a captive runs home.
4. **What gets away waits in a named camp:** the warlord's stronghold, or the camp nearest to where they left. The camp's card says what is in it ("Held here: Anna, 40 grain").
5. **Storm the camp and it is yours again:** the people walk home, the goods go to the stores.
6. **One small check:** Normal towns are lost about as often as before 28 and 29; if not, the numbers go down.

## Answered (owner, 2026-12-27): "A, b, c, A"
1. **A:** one saved town in each of 12 lands, each played on through the same raid before and after 28 and 29.
2. **B:** 10 for each man who reaches a storehouse, **up to half** of any one good (not a fifth).
3. **C:** captives wait as long as the camp stands, **and you can also buy them back**, as the general can be.
4. **A:** they grab on their way out; a beaten band that runs takes nothing.

## The questions as asked (recommended answer first)
1. **How many games may the raid check play?** A: one saved town in each of 12 lands, each played on through the same raid before and after 28 and 29: about 24 raids, some minutes. B: 24 whole games of two years, half an hour or more. C: none: you play it and say.
2. **How much can one raid carry off?** A: what the men who reach a storehouse can carry, 10 each, never more than a fifth of any one good. B: the same, up to half. C: only gold and weapons, never food or wood.
3. **What happens to people nobody frees?** A: they wait in the camp for as long as it stands, and cost you nothing but their hands. B: they wait one year, then they are gone for good. C: you can also buy them back, as the general can be bought back now.
4. **When do raiders grab people and goods?** A: on their way out, once they have taken what they came for or are breaking off; a beaten band that runs takes nothing. B: the moment they are inside, and those men then leave the fight. C: only the warlords' bands do it, never the first small raids of the wild.

Why A each time. 1: the same town before and after shows a difference with few games, and whole games mostly show luck. 2: it stings, and one raid can't starve a town. 3: a rescue you can plan for, without a clock on somebody's life. 4: a raid you beat costs nothing, and a raid you lose always does.

## Settled here (not asked)
- **Goods and people are counted once, wherever they are:** in the stores, on a man's back, on the ground, in a camp. A test adds them up on every tick of a raid.
- **A captive is still one of your villagers** (same id, name and home), away like the general when he is held: no food, no work, no votes on mood, and his bed is kept.
- **The general is never taken this way.** He has his own rule (9), and the two men who carry him carry nothing else.
- **Riders** carry goods, not people.
- **The Red Rider** plunders outside the walls already: his men take from the workplace they broke, instead of only burning it.
- **A siege** takes goods and people only if it wins its way in and leaves again, which it hardly does; no new rule for it.
- **What lies on the ground** stays until a villager brings it in: a sack outside the walls is meant to be fetched.
- **No camp stands any more:** they take nothing home; what they carry is dropped at the edge of the valley.
- **Raider sacks and led captives are drawn;** 📷 both, and the camp's card.

## Where things are
Read with `tools/outline.ts`.
- **The rules:** `src/sim/plunder.ts`. `grabBrain` (what a man of a leaving band does before he turns for home: `pickPerson`, then `pickStore`), `sackWork` (a pillaged workplace), `stepPlunder` (captives walk behind their man, slip free when he falls), `dropSack`, `gotHome` (into the camp), `freeHoard` (the camp fell), `freedomPrice`, `buyBackProblem`, `buyBack`, `pickSack` and `takeSack` (villagers fetch it), `heldAt`, `listed`. Numbers: `PLUNDER` in `config.ts`.
- **State:** `SimState.plunder` (`captives`, `sacks`, `hoards`) and `Raid.haul` (what the town had when they began, and what they took), in `types.ts`. A captive's unit is out of `s.units` and inside his `Captive`.
- **Called from:** `units.ts` and `raiderTactics.ts` (the band), `raids.ts` (`goHome`, `endRaid`), `territory.ts` (camp cleared), `economy.ts` and `logs.ts` (beds kept, sacks fetched), `sim.ts` (`stepPlunder`, the `buyBack` command).
- **Names:** `src/data/villagers.ts` (`villagerName`, from the unit's id); the bodies moved there from `villagerLooks.ts`, so the sim and the drawing agree.
- **Drawn:** `src/render/plunderView.ts` (sacks, ropes, heaps), `lootParts` and `sackParts` in `haulModels.ts`; `unitView.ts` draws the captives' bodies.
- **Words and buttons:** `campWords` and `heldLines` in `src/ui/siegeWords.ts`, `src/ui/plunderPanel.ts`, "Plunder" in `helpWords.ts`.
- **The check:** `tools/plunder-check.ts`.

## Notes
- **28 left its balance for this check.** What it changed: lost workplaces stop; bands of the wild and warlords start further out (on 20 lands up to 0.8 of a day's march earlier, half of them 0.3 or less), so towers and squads outside see them sooner; the horn blows earlier by the same time.
- An outpost is not a storehouse: a band that only burns an outpost carries nothing. Its "plunder" message needs other words then.
- Losing a villager to a camp must not end the game by the back door: check the rule for a town without people.
- 32 lets two camps come from two sides: two raids tied by `Raid.twin`. Two captives a raid means two for the pair.
- `SIM_VERSION` went from 54 to 55; the step is in `migrate.ts`.
- 33 has warlords in person next, in the same files: put new rules in a file of their own (`src/sim/plunder.ts`), as 28 did with `lostLand.ts`.

## Out of scope
Warlords in person (33), new camps, bandits living in lost land, raids aiming at storehouses first, a report after the battle (owner, 2026-12-21), tuning beyond the one check.

## Done when
- Tests: goods and people counted once at every step; the carrier killed gives it back; no more than two people a raid; a camp holds what got away and gives it back when it falls; answers 2 to 4; an old save opens; same-seed, save and purity.
- The check of question 1, once, with its numbers in this file.
- `npm test`, typecheck and build once at the end.
- 📷 A raider with a sack, a villager led away, the camp's card.
- `milestones/33-warlords-rules.md` brought up to date where this changed its files.
- **Owner playtest:** chase down a thief, then free someone from a camp.

## Result
Built as answered. Save version 55; saves from 45 on still open.
- **Sacks:** a band that has what it came for, or gives up unbeaten, loads up on its way out: 10 a man at a storehouse or granary he can walk into, up to half of any one good. It leaves your stores at once and shows on his back. Kill him and it lies there until a villager fetches it.
- **People:** a man who sees a villager outdoors within reach ties them up and walks them off on a rope, two a raid at most. If he falls they run home.
- **The camp:** what gets away waits at the warlord's stronghold, or at the camp nearest to where they left, and the raid's last message names it. The camp's hover says "Held here: 10 barley, 10 wheat, Ysolt and Osbert"; while people are held, a panel offers to buy the first one back and to show the camp. Storming it frees everyone and brings the goods home.

**Settled while building (not asked):**
- **The price for one person** is a third of the general's ransom: 10 gold and 5 food in year one, 15 and 8 in year two. One at a time, and not while a raid is on.
- **"Up to half"** is counted per raid from what the town had when the taking began, and a siege's two camps share one count of goods and of people.
- **Safe:** gold, what lies in the main building, and a storehouse behind a wall that still stands. Milk is never taken.
- **A pillaged workplace** gives two of the men a sack of what it makes.
- **Riders** carry goods, not people. The two men who carry the general carry nothing else.
- **A town with only its first four people loses nobody.**
- **No camp left:** it is all dropped at the edge of the valley. What has no room in your stores when a camp falls lies there to be fetched.
- **Villagers have names now,** so a message can say who was taken.

**The raid check** (`tools/plunder-check.ts`, Normal, 12 lands, the same town and raid before 28 and 29 and after):

| Raid | | Towns lost | Buildings lost | Villagers killed | Carried off |
|---|---|---|---|---|---|
| Year 2, 17 men (the check asked for) | before | 0 of 12 | 35 | 20 | |
| | after | 0 of 12 | 35 | 27 | 40 goods in one land (12% of its stores' worth), nobody led away |
| Year 3, 21 men (a second look) | before | 0 of 12 | 60 | 76 | |
| | after | 0 of 12 | 46 | 80 | 67 goods in one land (8%), nobody led away |

- **No number was lowered:** no town was lost either way, and losses are close enough to be chance. The 7 villagers more in year 2 are not the plunder's doing: with it switched off the same four lands lost the same people. The likely reason is 28's changed march (not proven).
- **Half of a good is not too harsh here,** because most bands break first, and a beaten band takes nothing. Larger hauls did happen in the raids before these: 165 goods once, 83 once.
- **Nobody was ever led away in these games.** When a band is near everyone goes indoors, so by the time it leaves hardly anyone is outside. The rule works (tests, and the staged scene in the pictures), but it will be rare. If the owner wants it to happen more: a villager caught in the open during the raid could be tied up and led off when the band leaves, instead of being killed. Not built, because it changes answer 4.

**Pictures** in `29-shots/`: the real game (headless Chromium, production build, software 3D, 1280×800, low graphics), in a bot town where the raid was set up by script. The look found one thing, fixed: the ropes ended in thin air. In the same browser one captive was bought back with the panel's button.

**Checked:** the whole test run (899 of 900 pass), types and build. Only `viewModel` ("generalGear.ts is what its builder makes") fails, as it does on `main` on Duet's machine. 18 of the tests are new (`test/plunder.test.ts`).

**Not checked:** frame time, a real graphics card, a whole raid from horn to end in the browser, storming a camp with captives in the browser (tests only).

**Owner playtest:** chase down a thief, then free someone from a camp. Also: do raiders walking off with half a good feel fair, and is a third of the ransom the right price for one person?

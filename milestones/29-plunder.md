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
4. **A:** they grab on their way out; a beaten band that runs takes nothing. **Changed for people on 2026-12-28,** after the first check showed that nobody was ever caught: "Change then merge, they kill some and capture others", then "They kill the men and capture the women unless that’s unbalanced". Goods are still taken only on the way out.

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
- **Riders** carry goods, not people, on their way out (see the Result for what they do in the fight).
- **The Red Rider** plunders outside the walls already: his men take from the workplace they broke, instead of only burning it.
- **A siege** takes goods and people only if it wins its way in and leaves again, which it hardly does; no new rule for it.
- **What lies on the ground** stays until a villager brings it in: a sack outside the walls is meant to be fetched.
- **No camp stands any more:** they take nothing home; what they carry is dropped at the edge of the valley.
- **Raider sacks and led captives are drawn;** 📷 both, and the camp's card.

## Where things are
Read with `tools/outline.ts`.
- **The rules:** `src/sim/plunder.ts`. `catchBrain` (a man on foot in the fight, after a villager in the open), `dealWith` (kill, tie up or leave be), `tieUp`, `fetchTied` (back to her when the band leaves), `grabBrain` (what a man of a leaving band does before he turns for home: `pickPerson`, then `pickStore`), `sackWork` (a pillaged workplace), `stepPlunder` (captives walk behind their man, slip free when he falls), `dropSack`, `gotHome` (into the camp), `freeHoard` (the camp fell), `freedomPrice`, `buyBackProblem`, `buyBack`, `pickSack` and `takeSack` (villagers fetch it), `heldAt`, `listed`. Numbers: `PLUNDER` in `config.ts`.
- **State:** `SimState.plunder` (`captives`, `sacks`, `hoards`) and `Raid.haul` (what the town had when they began, and what they took), in `types.ts`. A captive's unit is out of `s.units` and inside his `Captive`.
- **Called from:** `units.ts` and `raiderTactics.ts` (the band), `raids.ts` (`goHome`, `endRaid`), `territory.ts` (camp cleared), `economy.ts` and `logs.ts` (beds kept, sacks fetched), `sim.ts` (`stepPlunder`, the `buyBack` command).
- **Names:** `src/data/villagers.ts` (`villagerName`, from the unit's id); the bodies moved there from `villagerLooks.ts`, so the sim and the drawing agree.
- **Drawn:** `src/render/plunderView.ts` (sacks, ropes, heaps), `lootParts`, `sackParts` and `coilParts` (the rope round somebody tied up) in `haulModels.ts`; `unitView.ts` draws the captives' bodies.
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
- **People:** raiders who meet villagers in the open during the raid, or on their way out, kill the men and tie up the women, two a raid at most. A woman tied up in the fight stays where she was caught, crouching with a rope round her; when the band leaves, the man who tied her comes back and walks her off.
- **How she gets free:** bring down the man who did it, break the band, or get the general or a soldier to her before they leave. She is also free if he can't get back to her within 40 seconds.
- **The camp:** what gets away waits at the warlord's stronghold, or at the camp nearest to where they left, and the raid's last message names it. The camp's hover says "Held here: 10 barley, 10 wheat, Ysolt and Osbert"; while people are held, a panel offers to buy the first one back and to show the camp. Storming it frees everyone and brings the goods home.

**Settled while building (not asked):**
- **The price for one person** is a third of the general's ransom: 10 gold and 5 food in year one, 15 and 8 in year two. One at a time, and not while a raid is on.
- **"Up to half"** is counted per raid from what the town had when the taking began, and a siege's two camps share one count of goods and of people.
- **Safe:** gold, what lies in the main building, and a storehouse behind a wall that still stands. Milk is never taken.
- **A pillaged workplace** gives two of the men a sack of what it makes.
- **Once two are tied up, raiders let any other woman go** and carry on. Killing her instead would make the cap a punishment.
- **Nobody guards her.** Her captor fights on, so a band is not weaker for having caught somebody, and there is a rescue to try.
- **Men on foot (axes and torches) go for villagers within 8 m that they can run to;** before, only riders did. Bowmen, slingers and the crews of a siege don't.
- **Riders** kill and tie up while they plunder outside the walls, as they cut people down before. On the way out they carry goods and only the woman they tied up themselves. The two men who carry the general carry nothing else.
- **A town with only its first four people loses nobody to men on foot.** Riders could always cut a man down there, and still can; no woman is taken.
- **No camp left:** it is all dropped at the edge of the valley. What has no room in your stores when a camp falls lies there to be fetched.
- **Villagers have names now,** so a message can say who was taken.

**The raid check** (`tools/plunder-check.ts`, Normal, 12 lands, the same town and raid before 28 and 29 and after):

| Raid | | Towns lost | Buildings lost | Villagers killed | Women caught | Led away | Freed | Carried off |
|---|---|---|---|---|---|---|---|---|
| Year 2, 17 men (the check asked for) | before | 0 of 12 | 36 | 4 | | | | |
| | after | 0 of 12 | 35 | 8 | 4 | 0 | 4 | 30 goods in one land (10% of its stores' worth) |
| Year 3, 21 men (a second look) | before | 0 of 12 | 47 | 20 | | | | |
| | after | 0 of 12 | 43 | 16 | 2 | 0 | 2 | 99 goods in two lands (6% and 16%) |

- **Men killed and women tied up is not unbalanced,** so it stayed: 24 villagers killed before and 24 after over both raids, no town lost, no town short of men or of women a day later (year 2: 133 men to 128, 118 women to 123; year 3: 176 to 193, 156 to 173; newcomers count). Whether somebody is a man or a woman changes no rule in the game, only how they look, so a shortage of either costs nothing by itself.
- **The winter sieges, looked at apart** (each land's siege of year 1 and of year 2, from the moment it came, both ways): year 1, 1 killed before and 1 after; year 2, 31 before and 39 after, with 59 buildings lost before and 42 after. No town lost. So a second year's siege costs a few more men; three of the twelve lands lost three more each. Left as it is.
- **Women are caught now, but in these games none was led off:** 17 caught in 48 raids and sieges, 17 freed. The bot's towers shot the captor before the band left, or the band broke. In an early town with little defence, played for a test, the Red Rider's band did get away with two.
- **No number was lowered.**
- **The first version of this table counted wrong.** It gave 20 and 27 killed in year 2 and 76 and 80 in year 3, because it counted everyone who left the list of villagers: people who enlisted, went scouting, died of fever or moved away too. The tool now counts only the dead, and lists the others apart.

**Pictures** in `29-shots/` (the two of a woman tied up are from a bot town's own raid, not staged; the hour was set to noon to see her): the real game (headless Chromium, production build, software 3D, 1280×800, low graphics), in a bot town where the raid was set up by script. The look found one thing, fixed: the ropes ended in thin air. In the same browser one captive was bought back with the panel's button.

**Checked:** the whole test run (903 of 904 pass), types and build. Only `viewModel` ("generalGear.ts is what its builder makes") fails, as it does on `main` on Duet's machine. 22 of the tests are new (`test/plunder.test.ts`). One older test changed: "the bot mayor builds up a full house" (`upgrades.test.ts`) now plays without raids, because a siege cut down four men in its small town and the bot asked three days after the test's deadline.

**Not checked:** frame time, a real graphics card, a whole raid from horn to end in the browser, storming a camp with captives in the browser (tests only).

**Owner playtest:** chase down a thief, then free someone from a camp. Also: do raiders walking off with half a good feel fair, and is a third of the ransom the right price for one person?

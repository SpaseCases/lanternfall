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
- **Going home:** `src/sim/raids.ts`: `stepRaids` (target fallen: `leaving`, "turn back for the wild with their plunder"), `goHome` (off the map; calls `gotAway` in `capture.ts`), `endRaid` (spoils, and `got`: they left with what they came for). Since 28 a band is `near` or not, and `raid.due` is its hour.
- **What they go for:** `src/sim/raiderTactics.ts`: `LOOT`, `pickLoot`, `pillage` (riders: workers caught outside, then the torch), `plunder` (the Red Rider), `stepBand` (when a band breaks), `retarget`.
- **Two men carrying a man:** `src/sim/capture.ts`: `stepCaptive`, `bearerBrain`, `gotAway`, `deliver`, `drop`, `freeFrom` (the camp fell), `CAPTURE` in `config.ts`. One man leads a villager, so take its paths and its way of ending, not its pairs.
- **What a storehouse holds:** `burnDown` in `src/sim/fire.ts` works out one storehouse's share of each good (`storeRoom(b) / capacity(s, r)`); split that off and use it here too. `addToStores` in `economy.ts` puts goods back.
- **Goods on the ground:** `s.logs` and `fetchesFrom` (20) are the pattern: hauling them in is a villager's job already.
- **Camps:** `src/sim/territory.ts` (`RegionState.camp`, cleared), `src/sim/warlords.ts` (`holdFell`, `campLord`); the card's words: `campWords` in `src/ui/siegeWords.ts`.
- **Who is outdoors:** `indoors` in `src/sim/home.ts`; `raidOn` in `sim.ts` sends them in (since 28 only once a band is near or its hour has come).
- **The check:** `tools/two-camps-check.ts` plays one town up to a raid, then goes on twice from the same state. For "before", 28 and 29 need a switch in the tool, not in the game: the old start is `RAID_APPROACH` from the end of the path.

## Notes
- **28 left its balance for this check.** What it changed: lost workplaces stop; bands of the wild and warlords start further out (on 20 lands up to 0.8 of a day's march earlier, half of them 0.3 or less), so towers and squads outside see them sooner; the horn blows earlier by the same time.
- An outpost is not a storehouse: a band that only burns an outpost carries nothing. Its "plunder" message needs other words then.
- Losing a villager to a camp must not end the game by the back door: check the rule for a town without people.
- 32 lets two camps come from two sides: two raids tied by `Raid.twin`. Two captives a raid means two for the pair.
- `SIM_VERSION` is 53 after 28 and 54 after 26.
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

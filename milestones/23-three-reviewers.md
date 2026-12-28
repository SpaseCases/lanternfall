# 23: Three Claude reviewers

Row in `GAME_DESIGN.md`. Run 2026-12-27 on the PC, on the production build of `63ee38c` (13b). Three fresh reviewers (Opus 5.6, high effort) played in separate browsers and didn't see each other's lists. No code changed. **Milestones 24 to 35 come from this file: read the entries your milestone names.**

"Played" = a reviewer saw it. "Read" = found in the code. "Confirmed" = the planning session read the same code and agrees.

## Quality of life
- **Q1, workers per building → 25.** No workplace panel says how many work there or lets you choose. Farms fill first, brewery, tavern and church last. "The church has no priest: free a villager" showed beside "32 free"; the real control is Free hands in the Stores sheet. Confirmed: the `staff` command exists (`src/sim/sim.ts`), used only by the engine panel (`src/main.ts`) and the bot. `b.staff` is an upper limit: lowering it works today, but + can't pull people from a kind earlier in `JOB_ORDER` (`assignJobs`, `src/sim/economy.ts`).
- **Q2, what is stuck → 25.** A first woodcutter ran out of trees within a day and kept both workers; the 5-second message didn't say which one. Confirmed: `slots` in `economy.ts` frees the workers of a spent quarry or mine, not of a woodcutter. Every building keeps its reason in `note`.
- **Q3, messages → 26.** At most 4 messages, 5 seconds each, no list to go back to. A 100-man raid gave about 24 in 15 seconds. Read: `say` in `src/ui/hud.ts`; events carry no position.
- **Q4, demolish → 25.** One click on a finished house: half its price back, one person homeless, no question, and the tool stays on. Confirmed: `demolish` in `src/sim/build.ts`. Unfinished sites give everything back already.
- **Q5, upgrade many houses → 25.** 42 huts, two clicks each. Read: the panel sends one `upgrade` command per building.
- **Q6, day of the season → 24.** The clock says "Spring, year 1"; seasons last 3 days (`DAYS_PER_SEASON`). No message when a season changes. Confirmed: `src/ui/hud.ts`.
- **Q7, build tabs and Esc → 24.** The Walls tab sat at x = 437, 494, 609 or 676 depending on the open tab. Esc opens the pause menu over an open Stores or Happiness panel. Confirmed (Esc): the key handler in `src/main.ts`.
- **Q8, a way home → 24.** N jumps to the raiders; nothing jumps back.

## More fun
- **F1, warlords in person → 33 and 34.** They exist only as cards: the Hammer's raid was 11 nameless men and a flag, and his stronghold held no Hammer. Read: `holdFell` and `lordOfRaid` in `src/sim/warlords.ts`, `lordMix` in `config.ts`.
- **F2, plunder and captives → 29.** "The raiders turn back for the wild with their plunder", but nothing is taken. Read: `stepRaids` and `endRaid` in `raids.ts`, pillage in `raiderTactics.ts`; the two-man carrying in `src/sim/capture.ts` can be reused.
- **F3, a fight at the start:** became the owner's cutscene → 27. The first raid comes on day 6 at 11:00, about 25 minutes in at 1×.
- **F4, a different siege each winter:** only the two camps → 32. Every siege is one camp on one side that assaults the next morning. Read: `SIEGE`, `raidPlan`, `siegeForce` in `config.ts`; `planEntries` in `raiderTactics.ts` skips anything "round the back".
- **F5, the night sortie → 31.** The besiegers camp for 22 hours (about 3 minutes 40 at 1×) and there is nothing for one man to do. Three blows took a catapult from 260 to 196, then he was dead in seconds (by day; not tried at night). Read: `bandBrain`, `SIEGE.guard`, `lights.ts`; his torch sets nothing alight.
- **F6, one special thing per region:** left out for now.
- **F7, the town's story → 35.** Winning a game of about three hours ends in a box with two sentences.
- **F8, house bonuses that change a rule:** left out.
- **Worth keeping:** the general alone in a breach; his capture and rescue; a storm rolling in while searching for a lost child; the parley cards.

## Anything
- **A1, the main building falls unnoticed → 24.** From first blow to fall, undefended: camp against 7 men 12.6 s, hall against 10 men 16.3 s, keep against 14 men 23.5 s, keep against 17 men 26.8 s. No message before "The keep has fallen", and the camera stays where it was. Confirmed: `damageBuilding` in `src/sim/combat.ts` reports only the fall. Also: a burning camp is called "The keep".
- **A2, demolishing an outpost ends the raid on it → 24.** A band of 25 was gone 13 ticks after the outpost was taken down. Confirmed: `stepRaids` in `raids.ts` sets `leaving` whenever the target no longer exists.
- **A3, losing land costs nothing → 28.** A mine in a lost region went on working (copper 120 to 240). Confirmed: `onRemoved` in `src/sim/territory.ts` only clears the claim. `milestones/6-regions.md` asked this and it was never answered.
- **A4, warlords' bands inside your land → 28.** The Hammer's 14 men appeared 47 m from an outpost in a town of 8 regions. With a wall ring 65 tiles out they started inside it on seeds 1 to 4; at 55 tiles, none did. Sieges always started outside. Confirmed: `approach` in `raids.ts` with `RAID_APPROACH` = 60 checks neither claims nor walls.
- **A5, the general can't find the fight → 30.** He steps out at the keep door with no compass; one raid was over 300 m away and he walks 3.4 m/s. N does nothing in first person. From above, a band on unexplored land showed as a nearly black screen.
- **A6, one fragile save → 26.** One town open in two tabs: the old tab wrote day 1 over day 4. No way to copy a town out of the browser. `milestones/10-menus-saves.md` lists two tabs as not checked.
- **A7, the first look → 27.** A new town opens at 06:00, tiny, dim and brown-gray; at 11:00 the same game is bright.

## Not tested by anyone
Sound; how fighting feels in the hand; a trackpad; a real Mac or Safari; frame rate; a full game played by hand. Later play used bot towns and skipped time. The quality-of-life reviewer took no screenshots and saw no siege.

## The owner's picks (2026-12-27)
Q1 to Q8, F1, F2, F5, F7 with a cutscene, A1 to A7, and F4's two camps. Left out: F8, F3 as a playable fight, the rest of F4, and F6 for now. Q4 is a second click, no undo. The cutscene is in cut paper. An after-battle report was wanted by two reviewers, but the owner passed on one on 2026-12-21, so it stays out.

Offered and not picked: squads that earn a name after a siege, and town events whose choice comes back a year later.

## F1, the owner's answers (2026-12-27), for 33 and 34
"Do the full version, make sure it's not too easy, and have him in a dungeon with the paper art. If you hold them too long they escape."

Still to ask at the start of 33, recommended answer first:
1. **How long can you hold him?** A: about a year, with signs from the third season on; the exact day comes from the seed. B: half a year.
2. **What happens when he escapes?** A: his next raid is bigger. B: he only goes back to raiding as before.
3. **Where is the dungeon?** A: under the main building from the manor on; before that you can only ransom or free him. B: a building of its own.
4. **How many games for the raid check?**

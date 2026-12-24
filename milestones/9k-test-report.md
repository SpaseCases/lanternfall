# 9k test report: the whole game, tested once

Built and tested 2026-12-23. **Nothing in the game changed.** Worst first. Each finding has its numbers, the likely cause and a proposed fix for 9l. "Bot" is the scripted mayor in `src/sim/bot.ts`, repaired first (see `9k-test-everything.md`); it plays sensibly, not brilliantly, and hardly uses soldiers, so read its win rates as a guide.

## The main point: make soldiers worth having

Owner, 2026-12-23: "Encourage actually having troops instead of just spamming Archer towers", and "Encourage soldiers in your note". Today a player who never trains a soldier wins every Easy and Normal game, so there's no reason to. Five changes, meant to go in together (numbers in findings 2, 3, 4 and 7):

1. **A tower needs people.** Empty, it doesn't shoot. Villagers shoot at half speed, archers at full speed and further.
2. **The hall trains one small squad,** so there are soldiers before the first winter and not only after the manor.
3. **A squad left in town defends it** without being told to.
4. **Gold buys soldiers:** hiring men gives the 800 unused gold a use.
5. **The game says so:** a hint when the first weapons come in ("enough for a squad"), and the raid warning shows how many men are coming next to how many soldiers you have.

**How 9l knows it worked:** on Normal a town with towers and no soldiers mostly loses, one with squads and a few towers wins about half its games, and the bot raises squads in most games.

## Win rates

148 whole games from camp to the end of the Great Siege in year 4 (`tools/whole-game.ts`).

| Games | Won | Target | People at the end | Buildings lost | Men in the Great Siege |
|---|---|---|---|---|---|
| Easy, 20 | **100%** | 80% | 58 | 48 | 44 |
| Normal, 20 | **100%** | 50% | 38 | 56 | 79 |
| Hard, 20 | **0%** | 20% | 7 | 16 | 128 |
| Hard, starting with 50 stone instead of 35, 20 | 50% | | 13 | 45 | 128 |
| Normal, each noble house, 8 each | 100% | | 29 to 38 | 41 to 51 | |
| Normal without raids, 20 | nobody lost | | 105 | 0 | |

With 20 games a rate is good to about ±20 points in the middle; 0% and 100% are clear enough. Charts: `9k-shots/curves-easy.jpg`, `curves-normal.jpg`, `curves-hard.jpg` (thin lines are games, the thick one their average).

## Findings, worst first

### Balance

**1. Hard can't be won.** 0 of 20. You start with 35 stone, the hall costs 40, the quarry needs a hall, and nothing pays stone before that. No Hard game ever got a hall; the stone chart is a flat line for four years. With 50 stone 10 of 20 win.
*Fix:* start Hard with at least 50 stone, or let raids and camps pay some. Then make Hard harder elsewhere, since 50 stone alone already gives 50%.

**2. Towers win the game alone.** All 40 Easy and Normal games were won, mostly with 10 to 14 towers and no soldiers, some with only 10 people in town. A tower shoots like 2.3 archers, for 30 wood, with nobody in it. The same raid on the same town, 12 seeds each:

| Defence | Keep fell, 15 raiders | Keep fell, 30 raiders | Damage, 15 / 30 |
|---|---|---|---|
| nothing | 12 of 12 | 12 of 12 | 1697 / 1629 |
| 4 towers | 0 | 0 | 326 / 975 |
| 8 towers | 0 | 0 | 96 / 455 |
| 10 archers | 0 | 0 | 543 / 887 |
| 10 pikes told to charge | 0 | 12 of 12 | 668 / 1900 |
| 10 knights told to charge | 0 | 3 of 12 | 580 / 1472 |
| 10 pikes (charging) and 10 archers | 0 | 0 | 190 / 681 |

*Fix (owner, 2026-12-23: "Encourage actually having troops instead of just spamming Archer towers"; "Should I make it so the archer towers need to be manned?"):* a tower only shoots with people in it. Two villagers shoot slowly, archers at full speed and further. Engine towers already send up a crew of two (`engines.ts`), so the way there exists.

**Tried in throwaway copies of the game** (Normal, seeds 1 to 8, whole games; two villagers a tower, at most half the town, their walk and lost work not counted):

| What-if | Won | What happened |
|---|---|---|
| As it is | 8 of 8 | |
| Towers need a crew, same speed | 8 of 8 | No real difference: a few crewed towers are enough |
| Towers need a crew, half speed | 2 of 8 | 3 fell in the first winter to 10 men, 3 in year 4 |
| The bot builds 4 towers at most and a barracks as soon as it can | 5 of 8 | All 5 towns that raised soldiers won (peak 15 to 27 men); the 3 that never did lost |

So a crew alone changes nothing; villagers must also shoot slower than archers. Then the first winter needs something early to hold it, which is finding 4. Eight games each is few: 9l measures again with the real rule.

**3. Idle soldiers don't defend the town.** With no orders a soldier only fights a raider within 3.5 m and goes 2.5 m from his place (`SQUAD.engage`, `SQUAD.leash`). Ten knights stood by while the keep fell in 9 of 12 raids; told to charge, 0 of 12.
*Fix:* a squad left in town goes for raiders near it or near a building under attack, then walks back.

**4. Soldiers come too late.** The barracks needs a manor, which 14 of 20 Normal towns reached, on day 28 on average, after two winters. The first raid comes around day 7. Weapons aren't the limit: 26 lay unused on average late in a Normal game.
*Fix:* the hall trains one small squad.

**5. Hard towns get stuck at four people.** Even with 50 stone, 9 of 20 had no hall in the first weeks: wood ran out, they stayed at 4 to 7 people for years, and all 9 lost. Part of this is the bot (it buys towers first). The ten towns that got walls all won and the ten without all lost, but walls also mark the towns that were doing well.
*Fix:* look at it again after 1 and 2; perhaps a little more wood at the start.

**6. No town under raids gets a real keep.** 1 of 40 Easy and Normal towns raised one, on day 40; without raids 6 of 20, around day 35. It costs 400 wood, 400 stone and 50 gold, and the game ends on day 47.
*Fix:* a cheaper keep, or a later siege.

**7. Gold and ale pile up; steel and gold ore are hardly seen.** Late in a Normal game: 829 gold, 353 ale, and no steel or gold ore in any town (iron in 3 of 20). Only 6 of 20 dug a mine and 1 had a smithy. Partly the bot, which trades little and goes for ore late.
*Fix:* something worth buying with gold, such as hiring soldiers (which fits 2 to 4), and ore that is worth it earlier.

**8. The Great Siege is far bigger than its number.** Base 50 on Normal, but 79 come, and 128 on Hard, because the bands of warlords you haven't beaten join in (`warlords.ts`, as designed in 8c).
*Fix:* say so on screen beforehand, and tune the base with this in mind.

**9. The noble houses are fair, but two bonuses hardly show.** No house is past the 20% limit: people at the end were Frontier +13%, River 0%, Merchant 0%, Bastion 0%, Highland −13%, Royal −15%; raids survived the same for all. With 8 games each these are within chance (one seed runs from 1 to 27 people), so Royal isn't shown to be weak. Bastion's sturdier soldiers did nothing because there were none, and Merchant's gold wasn't spent.
*Fix:* none now; look again once troops and gold matter.

### Bugs

**10. Raids may stutter.** When a wall changes, the raiders' paths are worked out again: 33 to 41 ms on average, up to 93 ms, on the PC. One frame at 60 fps is 16.7 ms, and a MacBook is slower.
*Fix:* spread the work over several frames, or only redo the part near the change.

**11. Some people sleep outdoors.** At midnight 2 or 3 villagers stood outside in 3 of 4 towns, one town's still at 3:00. Likely the drawn walker gets stuck in tight gaps (`villagerLife.ts`); the rules have them home.

**12. People walk through their own workplace.** Fishermen through the fisher's hut (3 of 4 towns, up to 1.2 m), a weaver through the weaver's, and 5 jumps and 9 steps through trees or props in seed 4. Nobody gets stuck. (`collision-check`)

**13. The build bar is too big.** 28% of the screen at 1280×800, about 40% at 1024×768, nearly everything on a phone (844×390). Milestone 10 redoes this bar.

**14. Mending spares you the wrong warlord.** One of four `lord-check` towns fails: in the open town, mending saves more against the torch lord (4.5 to 1.4) than against the rider (5.3 to 2.9), and the check expects the rider. The gate town passes, though the Widow does 7.5 there against 0.9.

### Looks (small)

**15. The war horse's armour overlaps** in a trot (10 mm), rear (13 mm) and fall (22 mm); the bridle's cheek straps by 1 to 2 mm at a gallop.
**16. The general's head jumps 8 cm** at one frame of his death.
**17. Crops, soil and fences overlap** by 2 to 17 cm in the fields; the hay rick in the byre by 8 cm. Hard to see from above.

## What passed

- Every unit test and the animal tests; typecheck; the production build.
- Clipping: every building and prop, all 12 villager bodies, all 15 army roles, pig, sheep, hen and fish.
- Fights: 18 of 18 squad fights, 12 of 12 siege layouts, all 8 siege set pieces, raids by day, night, storm and blizzard.
- Fire: 32 fires that people fought cost 2 buildings in all. Left alone a fire took 0 to 26.
- Land: all 40 maps pass every check.

- Frame rate, one reading on the production build (4× CPU slowdown, 1280×800, pixel ratio 2, this PC's graphics card): a small town 89 fps (95% of frames within 13.1 ms), the same with 80 more raiders 65 fps (19.6 ms, worst 32.5). The town had 16 people and 33 buildings, and the raiders were still marching, so a big town with a fight at its walls isn't measured. 11a and 13 do that.

## Not checked

- On screen by eye: a siege with its ram, riders pillaging, a storm raid, a robbery, a caravan at shut gates, and the job motions. They are in the playtests below; the rules behind them are tested.
- A real MacBook, Safari, a trackpad and a school computer.
- How much of the win rates is the bot: it builds few barracks (2 of 20 Normal games) and trades little.

## Playtests still to do

Every "owner playtest" and "not checked" left in the milestone notes that needs a person, put into six sittings. Only the owner can judge these; none has been done since the milestone named.

**1. A first town, camp to first winter** (about 40 minutes, at the PC, mouse)
- Start as Fenwater with your own crest. Does the flag read from your usual height, does the bonus feel worth choosing? (9j)
- Do the building stages read as a building going up, and can you tell each villager's job from above? (9i)
- Does the town look richer as it grows, and is an upgrade worth its price? (9g)
- Watch one street from dusk to morning. Is the night too long at 1×? (9a)
- Can you tell from the panel why people are unhappy? (9c)
- Feed the town through winter on two crops; see what spoiled. (9b)
- Are the town events worth reading, or in the way? (9t)

**2. Food and trade** (30 minutes)
- Hunt a herd down and watch the bar. (9d) Raise a herd and bring it through a winter. (9p) Follow one dog for a day. (9r)
- Let the food run low and buy your way out with a caravan. Are the prices fair, is guarding it worth it? (9f)
- Arm a squad with steel. Is the button easy to find? (9e)

**3. Raids from above** (40 minutes)
- Leave a gap in a wall and watch a raid take it, then close it. Smart or silly? (2)
- A raid by day, one by night, one in a storm. Is the storm noticeable but fair, too dark, too wet? (8, 9h)
- Let a wall break and watch it get mended. (7p) Bury the dead afterwards. (9m)
- Set fire to a crowded street, one with gaps, then the woods. Scary but fair? (7r)
- Clear a bandit camp with a squad and claim the region. (6, 7)

**4. The general in first person** (40 minutes)
- Fight 10 raiders with each weapon: swing speed, reach, block, stamina. (4, 7b)
- Ride down a band with the lance; try mace, crossbow and torch. (8b, 7g)
- Shoot a deer and carry it home, land three fish, finish a wall by hand. (9n)
- Walk in and out of a stair tower and along a curved wall. (7m)
- Die, or watch a death, from his eyes. (7k)

**5. The siege** (60 minutes)
- Find out which warlord is coming, prepare, then take his stronghold. (8c)
- One whole winter siege, half from above and half as the general. Too strong or too weak? Do C, V and X do what you expect, is the ballista easy to aim, does being captured sting? (8a, 9)

**6. Other machines**
- A Mac trackpad: box-select three squads and line them up behind a wall, pinch, pan. (7d)
- A real MacBook, and Safari: frame rate and controls. (3, 11a)
- A school computer on the public site: how long it takes to load. (12a)

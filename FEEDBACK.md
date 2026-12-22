# Feedback

Owner and tester comments, newest at the bottom. Each one gets its root cause and the milestone that fixes it, once found.

| Date | Who | Comment (their words) | Root cause | Milestone |
|---|---|---|---|---|
| 2026-12-13 | Owner | "i would prefer differnt raider models. Darker, less cartoon" | KayKit Adventurers are chibi (big heads) in bright colours | 3b (Quaternius cast, `milestones/3b-cast.md`) |
| 2026-12-14 | Owner | The voxel look is "too voxeled" | 5 cm character cubes can't show handles or poses in a moving crowd | 4c (voxel look draws low-poly people, `milestones/4c-cast-polish.md`) |
| 2026-12-14 | Owner | Weapon carry: 45° below level reads as dangling | `carryAim` 45 (villagers 50) | 4c (30° raiders and knights, 40° villagers) |
| 2026-12-14 | Owner | Brutes and chiefs shouldn't turn into reavers to carry a torch | Only reaver and scout have torch bodies; the others fell back to the reaver's | 4c (only reavers and scouts carry torches) |
| 2026-12-14 | Owner | "the regions themselves are far too small and you start out with a too small starting area and the map itself is too small" | 256 m valley, regions on two fixed rings about 70 m across, keep region about 60 m; the land doesn't shape the borders | 6b–6d (768 m land-first valley, start with 3 regions, fog of war) |
| 2026-12-16 | Owner | "Make different types of troops being Archer pikemen Knights and Calvalry" | M7 has spear, sword, archer; no horses | 7h (horses: 7g) |
| 2026-12-16 | Owner | "choose either wood or stone walls, fix the walls connecting" | One wall kind, costs wood but is drawn as stone; angled drags only join to straight neighbours | 7c |
| 2026-12-16 | Owner | "Be able to build gates" | Exists (key 0) but the owner never found it; can't be closed | 7c |
| 2026-12-16 | Owner | "RCS drag people ... units being able to move together and going to little dots" | Orders go one squad at a time through a panel; no box select, no dots | 7d ✅ (box select, right-drag lines with a dot per man, squads arrive together) |
| 2026-12-16 | Owner | "choose what crops to build and how much of them" | One fixed 3×3 farm, one crop | 9b |
| 2026-12-16 | Owner | "Make happiness be a factor ... churches and taverns" | New | 9c |
| 2026-12-16 | Owner | "Make roads not automatic" | Render-only dirt paths painted from every building to the keep | 7c |
| 2026-12-16 | Owner | "Start with something smaller than a big manner maybe just a house or a camp" | The town starts with a full keep | 7f |
| 2026-12-16 | Owner | "Make building animations" · "Make working animations" | Three static site stages; every job shares the chop clip | 9i |
| 2026-12-16 | Owner | "Make the starting area smaller" | Three regions claimed on day 1 (from the 2026-12-14 comment above) | 7f |
| 2026-12-16 | Owner | "Add fishing huts and hunting huts" · "an animated deer and fish ... a hut that you can deplete and have some UI" | New | 7g (animals), 9d (huts) |
| 2026-12-16 | Owner | "Make livestock a thing" | New | 7g (animals), 9d |
| 2026-12-16 | Owner | "Make berry picking a thing" | New | 9b |
| 2026-12-16 | Owner | "Make different kind of ores" · "Add blacksmiths and forgeries" | One ore; a smelter and a smithy exist | 9e |
| 2026-12-16 | Owner | "Give upgrades to the general like a war horse ... ax in both separate ... torch, the sword and the shield to start" | He has every weapon from the start | 8b |
| 2026-12-16 | Owner | "Have scouts that you can send out" | Fog lifts only by claiming or walking there | 7h |
| 2026-12-16 | Owner | "Make markets a thing that auto populate inside the walls" · "Add trade" | New | 9f |
| 2026-12-16 | Owner | "Weather cycles with storms and clouds and rain" | New | 9h |
| 2026-12-16 | Owner | "turn off day night and weather visually" | New | 7d ✅ (day/night: always daylight setting), 9h (weather) |
| 2026-12-16 | Owner | "easier to find raiders with a key button" | Only a click on the raid panel does it | 7d ✅ (N, nearest the keep first, again for the next band) |
| 2026-12-16 | Owner | "build lights and villagers will auto build lights" · "buildings should come lit with torches, like walls" | Lantern posts are drawn props only | 7i |
| 2026-12-16 | Owner | "some buildings can be upgraded like houses" | New | 9g (main building 7f, walls and gates 7c) |
| 2026-12-16 | Owner | "the general can help build" | New | 9n (was 8b until 2026-12-22) |
| 2026-12-16 | Owner | "heraldry and you have to pick a house ... ruler ... perk ... crest and colors" | `setCrest` exists, with no screen to use it | 9j |
| 2026-12-16 | Owner | "you can't farm in the winter" | Already the rule since M5, but the fields don't show it clearly | 9b |
| 2026-12-16 | Owner | "Add buildings like a grain mill/windmill" | New | 9b |
| 2026-12-16 | Owner | "wodden walls more simple, like painted logs next to each other" | Read as *pointed* logs (a palisade); 7c confirms | 7c |
| 2026-12-16 | Owner | "terrain more varied with small hills, bigger trees, small little creeks, shifting levels" | The home vale is kept flat on purpose (`LAND.vale`, `yard`) | 7e |
| 2026-12-16 | Owner | "Add wells and a water resource" | Wells are drawn props only | 9c |
| 2026-12-16 | Owner | "Fix how the general holds the shield" | The shield hand is posed by typed angles (`SHIELD_REST`), not solved from the shield as `holds.md` asks | 7b |
| 2026-12-16 | Owner | "Fix the placing grid, it's very confusing" | Lines over the whole valley, a plain box for a ghost, no turning | 7c |
| 2026-12-16 | Owner | "Make ore nodes more obvious" | Stone and ore share one rock shape in dull grey and brown (`depositRocks`), specks from above | 7e |
| 2026-12-16 | Owner | "can't see the other side of the border mountains" | Past the edge the rim falls away into open hills | 7e |
| 2026-12-16 | Owner | "Add trackpad controls" | Wheel only zooms; panning needs keys; turning needs a right-drag | 7d ✅ (two fingers pan, pinch zooms, Option + two fingers turn, Move then drag for lines) |
| 2026-12-16 | Owner | "Have an optimization pass at the end" | Planned | 13 |
| 2026-12-16 | Owner | "isolated asset viewer ... to save tokens, also add to the game skill" | `cast.html` shows baked people only, one at a time | 7b |
| 2026-12-16 | Owner | "socket viewer that I can tune by hand for weapon holding, hat placement ... also add to skill" | Holds are numbers in code (`grip()` in `tools/bake/gear.ts`, poses in `viewModel.ts`) | 7b (hats later) |
| 2026-12-16 | Owner | In the question round: slower claiming; "spoils of battle from camps and such"; "have road building make gates" | New | 7f, 7f, 7c |
| 2026-12-20 | Owner | After the asset viewer: arrow on the wrong side of the bow; sword "paper thin"; storehouse rope in the wrong spot and bare sides; house roofs clip; barracks targets clip and the flag pole is misplaced; woodpile roof and wood spacing; cart handles; log pile ends | Models never seen close up before 7b; roof courses share one plane (asset-shot) | 7b session B2 (`milestones/7b-viewers.md`) |
| 2026-12-20 | Owner | 7b C question round: the shield looks wrong "At rest, When blocking" (not swinging, not overhead); rest hold "A low at the side" | Centre-grip hold: shield in front of the knuckles, forearm 50° off the board. Now strapped on, arm solved from the shield (`SHIELD_GRIP`, `strapArm`) | 7b C; owner hand-tunes in the socket viewer |
| 2026-12-21 | Owner | "Review the milestones, MD and the models assigned to them with a new 5.6 both opus and sonnet ... review the effort level needed" | Picks were made for Opus 5.5; the milestone list was four days old | `GAME_DESIGN.md` "Models and effort", `MILESTONE-LIST.md`, `DECISIONS.md` 2026-12-21 |
| 2026-12-21 | Owner | "The keep building I know could use some work but what about others?"; "Also look at the buildings. Not clipping is a primary priority" | Nothing measured clipping: 30 of about 50 models had parts poking through, flickering or floating, and yard props stood in piles, trees and each other | Buildings pass: `tools/clip-check.ts` and `test/clip.test.ts`; keep, gate, manor, barracks, mine, quarry, smelter, smithy redrawn |
| 2026-12-21 | Owner | "Add both" (redraw the ore and stone piles; the big mountain went to the nature pass) | Piles were a few plain rocks | Buildings pass (`rocks.ts`) |
| 2026-12-21 | Owner | "Keep it, fix those two" (flag on the keep, slab on the stone pile); "The now keep right side looks weird" | A chimney breast crowded the gable, windows sat unevenly, and moss-green paint under the walls read as a gap | Buildings pass, round 2 |
| 2026-12-21 | Owner | "Also look at other buildings, especially the other keep starting points"; "Upgrade other buildings like the houses" | Camp, hall and manor were plainer than the new keep; the four houses were one box in different colours | Buildings pass, round 2 (`seats.ts`, `houses.ts`, `worksites.ts`) |
| 2026-12-21 | Owner | "I also want the world to be animated, having smoke and other stuff happen in the buildings" | Nothing on a building moved | Buildings pass, round 2 (`moving.ts`, `townMaterial.ts`, `buildingFx.ts`) |
| 2026-12-21 | Owner | "Keep it, fix that" (the stone pile rock that looked like a dice) | A plain round blob with even faces | Buildings pass, round 3 (`jag` in `props.ts`) |
| 2026-12-21 | Owner | "Also have the chimneys make smoke"; "it doesn't need to be more visible with the smoke except maybe in winter" | The keep's right chimney had none; smoke was the same all year | Buildings pass, round 3 (`WINTER_SMOKE` in `moving.ts`) |
| 2026-12-21 | Owner | "Give crop growing animations as well" | The field drew one crop model scaled by its food | Buildings pass, round 3 (`crops.ts`); fields as a system stay in 9b |
| 2026-12-21 | Owner | "Is there a church and tavern building?"; "Draw them now" | Planned in 9c, no models | Buildings pass, round 3 (`civic.ts`, models only) |
| 2026-12-22 | Owner | "Keep it, fix those two" (the front rock standing on its point; the tall grain looking like pencils) | The broken rock had no foot; the grain was thick stalks with cone tips | Buildings pass, round 3 (`brokenStone` in `props.ts`, `cropGrain` in `crops.ts`) |
| 2026-12-21 | Owner | "The villager models could be way better"; varied hair, skin and clothes that make sense, "mostly white people because it is medevil Europe"; see the look before any rigging; raiders and units later | Bodies are tubes and boxes, four looks, skin and hair picked independently | Look study (`milestones/villager-look.md`), then in the game |
| 2026-12-21 | Owner | "Work on the other models now. Be careful, it took forever for the models to hold stuff correctly ... Focus of clipping and such. Again, varieties for all except the general" | Every raider and soldier of a kind wears one body; hands are fixed fists | `milestones/army-raider-look.md`: look and holds first, rigging after his okay |
| 2026-12-21 | Owner | "Make new weapon models as well" | Weapons are 60 to 160 triangles, flat blades | `milestones/army-raider-look.md` |
| 2026-12-21 | Owner | "Give the villagers and units alike new animation for working, leisure, running, hiding, etc." | Six clips for everyone | Units: planned list in `milestones/army-raider-look.md`; villagers on their own branch |
| 2026-12-21 | Owner | "Add a mace and crossbow weapon along with a calvery lance. Same deal with the upgrade process for general and maybe have the calavery hold the lance" | New. Read as: mace, crossbow and lance bought one at a time like the axe and bow (8b); the lance is the cavalry's main weapon (7h) | Models: `milestones/army-raider-look.md`; rules: 8b and 7h |
| 2026-12-21 | Owner | "Fix the faces first" (before rigging the new villagers) | Dark-tinted eye sockets, mouths only a faint tint, corner shade under the chin | Look study, faces round (`milestones/villager-look.md`) |
| 2026-12-21 | Owner | "Give the villagers and units alike new animation for working, leisure, running, hiding, etc." | One swing for every job, one idle, no leisure or fear | `milestones/villager-look.md` (villagers), the army's own thread (units) |
| 2026-12-21 | Owner | "Work on the second working animation animation because they just look like they are bent over doing nothing. Also fix the box and cart models ... Also the villagers are just running everywher, make them walk mostly" | One empty-handed bend for every job; plain crate and cart; the sim's 2.2 m/s and more drawn as a run | `milestones/villager-look.md` (24 clips, `villagerLife.ts`) |
| 2026-12-22 | Owner | "Keep it, fix that, make it so the wheels turn on the cart when moving" (that: everyone fled with their hands up) | One fright clip for all; the clip tool drew the cart with still wheels | `milestones/villager-look.md` (`panics`, `rollOn`) |
| 2026-12-21 | Owner | "Fix the stuff you wanted to with the unit files. Install anything you need. I like the new weapons." | Look study only: brutes alike, dark faces, twice the triangles | In the game on its branch: trimmed near and far bodies, 14 movements (`milestones/army-raider-look.md`) |
| 2026-12-21 | Owner | "Keep it for now, add those to a note somewhere tho. Add a milestone about death animations but don't do it yet." | Stances squat too low; a few arm guards brush a strap or tunic; the fallen vanish | Both fixes noted in `milestones/army-raider-look.md`; 7k in `MILESTONE-LIST.md`, not started |
| 2026-12-21 | Owner | "Make food spoilage a thing" | New | 9b (rates by kind, granary), 9d (smokehouse) |
| 2026-12-21 | Owner | "Make ballistas, catipults, etc that you have to place on towers" | New | 7n |
| 2026-12-21 | Owner | "Rework how the walls look and especially the stairs"; then "Stairs inside towers. Make it have an interior because the general needs to go in. Also make it so other units can go on the wall" | Steps are a solid block on every 4th tile, with no opening in the parapet; towers are solid; only archers and the general may go up (7j) | 7m |
| 2026-12-21 | Owner | "Add animations for villagers going into the house" | Nobody goes home: they work all night and shelter in the main building | 9a |
| 2026-12-21 | Owner | "Add difficulty setting and do a balance pass" | The balance pass was planned (9k); difficulty is new | 8 (rules), 9k (balance per level), 10 (the choice on screen) |
| 2026-12-21 | Owner | "The clipping in the slightly curved walls is an issue"; meaning "the staggering as it goes around the corner" | Each 1 m span stands at its own ground height (steps up to 11 cm), and a curve is a few flat stretches turning 18° to 36° (`milestones/7m-shots/today-curve.png`) | 7m |
| 2026-12-21 | Owner | "maybe more enemy types, like archers/sling throwers and a tower siege engine. Also give them a catapult/trebuche" | Raiders are melee only. A siege tower and catapult were planned in M8; slingers, archers as a type and the trebuchet are new | 8 (slingers, archers), 8a (engines) |
| 2026-12-21 | Owner | "add a morgue that you need build to bury bodies" | The fallen vanish at once | 9m, after 7k and 9c |
| 2026-12-21 | Owner | "you need to build a builders hut to keep stuff maintained" | Nothing wears, and nothing can be repaired: the design promised repairs but no milestone had them | 7p |
| 2026-12-21 | Owner | "Add a milestone for dogs, either be companions or herding dogs, and fire" | No dog model yet; nothing can burn, and fire was only a line in 8, 9c and 9h. Read as two milestones | 9r (dogs), 7r (fire) |
| 2026-12-21 | Owner | "Make it so raiders can use fire, maybe in the catapult or arrows or something and that small wildfires can start. Also make it so lightning can start fires" | Only torch-bearers were planned to burn anything, and only buildings | 7r (wildfires), 8 (fire arrows), 8a (burning pitch), 9h (lightning) |
| 2026-12-21 | Owner | "Make it so houses and other buildings have to be placed on roads" | Buildings went anywhere on claimed land; roads were only a speed bonus | `noRoad` in `src/sim/build.ts` (DECISIONS, "Buildings stand beside roads") |
| 2026-12-21 | Owner | "make it so houses and trees and other stuff have collisions, neither villagers nor the general can just run through them" | The sim doesn't know the drawn trees and yard props; a villager pushed out of one came out its far side | `steerGeneral` and `goRound` in `motion.ts`, `heading` in `villagerLife.ts`; `tools/collision-check.ts` |
| 2026-12-21 | Owner | "Is it too much to do horse variations? Not necissarly in size but in color and pattern?" | One coat on every horse | 7g (12 coats drawn to pick from, `tools/bake/coats.ts`) |
| 2026-12-21 | Owner | "Also make your own new models, those aren't any good" | Asked about downloading a free pig, sheep and chicken | 7g (built in code instead, like the fish) |
| 2026-12-21 | Owner | "Add a milestone for GitHub pruning and cleaning, along with file size minimizing. Also make a rendering milestone near the end which makes the lighting better and shaders and allat." | 50 of the repo's 100.7 MB are screenshots; lighting is one sun, one sky light and a few night lights | 12a (clean-up), 11a (lighting) |
| 2026-12-21 | Owner | Ideas picked: ponds for fishing, rival warlords, town events. "Maybe the map should be bigger if there are rival warlords. How would the camps work and should they be bigger?" | 6 to 13 camps a map with 4 or 6 men each; room for three big ones on today's map | 9d (ponds), 8c (warlords), 9t (events) |
| 2026-12-21 | Owner | "Towers should also have a redraw while you are at it" | The 7m plan covered only walls | 7m A ✅ (stone tower, log watchtower, fire lookout in every look) |
| 2026-12-21 | Owner | "Can I save all of them and tie them to different clans?" · "Make them not switchable while playing" | Asked to pick one look | 7m A ✅ (six clan styles), 9j (picker, names, save) |
| 2026-12-21 | Owner | "Stairs inside towers. Make it have an interior because the general needs to go in. Also make it so other units can go on the wall" | The wall's steps were a solid block against the wall that met a parapet with no opening; only archers were let up | 7m B ✅ (stair tower with a room and real stairs; every foot squad goes up) |
| 2026-12-22 | Builder | F to take the general sometimes did nothing | First person ended if the general wasn't there yet, and on a fast screen a frame can pass before their first tick (since M4) | 7m B ✅ (`main.ts`) |
| 2026-12-22 | Owner | "Is there anyway for the general to fish or hunt or build? If not, you should make that a milestone" · "Just have it so the general has an interact to put the deer caris or the fish somewhere in there respective huts" | He can only fight; helping to build was a few words in 8b, hunting and fishing were planned for villagers only | 9n (new), 9d (deer in the sim, a spot in each hut) |
| 2026-12-22 | Owner | "Make the engines bigger, they should take up the whole tower" · "Should they have their own bigger towers?" · "Make them so you can add them to empty towers" | The plan put a small ballista beside the archers and the catapult beside the stairs' head | 7n ✅ (engine tower, built empty) |
| 2026-12-22 | Owner | "Don't worry too much about clipping that can't be seen, the general is first person and the majority of the game is in third person and pixilated" | Builders checked models closer than anyone sees them | Every milestone with models: fix what shows |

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
| 2026-12-16 | Owner | "the general can help build" | New | 8b |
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
| 2026-12-21 | Owner | "Work on the other models now. Be careful, it took forever for the models to hold stuff correctly ... Focus of clipping and such. Again, varieties for all except the general" | Every raider and soldier of a kind wears one body; hands are fixed fists | `milestones/army-raider-look.md`: look and holds first, rigging after his okay |
| 2026-12-21 | Owner | "Make new weapon models as well" | Weapons are 60 to 160 triangles, flat blades | `milestones/army-raider-look.md` |
| 2026-12-21 | Owner | "Give the villagers and units alike new animation for working, leisure, running, hiding, etc." | Six clips for everyone | Units: planned list in `milestones/army-raider-look.md`; villagers on their own branch |
| 2026-12-21 | Owner | "Add a mace and crossbow weapon along with a calvery lance. Same deal with the upgrade process for general and maybe have the calavery hold the lance" | New. Read as: mace, crossbow and lance bought one at a time like the axe and bow (8b); the lance is the cavalry's main weapon (7h) | Models: `milestones/army-raider-look.md`; rules: 8b and 7h |
| 2026-12-21 | Owner | "The villager models could be way better"; varied hair, skin and clothes that make sense, "mostly white people because it is medevil Europe"; see the look before any rigging; raiders and units later | Bodies are tubes and boxes, four looks, skin and hair picked independently | Look study (`milestones/villager-look.md`), waiting for his okay |
| 2026-12-21 | Owner | "Fix the faces first" (before rigging the new villagers) | Dark-tinted eye sockets, mouths only a faint tint, corner shade under the chin | Look study, faces round (`milestones/villager-look.md`) |
| 2026-12-21 | Owner | "The villager models could be way better ... varieties of villagers, with hair, color and skin color being random" · "Fix the faces first" | Four bodies in a few tints; the first new faces had hollow eyes and mouths that faded | `milestones/villager-look.md` (12 bodies, steady random looks, in the game) |
| 2026-12-21 | Owner | "Give the villagers and units alike new animation for working, leisure, running, hiding, etc." | One swing for every job, one idle, no leisure or fear | `milestones/villager-look.md` (villagers), the army's own thread (units) |
| 2026-12-21 | Owner | "Fix the stuff you wanted to with the unit files. Install anything you need. I like the new weapons." | Look study only: brutes alike, dark faces, twice the triangles | In the game on its branch: trimmed near and far bodies, 14 movements (`milestones/army-raider-look.md`) |
| 2026-12-21 | Owner | "Keep it for now, add those to a note somewhere tho. Add a milestone about death animations but don't do it yet." | Stances squat too low; a few arm guards brush a strap or tunic; the fallen vanish | Both fixes noted in `milestones/army-raider-look.md`; 7k in `MILESTONE-LIST.md`, not started |

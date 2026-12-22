# Nature look: trees and grass, mountains, water

Owner, 2026-12-21: "Also look at the birch trees, and the grass textures", "Not clipping is a primary priority", "The mountain is way too steep and the multiple mountains like the first ring and the ones behind it are weird", "Also work on water. Make the trees more detailed". Render only: nothing in the sim changes.

## Stage 1: trees and grass (built, waiting for his okay on the pictures)
- **Birch:** the black hoops are gone. White trunks with flat bark marks lying on the bark (within 12 mm), leafy clumps, bare branches in winter.
- **Other trees:** `foliage.ts` builds clumps, boughs, needle skirts and limbs; `nature.ts` puts them together. Every clump and limb touches its tree (`test/nature.test.ts`).
- **Bark, leaf and needle detail** comes from a shader (`grain.ts`), so it costs no triangles and no texture memory. It fades out before it gets smaller than a pixel.
- **Grass:** the 0.5 m squares came from nearest-pixel sampling of the ground texture. It is now smooth, with strokes drawn by `turf.ts` and a layer of short blades within 17 m of a low camera (`turfs` in `ground.ts`).
- **Quality levels:** `treeFine` in `quality.ts` (20, 35, 55 m) is how near a tree gets its leaf sprays.

Triangles, all passes, seed 1, summer (before, after): High: meadow 3.76M, 3.37M; woods from above 5.08M, 5.27M; oaks close 5.50M, 5.84M; conifers close 4.36M, 4.70M. Medium: meadow 3.06M, 2.94M; woods from above 4.11M, 4.44M; birches close 3.97M, 4.47M. Draw calls 62 before, 62 to 67 after (73 in autumn). Ground texture memory about 9.4 to 12.6 MB (mipmaps).

**Not measured:** fps on a MacBook (no real GPU here). PC check: birch wood and meadow on Medium and High at 4x slowdown; the wind on the new leaves.
**Known:** right under a giant conifer its lowest bough still looks large and plain.

## Stage 2: mountains (built, waiting for his okay on the pictures)
Owner: "The mountain is way too steep and the multiple mountains like the first ring and the ones behind it are weird."
- **Valley mountains** (`mountainLift` in `landgen.ts`, `mtnClimb`, `mtnTop`, `mtnSteep` in `config.ts`): typical slope 45° → 35°, steepest tenth 68° → 45°, peaks 70 to 123 m → 38 to 61 m (seeds 1 to 8).
- **Nothing the sim reads moved:** creeks are still planned on the old shape (`planLift`), so flags, regions, rivers, creeks and trees are the same tile for tile, and `headless-raid` gives the same hashes. No save change.
- **The ring is one range** (`ringHeight` in `land.ts`): wooded foothills steepen to a crest about 215 m out (was 140), and behind it the land only falls. `rim-check` passes on seeds 1 to 8 and from the overhead camera.
- **Paint:** one treeline rule, `mountainBare` in `terrain.ts`, for both; ledges and cracks in `turf.ts`; scree and up to 800 render-only conifers inside the unbuildable cores; 2,400 far trees (was 1,300).
- **Seam:** the valley floor and the land round it share normals and scree where they meet (`seamNormals`), so no straight line shows at the map's edge.
- **Haze** is thinner (`scene.ts`), so the range shows its woods and rock from the keep.
- **Leftovers of stage 1:** flower stems are green (marked in `blossoms`, coloured in the flower shader). Winter blades are few and straw-coloured; they also kept the last season's colour after an overhead season change, because the blades weren't placed again when the camera came down.

His answer: "I like the new mountain height, just make them look better." (stage 4 below).

## Stage 3: worn paths and road types (built; he said "Keep it, fix those two", both fixed)
Owner: "Also make paths that form in between the houses and farms and such", "Also make more road types, from worn paths to cobblestone and maybe a third type if you want."
- **Worn path** (`paths.ts`, `pathView.ts`): nobody lays it. Each step wears 4% of the grass left in that metre; an unused path fades to a third in 6 days. Look only: no speed, no pathing, not in the sim's state or hash. Not on roads (they carry the walking). This isn't the painted dirt 7c took out: it shows only where people really walk.
- **Gravel road:** the road as it was (free, 1.4x walking speed), now drawn with pebbles up close.
- **Cobblestone** (key C): 1 stone a tile, 1.6x, dragged like a road or over gravel to pave it. Sim version 16; a v15 save loads with all its roads as gravel. No refund on demolish.
- **Drawn** in the ground's shader from one 768² map (2.3 MB, 3.1 MB with mipmaps): no triangles, no extra draw calls. The map is remade when a road changes (about 30 ms for 1,000 road tiles).
- **The two fixes:** gravel is loose, uneven chips in three sizes over packed earth (it looked like small cobbles up close); in winter patchy snow lies on gravel and worn paths, with the walked track bare.
- **For M10:** paths live beside the state; the save file has to carry `packPaths` and give it to `unpackPaths`.
- **Not measured:** fps on a MacBook. PC check: first person over cobbles on Medium at 4x slowdown.

## Stage 4: mountains that look better (he said "Keep it, fix that", fixed)
Owner: "I like the new mountain height, just make them look better."
- **Shape** (`src/sim/ridges.ts`, new): water carves the stage 2 shape. Streams join into a tree, slopes fall as the catchment grows, 14 rounds, then the result is scaled back to the old height. Gives ribs, gullies and a broken skyline, on the valley's mountains and the range alike. Peaks within 5 m of stage 2, median slope 39 to 40° (was 37 to 38°).
- **Only height changed:** flags, regions, rivers, fords, creeks and every tile off the mountains are the same as before (seeds 1, 3, 4, 6), and `headless-raid 4 12` gives the same outcomes. Land code keeps to exact arithmetic (no sqrt).
- **Rock** (`turf.ts`): folded noise in three sizes leans the surface, so faces catch the light; a few cracks and beds on top. No textures.
- **Scree, snow, rock** follow `mountainShape` (-1 gully to +1 rib) by one rule inside and outside the valley: bare ribs, scree in gullies, snow on the tops and down the gullies. The land outside takes the floor's colours along the edge (`matchEdge`), so no line shows.
- **Pines** stand in clumps on the shoulders, smaller and fewer towards the treeline (cap 1,400, was 800).
- **Cost:** the land outside is 104,736 triangles (was 181,376). Carving adds 0.05 to 0.3 s to making the land and about 0.2 s for the range; painting got about 0.6 s faster. **Not measured:** fps on a MacBook. PC check: the rock shader at the mountain's foot on Medium at 4x slowdown.
- **The fix:** the ridge behind the near mountain had evenly spaced, tooth-like peaks. `carvedLift` now gives the rock uneven hardness (`hard` in `Carve`), fills some saddles and varies the summits, so some peaks run together into long shoulders. Checked on seeds 1 to 4.

## Stage 5: water (built, waiting for his okay on the pictures)
Owner: "Also work on water."
- **Shores** (`src/sim/shores.ts`, new, render-only): each river and creek is one smooth course with a width, a surface and a bend at every step; the land, the water, the ground's paint and the bank pieces all read the distance to that line, so nothing follows the 2 m tiles any more. Creeks never run uphill. **The sim's water, ford and creek tiles did not change**, and `headless-raid 4 12` gives the same outcomes.
- **Where drawn and real shores differ:** at most about 6 dry tiles a map lie over 1 m inside the drawn water, and under 3% of water tiles are drawn dry (`test/shores.test.ts`).
- **Water** (`water.ts`): a ribbon along each course. Ripples run down the current in three sizes, clear over the shallows and dark where it is deep, foam only at fords and steep drops, ice creeping out from the banks in winter.
- **Fords** are a pale gravel shelf under thin water with broken white across it, so the crossing shows from above.
- **Banks** (`banks.ts`, new): bars of sand and stones on inner bends, bare earth on the outside, grass to the water between; reeds, sedge, river stones and pebbles.
- **Ends:** springs start narrow and tumble down the mountain; rivers meet without a dry gap; past the valley's edge the river runs on through a winding gorge (`riverPast`, `gorgeCut` in `land.ts`) that closes behind the crest, so `rim-check` still passes.
- **Trees:** none stand in the water; 13 to 48 a map are drawn up to 2.5 m to the side (their tile in the sim is the same).
- **Cost:** 2 to 5 more draw calls; about 0.13 M more triangles on High (3 to 4%), 0.01 M on Low. **Not measured:** fps on a MacBook. PC check: first person at a ford on Medium at 4x slowdown.

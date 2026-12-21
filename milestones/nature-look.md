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

## Stage 3: worn paths and road types (built, waiting for his okay on the pictures)
Owner: "Also make paths that form in between the houses and farms and such", "Also make more road types, from worn paths to cobblestone and maybe a third type if you want."
- **Worn path** (`paths.ts`, `pathView.ts`): nobody lays it. Each step wears 4% of the grass left in that metre; an unused path fades to a third in 6 days. Look only: no speed, no pathing, not in the sim's state or hash. Not on roads (they carry the walking). This isn't the painted dirt 7c took out: it shows only where people really walk.
- **Gravel road:** the road as it was (free, 1.4x walking speed), now drawn with pebbles up close.
- **Cobblestone** (key C): 1 stone a tile, 1.6x, dragged like a road or over gravel to pave it. Sim version 16; a v15 save loads with all its roads as gravel. No refund on demolish.
- **Drawn** in the ground's shader from one 768² map (2.3 MB, 3.1 MB with mipmaps): no triangles, no extra draw calls. The map is remade when a road changes (about 30 ms for 1,000 road tiles).
- **For M10:** paths live beside the state; the save file has to carry `packPaths` and give it to `unpackPaths`.
- **Not measured:** fps on a MacBook. PC check: first person over cobbles on Medium at 4x slowdown.

## Stage 4: mountains that look better

## Stage 5: water

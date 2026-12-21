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

## Stage 2: mountains
## Stage 3: water

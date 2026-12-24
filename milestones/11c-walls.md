# Milestone 11, part C: stone walls crumble in steps, engines' last look

Branch `claude/m11c-walls-4cbe47`, off `m11-art-pass`. Rendering only: nothing under `src/sim/` changed. Done 2026-12-24.

Owner's choice: cracks and chips first; then the top stones fall and bites open in the face; then a ragged, half-broken wall with rubble at its foot. No holes you can see through.

## Where things are
- `src/render/city/breaking.ts` (new): `BREAK` (wear 0.27, 0.52, 0.74, plus up to `LATE` 0.06 a model), `broken` (bites cut out of a finished model's faces), `torn` (stones in a bite), `crack`, `rubbleAt`, `round` (turns cracks with their model).
- `src/render/city/wallLooks.ts`: `INSIDE` (what each look is made of inside), `SHAPE`, `SPANS` (each span's bites), `crumbling`, `PIER`/`brokenPier`, `brokenDress`, `TOWER`/`crown`/`brokenTower`, `brokenCore`, `snapped` (log walls).
- `src/render/city/stairTower.ts`: `BITES`, `breaking`: each half panel breaks its own way.
- `src/render/props.ts` `wearAttribute`, `wearing.ts` shader: `wr` is now two numbers, so a part can come and go.
- `src/render/hidden.ts`: a part that comes or goes now hides what's behind it while it's there.
- `src/render/townView.ts` `STONEWORK`: stone gets a fifth of the old scorch, which made broken walls nearly black. Burning still chars it.
- `src/render/engineModels.ts`, `siegeModels.ts` (`trTower`).

## What changed
- **Stone walls, all three looks:** spans, piers and their posts and parapets, stone towers (also built-up ones), stair and engine towers. The thick part keeps a heart, so nothing goes right through; broad thin slabs (floors) are never cut. Frontier fieldstone's tower and pier roofs fall in to their rafters.
- **Step 1 starts where age wear does**, so a wall nobody keeps up gets cracks and chips. Merlons no longer fall from age: that's step 2, raiders' work.
- **Log walls** in the same steps: points rot, then logs snap and laid logs break short, splinters at the foot.
- **Engines:** the ballista and catapult got iron straps and shoes, wound ropes, lashings, the town's colours and (catapult) spare stones. The trebuchet got lashings, hides, shields, a skull and pennants. The ram, siege tower, raiders' catapult and ladder were already as good as the best models: left alone.

- **Archer towers' roofs, laid in shakes** (added 2026-12-24, asked for by the Milestone 11 session, owner approved): `shakes` in `wallLooks.ts` calls `pointCover` (`roofing.ts`) for fieldstone's `towerWall` and every `towerTimber` and `towerLookout`. Dressed and limewashed stone towers have battlements and no roof, so nothing changes there. Peaks stand where they did. The painted look keeps to the three shades `dyed` knows, so all its pieces take the crest's colour. `greatTower` (`bettered.ts`) turns pieces, core and slipped shakes to slate, also in the model's `worn` list. At step 3 fieldstone's roof still falls in to its rafters.
- **Left plain:** the small roofs on fieldstone and laid-log piers.

## Triangles (before → now; new wall → broken at 0.9 is what shows)
The whole model is sent to the graphics card; parts that aren't there fold to nothing.

| Model | A | B | C |
|---|---|---|---|
| wallSpanA | 354 → 916 (316 → 434) | 664 → 1240 (612 → 506) | 354 → 860 (312 → 488) |
| wallSpanB | 354 → 844 (316 → 438) | 652 → 1126 (602 → 564) | 364 → 798 (322 → 488) |
| wallSpanC | 304 → 874 (316 → 546) | 578 → 1171 (586 → 637) | 282 → 771 (292 → 491) |
| wallSpanPlain | 268 → 846 (280 → 508) | 484 → 1020 (492 → 598) | 240 → 768 (250 → 528) |
| wallPier | 454 → 1508 (468 → 1004) | 666 → 1762 (680 → 1094) | 314 → 1240 (328 → 850) |
| wallPierPost | 28 → 42 (28 → 12) | 34 → 68 (34 → 34) | 64 → 128 (64 → 22) |
| wallPierSide | 62 → 192 (62 → 56) | 82 → 214 (82 → 92) | 22 → 142 (22 → 56) |
| towerWall | 2747 → 5677 (2777 → 3651) | 3189 → 5788 (3107 → 3920) | 2427 → 5125 (2441 → 3419) |
| stairCore | 3053 → 3683 | 2621 → 2885 | 3221 → 3707 |
| engineCore | 1749 → 2245 | 1757 → 2021 | 1797 → 2175 |
| stair panels (six) | 420–670 → 712–936 | 492–686 → 762–1018 | 378–586 → 640–824 |

Log spans: 206 → about 357 (A), 502/614 → 690/844 (B), 340/406 → 452/518 (C).

About 540 more a span, drawn twice with shadows: 300 spans add about 0.3 million to a frame. The siege fort drew 4.3 million triangles in all.

## Checked
- `test/breaking.test.ts`: each step takes more and leaves more rubble, floors stay, no hole goes through, spans differ. `test/wear.test.ts`: wall models may show wear past half.
- In the production build, during a real siege with trebuchets hitting the fort's corner (dressed stone), and once more after the scorch fix with one side set by hand to the three steps (`11-shots/walls-in-game.png`).
- The clip test caught two things late, both fixed: pieces of the wall going right through the tower's outer slab into its core, and three sides of new towers and piers showing the dark inner colour in their joints.
- Final run, with the roofs: 664 pass, 3 fail.
- `npm test`: everything passes but three that fail the same way on the commit this started from (`6e0c6f7`), so not from here: the catalogue lacks the squad banner (`catalog.test.ts`), `knight-bearer-b-far.bin` has no crest corners (`crest.test.ts`), and `src/data/generalGear.ts` is out of date (`viewModel.test.ts`; its message says to run `tools/bake-general-gear.ts`). Run in three groups, and the wall tests again after the last fix.
- The roofs: clip check on all six towers and their braziers in three clans that cover every stone and log look: PASS. A test in `breaking.test.ts` for dye and slate. Production build, merchant house: `11-shots/walls-roofs-in-game.png`; sheets `walls-roofs-B-peeled.png`, `walls-roofs-C-painted.png`. New towers now draw: towerWall B 4,400 triangles, towerTimber 3,012 / 2,604 / 2,764 and towerLookout 2,172 / 2,140 / 2,460 (peeled / painted / laid).

## Not checked
- Frame time on the target: 154 fps on the PC's own graphics card, not the slowed-down reading. 11a or 13 should look at a big walled town, and the triangle table is where to cut first.
- Looks B and C, and log walls, in the browser: only in the software sheets.
- Men on a broken walk, close up in first person. The floor is tested, but stones lie at its edges.
- Clipping at each step of damage: the clip check looks at new models only.

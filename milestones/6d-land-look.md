# Milestone 6d: The land's look (🖥 PC only) — outline

Outline written in the 2026-12-14 re-plan, finished by 6c's session. Goal and done-when: `GAME_DESIGN.md` row 6d. Read `milestones/6c-land-rules.md` Result first.

## What 6c left you
- The game runs on 6b's land: `GRID` 384 (2 m tiles, 768 m), `valleyFor(seed)` = `landFor(seed, GRID)`. Read heights from `land.height` (m per tile), tile flags `WATER`/`FORD`/`CORE`/`STEEP`/`FOOT`/`WILD`, `regionOf` (255 = mountain core), `rivers[].path`/`fords`.
- What's drawn today: `src/render/city/ground.ts` paints water blue, fords sandy, cores and steep ground grey on the flat floor texture and darkens fogged regions ×0.5 (repainted on `territoryRev`). No water surface, no mountain relief: `land.ts` `ridgeAt` returns 0 and the render relief is still M3c's gentle knolls (1.8 m, flattened in 6c so the slope test passes at 768 m).
- Fog in the sim: `s.regions[r].revealed`; the HUD hover line already says "Unexplored land" for a fogged region and names the ground (ford, river, mountain, steep). Region ribbons skip mountain-core borders.
- Trees: 10,000 valley trees from `keptTree` (the sim's nodes; `forest.ts` draws the same set). **Production build, empty town: 9.3 M triangles on Low, 12.0 M on High (M6: 2.3 / 3.9 M at 1,800 trees), avg 6.5 ms a frame at 4× CPU slowdown, GPU 1.06 ms on the RX 6800 XT.** The MacBook Neo is the real test: far trees need to be cheaper.
- The overhead camera can't zoom out far enough to see the whole valley; far plane still 320 m.

## Open questions (for the question round)
- Camera reach: how far out should the overhead view go (the whole 768 m valley, or about half of it, with a map view for the rest)? Recommended: about half, plus the map.
- The fog drawn: a dark veil over unrevealed regions (recommended), a cloud bank, or only darker ground as today?
- Woods: draw all 10,000 trees at full detail near the camera and cheap ones further out (recommended), or thin the drawn trees by quality?
- The river: still water with a light shimmer (recommended), or flowing water with foam at the fords?

## Scope
- Terrain mesh from the sim's heightfield (one source of height; drop the renderer-only relief in `src/render/city/terrain.ts` or make it read the sim's).
- River: water surface, banks, fords that read as crossable; mountains with rock faces and snow; the view past the valley's edge (`maps.md` §3: far ranges, no void in the haze).
- Woods, grass, rocks and undergrowth across 768 m (about 9× today's area); camera zoom-out, far plane (320 m today) and haze for the bigger valley.
- Fog of war drawn over unrevealed regions (dark cloud or veil, fades out when revealed); the HUD's hovered-region line hides kind, camp and deposits of fogged regions; region borders hidden in fog.
- Ground texture, worn paths and season palettes at the new size.

## Checks
Browser at 1280×800 in each season and at night; screenshots from eye height at the keep, a ford and a mountain foot; screenshot-only QA by a Sonnet subagent; frame time and triangles by quality written down for M13 (owner: no optimizing now).

## Owner playtest
Explore the valley as the general (the fog lifts as he walks), cross a ford, claim a region across the river. Report: does the valley feel big enough now, too empty, or too slow to cross?

## Start prompt
> Start Milestone 6d from `milestones/6d-land-look.md` (🖥 PC only, Opus 5.5 high). Read first: the 6d notes, the Result and progress log in `milestones/6c-land-rules.md`, and `DECISIONS.md` "6c". Run the question round with the 6d notes' open questions (camera reach, drawing the fog, cheaper far trees, the river's look). Before any change, save the baseline: production build, 1280×800 at pixel ratio 2, 4× CPU slowdown, frame time and triangles on Low/Medium/High. Keep checks light (owner, 2026-12-14: the long runs take too much): this is render-only, so `npm test` and the browser checks are enough; rerun `headless-raid`, `siege-check`, `squad-check` or `year-runner` only if sim code changes.

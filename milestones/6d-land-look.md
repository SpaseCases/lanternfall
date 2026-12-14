# Milestone 6d: The land's look (🖥 PC only) — outline

Outline written in the 2026-12-14 re-plan. **6c's session finishes this file** at its end. Goal and done-when: `GAME_DESIGN.md` row 6d.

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

# Milestone 11a: Lighting and shaders (🖥 PC only)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 11a. Near the end, after 11, so everything it lights exists (7i's lights, 7r's fire, 9h's weather).

Owner, 2026-12-21: "make a rendering milestone near the end which makes the lighting better and shaders and allat".

**Owner, 2026-12-24:** give it a lot of freedom to improve things any way it wants; some speed checks, but those mostly belong to the optimization stage (13). This wins over anything below that says otherwise: the table is ideas, not a limit, and nobody has to approve an effect first.

## Where things stand
- One sun with one shadow map (2048 px, its box follows the view), one sky light, haze, a sky dome by the hour (`src/render/scene.ts`). Night lights are a small pool of point lights plus painted glows (`nightLights.ts`).
- Everything goes through the pixel pass (`look.ts`), which already has the picture's depth. The river has its own simple sky reflection (`water.ts`).
- There is no contact shading, no glow round fires, no light shafts and no real mist.
- **Nobody has measured the frame rate since the art redo.** That comes first: it sets how much there is to spend.

## Order of work
1. Measure frame time (overhead, street, night raid, siege) at each quality.
2. Build these one at a time behind a switch, each with a before and after picture and its cost in ms:

| Effect | What you would see |
|---|---|
| Sharper near shadows | crisp shadows at eye level, still soft far away |
| Contact shading | dark corners under eaves, between stones, where walls meet grass |
| Light by the hour | golden mornings and evenings, cool blue nights, grey storms |
| Morning mist and light shafts | mist on the river at dawn, sun through the trees |
| Fire glow | bloom round flames, torches and lit windows |
| Better water | sky, banks and torchlight mirrored in rivers and ponds |
| Leaves lit from behind | trees that glow when the sun is behind them |
| Wet and snowy surfaces | shine after rain, snow on roofs (with 9h) |
| Lanterns and torches at night | the last look at night lights, moved here from 11 |

3. Keep what looks best and show the pictures at the end. What isn't kept is deleted, not left switched off.

## Checks
- **Speed:** one reading before, one after, on the Neo stand-in (4× CPU slowdown, 1280×800 at pixel ratio 2), written down for 13. If it is far over 60 fps's budget, change the design now; the tuning waits for 13.
- Rendering only: the state hash is the same with everything on or off.
- Night fights stay readable: a raider in the dark is no easier or harder to see than the sim says (7i).
- Screenshots of the same six views before and after, in the default look and one other.
- Owner playtest: a full day and night, then a night raid.

## The owner's answers (2026-12-24)
1. Look: same pixels, richer light. 2. Nights: a little darker, warm streets. 3. Priorities: all four groups (light by the hour, corner shading and shadows, fire glow, water with mist and sunbeams). 4. Speed: costly effects on High only.

## Where things are
- `src/render/atmosphere.ts` (new): `createAtmosphere().run`: the passes over the finished picture; `Air` is the light it is told of.
- `src/render/look.ts`: `createPixelPass().render` takes `fx`; adds glow and shafts before the tone map; pixel size 0 is the smooth look on High.
- `src/render/quality.ts`: `air` per quality, High's 4096 shadow map. `src/render/scene.ts`: `setClock` (sun, sky, mist by the hour), `setView` (shadow box), `draw`.
- `src/render/city/water.ts` (marks water in alpha), `src/render/city/wind.ts` `BACKLIT`, `src/render/nightLights.ts` (strengths).
- `tools/light-shots.js`: the ten views. Dev hook `air({ contact: false })` turns one off.

## Result (built 2026-12-24, branch `m11a-lighting`, owner playtest to come)
- **Every quality:** golden mornings and evenings, bluer nights, sun disc, moon and stars, leaves lit from behind, tighter shadows at eye level, brighter torches.
- **Medium (default) and High:** contact shading, glow round fire, dawn mist, wet shine and puddles close up.
- **High only:** water mirrors reeds and banks, sunbeams, a 4096 shadow map, and all of it in the smooth look too.
- **Beams are cut by trees and houses, not mountains:** the sun is so low that the range would hide every beam.
- **Speed** (RX 6800 XT, 4x CPU slowdown, 1280x800 at pixel ratio 2; graphics ms a frame, before to after). Night from above: Low 3.0 to 2.9, Medium 3.3 to 3.8, High 3.6 to 3.9, High smooth look 3.9 to 7.6. Eye level at evening: Medium 5.1 to 5.9, High 5.3 to 6.1. Whole frame 11.5 to 13.7 ms, no change beyond noise. Not measured on a weaker graphics chip.
- **For 13:** a 26-day town draws 3.5 million triangles a frame; that, not these effects, is the cost to cut. The smooth look on High doubled.
- State hash the same before and after (`4d9d5b72`). Raiders on dark ground: brightness 1 against 34, was 2 against 33.
- **Not checked:** a real siege in motion, shimmer while the view turns, a Mac, a phone.
- Pictures: `11a-shots/` (`default-1`, `default-2`, `high`, each before | after; `first-person`).
- **Owner playtest:** a full day and night, then a night raid. Report: anything too dark to play, mist in the way, shadows that jump as you turn.

## Questions (answered above; each had a recommended answer; silence keeps it)
1. **How far from today's look?** Recommended: the same pixel look with richer light. The other choice is more realistic with softer pixels.
2. **If it can't all fit in 60 fps, what goes first?** Recommended: keep light by the hour, contact shading and fire glow. Drop light shafts and mirrored banks.
3. **How dark are nights?** Recommended: a little darker than now, with warmer lit streets.

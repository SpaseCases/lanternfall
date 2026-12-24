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

## Questions (each has a recommended answer; silence keeps it)
1. **How far from today's look?** Recommended: the same pixel look with richer light. The other choice is more realistic with softer pixels.
2. **If it can't all fit in 60 fps, what goes first?** Recommended: keep light by the hour, contact shading and fire glow. Drop light shafts and mirrored banks.
3. **How dark are nights?** Recommended: a little darker than now, with warmer lit streets.

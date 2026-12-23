# Milestone 9d: Hunting and fishing (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-23. Goal and done-when: `GAME_DESIGN.md` row 9d. Livestock is 9p, dogs 9r, the general's own hunting and fishing 9n.

## Where things stand
- **Animals are drawn already (7g):** stag, doe, trout, salmon, pike and perch with their movements. Nothing in the sim knows them. Fish are far too heavy to put in the water as they are (7,500 to 34,000 triangles, `7g-animals.md`): thin them first. Its "For 9d" lines say how a fish sits in the water and how far its leap goes.
- **Food is kept by kind and spoils at its own rate (9b).** Meat and fish are two more kinds, spoiling fast; the smokehouse slows it. A granary slows it too.
- Rivers are `shores.ts`; there is no still water yet.
- 9b's berry pickers and 7n's foresters are the pattern for a hut whose worker goes out and comes back.

## Rules (from the row)
- Each deer has a place in the sim and comes out of the stock the hut uses. Each hut's model leaves a spot to put a catch down (for 9n).
- Two to four ponds a map, placed last with their own seeded random, so the rest of the land stays the same.
- A stock left half full recovers; an emptied one takes about a year. The hut's panel shows the stock as a bar.

## Checks
- Tests: stock, recovery, emptied herd, spoiling with and without a smokehouse, ponds on every seed, same-seed hash, save bump.
- `map-render --land` with a pond in reach on every seed. `clip-check` on the new models. No `year-runner` (waits for 9k), though the row names it; the bot is taught to use the huts.
- 📷 a pond from above and at eye level, a deer herd, both huts.
- Owner playtest: hunt a herd down and watch the bar.

## Questions (each has a recommended answer; silence keeps it)
1. **What do deer do when hunted?** Recommended: the herd bolts and grazes elsewhere in the same woods. The other choice: they hardly react.
2. **Who thins the stock too far?** Recommended: the hut has a switch, "leave half" (on at first) or "take all". The other choice: he always stops at half.
3. **Do rivers have fish too?** Recommended: yes, a fishing hut works at a river or a pond; ponds hold more but run out sooner.
4. **Cost and look?** Recommended: hunting hut 25 wood, fishing hut 25 wood with a jetty, smokehouse 20 wood + 15 stone, one worker each, from the start. Looks offered as pictures or sketches when the milestone starts.

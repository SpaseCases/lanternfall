# Milestone 9w: Cats (☁🖥 Duet or PC, 📷)

**Shelved (owner, 2026-12-24: "shelve them like the dogs milestones"). Don't start it until the owner asks.**

Goal and done-when: `GAME_DESIGN.md` row 9w. If dogs (9r) are picked up too, build them one after the other: both need a small four-legged animal, and the second can reuse the first's work.

Owner, 2026-12-24: "Also add a milestone that adds cats".

## Where things stand
- **There is no cat model.** The CC0 animals we have are a horse, stag, doe, cow and bull (`reference/packs/quaternius-animals/`). 7g's baker (`ANIMAL_BAKES` in `tools/bake/animals.ts`) takes an animal with idle, walk, run, eat and fall movements; a cat also needs to sit, curl up and pounce.
- Villagers' free time is drawn by `villagerLife.ts`, and where farm animals stand is made up by `flockLife.ts`. Both are drawing only, and cats can work the same way.
- Food spoils and a granary slows it (9b). There are no mice or rats in the game.

## Rules
- Cats belong to a place (a house, the granary, a barn, the market), not to a person. They wander near it, sit on steps and fences, doze in the sun, stalk and pounce, and curl up by the hearth.
- At night some prowl and the rest sleep at home. In rain and snow they stay in or under a roof (9h). In a raid they bolt for cover.
- Drawing only, unless question 2 says otherwise. Cats can't be hurt.
- Small on screen: light bodies, thinned hard for far away, and not drawn where they'd be under a pixel or two.

## Checks
- The cat passes 7g's checks: feet don't slide, no pops, no clipping, at every speed it uses.
- Tests: a cat never stands in a wall, building, water or fire; all are out of sight in a raid; the state hash is the same with cats drawn or not.
- If question 2 is yes: a granary with and without a cat.
- 📷 each coat close up; one asleep by the hearth; one on a step or fence; one stalking; a street from above.
- Owner playtest: find three cats in the town and watch one for a day.

## Questions (each has a recommended answer; silence keeps it)
1. **Where does the cat come from?** Recommended: look for a free CC0 cat that fits the other animals, show you pictures, and ask before downloading. If none fits, build one in code.
2. **Do cats do anything for the town?** Recommended: one small thing: a granary with a cat loses a little less food to spoiling, because it keeps the mice down. It comes free with the granary. The other cats are for looks.
3. **How many?** Recommended: about one house in six, one at each granary and barn, at most 25 in a big town.
4. **Which coats?** Recommended: tabby, black, ginger, grey and white patches, picked by chance and kept for life.
5. **Can the general pet one?** Recommended: yes, with the interact key (9n). It purrs once sound comes in with 12.

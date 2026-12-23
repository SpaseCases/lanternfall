# Milestone 9r: Dogs (☁🖥 Duet or PC, 📷)

**Shelved (owner, 2026-12-23: "dogs are shelved for now"). Don't start it until the owner asks.**

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 9r. After 9p (livestock), which brings the sheep and pastures a herding dog needs, and after 7g (how animals are made).

Owner, 2026-12-21: "Add a milestone for dogs, either be companions or herding dogs, and fire". Read as both kinds of dog. Fire is its own milestone, 7r.

## Where things stand
- **There is no dog model.** The CC0 animals we have are a horse, stag, doe, cow and bull (`reference/packs/quaternius-animals/`). 7g's baker (`ANIMAL_BAKES` in `tools/bake/animals.ts`) takes any similar animal with idle, walk, run, eat and fall movements.
- Villagers' free time is drawn by `villagerLife.ts` (drawing only), which a companion dog can follow without touching the sim.

## Rules
- **Companion dogs** live with some houses. They trot after their owner, lie by the hearth, sleep at home at night (9a) and run for the house in a raid. Drawing only, so they cost the sim nothing.
- **Herding dogs** belong to a pasture (9p). A dog circles the flock, brings strays back and moves the herd in at night. In the sim it makes the pasture work with fewer people.
- Dogs can't be hurt.

## Checks
- The dog passes 7g's checks: feet don't slide, no pops, no clipping, at every speed it uses.
- Tests: a pasture with and without a dog, the flock in by night, a companion never stands in a wall, building or fire; the state hash is the same with companion dogs drawn or not.
- `year-runner 20 5` passes. Frame time with 40 dogs.
- 📷 each kind of dog close up; one walking beside its owner; one at the hearth; one herding sheep, from above and at eye level.
- Owner playtest: follow one dog for a day, then watch a flock come in at dusk.

## Questions (each has a recommended answer; silence keeps it)
1. **Where does the dog come from?** Recommended: look for a free CC0 dog by the same maker as the horse, show you pictures, and ask before downloading. If none fits a medieval town, build one in code.
2. **Does the general get his own dog?** Recommended: yes, one that follows him in first person and waits at the gate during fights. It's for looks only.
3. **Do dogs warn of raids?** Recommended: yes, a small bonus: a town with dogs hears night raiders a little sooner. Barking comes with 12.
4. **How many, and what does a herding dog cost?** Recommended: about one house in five has a dog, free; a herding dog costs 30 food at the pasture and does the work of one herder.

# Milestone 7r: Fire (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 7r. After 7p (burnt buildings need repairing), before 8 (its torch-bearers set fires).

Owner, 2026-12-21: "Add a milestone for dogs, either be companions or herding dogs, and fire". Read as two milestones; dogs are 9r.

## Where things stand
- **Nothing can burn.** Raiders carry torches at night (7i), but only for light. Lamps, braziers and hearths use firewood and set nothing alight.
- Fire was spread over three plans: torch-bearers in 8, wells in 9c, rain in 9h. This milestone builds the fire itself, and those three plug into it.
- Flames, smoke and sparks already exist as one instanced draw (`src/render/city/buildingFx.ts`, `licking` in `moving.ts`), and lights at night as a pool (`nightLights.ts`).

## Rules
- **A building catches, burns and spreads.** Fire is a level on each building in the sim. It eats `hp`, grows if nobody fights it, and can jump to buildings close by. Wood and thatch burn well, stone hardly at all, so gaps and stone walls stop a fire.
- **Villagers fight it.** The nearest free ones run with buckets and form a line. In a raid only those not near raiders do.
- **What's left:** a burnt building stays as a charred shell that the builder's hut (7p) repairs, or you clear it. Goods inside are partly lost.
- **Who starts fires in this milestone:** the dev hook, tests, and what question 1 allows. Raiders' torches come in 8.
- Fires light the ground around them at night (7i's lit tiles), so a burning house also shows up the raiders.
- **One table of numbers in `config.ts`** for later milestones: a well in reach (9c), rain (9h), difficulty (8).

## Checks
- Tests: catching, growing, burning out, spreading by distance and material, a gap that stops it, people putting it out, nobody free, goods lost, repair after, save bump, same seed same fire.
- A tool burns one house in a bot-grown town over 20 seeds, with and without firefighters, and prints how many buildings are lost. One fire must not take a whole normal town.
- `year-runner 20 5` still passes. Frame time with 10 buildings alight at night, at each quality.
- 📷 a house just caught, fully alight and burnt out, by day and at night; the bucket line; a burning palisade.
- Owner playtest: set fire to a crowded street, then to one with gaps.

## Questions (each has a recommended answer; silence keeps it)
1. **Can fires start by accident?** Recommended: yes, but rarely: a house hearth in winter or a smithy, about one a year in a big town and none in the first year. The other choice is only raiders.
2. **Where does the water come from before wells (9c)?** Recommended: people fill buckets at the nearest creek, river or the main building's barrels, so far-off houses burn longer. Wells make it much faster later.
3. **Can you use fire too?** Recommended: yes, burning bolts and pitch for the tower engines (7n), bought once the main building is a keep. They hurt raiders' engines most.
4. **Do walls burn?** Recommended: log walls and wooden towers do, slowly; stone never does. That's a real reason to upgrade.

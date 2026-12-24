# Milestone 9q: Villagers dressed for their work (☁🖥 Duet or PC, 📷)

**Unshelved by the owner on 2026-12-24.** Branch `m9q-work-clothes`, built while 10a runs on its own branch.

Goal and done-when: `GAME_DESIGN.md` row 9q.

Owner, 2026-12-24: "Make a new milestone that gives certain villager professions their own models like hunters". Read as: some jobs get their own body and clothes, hunters among them, so you can tell a worker's job by looking.

## Where things stand
- **Looks don't follow the job.** Who a villager is (body, skin, hair, dyes) comes from their id alone: `personOf` in `src/render/villagerLooks.ts`. A hunter can be in a maid's dress, and the body in smith's clothes can be a farmhand.
- There are 12 bodies (5 men, 6 women, an elder) in ten outfits: `tools/people/cast.ts` and `villager.ts`. Each has a near file (3,655 to 4,430 triangles) and a far one (about 900) in `public/units/`. Three groups (men, women, elder) share a frames file each, so a new body that fits its group's skeleton needs no new movements.
- Each job already has its own movement and hand tool (9d-b, 9i: `tools/people/acts.ts`, `kit.ts`). This milestone changes clothes, not work.
- The sim knows each villager's job (`job` in `src/sim/types.ts`), so this is drawing only.

## Rules
- **A villager stays the same person:** taking a job changes clothes and headgear, never skin, hair colour, sex or age.
- Every job with its own look has one for men and one for women.
- Readable from above first: at the starting camera a person is 10 to 15 pixels tall and only colour shows, so each look needs its own main colour and outline (hat, hood, apron). Details are for close up and first person.
- Everyone without a special look (haulers, builders, those with no job) keeps today's clothes.
- Clothes stay clear of the work movements, the crate and the cart shafts, and go with the falls and burials (7k, 9m).

## Checks
- `villager-check` on the new bodies only, once at the end.
- Tests: each listed job gives its look; the same villager keeps skin and hair through a job change; losing the job gives the old clothes back; the state hash is the same with the looks on or off.
- Report the added draw calls and the added size of `public/units/`.
- 📷 a line-up of every look, man and woman; the hunter at work close up; a busy town from above, where the jobs can be told apart.
- Owner playtest: look at the town from above and name five people's jobs without clicking.

## The owner's answers (2026-12-24)
1. **Jobs:** the seven planned. Hunter; fisher; smithy, forge, coppersmith, smelter and mint (leather apron); mine and quarry; bakery and windmill; church; byre, coop and pigpen.
2. **When:** all day while they hold the job.
3. **Faces:** "One man one women, you can gender code certain jobs like hunter". Built as one man's and one woman's body per job (14). Skin, hair colour, sex, size and grey hair stay; the face's shape and beard come with the outfit. Read as leave, not an order: the hunter's two cuts differ clearly (hose and jerkin, or a hunting dress and bodice), and who gets which job is untouched. Making hunters always men would mean the sim choosing workers by sex.
4. **House dyes:** no.

## Where things are
- `src/render/villagerLooks.ts`: `WORK_LOOKS` (job, buildings, dyes), `workLook`, `dressed` (a villager in their work clothes), `personOf` (who they are).
- `tools/people/workClothes.ts`: the seven outfits; `villager.ts` `buildVillager` calls it. New hats in `head.ts` `buildHat`: `brim`, `cap`, `puff`. The 14 bodies: `cast.ts` `WORKERS`.
- `src/render/unitView.ts`: `villagerFor` (by job, worked out again when the job changes); scouts keep `personFor` (their `job` is a post).
- `src/render/villagerLife.ts`: who cowers (`stiffApron`).

## Result (2026-12-24)
- 14 bodies: 5,182 to 5,921 triangles near (today's 12: up to 4,430), 900 far. They share the men's and women's frames files, so no new movements. `public/units/` grew by 4.1 MB (28 files) before compression.
- Draw calls: at most one more for each new body in view, near and far counted apart (28 if all were), and the same again where they cast shadows. A bot town of 84 villagers with every trade drew 287 to 295 in all; not compared with the same town without the clothes.
- `villager-check`: all 14 pass on every clip. Fixes on the way: skirt folds (the farmer's and maid's seeds), the priest's robe shortened to 0.5 m and flared, or his legs came through at a run.
- The men in leather or baker's aprons don't cower (their aprons won't fold), like the smith's body before.
- Frame time not measured (not a milestone on the frame-time list).
- An old man who takes a trade loses his stoop and wrinkles while he holds it; his hair stays grey.
- Pictures: `milestones/9q-shots/` (`work-*`: software renders; `game-*`: the real game).
- **Owner playtest:** look at the town from above and name five people's jobs without clicking.

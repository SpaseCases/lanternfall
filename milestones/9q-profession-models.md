# Milestone 9q: Villagers dressed for their work (☁🖥 Duet or PC, 📷)

**Shelved (owner, 2026-12-24: "shelve them like the dogs milestones"). Don't start it until the owner asks.**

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

## Questions (each has a recommended answer; silence keeps it)
1. **Which jobs?** Recommended: the seven easiest to tell apart: hunter (green hood, leather jerkin, quiver), fisher (wide hat, rolled sleeves), smith and forge workers (leather apron), miner and quarryman (cap, dusty clothes), baker and miller (white apron and cap), priest (robe), herder (cloak and straw hat). The rest keep today's clothes.
2. **When do they wear it?** Recommended: all day while they hold the job, at home and by the hearth too, so you always know who is who.
3. **New bodies or dressed-up old ones?** Recommended: new clothes on the bodies there are, with the same faces and movements. Quicker, and people keep their looks.
4. **Do the noble house's dyes (9j) show on them?** Recommended: no. Work clothes keep their own colours so jobs stay readable; soldiers carry the crest.

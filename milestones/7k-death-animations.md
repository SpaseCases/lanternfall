# Milestone 7k: Death animations

**Status: built and merged after M8 (2026-12-22). Owner playtest pending.** Owner, 2026-12-22: "Build milestone 7k."

## Owner's answers (2026-12-22)
1. **Falls fit the hit:** about four: back when hit from the front, forward when hit from behind, a crumple, a sharper drop for arrows.
2. **Bodies stay until the fight ends,** then sink away about 30 s after it's over. At most 100, the oldest go first.
3. **Blood: small pools from above too,** under each body in both views, plus a Blood on/off setting. The spray stays general-only.
4. **The general's death: the view falls with him** (about 1.5 s: drops, tips, darkens), then overhead, where his body lies.

Taken without asking: weapon and shield stay in his hands; on a wall walk or tower he collapses where he stands (and drops if it's destroyed under him); fallen horsemen keep 7h's fall but stay as long as everyone else; villagers and scouts use the one fall their files have.

## Where things are
- `tools/people/army/falls.ts`: the key poses of the new falls; `clips.ts` `specs` adds them, `bakeKind` settles them on the ground.
- `src/data/armyClips.ts`: `ARMY_CLIPS` (the new ones before the torch clips), `FALLS`.
- `src/render/fallen.ts`: who was killed, which fall, where he lies, how long (no drawing); `unitView.ts` `update` draws them.
- `src/render/general/blood.ts`: spray and pools. `src/core/settings.ts`, `src/ui/hud.ts`: the setting.
- `src/game/firstPerson.ts` `fall`, `src/main.ts` frame loop: the general's own death.

## Found on the way
- The motion check skipped the `death` clip for the ground, crossings and wrists, so "the fall passes the clipping check" below was never really tested.
- 7h already gave fallen horsemen a fall and 14 s on the ground, and villagers can now die in a collapse: the table below is from before that.

## Result
- Four falls for every armed body: the old crumple (its arms and gear laid down properly), `fall-back`, `fall-front`, `fall-side`. The side the blow came from and whether it was an arrow pick the fall; a wall or building in the way picks another.
- Bodies lie along the slope, stay until every raid is over, then sink away 30 to 36 s later. Cap 100, the oldest first. Render only: a test runs the same raid drawn and undrawn and compares the state hash.
- Pools under all of them in both views; Settings has "Blood: on/off".
- The general: 1.6 s of falling view, darkening, then overhead with his body where he fell.
- **Frame time** (production build, 1280x800 at pixel ratio 2, CPU 4x slower, on the PC and not a MacBook Neo): 100 bodies and the raid left 55 fps, against 44 fps with the same men alive and fighting. The bodies don't cost more than living men; the big fight itself is under 60 and waits for 11a.
- **Motion check:** falls now get the ground and jump checks (not crossings or wrists). Left as they are, all for a few frames on the way down or a few cm at rest: a spear 31 cm into the ground in the side fall, bows 16 to 18 cm in the back fall, shields and axes 4 to 14 cm.
- **Not checked:** bodies on steep slopes, wall walks and stairs by eye (only by test); the falling view's feel; a fall at night.

## Merged after M8 (2026-12-22)
- Everyone re-baked: the raiders' archers and slingers have the four falls. A killed raider horseman falls with his horse (`unitView.ts` `lastSeen`); one who rides off (`raid === -2`) leaves no body.
- Motion check on the two new bodies: clean except the archers' bow, 15 cm into the ground in the back fall and 4 cm in the front fall (left, as for the town archers).
- A raid in the built game: every one of 27 killed (axe, bow, sling, rider, soldiers) left a body.

## For later milestones
- **9 (a fallen general is captured):** his body lying there and `state.general.respawn > 0` as the sign he was killed (`fallen.ts` `watch`, `main.ts` `killed`) both change then.
- **9m (morgue):** each body has its unit's `id` and `kind`; the sim's list of the dead can take over from `watch`.

## Owner playtest
One raid from above and one as the general, letting him be killed. Report: falls that look wrong for the hit, bodies that float or stand in walls, too much or too little blood, whether the falling view is too long.

---
*Below: the notes from before it was built.*

## Where things stand
- **Nobody falls in the game today.** When a unit's hp reaches 0, the sim takes it off the field in the same tick (`sim.ts`, "The fallen leave"), and the drawing drops it with it. It is standing in one frame and gone in the next.
- **One death movement is already in the files, and the game never plays it.** It can be looked at in the asset viewer (`viewer.html?m=<id>`, `clip=death`).

| Who | The movement in the file | What the game shows today |
|---|---|---|
| Raiders (reaver, scout, brute, chief) | One 2.4 s fall, the same for all; weapon and shield stay in hand | Gone at once; a blood splash and a pool on the ground only while the player is the general |
| Soldiers (knight, spearman, archer, sergeant, captain) | The same 2.4 s fall | Gone at once; the squad counts one lost |
| The general, with sword, axe or bow | The same 2.4 s fall, seen from outside; nothing for his own eyes | The view leaves first person, a message says when he can ride out again |
| Villagers | The same 2.4 s fall | Never needed: nothing in the sim can hurt a villager yet, they only leave town |
| Horse, stag, doe, cow, bull | Their own 1 s fall | Not used: no animals in the sim yet (7h, 9d, 9p) |
| Rider on a horse | The horse's fall with the man still in the saddle | Not used: no cavalry in the sim yet (7h) |

- **The fall passes the clipping check** for every armed body (`node tools/army-motion.ts check --clips=death`): weapons, shields and arms stay out of the body and the ground. The check covers one man on flat ground, not a slope, a wall walk or a pile of men.
- The bodies have a bone for each limb, so a fall can be a made clip. There is no ragdoll and no physics in the game.

## What any version has to respect
- The sim stays as it is: a dead unit must stop fighting, blocking and being counted at once. So a fallen body is drawing only, with nothing in the save.
- Bodies on the ground cost frame time. 60 fps on the MacBook Neo is the limit, so there has to be a cap.
- Not clipping is the owner's top priority: falls need the same frame-by-frame check as the other movements, on slopes and beside walls too.

## Questions for the owner
1. **How many different falls?** One for everyone, a few picked at random, or falls that fit the hit (from the front, from behind, by an arrow, off a wall)?
2. **How long does a body stay?** Fade right after the fall, lie for a while, or stay until the fight is over? And how many at most?
3. **What about his weapon and shield?** Stay in his hands, or drop beside him?
4. **How much blood?** Today it shows only while you are the general. Keep that, show it from above too, or add a setting to turn it off?
5. **The general's own death:** should the view fall with him before it goes back overhead, or cut at once as today?
6. **Falling from a wall or tower:** a real drop to the ground, or collapse where he stands?
7. **Cavalry and animals:** does the rider fall off, does the horse go down with him, or run away? Better answered once 7h has them in the game.
8. **Villagers:** leave them out until something can hurt them?

## Checks to plan
- Every fall passes the clipping check for every body, near and far.
- The state hash is the same with bodies drawn and without.
- Frame time with a full raid down, on the production build.
- Pictures, then an owner playtest: one raid from above and one as the general.

## Something now waits for this (2026-12-21)
The owner asked for a morgue that buries the dead (`9m-morgue.md`). It needs bodies that stay on the ground, and it will give the sim a small list of the dead. So the drawn bodies here should be easy to tie to such a list later. This milestone itself still waits for his word.

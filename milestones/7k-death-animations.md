# Milestone 7k: Death animations (not started)

**Status: not started, and waiting for the owner's word.** Owner, 2026-12-21: "Add a milestone about death animations but don't do it yet." Nothing below is built, and no question here has a chosen answer.

## Where things stand
- **Nobody falls in the game today.** When a unit's hp reaches 0, the sim takes it off the field in the same tick (`sim.ts`, "The fallen leave"), and the drawing drops it with it. It is standing in one frame and gone in the next.
- **One death movement is already in the files, and the game never plays it.** It can be looked at in the asset viewer (`viewer.html?m=<id>`, `clip=death`).

| Who | The movement in the file | What the game shows today |
|---|---|---|
| Raiders (reaver, scout, brute, chief) | One 2.4 s fall, the same for all; weapon and shield stay in hand | Gone at once; a blood splash and a pool on the ground only while the player is the general |
| Soldiers (knight, spearman, archer, sergeant, captain) | The same 2.4 s fall | Gone at once; the squad counts one lost |
| The general, with sword, axe or bow | The same 2.4 s fall, seen from outside; nothing for his own eyes | The view leaves first person, a message says when he can ride out again |
| Villagers | The same 2.4 s fall | Never needed: nothing in the sim can hurt a villager yet, they only leave town |
| Horse, stag, doe, cow, bull | Their own 1 s fall | Not used: no animals in the sim yet (7h, 9d) |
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

# 9 · The general in the real game (🖥 PC only)

Branch `m9-general`, from `m8c-warlords` at `840184a`. Row: `GAME_DESIGN.md`, 9. Opus 5.6.

## The ask
- Owner, 2026-12-22: a fallen general is captured; dying needs a consequence and a way to get him back.
- He fights in sieges, calls nearby squads and can fire a ballista (7n, question 4).

## Answers (owner, 2026-12-22)
1. **Ransom: cheap.** 30 gold and 15 food in year 1, rising slowly. Paid, he's back at the keep at once. Storming the camp frees him for nothing.
2. **Calling squads: three keys.** Within 40 m: follow, charge where he looks, hold here.
3. **Ballista:** climb up, E, aim by looking, click. The crew's bolts, range and reload.
4. **Strength:** on foot with sword and shield, played well, worth 4 or 5 raiders.

## Where things are
- `src/sim/capture.ts` (new): `capture`, `ransomPrice`, `ransomProblem`, `payRansom`, `freeFrom`. Called from `sim.ts` `step` (he falls), `territory.ts` `checkCamps` (his camp falls).
- `src/sim/general.ts`: `commandGeneral`, `generalGone`, `generalAct` (E takes the ballista). `General.captive` replaces `respawn`.
- `src/sim/engines.ts`: `takeEngine`, `aimByHand`, `stepEngines`, `flyBolt` (his bolts drop past the crew's range).
- `src/sim/army.ts`: `callSquads`, `stepSquad` (order `follow`, `SQUAD.breakAlone`).
- `src/game/firstPerson.ts` (keys C, V, X; eyes at the ballista), `src/ui/generalHud.ts`, `src/ui/siegeWords.ts` `campWords`, `src/main.ts` `killed`.
- Drawing: `src/render/fallen.ts` `watch`, `src/render/unitView.ts` (the captive by the camp's fire).
- `tools/duel-check.ts` (new), `test/capture.test.ts` (new).
- Captive body: `tools/people/army/clips.ts` kind `general-held` (clip `rest`), baked to `public/units/general-held.bin`.

## Result (2026-12-22)
Built. Save version 28 (older saves are refused).
- `npm test`, typecheck, build: pass. `headless-raid 10 12` and `year-runner 2 5`: the same as before the milestone without the general (only the state hashes differ, from the new fields).
- `duel-check`: sword 5 axemen (15/16 won), 6 (4/16). Mace 5, axe 8: the axe kills in one blow, so slowing it hardly helped; left alone.
- `squad-check --only=M` and `siege-check --quick`: as expected.
- Browser: captured, the panel, "Show the camp", ransom paid, tower climbed, ballista taken and shot (hits at 20 to 50 m on the crosshair, past its reach at 60), follow and hold.
- 2026-12-23, after the owner's first look: no ransom during a raid; a raider really carries him off (`capture.ts` `stepCaptive`, `bearerBrain`, `gotAway`; drawn in `unitView.ts`). Tests and a browser look cover both.
- 2026-12-23, owner: "Have it so two carry him between them". `CaptiveWay.mate`, the pair's pace in `units.ts` `raiderSpeed`, `carryPole` in `unitView.ts`; raiders on foot now follow the order to go home (`sim.ts`), which only riders did.
- **Not checked:** a charge call in the browser (tests cover it); mouse feel; a whole siege played as him.

**Owner playtest (pending):** a full winter siege, half overhead, half as the general. Report: is he too strong or weak, do C, V and X do what you expect, is the ballista easy to aim, does being captured sting enough.

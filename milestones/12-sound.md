# Milestone 12: Sound (🖥 PC only)

Branch `m12-sound`, 2026-12-24. Goal and done-when: `GAME_DESIGN.md` row 12. Everything is synthesized in code.

Claude can't hear any of it: levels are measured from rendered WAVs, then the owner listens. **Built, not heard, until the owner reports.**

## The owner's answers (2026-12-24)
1. **Music:** "Quiet lute and drums", pieces that change with season and danger; "Have heraldry music on the main menu".
2. **Style:** natural but simple. "I want to avoid the high pitched synthy audio that opus 5.5 produced".
3. **Most important:** raids and combat, then building and town life, then ambience.
4. **Listening:** WAVs sent to the phone. "If we can't get the natural sounds right we should use outside sound generators, but try here first."

5. **After the first listen:** "Get some crickets and songbird songs to add. The menu music, town music, and raid all needs to be redone. Use outside tools if you have to". Then: "Def use kings feast for the menu music"; the rest was left to Claude.

## Where things are
- `tools/sound-import.ts`: `SOUNDS` (how each recorded sound is cut and layered), `LOOPS`, `MUSIC`; writes `public/sound/` and `src/data/soundCuts.ts`. `tools/audio-browser.ts`: `decode`, `encode`.
- `src/audio/bank.ts`: `RECORDED`, `RECORDED_LOOP`, `SHOT`, `LOOP` (loudness), `PIECE` (which music when), `make`.
- `src/audio/dsp.ts`, `shots.ts`, `loops.ts`: the sounds still drawn in code. `worker.ts` draws them in the background.
- `src/audio/mixer.ts`: `cut` (recordings), `sing` (music), `play`, `setBeds`: the only file that plays anything.
- `src/audio/ears.ts`: `Ears`, `beds`, `wildCall`, `pieceFor`: what there is to hear. `index.ts`: `sound`.
- `src/core/settings.ts`, `src/ui/settingsPages.ts`: the three sliders. `tools/sound-check.ts`, `sound-clips.ts`, `test/audio.test.ts`.

## Result (2026-12-24): second version; the owner listened: "Like it"
- **Recorded, all CC0:** fighting, bows, engines, horns, shouting, songbirds and a nightingale; three loops (a fight, crickets, birds all about); 8 pieces of music. 1.9 MB of sounds, 14 MB of music.
- **Still drawn in code:** wind, rain, water, fire, the town's talk and tools, bells, small signals, pigeon, cuckoo, owl, rook, frog.
- **When:** songbirds on spring and summer days, a nightingale on spring nights, crickets on summer nights and faintly in autumn. They hush in rain and near a fight.
- **Seen in the browser (production build):** King's Feast on the title, The Bard's Tale in spring, Battle and the recorded fight in a raid; no console errors.

**What fell short:** the first version's music and raid (drawn in code). Steel still has more high sound than the drawn version: 2 to 39% above 3 kHz by take.

**Assumed:** which piece suits which season, from names, tags and measurements, since Claude can't hear them.

**Not checked:** the first-person view, pause and speed x3 in a fight; frame rate at 4x CPU slowdown; Safari, which may not play Ogg Opus in older versions.

RandomMind is credited on the title screen (owner: "credit this guy"); the rest of `CREDITS.md` goes on 14's credits screen.

## Left to notice while playing
1. Town music: which pieces to keep, which to swap.
2. The raid: do swords, bows and shields sound right now? Do the horns start and stop cleanly?
3. Birds and crickets: too loud, too quiet, too often?
4. Anything else: which clip, which second.

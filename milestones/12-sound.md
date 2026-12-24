# Milestone 12: Sound (🖥 PC only)

Branch `m12-sound`, 2026-12-24. Goal and done-when: `GAME_DESIGN.md` row 12. Everything is synthesized in code.

Claude can't hear any of it: levels are measured from rendered WAVs, then the owner listens. **Built, not heard, until the owner reports.**

## The owner's answers (2026-12-24)
1. **Music:** "Quiet lute and drums", pieces that change with season and danger; "Have heraldry music on the main menu".
2. **Style:** natural but simple. "I want to avoid the high pitched synthy audio that opus 5.5 produced".
3. **Most important:** raids and combat, then building and town life, then ambience.
4. **Listening:** WAVs sent to the phone. "If we can't get the natural sounds right we should use outside sound generators, but try here first."

## Where things are
- `src/audio/dsp.ts`: noise, filters, struck things (`strike`), plucked strings (`pluck`), horns (`blow`), voices (`voice`), echo (`hall`), loudness (`loudness`). Pure number code, no WebAudio: it runs the same in Node and the worker.
- `src/audio/shots.ts`: one-shots; `loops.ts`: ambience; `music.ts`: the pieces; `bank.ts`: every sound's loudness and takes, and `make`.
- `src/audio/worker.ts`: renders in the background. `src/audio/mixer.ts`: WebAudio, the only file that plays anything.
- `src/audio/ears.ts`: what the sim's state just did, as cues (pure, reads only). `src/audio/index.ts`: `sound`, what `start.ts` and `main.ts` call.
- `src/core/settings.ts`, `src/ui/settingsPages.ts`: the three sliders.
- `tools/sound-check.ts`: WAVs, measurements, pictures of the sound, and the clips for the phone. `test/audio.test.ts`.

## Result (2026-12-24): built, not heard
- 48 one-shots, 10 ambience loops and 6 pieces, about 0.1 to 1 s of drawing each at most, in a background worker. Three sliders in Settings: Music, Battle and town, Nature.
- **Music:** horns, lute and drum on the title; one quiet lute piece a season (soft drum in summer and winter); war drums and far horns while raiders come.
- **Measured:** every sound is at its set loudness; no whistle stands out in any; at most 12% of any sound's energy is above 3 kHz (turning a page, a step in snow). The loops and lists are in `tools/sound-check.ts`'s output.
- **Cost:** listening to a town of 64 units and 59 buildings takes 0.03 ms a frame on average (Node). In the browser pane the same scene ran at 5 fps before sound was on and 6 after; that pane is always slow, so it says nothing about the real frame rate.
- **Seen in the browser (production build):** title music starts after the first click, the season's piece in a town, the danger piece in a raid, no console errors.

**What fell short:** the ballista, catapult, ram, boulder and raid horn couldn't reach the loudness first planned without distorting, so their targets were lowered 1.5 to 5.5 dB.

**Assumed:** no songbirds, crickets, farm animals or lone cries, because made-up ones come out shrill or false. Nothing plays before the first click or key (a browser rule).

**Not checked:** how any of it sounds; combat sounds, the first-person view, pause and fast speed heard in the running game (the raid clip runs the real sim, outside the browser); frame rate at 4x CPU slowdown; other browsers.

## Owner's listening pass: what to report
Clips: 1 menu, 2 town music, 3 a raid, 4 a town at work, 5 land and weather, 6 one by one.
1. Anything high-pitched, buzzy or synthy: which clip, which second.
2. Does the menu sound heraldic, and does the lute sound like a lute?
3. The raid: do swords, arrows and shields sound like themselves? Is it a mush?
4. Anything too loud or too quiet next to the rest.
5. Is it good enough to keep, or should some sounds come from an outside generator?

One by one (seconds): 0 town horn, 7 raid horn, 13 victory horn, 19 and 20 swords, 22 shield, 23 body hit, 24 bow, 25 arrow landing, 26 ballista, 27 catapult, 29 boulder, 32 ram, 34 collapse, 38 cheer, 42 hammer, 43 axe, 44 pick, 45 anvil, 47 bell, 52 lute strum.

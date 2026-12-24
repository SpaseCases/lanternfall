# Milestone 12: Sound (🖥 PC only)

Notes written on the PC, 2026-12-24. Goal and done-when: `GAME_DESIGN.md` row 12. Everything is synthesized in code.

Claude can't hear any of it: levels are measured from rendered WAVs, then the owner listens. **The owner is away from the PC,** so the listening pass waits, or uses WAVs sent to the phone.

## Before building
- `grep -n` the `game-design` skill's `reuse-catalog.md` for the sound synth, and read its `sound.md`.
- `grep -rn "AudioContext" src` to see what the game already plays.

## Questions (each has a recommended answer; silence keeps it)
1. **Music?** Recommended: none, only the seasons' ambience and a horn before raids. Other choice: quiet lute and drum pieces that change with season and danger.
2. **How real?** Recommended: natural but simple. Other choice: chunky, retro sounds to match the pixels.
3. **What matters most?** Recommended: raid warning and combat first, then building and town life, then ambience.
4. **Listening while away?** Recommended: send a few WAVs to the phone. Other choice: wait for the PC.

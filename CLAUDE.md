# Lanternfall

A medieval frontier city builder with siege defence: build and claim regions in spring and summer, hold off raids (day or night) and a winter siege, and drop into your general in first person. Browser game.

## Read first
- `GAME_DESIGN.md`: the design, hard limits, risks, and the **milestone list with ☁/🖥 flags and status**. Use `grep -n` to find a section, then read that range.
- The current milestone's notes: `milestones/<n>-<name>.md`.
- `DECISIONS.md` headings (why things are the way they are), and the newest entries in `FEEDBACK.md`.
- Skills: `game-design` (building and checking), `game-planning` (the question round at a milestone's start), `working-efficiently`.

## Stack
- TypeScript, Vite, Three.js. Node tests (set up in M1).
- Hosting: Firebase Hosting (set up in M13). Every asset is bundled locally; the school network blocks GitHub and many CDNs.

## Hard limits
- **60 fps on a MacBook Neo** (A18 Pro, 5-core GPU, 8 GB, 2408×1506). Until real ones arrive, measure on the **production build** (`npm run preview`) in Chrome at 4× CPU slowdown, 1280×800, pixel ratio 2.
- **The simulation is pure and seeded:** a fixed tick, plain-JSON state, no `Math.random`, `Date.now`, `performance.now` or DOM under `src/sim/`. A test enforces this. Rendering reads the sim state and never writes it.
- **The general is a normal sim unit** driven by player input commands. Switching between overhead and first person changes only the camera and the input routing, never the sim.
- **Saves are the versioned sim state.** Any change to the state shape bumps the version and adds a migration with a test.
- Art is built in code or comes from CC0 sources (every row goes in `CREDITS.md`). Sound is synthesized. No accounts and no online play in v1.

## Commands
(filled in by M1: dev, preview, test (quiet reporter), headless check tools)

## Git, pushing and deploys
- Commit at the end of each milestone. **Ask the owner before any push or deploy.**
- ☁ milestones are built by Duet on branch `m<N>-<name>` as a PR (`game-design` `workflow.md` section 3). Never build a milestone that `GAME_DESIGN.md` marks "☁ Duet". The PC session reviews and merges with `git merge --no-ff`.

## Code map
(add a row per file as the code grows; mark any file over ~400 lines "read by range")

# Compact instructions
When compacting, keep: the current milestone number and its notes file path, the files being changed, test and check-tool status with numbers, open decisions and the owner's answers in their own words, and what's left. Re-read the milestone notes file after compacting.

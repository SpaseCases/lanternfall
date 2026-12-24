# Lanternfall

A medieval frontier city builder with siege defence: build and claim regions in spring and summer, hold off raids (day or night) and a winter siege, and drop into your general in first person. Browser game.

## Read first
- **Unit tests to run (since 2026-12-24):** 9l was merged without running `npm test` after its last change. The next session that builds anything runs it first and fixes what fails; look first at `test/siege-camp.test.ts`, `test/siege.test.ts` and `test/raids.test.ts` (why: `milestones/9l-fix-and-balance.md`, session 4). Remove this line once they pass.
- **The owner is away from the PC, on their phone (since 2026-12-22):** before starting, read "Owner away from the PC" in `GAME_DESIGN.md`, "Who builds". Remove this line when they're back.
- `GAME_DESIGN.md`: the design, hard limits, risks, and the **milestone list with ☁/🖥 flags and status**. Use `grep -n` to find a section, then read that range.
- The current milestone's notes: `milestones/<n>-<name>.md`.
- `DECISIONS.md` headings (why things are the way they are), and the newest entries in `FEEDBACK.md`.
- Skills: `game-design` (building and checking), `game-planning` (the question round at a milestone's start), `working-efficiently`. They live on the owner's PC and in the private repo `SpaseCases/claude-skills` (which Duet's setup script clones), not in this repo; a session without them follows this file, "Who builds" in `GAME_DESIGN.md` and the milestone's notes.

## Stack
- TypeScript, Vite, Three.js. Node tests (set up in M1).
- Hosting: Firebase Hosting (set up in M14). Every asset is bundled locally; the school network blocks GitHub and many CDNs.

## Hard limits
- **60 fps on a MacBook Neo** (A18 Pro, 5-core GPU, 8 GB, 2408×1506). Until real ones arrive, measure on the **production build** (`npm run preview`) in Chrome at 4× CPU slowdown, 1280×800, pixel ratio 2.
- **The simulation is pure and seeded:** a fixed tick, plain-JSON state, no `Math.random`, `Date.now`, `performance.now` or DOM under `src/sim/`. A test enforces this. Rendering reads the sim state and never writes it.
- **The general is a normal sim unit** driven by player input commands. Switching between overhead and first person changes only the camera and the input routing, never the sim.
- **Saves are the versioned sim state.** Any change to the state shape bumps the version and adds a migration with a test. **For now (owner, 2026-12-14: "no one has played yet"):** a bump may drop older saves instead; `migrate` refuses them cleanly and the game starts a new town (test that). Back to migrations once people play.
- **No players (owner, 2026-12-22):** no one has played the game and no one will until the owner says so. Don't worry about save formats, or about an update interrupting or changing the live game: a save change still bumps the version so old saves are refused cleanly, with no migration.
- Art is built in code or comes from CC0 sources (every row goes in `CREDITS.md`). Sound is synthesized. No accounts and no online play in v1.

## Which checks, when (owner, 2026-12-22: too many checks were slowing development)
This section wins over older milestone notes and over the skills where they ask for more.
- **While building:** typecheck and only the test files for what you changed (`node --test --test-reporter=dot test/walls.test.ts`).
- **Once, before the milestone's commit:** `npm test`, typecheck, build; `npm run test:animals` only if the farm animals or their bake code changed; the check tools the milestone's row names.
- **Clipping and motion checks:** once at the end, only on models that changed (`--only`, ids, `--kinds`, `--clips`). Fix what shows from overhead or in the general's own view; leave the rest and don't run again for it.
- **Looks:** one picture sheet or browser look at the end, then one more after fixes. More only when the look itself is the job, or the owner asks. No videos unless asked.
- **Balance (owner, 2026-12-23):** no `year-runner` in ordinary milestones, even when the economy changed or a milestone's row or notes ask for it; all bot-town runs wait for 9k (tests everything, changes nothing) and all tuning for 9l (fixes what 9k found). Run one only if something looks broken. A new building still gets its unit tests, and the bot is taught to use it.
- **Frame time:** one reading, only in milestones that draw a lot more (7h, 7r, 9h, 9m, 9r) or if it looks slow. Tuning waits for 11a and 13. If it is far over budget, stop and change the design now.
- **Never skipped:** the same-seed (state hash), save and `src/sim/` purity tests. A failing check that isn't about clipping or balance is fixed before the commit.

## Reading code and keeping the context small
Whole files fill the context, it compacts, and the same files get read again. So:
- **Read functions, not files.** `node tools/outline.ts src/sim/walks.ts` lists what's in a file (about a sixth of its size); `node tools/outline.ts src/sim/walks.ts wayUp,stepWalks` prints just those. Never `cat` several source files in one go, and read only what the next edit needs.
- **Write down what you found.** Before the first edit, put a "Where things are" list in the milestone's notes (`file.ts`: function names, one line on what changes there) and keep it current. After a compaction, work from that list with `outline`, not by reading the files again.
- **Big milestones take two or three sessions:** the sim with its tests first, then drawing and UI, each ending in a commit and up-to-date notes. Past about 200K tokens, or at the first compaction, finish the step, update the notes and tell the owner the one line that starts the next session.

## Commands
- `npm run dev`: dev server. `npm run build` then `npm run preview`: the production build, for every performance check. `.claude/launch.json` has both (dev 5180, preview 4180).
- `npm test`: Node's test runner with the dot reporter, so it prints only failures; `npm run test:animals`: the farm animals' slow tests (`test/slow/`, about a minute). Node 24 runs the `.ts` files directly (type stripping: import with `.ts` extensions, no enums).
- `npm run typecheck`: the app plus `test/`, `tools/` and `src/sim` under Node types.
- Performance check: chrome-devtools MCP `emulate` with `cpuThrottlingRate: 4` and `viewport: "1280x800x2"`, reload, then read `stats()`. The built-in browser pane can't throttle the CPU and caps its own frame rate.
- **Everything else is in `TOOLS.md`, one line per tool with its options. `grep -n` it, don't read it whole.** The usual ones: `asset-shot` (one model, checked and drawn: use it first), `clip-check` (buildings and props), `army-motion` and `villager-check` (people moving), `farm-motion` and `tack-check` (animals, the ridden horse), `collision-check` (walking through things), `headless-raid`, `siege-check` and `squad-check` (fights), `year-runner` (economy), `map-render` (land). Also there: the asset and socket viewers, and the browser dev hook (`grep -n "Dev hook" TOOLS.md`).

## Git, pushing and deploys
- Commit at the end of each milestone. **Ask the owner before any push or deploy.** A push to `main` deploys to the public GitHub Pages site (https://spasecases.github.io/lanternfall/).
- Milestones marked "☁🖥 Either" in `GAME_DESIGN.md` can be built by Duet or on the PC (owner, 2026-12-21), on branch `m<N>-<name>`; Duet opens a PR (`game-design` `workflow.md` section 3). Build one of them at a time, because two builds in the sim collide: before starting, `git fetch` and check that its branch doesn't exist yet. **No separate PC review (owner, 2026-12-16; overrides `workflow.md` 3d):** Duet checks its own work, writes the next Either milestone's notes in the same PR, sends the screenshots its row lists (📷), and the owner merges on GitHub. Before merging, the PC checks only a row marked "🖥 look check" or a PR that asks for it; the rest it looks at when its own next milestone starts (`GAME_DESIGN.md`, "Who builds").

## Code map
**`CODE_MAP.md` has a row per file: `grep -n` it for the topic or file before searching the code; don't read it whole.** Add or change the row when you add a file or change what one does.
- `src/sim/`: the rules (pure, seeded); every tuning number in `config.ts`, the state in `types.ts`, one tick in `sim.ts`.
- `src/render/`: drawing only; `city/` buildings, land and plants, `general/` the first-person view.
- `src/game/`: camera, input, orders. `src/ui/`: HUD and panels. `src/data/`: shared lists and baked numbers. `src/dev/`: viewers and model checks. `src/core/`: loop, settings, storage. `src/main.ts`: wires it together.
- `tools/`: checks, pictures and bakes; `people/` villagers and army, `bake/` animals and the old cast. `test/`: `npm test`; `test/slow/`: `npm run test:animals`.

# Compact instructions
When compacting, keep: the current milestone number and its notes file path, the full path of every file changed or being changed, test and check-tool status with numbers, open decisions and the owner's answers in their own words, and what's left. Keep function names with their files, not code. After compacting, re-read the milestone notes file, then only the functions the next step needs (`tools/outline.ts`).

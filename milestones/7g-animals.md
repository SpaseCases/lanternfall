# Milestone 7g: Spike: animals and riders

🖥 PC only · Opus 5.5 high. Notes started at the end of 7d (2026-12-20); the question round happens when 7g starts.

## Goal (from `GAME_DESIGN.md`)
**We make the horse and the deer ourselves** (owner, 2026-12-16: "Maybe make the deer and horse"), in code like the rest of the cast: one four-legged skeleton with adjustable proportions, and walk, trot, gallop, graze, rear and fall motions made in code. **Horse first, shown to the owner before the rest**; then the deer (stag and doe) from the same skeleton, and a rider on the horse. Cow, pig and sheep try the same skeleton; fish and chickens are small and simple.

**Done when:** every animal in the asset viewer with its clips; 100 riders and 100 animals measured against the crowd budget; feet don't slide at any speed. **Owner approves the horse, then the deer**, in the viewer. If the horse isn't good enough after two rounds, fall back to a free CC0 horse (asks before downloading; licence row).

## Start with the short look (`GAME_DESIGN.md`, "Who builds")
At what Duet merged since 7d: **7e** (hills, creeks, bigger trees, ore, the ring of mountains) and **7f** (camp → hall → manor → keep). Loads, no errors, frame time only (owner, 2026-12-16: no full PC review of Duet's work). 7d's numbers to compare against: JS work 2–7 ms, GPU 2–4 ms a frame at 4× CPU slowdown on this PC; the DevTools Chrome window here throttles its frame rate when off screen, so read `stats().workMs`/`gpuMs`, not fps.

## Open questions (for the question round)
1. **How the horse should read** from overhead and close up: a sketch or two of proportions (heavy war horse vs lighter riding horse) before any code.
2. **Rider:** reuse a knight body from the 4b cast on the horse, or a dedicated rider body?
3. **Gaits shown first:** walk and gallop only for the first look, or all six motions?
4. **Fallback threshold:** "two rounds" as planned, or a different limit before trying a CC0 horse?

## Read first
- `reference/quaternius/` and `tools/bake/` (how the human cast is baked), `src/render/crowd.ts` (GPU skinning from a bone texture), `src/dev/catalog.ts` (the viewer's list), `game-design` `models.md` section 5.

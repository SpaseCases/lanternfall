# 14: ship ✅ (2026-12-24)

Row in `GAME_DESIGN.md`. Built on the PC, Opus 5.6.

## The owner's answers
- Address: asked which is easiest to find, floated "lanternfalls", no rename now. Built: **playlanternfall.web.app** (own Firebase project; lanternfall.web.app is another game).
- GitHub Pages stays. People start playing, so saves are kept from version 44 on. Publish everything, Basecamp included.
- Credits: only the music, the rigging, Case and Claude. "0.9 beta" on the screen.

## Where things are
- `src/ui/credits.ts`: `creditsPage`; `src/ui/version.ts`: `VERSION`, `mountVersion` (called in `start.ts`); `title.ts`: the Credits button.
- `firebase.json`, `.firebaserc`; `src/sim/migrate.ts`: `OLDEST` stays 44 (`test/saves.test.ts`).
- Basecamp: `C:\Users\Casec\Documents\site-games\launcher`: `games.config.mjs`, `patch-notes.mjs` (`EXTERNAL_NOTES.lanternfall`), the `lantern` tent and its run in `src/mountain.js`, art in `public/art/lanternfall/`.

## Result
- Tests, typecheck and build pass. On the live site, in a clean browser with every other host blocked: a town founded through the menus in 7 s, still there after a reload, no request to another host, no errors.
- Pictures: `14-shots/`.

## Not checked
- The school network, and a real school Mac (Auto graphics: Medium or better in an ordinary town?).
- The sound on the live site was not listened to.

## Owner playtest
Classmates on school Macs: does playlanternfall.web.app open, does it stay smooth, does a town come back the next day?

## Open
- A new name, since another Lanternfall exists. If it changes: the address, Basecamp's entry, the title and the save store's name (keep reading the old one).

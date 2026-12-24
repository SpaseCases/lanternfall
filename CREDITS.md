# Credits and licenses

Every third-party asset, font, model or sound gets a row. Prefer CC0. CC-BY also needs a credit on the in-game credits screen. Never use non-commercial, no-derivatives or unclear licenses.

| Asset | Source | Author | License | URL | Used in |
|---|---|---|---|---|---|
| KayKit Adventurers Character Pack 1.0 (Knight, Barbarian, Rogue_Hooded, their weapons and animations) | GitHub `KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0` | Kay Lousberg | CC0 | https://kaylousberg.com | M3 only (replaced in M3b); the `--kaykit` bake route still reads it into `reference/baked-kaykit/` |
| Universal Animation Library (UAL1, Standard): idle, walk, jog, sword attack, death, interact clips | itch.io | Quaternius | CC0 | https://quaternius.itch.io/universal-animation-library | `public/units/*.bin` (baked by `tools/bake-characters.ts`): every character's animations, and (4b part 2) the finger poses the hands keep |
| Universal Base Characters (Standard): Superhero_Male_FullBody head and forearms, Hair_SimpleParted, Hair_Beard | itch.io | Quaternius | CC0 | https://quaternius.itch.io/universal-base-characters | Not baked since 4b part 2 (the cast is built in code); was: heads, hair, the villager's arms |
| Modular Character Outfits, Fantasy (Standard): Male_Ranger, Male_Peasant | itch.io | Quaternius | CC0 | https://quaternius.itch.io/modular-character-outfits-fantasy | Male_Ranger's skeleton and bind pose: every character rides it (4b part 2: no outfit meshes are baked any more; the cast is built in code, `tools/bake/castBodies.ts`) |
| Horse (from the Ultimate Animated Animal Pack) | poly.pizza | Quaternius | CC0 1.0 | https://poly.pizza/m/qvTrSG9pZF | 7g: the game's horse (owner picked it over the code-built one, 2026-12-21), baked into `public/units/horse.bin` (idle, walk, gallop, graze = Eating, fall = Death, rear = Attack_Kick); source GLB in `reference/packs/quaternius-animals/` (committed, so any checkout can bake) |
| Stag (from the Ultimate Animated Animal Pack) | poly.pizza | Quaternius | CC0 1.0 | https://poly.pizza/m/tQdzbZ1Cmw | 7g: the game's stag, baked into `public/units/stag.bin` with its antlers (idle, walk, gallop, graze = Eating, fall = Death, rear = Attack_Headbutt); source GLB in `reference/packs/quaternius-animals/` (committed, so any checkout can bake) |
| Deer (from the Ultimate Animated Animal Pack) | poly.pizza | Quaternius | CC0 1.0 | https://poly.pizza/m/T6Cs7tmMHJ | 7g: the game's doe, baked into `public/units/doe.bin` (same clips as the stag); source GLB in `reference/packs/quaternius-animals/` (committed, so any checkout can bake) |
| Cow (from the Ultimate Animated Animal Pack) | poly.pizza | Quaternius | CC0 1.0 | https://poly.pizza/m/26zM1outCr | 7g: the game's cow, baked into `public/units/cow.bin` (same clips as the stag); source GLB in `reference/packs/quaternius-animals/` (committed, so any checkout can bake) |
| Bull (from the Ultimate Animated Animal Pack) | poly.pizza | Quaternius | CC0 1.0 | https://poly.pizza/m/a8PIIYwF7r | 7g: the game's bull, baked into `public/units/bull.bin` (same clips as the stag); source GLB in `reference/packs/quaternius-animals/` (committed, so any checkout can bake) |
| King's Feast, The Bard's Tale, Market Day, Minstrel Dance, Harvest Season, The Old Tower Inn, Exploration, Battle (the "Medieval:" pieces) | OpenGameArt | RandomMind | CC0 | https://opengameart.org/content/medieval-kings-feast, …/medieval-the-bards-tale, …/medieval-market-day, …/medieval-minstrel-dance, …/medieval-harvest-season, …/medieval-the-old-tower-inn, …/medieval-exploration, …/medieval-battle | 12: all the music: menu, the seasons, raids (`public/sound/*.ogg`) |
| Medieval sound effects: Weapon impacts (1 of 2), Weapon textures (1 of 2) | OpenGameArt | Still North Media, put up by MedicineStorm | CC0 | https://opengameart.org/content/medieval-sound-effects-weapon-impacts, …/medieval-sound-effects-weapon-textures | 12: blades, shields, bows, crossbows, engines |
| Fantasy Weapons and Apparel SFX Library | OpenGameArt | Vehicle | CC0 | https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library | 12: falling men |
| 10 Impact/Shield Blocks; Crowd Shouting/Speaking Ambience | OpenGameArt | StarNinjas | CC0 | https://opengameart.org/content/10-impactshield-blocks, …/crowd-shoutingspeaking-ambience | 12: thumps; cheers, charges and the noise of a fight |
| 35 wooden cracks/hits/destructions | OpenGameArt | qubodup (Independent NU ljudbank) | CC0 | https://opengameart.org/content/35-wooden-crackshitsdestructions | 12: timber, rams, boulders, falling buildings |
| War Horns | OpenGameArt | Eldritch Grim | CC0 | https://opengameart.org/content/war-horns | 12: the raid horns |
| Just a random fanfare | OpenGameArt | Spring Spring | CC0 | https://opengameart.org/content/just-a-random-fanfare | 12: a raid beaten |
| Ambient Bird Sounds | OpenGameArt | isaiah658 | CC0 | https://opengameart.org/content/ambient-bird-sounds | 12: songbirds |
| Bird chirping sounds | OpenGameArt | syncopika | CC0 | https://opengameart.org/content/bird-chirping-sounds | 12: songbirds |
| Crickets Ambient Noise | OpenGameArt | Wolfgang_ | CC0 | https://opengameart.org/content/crickets-ambient-noise-loopable | 12: summer nights |
| Common Nightingale's song 2 | Wikimedia Commons | Digweed1 | CC0 | https://commons.wikimedia.org/wiki/File:Common_Nightingale%27s_song_2.ogg | 12: spring nights |

The two source files the bake reads (`UAL1_Standard.glb`; `Male_Ranger.gltf` and `.bin`) are committed in `reference/quaternius/` with their CC0 licence files, so any checkout can bake. The sound packs (450 MB) are not: they go in `reference/packs/audio/<page name>/`, each archive unpacked beside itself into `x-<archive name>/`, and `tools/sound-import.ts` cuts them.

Code copied from the owner's other games is noted in each file's header (`// From <project>/<path> (<date>)`), not here.

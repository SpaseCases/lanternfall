// Every tuning number the simulation uses. Pure data: no DOM, no clocks.

/** Bump with any change to the state's shape, and add a migration (M10). 6c: 8 (the 768 m land; older saves start a new town for now). 6e: 9 (planted trees, the villager's `plant`). 7c: 10 (`Building.turn`, wall kinds, gate state). */
export const SIM_VERSION = 57;

/** Fixed simulation rate (M1 answer: 30 Hz; M3/M4 raise it if the Neo has headroom). */
export const TICK_HZ = 30;
export const DT = 1 / TICK_HZ;

/** Metres per grid tile. */
export const TILE = 2;
/** Tiles per side of the valley (6c: 384, a 768 m valley, = LAND.size; M6: 128; was 64). */
export const GRID = 384;

// ---- Time ----
/**
 * One day at 1× speed: 4 minutes, 2.5 of them light; three days a season (9a, owner, 2026-12-23: "Make the
 * seasons longer and have three days per season"; 150 s and two days before). Work stops at night, so a
 * day's daylight is as long as a whole day used to be; with the walk home, work is a fifth quicker to make up.
 */
export const DAY_TICKS = 240 * TICK_HZ;
export const DAYS_PER_SEASON = 3;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** The game starts at 06:00 on day 1. */
export const START_HOUR = 6;
/** Night runs from DUSK_HOUR to DAWN_HOUR. */
export const DUSK_HOUR = 20;
export const DAWN_HOUR = 5;

// ---- Buildings ----
export type BuildingKind = 'keep' | 'house' | 'woodcutter' | 'forester' | 'builder' | 'quarry' | 'wall' | 'gate' | 'tower' | 'stairtower' | 'enginetower' | 'farm' | 'storehouse' | 'mine' | 'smelter' | 'smithy' | 'outpost' | 'lamp' | 'barracks' | 'stable' | 'scoutpost' | 'windmill' | 'bakery' | 'granary' | 'gatherer' | 'hunter' | 'fisher' | 'smokehouse' | 'coop' | 'pigpen' | 'byre' | 'well' | 'church' | 'brewery' | 'tavern' | 'morgue' | 'forge' | 'coppersmith' | 'mint' | 'weaver' | 'market' | 'tradepost';
/**
 * The goods (M5): wood, stone, food, iron, weapons and gold, plus ore, the mine's raw stone that
 * the smelter turns into iron. Gold is the keep's treasury (house taxes). 9b: food is counted by
 * kind (FOOD_KINDS); wheat and flour aren't food until they're bread. 9e: `ore` is iron ore; the other
 * ores are named for what's in them, `steelarms` are weapons of steel and `wares` a coppersmith's.
 */
export type FoodKind = 'bread' | 'veg' | 'berries' | 'meat' | 'fish' | 'smoked' | 'eggs' | 'milk';
export const FOOD_KINDS: readonly FoodKind[] = ['bread', 'veg', 'berries', 'meat', 'fish', 'smoked', 'eggs', 'milk'];
export type Resource = 'wood' | 'stone' | FoodKind | 'wheat' | 'flour' | 'barley' | 'ale' | 'hay' | 'wool' | 'flax' | 'cloth' | Ore | 'iron' | 'steel' | 'weapons' | 'steelarms' | 'wares' | 'gold';
/** 9e: what a mine digs: iron ore, coal, copper ore and gold ore. A seam's node kind is the good it gives. */
export type Ore = 'ore' | 'coal' | 'copper' | 'goldore';
export const ORES: readonly Ore[] = ['ore', 'coal', 'copper', 'goldore'];
export type Deposit = 'stone' | Ore;
/** 9e: what the year's figures count (stats.forged): the new ores dug and goods made; gold is the mint's. */
export type Forged = Exclude<Ore, 'ore'> | 'steel' | 'steelarms' | 'wares' | 'gold';
export const RESOURCES: readonly Resource[] = ['wood', 'stone', ...FOOD_KINDS, 'wheat', 'flour', 'barley', 'ale', 'hay', 'wool', 'flax', 'cloth', 'ore', 'coal', 'copper', 'goldore', 'iron', 'steel', 'weapons', 'steelarms', 'wares', 'gold'];

export interface BuildingDef {
  /** Footprint in tiles (square). */
  size: number;
  hp: number;
  wood: number;
  stone: number;
  /** Villagers that can work here. */
  workers: number;
  /** M5: builder-seconds of work to put it up (one builder working alone). */
  build: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  keep: { size: 3, hp: 1000, wood: 0, stone: 0, workers: 0, build: 0 },
  house: { size: 2, hp: 120, wood: 20, stone: 0, workers: 0, build: 16 },
  woodcutter: { size: 2, hp: 120, wood: 15, stone: 0, workers: 2, build: 12 },
  /** 6e: plants saplings on free ground of yours round it (FORESTER). */
  forester: { size: 2, hp: 120, wood: 15, stone: 0, workers: 2, build: 12 },
  /** 7p: the builder's hut: its workers repair what's worn or damaged (REPAIR). */
  builder: { size: 2, hp: 150, wood: 30, stone: 0, workers: 2, build: 16 },
  quarry: { size: 2, hp: 150, wood: 20, stone: 0, workers: 2, build: 16 },
  /** 7c: a log palisade (grade 0); dragged as stone, or upgraded, it's a stone wall (STONE_GRADE). */
  wall: { size: 1, hp: 250, wood: 2, stone: 0, workers: 0, build: 3 },

  gate: { size: 1, hp: 600, wood: 8, stone: 0, workers: 0, build: 8 },
  tower: { size: 1, hp: 500, wood: 20, stone: 10, workers: 0, build: 20 },
  /** 7m: a stone tower with a room and stairs inside, the way up onto a stone wall. It doesn't shoot: the men on it do. */
  stairtower: { size: 2, hp: 1400, wood: 30, stone: 40, workers: 0, build: 40 },
  /** 7n: a stone tower as wide as the stair tower, its whole roof clear for a ballista or a catapult (ENGINE, put on it once it stands). Its crew climb it by ladders on the town side. */
  enginetower: { size: 2, hp: 1400, wood: 30, stone: 60, workers: 0, build: 40 },
  /** 9b: a farmhouse: its workers tend the fields dragged round it (FIELD). */
  farm: { size: 2, hp: 100, wood: 20, stone: 0, workers: 2, build: 14 },
  /** 9b: grinds wheat into flour; the bakery bakes it into bread (RECIPES). */
  windmill: { size: 2, hp: 180, wood: 40, stone: 20, workers: 1, build: 30 },
  bakery: { size: 2, hp: 160, wood: 30, stone: 10, workers: 2, build: 24 },
  /** 9b: a store for food and grain where it spoils half as fast (SPOIL). */
  granary: { size: 2, hp: 180, wood: 40, stone: 20, workers: 0, build: 28 },
  /** 9b: its worker picks the wild berry bushes in reach (BERRY). */
  gatherer: { size: 2, hp: 110, wood: 10, stone: 0, workers: 1, build: 10 },
  /** 9d: its worker shoots deer of the herds in reach (HUNT). */
  hunter: { size: 2, hp: 120, wood: 25, stone: 0, workers: 1, build: 14 },
  /** 9d: on the bank of a river or pond, its jetty over the water it fishes (FISHING). */
  fisher: { size: 2, hp: 120, wood: 25, stone: 0, workers: 1, build: 14 },
  /** 9d: smokes meat and fish, which keep then (RECIPES). */
  smokehouse: { size: 2, hp: 170, wood: 20, stone: 15, workers: 1, build: 20 },
  /** 9p: hens and pigs, a herd each with its keeper; and the byre, whose keepers tend the pastures dragged round it (LIVESTOCK, PASTURE). */
  coop: { size: 2, hp: 100, wood: 20, stone: 0, workers: 1, build: 12 },
  pigpen: { size: 3, hp: 120, wood: 30, stone: 0, workers: 1, build: 16 },
  byre: { size: 3, hp: 200, wood: 40, stone: 10, workers: 2, build: 24 },
  /** 9c: water for the homes, bakeries and breweries round it, and for putting out fires (WELL). */
  well: { size: 1, hp: 150, wood: 0, stone: 10, workers: 0, build: 10 },
  /** 9c: its priest serves the homes round it (AREA). A wooden church on a plot that a Gothic one fits (GRAND). */
  church: { size: 5, hp: 300, wood: 60, stone: 10, workers: 1, build: 40 },
  /** 9c: turns barley into ale (RECIPES). */
  brewery: { size: 2, hp: 170, wood: 30, stone: 10, workers: 1, build: 24 },
  /** 9c: its keeper fetches ale and pours it for the homes round it (AREA, ALE). */
  tavern: { size: 4, hp: 220, wood: 40, stone: 0, workers: 1, build: 30 },
  /** 9m: a dead-house: its worker brings in the fallen with a handcart and buries them in a graveyard (MORGUE, YARD). */
  morgue: { size: 3, hp: 260, wood: 40, stone: 30, workers: 1, build: 30 },
  storehouse: { size: 2, hp: 200, wood: 30, stone: 10, workers: 0, build: 24 },
  mine: { size: 2, hp: 200, wood: 30, stone: 15, workers: 2, build: 30 },
  smelter: { size: 2, hp: 200, wood: 25, stone: 30, workers: 1, build: 30 },
  smithy: { size: 2, hp: 180, wood: 30, stone: 20, workers: 1, build: 30 },
  /** 9e: steel from iron and coal (FORGE); copper wares for the homes and the pedlars (WARES); gold ore struck into coins. */
  forge: { size: 2, hp: 240, wood: 40, stone: 50, workers: 1, build: 40 },
  coppersmith: { size: 2, hp: 180, wood: 35, stone: 20, workers: 1, build: 30 },
  mint: { size: 2, hp: 320, wood: 40, stone: 80, workers: 1, build: 50 },
  /** 9f: wool or flax into cloth (WEAVER); the square whose stalls fill themselves (MARKET); where the caravans stop (TRADE). */
  weaver: { size: 2, hp: 150, wood: 35, stone: 5, workers: 1, build: 26 },
  market: { size: 4, hp: 220, wood: 40, stone: 20, workers: 0, build: 30 },
  tradepost: { size: 3, hp: 240, wood: 50, stone: 15, workers: 0, build: 34 },
  /** M6: claims its region when finished. */
  outpost: { size: 2, hp: 300, wood: 40, stone: 20, workers: 0, build: 30 },
  /** M7: trains squads from villagers and houses them. */
  barracks: { size: 3, hp: 450, wood: 60, stone: 40, workers: 0, build: 40 },
  /** 7h: sells horses for the cavalry (HORSE). */
  stable: { size: 3, hp: 300, wood: 80, stone: 30, workers: 0, build: 40 },
  /** 7h: sends villagers out as scouts (SCOUT). */
  scoutpost: { size: 2, hp: 160, wood: 30, stone: 0, workers: 0, build: 14 },
  /** 7i: a lamp post: lights the ground round it at night (LIGHT). Villagers put them up too. */
  lamp: { size: 1, hp: 60, wood: 4, stone: 0, workers: 0, build: 3 },
};

/**
 * 9c: what a church or tavern grows into on its own plot (sim/grand.ts), from main building `level`
 * on: the price on top of the small one's, its hp (`from`: the small one's), builder-seconds, how
 * far it serves (the small ones: AREA) and how high it stops arrows.
 */
export const GRAND = {
  church: { name: 'Gothic church', level: 2, wood: 60, stone: 160, build: 150, hp: 900, from: 300, area: 28, tall: 13 },
  tavern: { name: 'Coaching inn', level: 2, wood: 90, stone: 40, build: 80, hp: 380, from: 220, area: 22, tall: 7.5 },
} as const;

/** 9g: one step of building up: the main building's level it needs, its price, seconds of work for one builder, and its hp then. */
export interface UpgradeStep { name: string; level: 1 | 2; wood: number; stone: number; build: number; hp: number; tall?: number }
/** 9g: the workshops that can be built up: every one that turns goods into others under a roof. */
export const WORKSHOPS: readonly BuildingKind[] = ['windmill', 'bakery', 'smokehouse', 'brewery', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver'];
const shop = (name: string, hp: number): readonly UpgradeStep[] => [{ name, level: 2, wood: 20, stone: 45, build: 40, hp }];
/** 9g: what these can be built up to, in order (sim/upgrades.ts); `grade` counts the steps taken. */
export const UPGRADES: Partial<Record<BuildingKind, readonly UpgradeStep[]>> = {
  house: [
    { name: 'Cottage', level: 1, wood: 25, stone: 10, build: 24, hp: 180 },
    { name: 'Stone house', level: 2, wood: 20, stone: 50, build: 45, hp: 320, tall: 5 },
  ],
  storehouse: [{ name: 'Warehouse', level: 2, wood: 40, stone: 50, build: 45, hp: 360, tall: 5 }],
  barracks: [{ name: 'Great barracks', level: 2, wood: 60, stone: 90, build: 70, hp: 800 }],
  tower: [{ name: 'Great tower', level: 2, wood: 30, stone: 40, build: 40, hp: 900 }],
  windmill: shop('Stone windmill', 340), bakery: shop('Stone bakery', 280), smokehouse: shop('Stone smokehouse', 290), brewery: shop('Stone brewery', 290),
  smelter: shop('Great smelter', 330), smithy: shop('Stone smithy', 300), forge: shop('Great forge', 380), coppersmith: shop('Stone coppersmith', 300),
  mint: shop('Great mint', 480), weaver: shop('Stone weaving house', 270),
};
/** 9g: what the others give once built up: a workshop's pace, a storehouse's room (times), a barracks' extra squads, a tower's range (m). */
export const BETTER = { pace: 1.25, store: 2, squads: 1, range: 25 };

/**
 * 7f: the main building (the `keep` kind) has a level in its `grade`: 0 camp, 1 hall, 2 manor,
 * 3 keep (owner, 2026-12-16: "Start with something smaller ... maybe just a house or a camp").
 * It is raised in place: the next level's cost is paid, the builders put it up, and the old level
 * stands and works till it's done. A new town starts as a camp; the scripted test towns as a keep.
 * Its level caps the regions you may hold and unlocks buildings. 15: raising it also needs
 * `people` villagers in the town (owner, 2026-12-25), and the quarry can be built at the camp. Numbers are 7f's recommended
 * answers, all approved by the owner (2026-12-20); towers unlock at the camp so a palisade and one
 * tower can hold the first autumn raid.
 */
export const SEAT = {
  names: ['camp', 'hall', 'manor', 'keep'] as const,
  hp: [300, 500, 750, 1000] as const,
  /** Regions you may hold (claimed or being claimed) at each level. */
  regions: [1, 3, 7, Infinity] as const,
  /** What raising to each level costs, and the people it needs (index = the new level; 0 is never raised to); build in builder-seconds. */
  raise: [
    { wood: 0, stone: 0, gold: 0, people: 0, build: 0 },
    { wood: 80, stone: 40, gold: 0, people: 8, build: 120 },
    { wood: 200, stone: 150, gold: 0, people: 16, build: 300 },
    { wood: 300, stone: 250, gold: 150, people: 30, build: 700 }, // 9l: was 400, 400 and 50 gold: one town in 40 ever raised it, with 800 gold lying idle
  ] as const,
  /** The level each building needs (roads and palisades need none; a stone wall or gatehouse needs a hall). */
  unlock: { house: 0, woodcutter: 0, forester: 0, builder: 0, farm: 0, storehouse: 0, wall: 0, quarry: 0, gate: 1, tower: 0, stairtower: 2, enginetower: 2, outpost: 1, lamp: 0, mine: 2, smelter: 2, smithy: 2, barracks: 2, stable: 2, scoutpost: 0, windmill: 1, bakery: 1, granary: 1, gatherer: 0, hunter: 0, fisher: 0, smokehouse: 0, coop: 0, pigpen: 0, byre: 1, well: 0, church: 1, brewery: 1, tavern: 1, morgue: 2, forge: 2, coppersmith: 2, mint: 2, weaver: 1, market: 1, tradepost: 1 } as Record<BuildableKind, number>,
  stoneWall: 1,
  /** Each outpost after the first costs this much more of the base (40 wood, 20 stone): 40, 60, 80, ... */
  outpostRise: 0.5,
};

/**
 * 7i: light and night sight (owner, 2026-12-20: "Go with all four"). Radii are in tiles round the
 * light's centre. At night towers and archers hit a raider only within `darkRange` metres, unless
 * it stands on lit ground or carries a torch. A torch on a wall costs `wallTorch` wood; lamp
 * posts and wall torches burn `burnPer` of them a firewood a night (paid at dusk from the stores;
 * a night it can't be paid they stay dark). Villagers put up a lamp post for every `perHouses`
 * houses and every `perRoad` road tiles in your land, beside a house or a road.
 * Braziers (owner, 2026-12-21: "tower braziers that you can place that merge with the wall or go
 * on the current towers that emit a lot of lite"): on a wall or a tower, `brazier` wood and stone,
 * lighting `radius.brazier` tiles (about a tower's day reach); each burns like `brazierBurn` lights.
 */
export const LIGHT = {
  radius: { torch: 4, lamp: 5, house: 2, seat: 6, brazier: 10 },
  /** A raider's own torch lights this many metres round him. */
  raiderTorch: 4,
  /** 8b: the general's own torch (m). */
  generalTorch: 9,
  darkRange: 8,
  wallTorch: 1,
  brazier: { wood: 6, stone: 4 },
  /** A brazier burns as much firewood as this many lamps or torches (so two burn a firewood a night). */
  brazierBurn: 5,
  burnPer: 10,
  perHouses: 4,
  perRoad: 12,
  /** How often (ticks) villagers look for a spot for the next lamp post. */
  planEvery: 300,
};

/**
 * 7f: spoils (owner: "make spoils of battle from camps and such be a thing"). A cleared bandit
 * camp pays gold and food, more the farther out it lies (by its ring from the home region); a
 * beaten raid pays gold and (9l) stone for each raider and a weapon for every fifth. The stone is from what they
 * leave behind; it means a town that spent its first stone before the hall can still get one.
 */
export const SPOILS = {
  campGold: [30, 80] as const,
  campFood: [40, 100] as const,
  /** Rings out from the home region at which a camp pays the most. */
  farRing: 4,
  raidGold: 3,
  raidStone: 2,
  raidWeaponEvery: 5,
};

/**
 * 7c (owner, 2026-12-19: "Go with all four"): walls and gates come in two grades. Grade 0 is the
 * BUILDINGS row (a log palisade, a timber gate); grade 1 is stone, built straight away or as an
 * upgrade in place (the stone is paid, the wood isn't given back; damage stays): a stone wall, a
 * gatehouse (no archers of its own, so M8's raid balance isn't moved here).
 */
export const STONE_GRADE: Record<'wall' | 'gate', { stone: number; hp: number; build: number }> = {
  wall: { stone: 3, hp: 600, build: 6 },
  gate: { stone: 12, hp: 1000, build: 12 },
};
/**
 * 7c: gates stand open in peace (raiders too may walk through an open one) and shut by
 * themselves when a raider or ram comes within `shut` metres; they open again once none is within
 * `open` metres. Checked every `every` ticks. A gate never shuts on a raider standing in it.
 * The player can hold one open or shut (`Building.hold`).
 */
export const GATE = { shut: 64, open: 80, every: 15 };

/** What the player can place (the keep is there from the start). */

export const BUILDABLE = ['house', 'farm', 'gatherer', 'hunter', 'fisher', 'smokehouse', 'coop', 'pigpen', 'byre', 'windmill', 'bakery', 'granary', 'well', 'church', 'brewery', 'tavern', 'morgue', 'woodcutter', 'forester', 'builder', 'quarry', 'mine', 'storehouse', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'weaver', 'market', 'tradepost', 'wall', 'gate', 'tower', 'stairtower', 'enginetower', 'outpost', 'scoutpost', 'barracks', 'stable', 'lamp'] as const;
export type BuildableKind = (typeof BUILDABLE)[number];

/**
 * Roads (M3c round 2, owner's ask): free, laid between two clicks (17), never block anyone.
 * Villagers walk faster on them and their paths prefer them; raiders and rams ignore them. Only
 * walls and gates go over one (17).
 */
/** Roads: villagers walk faster on them, and a road step costs their pathing far less than open
 *  ground (3 vs STEP_COST 10), so they go out of their way to use one and leave it near the end. */
export const ROAD = {
  /** Gravel: how much faster villagers walk on it, and a step's path cost. Free. */
  villagerSpeed: 1.4,
  stepCost: 3,
  /** Cobblestone (owner, 2026-12-21): stone a tile, and its own speed and path cost. */
  cobbleStone: 1,
  cobbleSpeed: 1.6,
  cobbleStepCost: 2.5,
  /** 17: a building lays the road it lacks itself, up to this many tiles (owner, 2026-12-27). */
  ownPiece: 6,
};

/**
 * What may stand without a road along one of its sides (owner, 2026-12-21: "houses and other
 * buildings have to be placed on roads"; 17: one that reaches the main building): the defences and lights, and the outpost, which goes up
 * in land that isn't yours yet. Scripted test towns (territory off) don't ask.
 */
export const ROADLESS: ReadonlySet<BuildableKind> = new Set<BuildableKind>(['wall', 'gate', 'tower', 'stairtower', 'enginetower', 'lamp', 'outpost', 'well']);

/** Share of the cost given back on demolish (of a finished building; a site gives it all back). */
export const REFUND = 0.5;

// ---- Regions and territory (M6) ----
export type RegionKind = 'home' | 'forest' | 'hills' | 'ore' | 'meadow' | 'fields';
/**
 * 6b: the land generator (src/sim/landgen.ts); the game's valley from 6c (GRID = LAND.size). Distances in tiles
 * (2 m), heights in metres. Ranges are [from, to], picked by the seed.
 * rimDepth: how far the rim mountains reach in; wrap: how far down each flank they run (share of
 * the side); passWidth: the gap through the back rim; massifs/massifR: inland mountains and their
 * radius; core/foot: mountain mask at which ground is impassable / foothill; peak: mountain height;
 * steep: slope (m per m) above which nothing can be built; riverDist: keep to the river on the side
 * it guards; bendShare: share of seeds whose river comes down a flank from the back rim and turns
 * across the front; riverHalf: half the river's width (source, mouth); bank: tiles the banks
 * slope over; tributary: chance of one; fords: per river; vale: radius of the flat, dry ground
 * round the keep; regions: how many (keep's included); minRegion: smallest region (tiles);
 * defend: least share of the wild edge the main river must cut off from the keep.
 */
export const LAND = {
  size: 384,
  rimDepth: [36, 58] as const,
  wrap: [0.15, 0.7] as const,
  passWidth: [8, 13] as const,
  massifs: [1, 3] as const,
  massifR: [30, 48] as const,
  core: 0.6,
  foot: 0.15,
  peak: 58,
  /** 6d fix (owner: "slope up then slope down", no "giant grassy back"; then "dramatic, like the idaho sawtooths"): after the flags, a mountain's height is redrawn from the distance inside it: foothills climbing `mtnSlope` m per tile, then from about `treeline` tiles in a further climb of about `mtnClimb` m per tile, soft-capped toward `mtnTop` m; nature look (owner: "way too steep"): no face much over `mtnSteep` m per tile (it had 6 and more); the grid's edge counts as a foot `ridgeEdge` tiles out. `peak` still sets the mask's lift, which decides cores, steep ground and regions. */
  mtnSlope: 1.0,
  treeline: 9,
  mtnClimb: 1.1,
  mtnTop: 110,
  mtnSteep: 1.8,
  /** Nature look, stage 4 (owner: "just make them look better"): gullies carved into the mountains (`ridges.ts`): how steep rock no stream has worn stands (rise over run), the catchment (m²) from which a stream wears it, and how far round (tiles) the carved shape keeps the old height. Drawing only. */
  mtnRib: 0.95,
  mtnRill: 90,
  mtnReach: 7,
  ridgeEdge: 6,
  steep: 0.6,
  /** 7e (owner: "small hills ... shifting levels"): rolling ground up to `hillAmp` m, terraced into ledges `hillStep` m apart whose banks take `hillBank` of each step; none within `hillFrom` tiles of the keep (the vale stays gentle), full strength from `hillFull`. */
  hillAmp: 14,
  hillStep: 1.6,
  hillBank: 0.3,
  hillFrom: 34,
  hillFull: 100,
  /** 7e (owner: "some slight change in elevation near the keep just for appearance"): soft rises up to `nearAmp` m in the vale, gentle enough that no tile turns steep, gone at the yard. */
  nearAmp: 1.6,
  /** 7e: creeks per valley, springs at least `creekGap` tiles apart, at least `creekMin` tiles long, their beds cut at most `creekCut` m into the ground. */
  creeks: [2, 4] as const,
  creekGap: 70,
  creekMin: 30,
  creekCut: 1.6,
  riverDist: [62, 100] as const,
  riverTilt: 26,
  riverBow: 36,
  bendShare: 0.4,
  riverHalf: [1.6, 3.0] as const,
  bank: 7,
  tributary: 0.5,
  fords: [3, 5] as const,
  /** Every border the river makes gets its own ford, past `fords[1]` if need be (the owner's choice, 6b round 2). */
  fordEveryBorder: false,
  yard: 10,
  vale: 28,
  /** 6c: the woods thin out toward the keep between these distances (tiles); 6b had 28–54, which left the first woodcutter a 60 m walk (M6: 9–27). */
  woodsFrom: [12, 34] as const,
  regions: [15, 17] as const,
  minRegion: 2600,
  blur: 4,
  outcropR: 10,
  defend: 0.35,
  /** The start pair is picked for at least this much wood (sum of woods) and this many stone tiles over it and the keep's region (it stays camp-free: the first claims). */
  startWood: 900,
  startStone: 40,
  /** 7f: the home region alone (all you hold at the start) must hold this much wood (sum of woods; about 2,000 wood in trees on the poorest of 40 seeds) and this much stone in its outcrops (NODES.homeStone; 2,520 on every seed). */
  homeWood: 900,
  homeStone: 1200,
};

/** Bandit camps: bandits per camp (inner ring, outer ring); they guard within `leash` tiles and go for the general within `aggro`; nothing is built within `keepOut` of a held camp; no trees or rocks within `clearing` of a camp's heart. */
export const CAMP = { bandits: [4, 6] as const, leash: 7, aggro: 9, keepOut: 3, clearing: 4, /** 8c: a held camp gains a man each season, up to this many. */ most: 10 };

export const START = { wood: 200, stone: 50, food: 120, villagers: 4 };

// ---- Economy (M5) ----
export const VILLAGERS_PER_HOUSE = 2;
/** 9g: by a house's grade (hut, cottage, stone house): its room, the taxes it pays a day on top of its people's (times the tax for one villager), and how much of the homes' happiness it gives. */
export const HOUSE = { room: [VILLAGERS_PER_HOUSE, 3, 4], tax: [0, 1, 2], mood: [0, 0.5, 1] } as const;
/**
 * 9a: nights (hours of the day). home: when they're home, each at their own moment; earliest: nobody
 * leaves before this, however far; hoursPerMetre: how early they set off (a bit more than the straight
 * way at a walk); far: with work further than this from home (m) they sleep there; pitch: from when builders' tents go up (9l); roof: how far they look for one when dusk finds them far out (m); finishBy: till then they first finish what they carry or work at; up: when they rise.
 * crowd: a house hides this many times its folk in a raid (owner: "Twice its own limit").
 * watch: villagers in town for one watchman and for two (owner); they walk the streets within `round`
 * tiles of the main building all night, stopping `pause` ticks at each place, and sleep till `watchUp`.
 */
export const BED = { home: [20, 21] as const, earliest: 16.5, hoursPerMetre: 0.06, far: 80, pitch: 18.5, roof: 40, finishBy: 22, up: [5, 6] as const, crowd: 2, watch: [6, 20] as const, round: 30, pause: 3 * TICK_HZ, watchUp: 11 };
/** Ticks between new villagers while there's housing and food. */
export const VILLAGER_SPAWN_TICKS = 10 * TICK_HZ;
/** New villagers only move in while the stores hold at least this much food per villager. */
export const SETTLE_FOOD = 2;

/**
 * Storage: the keep holds this much of each good, every finished storehouse adds STORE_ADD.
 * Gold has no cap. Goods past the cap are lost at the door, and work that makes them waits.
 */
export const STORE_KEEP = 400;
export const STORE_ADD = 250;

/** Builders: up to this many at one site; each tick of work takes a tick off the site. */
export const BUILDERS_PER_SITE = 3;
/**
 * 7p: wear. Each dawn a finished building loses `perDay` of its full hp, down to `floor` (half in two
 * years of 12 days, and there it stops: owner, 2026-12-22). Below `slowBelow` a workplace slows, to
 * `slowest` of its speed at the floor.
 */
export const WEAR = { perDay: 1 / 48, floor: 0.5, slowBelow: 0.8, slowest: 0.7 };

/**
 * 7p: repairs, by the builders of a hut, within `reach` tiles of it. They start on a wall, gate or
 * tower below `defenceBelow` of its hp and on the rest below `below`, and always make it whole. From
 * nothing to whole costs `share` of its price and takes one builder `time` times its building time
 * (within min and max seconds). Not within `foes` metres of a raider. `handsFirst`: builders on one
 * the player marked. `camp`: what the camp counts as worth. `siteSpeed`: how fast they build new things.
 */
export const REPAIR = { reach: 40, defenceBelow: 0.9, below: 0.8, share: 0.25, time: 2, minSeconds: 8, maxSeconds: 120, foes: 30, handsFirst: 2, camp: { wood: 40, stone: 0 }, siteSpeed: 2 };

/**
 * 7r: fire (src/sim/fire.ts), reckoned once a second. A building's fire goes from 0 to 1. `burns`: how
 * well each kind burns (log walls, wooden towers and the main building's levels have rows of their
 * own; a stone wall or tower doesn't). Fire grows by `grow` × (burns - `damp`) a second, so what burns
 * worse than `damp` goes out by itself; what burns well grows faster the bigger its fire (`ember` + fire),
 * so a line that's there early wins. It takes `eats` × burns × fire of the full hp a second.
 * Above `leaps` it can jump to buildings up to `reach` tiles off: `spread` a second at full fire side
 * by side, less with the gap; a log wall or gate only catches `wallCatch` as easily, so one torch
 * doesn't take a whole ring. The main building's fire dies at `seatFloor` of its hp.
 * `goods`: the part of a burnt storehouse's share of wood and food that is lost. `shell`: the part of
 * the price a burnt shell costs to put up again.
 */
export const FIRE = {
  burns: {
    keep: 0, wall: 0, gate: 0, tower: 0, stairtower: 0, enginetower: 0, lamp: 0,
    house: 1, woodcutter: 1, forester: 1, builder: 1, farm: 0.9, storehouse: 0.9, barracks: 0.75, outpost: 0.7, quarry: 0.7, mine: 0.6, smithy: 0.55, smelter: 0.4, windmill: 0.9, bakery: 0.6, granary: 0.9, gatherer: 1, hunter: 1, fisher: 0.9, smokehouse: 0.5, coop: 1, pigpen: 0.9, byre: 1, well: 0, church: 0.4, brewery: 0.6, tavern: 0.9, morgue: 0.3, forge: 0.4, coppersmith: 0.55, mint: 0.3, weaver: 0.9, market: 0.8, tradepost: 0.8,
  } as Record<BuildingKind, number>,
  logWall: 0.45, logTower: 0.6, seat: [0.8, 0.7, 0.4, 0.15] as const,
  damp: 0.25, grow: 1 / 30, ember: 0.35, eats: 1 / 40, start: 0.12, leaps: 0.4, reach: 4, spread: 0.03, wallCatch: 0.2, seatFloor: 0.25, goods: 0.5, shell: 0.5,
  /**
   * Bucket lines: up to `men` a fire, from within `call` tiles, never more than `share` of the
   * villagers in all; `water`: the longest line (tiles). Each bucket takes `bucket` off a fire;
   * `pass`: seconds a man needs to hand one on. Not within `foes` metres of a raider.
   */
  men: 6, call: 45, share: 0.75, water: 70, bucket: 0.05, pass: 1.4, foes: 30,
  /**
   * Accidents, from the second year on: the chance a day for each lived-in house in winter and each
   * working smithy, forge and coppersmith all year, at most `most` a day. About one a year in a big town.
   */
  accident: { house: 0.009, smithy: 0.02, most: 0.4 },
  /**
   * Wildfires: how many trees one may burn, picked as it starts, and tiles per tree at most; a tile
   * burns `tile` seconds; `spread` a second to each neighbour, × what grows there (a tree 1,
   * `litter` beside one, `grass`) × the season's dryness. `house`: a second, burning ground to a
   * building beside it; `out`: a burning building to the woods beside it. Villagers fight one within
   * `near` tiles of a building. Burnt ground stays bare `ash` ticks.
   */
  wild: { trees: [10, 40] as const, perTree: 5, tile: 10, spread: 0.1, litter: 0.8, grass: 0.2, dry: { spring: 0.4, summer: 1, autumn: 0.7, winter: 0 } as Record<Season, number>, house: 0.03, out: 0.04, near: 6, ash: DAYS_PER_SEASON * 2 * DAY_TICKS },
  /** Light (tiles) round a burning building: at a small fire and at a full one. */
  light: [3, 8] as const,
} as const;

/** Villagers the town keeps free of jobs, for building and hauling, unless the player changes it. */
export const RESERVE = 2;

/**
 * Resource nodes. Trees stand where the land's woods are (the renderer's valley groves), each
 * holding some wood; felled ones leave a stump that grows back after TREE_REGROW ticks. A tree
 * under a building or a road is cleared for good and its wood goes to the stores. Stone lies in
 * the rocky patches, ores in seams (9e: iron and coal in the ore hills, copper beside home, gold far out); all run out.
 */
export const NODES = {
  /** Valley trees, at most (M5: 520 in the 128 m valley; M6: 1800 in 256 m; 6c: about 10,000 in 768 m, the owner's number). */
  trees: 10000,
  /** 6c: a hashed tree spot is kept with chance woods² × this (the land's woods, src/sim/landRegions.ts). */
  treeKeep: 0.75,
  /** Wood per tree: base + per unit of size. */
  treeWood: [5, 8] as const,
  stoneTile: 60,
  oreTile: 80,
  /** Rockiness (src/sim/land.ts) at or over this makes a stone tile. */
  stoneRock: 0.8,
  /** Ore seams per ore region and their radius (tiles); 6c: within LAND.outcropR of the region's heart. */
  oreSeams: 2,
  /** 9e: seams of coal in each ore region; how many regions beside home have a copper seam, and far ones a gold seam; how far from the region's heart those two may lie (tiles). */
  coalSeams: 1, copperRegions: 2, goldRegions: 2, seamR: 18,
  /** 9e: gold ore in a tile of its seam. */
  goldTile: 50,
  /** 6c: stone outcrops in the keep's region: how many, their radius and how far out (tiles). */
  homeStone: { count: 2, radius: 2.6, dist: [30, 44] as const },
  /** 6d fix: the land's stone as outcrops on its rocky ground (was every rocky tile: fields of 500–1,000 tiles): radius and spacing (tiles), and how far from an ore seam (so the seam reads on its own). */
  stoneCluster: { radius: 2.6, spacing: 18, clearOre: 8 },
  oreRadius: 1.6,
} as const;
/**
 * 9d: ponds: how many a valley; the line's length, half width and bow (tiles, points along it);
 * `near`: how far from the keep the first one lies (up to `farther` more if there's no room);
 * `heart`, `apart`: tiles clear of a region's heart and of each other; `rim`, `dry`: tiles of plain
 * ground round the shore, and with no other water; `flat`: the most the ground there rises (m);
 * `under`: how far the surface lies under its lowest bank (m).
 */
export const POND_SHAPE = { count: [2, 4] as const, long: [3, 6] as const, half: [2.3, 3.3] as const, bow: 1.4, points: 9, near: [24, 58] as const, farther: 40, heart: 18, apart: 45, rim: 2, dry: 9, flat: 1, under: 0.25, tries: 1500 };
/** A felled tree grows back after 8 days (9a: a year's worth of days before the years got longer; work is measured in days). */
export const TREE_REGROW = 8 * DAY_TICKS;

/** Woodcutters fell trees within this many tiles of their yard. */
export const WOOD_REACH = 12;
/**
 * 6e, the forester (owner, 2026-12-14: "plants new trees on empty nearby ground", "one season"):
 * its workers plant a sapling on a free tile within `reach` tiles of the
 * hut (WOOD_REACH, so a woodcutter beside it fells what it grows), on any land of yours (15; only
 * in forest regions before, and it found none), never next to another tree or stump (`spacing`: tiles kept clear round each), and not
 * while `cap` trees and saplings already stand in that circle. Planting takes `plantTicks`; a
 * sapling can't be felled and is a tree after `growTicks` (two days: a season before 9a made them longer).
 */
export const FORESTER = { reach: 12, cap: 36, spacing: 1, plantTicks: 4 * TICK_HZ, growTicks: 2 * DAY_TICKS };

/** From autumn, villagers with nothing to do cut firewood from trees this many tiles from a store. */
export const FIREWOOD_REACH = 22;
/** Quarries and mines dig the deposit tiles under them and in the ring of tiles around them. */
export const DIG_RING = 1;

/**
 * Work, per cycle of one worker. `res`/`amount`: what a cycle makes, carried to the nearest store.
 * Farms tend the crop in spring and summer (each cycle grows it) and harvest it in autumn.
 * Smelters and smithies fetch their inputs from a store first.
 */
export const JOBS = {
  /** 9l: 8 a trip (5 before) for a longer stand at the tree: most of his day is the walk. */
  woodcutter: { res: 'wood', amount: 8, workTicks: Math.round(7 * 0.8 * TICK_HZ) },
  /** 9l: twice the load of before, for half as long again at the face: the stone lies 35 tiles out, and two men walked all day for 12 stone. */
  quarry: { res: 'stone', amount: 8, workTicks: Math.round(11 * 0.8 * TICK_HZ) },
  mine: { res: 'ore', amount: 6, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  /** The farm's `res` is its field's own crop. */
  farm: { res: 'veg', amount: 16, workTicks: Math.round(4 * 0.8 * TICK_HZ) },
  gatherer: { res: 'berries', amount: 8, workTicks: Math.round(5 * 0.8 * TICK_HZ) },
  /** 9d: a hunter's work is HUNT's (a deer a trip), a fisher's catch is FISHING's; a batch in the smokehouse. */
  fisher: { res: 'fish', amount: 6, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  smokehouse: { res: 'smoked', amount: 10, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  windmill: { res: 'flour', amount: 10, workTicks: Math.round(10 * 0.8 * TICK_HZ) },
  bakery: { res: 'bread', amount: 16, workTicks: Math.round(10 * 0.8 * TICK_HZ) },
  brewery: { res: 'ale', amount: 16, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  smelter: { res: 'iron', amount: 2, workTicks: Math.round(10 * 0.8 * TICK_HZ) },
  smithy: { res: 'weapons', amount: 1, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  forge: { res: 'steel', amount: 1, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  coppersmith: { res: 'wares', amount: 2, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  mint: { res: 'gold', amount: 6, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
  weaver: { res: 'cloth', amount: 2, workTicks: Math.round(12 * 0.8 * TICK_HZ) },
} as const satisfies Partial<Record<BuildingKind, { res: Resource; amount: number; workTicks: number }>>;
export type JobKind = keyof typeof JOBS;

/** 9e: the forge leaves `iron` for the smithy and stops at `enough` steel; `coal`: a batch at the smelter in place of its wood, once the stores hold `spare` for the forge. `arms`: what a steel weapon takes. */
export const FORGE = { iron: 4, enough: 30, coal: 1, spare: 10, arms: { steel: 1, wood: 1 } } as const;

/** What one batch at a workshop takes from the stores. */
export const RECIPES: Partial<Record<BuildingKind, Partial<Record<Resource, number>>>> = {
  smelter: { ore: 4, wood: 2 },
  smithy: { iron: 2, wood: 1 },
  // 9e: the smelter burns coal when there's some to spare, the smithy works steel when it has it (recipeOf in larder.ts).
  forge: { iron: 2, coal: 2 },
  coppersmith: { copper: 3, wood: 1 },
  mint: { goldore: 4, wood: 1 },
  // 9f: wool, or flax when there's more cloth in it (recipeOf in larder.ts).
  weaver: { wool: 2 },
  // 9b: 1 wheat is 1 flour is 2 bread, and the oven burns a wood a batch.
  windmill: { wheat: 10 },
  bakery: { flour: 8, wood: 1 },
  // 9c: 1 barley is 2 ale. The tavern's keeper fetches a cask at a time (`held` counts casks, see ALE).
  brewery: { barley: 8 },
  tavern: { ale: 4 },
  // 9d: meat, or fish when there's more of it (recipeOf in larder.ts).
  smokehouse: { meat: 10, wood: 1 },
};

/**
 * 9b: what a field grows: each tending cycle adds `tend`, up to `perTile` a tile; harvest in autumn,
 * none in winter. Vegetables are food at once; wheat is less a tile, but each makes two bread.
 */
export type Crop = 'veg' | 'wheat' | 'barley' | 'flax';
export const CROPS: readonly Crop[] = ['veg', 'wheat', 'barley', 'flax'];
export const CROP = { tend: 3, tendTicks: Math.round(4.8 * TICK_HZ), perTile: { veg: 18, wheat: 13, barley: 13, flax: 13 } as Record<Crop, number> };

/**
 * 9b: fields, dragged as rectangles round a farmhouse (owner, 2026-12-23: "Farmhouse plus drag, make
 * bigger farms cost more"). Every tile lies within `reach` tiles of the farmhouse; sides of `least`
 * or more; up to `most` tiles a farmhouse. The first `free` tiles cost nothing, then a wood each up
 * to `cheap` tiles, and `dear` wood each past that. `fence`: what stepping over the fence costs a
 * villager's path (so they use its gaps).
 */
export const FIELD = { reach: 10, least: 2, most: 48, free: 9, cheap: 24, dear: 2, starter: 3, fence: 60 };

/**
 * 9b: wild berries: `patch` bushes together in about `share` of the `cell`-tile squares, by the woods.
 * A hut's worker picks those within `reach` tiles; a bush bears `berries`, keeps them all year until
 * they're picked, and is full again every spring (15).
 */
export const BERRY = { cell: 12, share: 0.6, patch: [3, 6] as const, spread: 3, woods: 4, reach: 12, berries: 8 };

/**
 * 9d: how a stock of deer or fish grows back (`growth` in wildlife.ts): `base` of a year's worth a day
 * when it's empty, `hump` more at half, so an emptied one takes a year and half a one half a year.
 * `keep`: the share a hut leaves unless it's told to take all (and a herd thinned below it moves away).
 */
export const STOCK = { base: 0.5, hump: 1, keep: 0.5 };
/**
 * 9d: deer. Herds of `herd` in about `share` of the `cell`-tile squares, where `trees` trees stand
 * within `woods` tiles, `apart` tiles from the next and `heart` from a camp; the first in the woods
 * nearest the keep, `near` tiles off. 15: a herd stays at its home, spread over `spread` tiles, and its deer
 * shift about every `graze` ticks (within `roam` tiles of it once something is built there); shot at, they run
 * (`runSpeed` m/s for up to `run` ticks) to a spot within `bolt`, and walk home after. Over-hunted (below
 * STOCK.keep), the herd's home moves to other woods `move` tiles off. A hut's hunter takes herds whose home is within `reach` tiles: from
 * `shot` metres he aims `aim` ticks, then dresses it (`dress` ticks) for `meat`. One nobody fetches is
 * gone after `rot` ticks. Deer walk straight for the last `straight` tiles.
 */
export const HUNT = {
  cell: 48, share: 0.45, herd: [6, 9] as const, trees: 14, woods: 5, apart: 34, heart: 20, near: [20, 64] as const,
  graze: [40 * TICK_HZ, 110 * TICK_HZ] as const, roam: 8, spread: 3, bolt: 14, move: [20, 60] as const, run: 14 * TICK_HZ, walkSpeed: 1.2, runSpeed: 7, straight: 4,
  reach: 26, shot: 15, aim: 2 * TICK_HZ, dress: 6 * TICK_HZ, meat: 12, rot: 2 * DAY_TICKS,
};
/**
 * 9d: fish. A pond holds more and gives more at a cast, but grows back at the plain pace; a river is
 * counted by stretches of about `stretch` tiles, each filling up again `speed` times as fast.
 * `jetty`: how far (tiles) past the hut's side the fisher stands.
 */
export const FISHING = { pond: { cap: 100, catch: 6, speed: 1 }, river: { cap: 40, catch: 4, speed: 3 }, stretch: 40, jetty: 1.7 };
/** 9n: where a catch is put down at its hut, in the model's own metres (x, height over its base, z); render/city/huts.ts builds round them. */
export const CATCH_SPOT = { hunter: [1.18, 0.5, 1.5], fisher: [-1.45, 0.42, 1.42] } as const satisfies Record<string, readonly [number, number, number]>;
/**
 * 9n: the general's own hands. `hands`: he works like this many villagers. `reach`: to a building's side (m),
 * `cos`: how squarely he must face it; `blow`: ticks a hammer blow; `mendBelow`: the condition under which he
 * is offered a repair. `lift`: to a carcass or fish on the ground, `spot`: to a hut's catch spot (m). `rack`:
 * what the spot holds. `keeps`: ticks his catch lasts. deer: his pace with one, and what an arrow must hit
 * (radius, height). fish: the most he carries, his pace, how far he casts, the wait for a bite and how long
 * the float stays under. logs (20): his pace with them, how squarely he faces a tree, the blows a tree takes, the share of a blow at which it
 * lands, ticks till a felled tree's logs can be lifted, and how far from their hut (tiles) woodcutters fetch
 * logs: there and back within a day's light. spook: deer bolt from him running (or riding) and walking this near, or an arrow landing.
 */
export const HANDWORK = {
  hands: 3, reach: 1.7, cos: 0.4, blow: Math.round(0.8 * TICK_HZ), mendBelow: 0.95, lift: 2.2, spot: 2.4,
  rack: { hunter: 2, fisher: 10 }, keeps: DAY_TICKS,
  deer: { pace: 2.3, hit: 0.75, tall: 1.35 },
  fish: { most: 5, pace: 3, cast: [3, 9] as const, wait: [4 * TICK_HZ, 11 * TICK_HZ] as const, bite: Math.round(0.9 * TICK_HZ) },
  logs: { pace: 2.3, cos: 0.8, blows: 6, lands: 0.58, falls: Math.round(1.3 * TICK_HZ), fetch: 45 },
  spook: { run: 14, walk: 4.5, land: 8 },
};

/**
 * 9b: food spoils (owner, 2026-12-21; the medium rates, 2026-12-23): the share lost each dawn, in the
 * stores and in the pantries, times the town's difficulty (LEVELS.spoil). `winter`: what cold leaves
 * of it. A granary holds `holds` (that much more room for each food and grain too), what spoils
 * fastest first, and `granary` is what it leaves of the rate. The bakery stops with `breadDays` of
 * the town's food in bread.
 */
export const SPOIL = { perDay: { bread: 0.12, veg: 0.06, berries: 0.15, meat: 0.2, fish: 0.25, smoked: 0.02, eggs: 0.08, milk: 0.35, ale: 0.01, wheat: 0.01, flour: 0.01, barley: 0.01 }, winter: 0.5, granary: 0.5, holds: 300, breadDays: 3 };
export type Perishable = keyof typeof SPOIL.perDay;
export const PERISHABLE: readonly Perishable[] = ['milk', 'fish', 'meat', 'berries', 'bread', 'eggs', 'veg', 'smoked', 'ale', 'wheat', 'flour', 'barley'];

/**
 * 9p: livestock. `found`: animals a new herd starts with; `room`: how many a coop or pigpen holds, `tiles`:
 * tiles of pasture each needs; `births`: young an animal a day, but in winter; `meat`: from one slaughtered;
 * `gives`, `rate`: what it gives a day (wool: once, at the start of summer); `eats`, `feed`: its winter
 * fodder and how much a day; `grazes`: the grass (as hay) it eats a day in spring and summer.
 */
export type Animal = 'hen' | 'pig' | 'sheep' | 'cow';
/** The animals that live on a pasture. */
export type Grazer = 'sheep' | 'cow';
export interface AnimalDef { found: number; room: number; tiles: number; births: number; meat: number; gives: 'eggs' | 'milk' | 'wool' | null; rate: number; eats: 'hay' | 'grain'; feed: number; grazes: number }
export const LIVESTOCK: Record<Animal, AnimalDef> = {
  hen: { found: 4, room: 12, tiles: 0, births: 0.12, meat: 2, gives: 'eggs', rate: 0.5, eats: 'grain', feed: 0.25, grazes: 0 },
  pig: { found: 3, room: 8, tiles: 0, births: 0.12, meat: 12, gives: null, rate: 0, eats: 'grain', feed: 1, grazes: 0 },
  sheep: { found: 4, room: 0, tiles: 3, births: 0.08, meat: 8, gives: 'wool', rate: 2, eats: 'hay', feed: 1, grazes: 0.8 },
  cow: { found: 3, room: 0, tiles: 6, births: 0.06, meat: 24, gives: 'milk', rate: 2, eats: 'hay', feed: 3, grazes: 1.2 },
};
/**
 * 9p: keepers. A chore takes `workTicks` and brings up to `load`, from `least` on. `pair`: the fewest he
 * keeps; `over`: how far past its room a herd breeds; `starve`: the share of an unfed herd that dies a
 * winter's day; `winter`: what cold leaves of eggs and milk; `waits`: days of them that keep uncollected;
 * `grass`: hay a tile of pasture grows a day in spring and summer (what's eaten off it comes away first).
 */
export const KEEPER = { workTicks: Math.round(6 * 0.8 * TICK_HZ), load: 8, least: 3, pair: 2, over: 2, starve: 0.35, winter: 0.5, waits: 2, grass: 0.5 };
/** 9p: pastures, dragged as rectangles round a byre: every tile within `reach` of it, sides of `least` or more, up to `most` tiles a byre; the fence costs `fence` wood a tile of its length. */
export const PASTURE = { reach: 12, least: 3, most: 96, fence: 0.5 };

/**
 * 9c: what draws fields out of the town (owner, 2026-12-23: "encourage building of farms outside the
 * wall and city center"): a field bears `full` on open ground. Each house or workshop (not farm
 * buildings, the main building or defences) within `near` tiles takes `each` off, down to `least`;
 * inside a ring of walls it bears `least` whatever stands by. In a river meadow it's `meadow` times that.
 */
export const GROUND = { near: 6, each: 0.1, least: 0.6, meadow: 1.25 };

/** 9c: how far (tiles, middle to middle) a well, a church and a tavern serve; `guard`: how far a tower or barracks makes homes feel safe; `street`: roads this near a home are its streets. */
export const AREA = { well: 10, church: 16, tavern: 13, guard: 16, street: 4 };
/** 9c: bakeries and breweries with a well in reach work this much faster; a bucket filled at a well whose area holds the fire puts out this many times as much. */
export const WELL = { work: 1.25, bucket: 2, /** 9p: herds breed this much faster with a well in reach of their building. */ animals: 1.25 };
/** 9c: a tavern pours an ale a day for every `homes` homes; its keeper keeps a cask (`cask` ale) more than tomorrow's in hand. */
export const ALE = { homes: 3, cask: 4, /** 9l: the brewery stops once the stores hold `enough` and `days` of what the homes drink; with an order to sell ale, once they hold `load` more than the order leaves. */ enough: 40, days: 9, load: 60 };

/** 9e: copper wares: the homes use one a day for every `homes` homes. 9f: the rest is for the market's pedlars and the caravans. */
export const WARES = { homes: 4 };

/** 9f: what a batch of flax takes at the weaver, in place of its wool. */
export const WEAVER = { flax: 6 };

/** 9f: goods that can be traded. Milk goes off on the road, and gold is the money. */
export type Tradable = Exclude<Resource, 'gold' | 'milk'>;

/**
 * 9f: prices (src/sim/prices.ts). `goods`: gold for one of each on an ordinary day, and how many go in a
 * lot (goods change hands by the lot). A price drifts by up to `drift` either way over about `days` days, food also
 * by the season (`season`), but never leaves `span`; each lot bought puts it up by `step`, each lot
 * sold down, within `press`, and `calm` of that wears off each dawn. The town pays `buy` times the
 * price and gets `sell` times it. span[1] × sell must stay under span[0] × buy, or buying one day and selling another makes gold.
 */
export const PRICES = {
  goods: {
    wood: [0.4, 20], stone: [0.6, 20], bread: [0.7, 10], veg: [0.5, 20], berries: [0.5, 10], meat: [0.9, 10], fish: [0.8, 10], smoked: [1, 10], eggs: [0.8, 10],
    wheat: [0.9, 20], flour: [1, 20], barley: [0.8, 20], ale: [0.6, 10], hay: [0.2, 20], wool: [1.5, 10], flax: [0.6, 20], cloth: [4, 5],
    ore: [0.6, 10], coal: [0.8, 10], copper: [0.8, 10], goldore: [2, 10], iron: [2, 5], steel: [6, 5], weapons: [7, 2], steelarms: [14, 2], wares: [3, 5],
  } as Record<Tradable, readonly [price: number, lot: number]>,
  drift: 0.18, days: 5, span: [0.76, 1.24] as const, season: { spring: 1.05, summer: 1, autumn: 0.92, winter: 1.1 } as Record<Season, number>,
  step: 0.04, press: [-0.5, 0.6] as const, calm: 0.12, buy: 1.3, sell: 0.75,
};
export const TRADABLES = Object.keys(PRICES.goods) as Tradable[];

/**
 * 9f: caravans (src/sim/trade.ts). One sets out every `every` ticks (the first `first` after the
 * post stands), comes out of the wild `out` tiles down the road, rolls at `speed` m/s and stays
 * `stays` ticks. It brings the `always` goods, whatever the town has an order to buy, and `others`
 * more; each about `worth` gold's worth, times the town's size (a villager in `folk` more, up to `big`
 * times), and a purse of `purse` and `each` a villager. Raiders within `reach` m rob it unless a soldier or
 * the general is within `guard` m; then the next one takes `scared` times as long.
 */
export const TRADE = {
  every: 2 * DAY_TICKS, first: Math.round(0.3 * DAY_TICKS), out: 80, speed: 2, stays: Math.round(0.4 * DAY_TICKS),
  always: ['bread', 'veg'] as readonly Tradable[], others: 5, worth: 50, folk: 20, big: 4, purse: 100, each: 5,
  reach: 10, guard: 16, scared: 2, look: 15,
};

/**
 * 9f: the market square (src/sim/market.ts). A stall opens for each kind of goods the town has enough
 * of, one for every `homes` homes, and pays `rent` gold each dawn; no market in a raid. Pedlars at the
 * clothier's and the tinker's buy up to `lots` lots each of spare cloth and copper wares at the day's price.
 */
export const MARKET = { homes: 2, rent: 1, lots: 1 };

/**
 * 9h: weather (src/sim/weather.ts). `second`: the chance of a season's second storm; `rain`, `cloudy`:
 * chances for the other days outside winter; `snow`, `blizzard`: for a winter day. `hours` a spell lasts
 * (from, to), the hours it `starts` between, `clouds` gather this many hours before. A storm: × `range`;
 * a blizzard: × `pace`. `douse`: what rain takes off a building's fire a second; `spread`: × how
 * easily fire spreads in it; `wild`: × the woods' dryness in rain, `damp` while still soaked. `crops`:
 * × what tending grows on soaked ground, `soaked` ticks after rain. Lightning: at most one strike each `every`
 * ticks, with `chance`; a share `each` for every tall building, up to `tall`, on one of them, the rest within `reach` m of the keep, on a tree
 * within `draws` m of where it falls; `heat` on a building (setAlight); it `shows` for so many ticks.
 */
export const WEATHER = {
  second: 0.3, rain: 0.35, cloudy: 0.25, snow: 0.45, blizzard: 0.25,
  hours: { rain: [6, 11], storm: [4, 6], snow: [6, 12], blizzard: [5, 8] } as const, starts: [5, 21] as const, clouds: 3,
  range: 0.8, pace: 0.8, douse: 0.035, spread: 0.3, wild: 0.1, damp: 0.4, crops: 1.25, soaked: DAY_TICKS / 2,
  lightning: { every: 10 * TICK_HZ, chance: 0.75, tall: 0.3, each: 0.07, reach: 130, draws: 14, heat: [0.4, 1] as const, shows: 2 * TICK_HZ },
} as const;

/**
 * 9t: town events (src/sim/townEvents.ts). The first may come after `first` ticks, the next `gap` ticks
 * (from, and up to so much more) after the one before; a card waits `waits`. `look`: ticks between
 * looks for one, `hours` of the day one may come in, `apart`: others that come before the same one again.
 */
export const TOWN = {
  first: Math.round(1.6 * DAY_TICKS), gap: [3 * DAY_TICKS, 1.5 * DAY_TICKS] as const, waits: DAY_TICKS, look: DAY_TICKS / 24, hours: [7, 17] as const, apart: 4,
  /** Food a head for those let in and for those sent on their way. */
  refugees: { most: 6, folk: 10, food: 4, road: 3, thanks: 4 },
  festival: { folk: 8, feast: 2, supper: 1, joy: 12, some: 5 },
  /** A share of the ordinary price, and the gold he hopes to get (from, to). */
  merchant: { price: 0.6, gold: [12, 60] as const },
  /** share of the villagers who fall sick; gold and food for each; days in bed by choice. */
  sickness: { folk: 10, share: 0.2, gold: 3, healed: 0.5, home: 1, left: 3 },
  wedding: { folk: 8, food: 10, gold: 10, joy: 8, gift: 5, wish: 2 },
  thief: { least: 40, share: 0.15, most: 25, reward: 5, search: 0.3, cross: -4 },
  deserter: { gold: 15, wary: -4 },
  /** Happiness for standing up to a warlord (parley.ts). */
  tribute: { proud: 6 },
  frost: { days: 2, short: -8 },
  /** Metres from the main building, how near the general must come, and the gold for the woodsmen. */
  child: { folk: 6, far: [40, 110] as const, near: 4, gold: 8, joy: 10, relief: 4, worry: -3 },
  /** Days a lift to happiness lasts. */
  days: 3,
};

/**
 * 9m: the dead (src/sim/burials.ts). A morgue holds `holds`; its worker puts up to `cart` on the
 * handcart, `lift` ticks each, looking `gather` m round for the next, and digs `dig` ticks for a grave
 * and `pit` ticks a man at the raiders' pit. He works within `reach` tiles of the morgue and keeps
 * `foes` m from raiders. A body left lying is gone after `lies` ticks; at most `most` are kept in mind.
 */
export const MORGUE = { holds: 30, cart: 4, lift: 3 * TICK_HZ, gather: 20, dig: 14 * TICK_HZ, pit: 3 * TICK_HZ, reach: 60, foes: 30, lies: DAYS_PER_SEASON * DAY_TICKS, most: 200 };
/** 9m: a graveyard (src/sim/yards.ts): its least side and most tiles, and graves to a tile. Its first `pit` tiles are the raiders' mass grave, and `kept` more hold the yew and the way in. */
export const YARD = { least: 3, most: 144, graves: 2, pit: 2, kept: 2 };
/** 9m: a body lying within `near` tiles of a home for a day takes `each` of the points for burials; a burial in reach of a church lifts happiness by `lift` for `days`. */
export const GRIEF = { near: 16, each: 0.1, lift: 3, days: 2 };

/**
 * 9c: happiness, one town score from 0 to 100, worked out at dawn (src/sim/happiness.ts). `parts`: the
 * most each part gives (owner, 2026-12-23: "Church and tavern"; they add up to 100). 9m took the
 * points for burials from safety and church (5 each), 9e those for copper wares from the tavern, 9g those for better homes from warmth. `kinds`: kinds of food for all of the variety points,
 * each at least `enough` of a day's food. A small town is content with little: at least `small.score`,
 * falling to nothing between `small.from` and `small.to` villagers.
 */
export const MOOD = {
  parts: { food: 15, water: 15, church: 15, tavern: 15, wares: 5, burials: 10, homes: 5, warmth: 5, safety: 5, streets: 5, taxes: 5 },
  kinds: 3, enough: 0.5,
  small: { score: 45, from: 4, to: 24 },
  /** What the score does (owner: "Gentle"): above `high` work is `fast` and settlers come `sooner` (share of the wait); below `low` work is `slow`; `days` dawns running below `leave`, one villager leaves each dawn. */
  high: 60, low: 30, leave: 15, days: 3, fast: 1.15, slow: 0.85, sooner: 0.6,
};
export type MoodPart = keyof typeof MOOD.parts;
export const MOOD_PARTS = Object.keys(MOOD.parts) as MoodPart[];

/**
 * Upkeep, once a day at dawn (DAWN_UPKEEP_HOUR): every villager eats FOOD_PER_DAY, and in winter
 * burns FIREWOOD_PER_DAY of wood. Keep folk are fed straight from the stores; house folk from
 * their house's pantry, which haulers fill from the stores. A villager who goes without on
 * LEAVE_AFTER mornings in a row leaves the town. A fed villager pays the day's tax (TAXES).
 */
export const FOOD_PER_DAY = 2;
export const FIREWOOD_PER_DAY = 1;
export const LEAVE_AFTER = 2;
/** 9c: gold a fed villager pays a day, by the town's tax level (low, normal, high). */
export const TAXES = [0, 1, 2] as const;
export const TAX_NAMES = ['low', 'normal', 'high'] as const;
export const DAWN_UPKEEP_HOUR = 6;
/** Haulers top a pantry up to this many days of its folk's needs, a load at a time. */
export const PANTRY_DAYS = 3;
export const HAUL_LOAD = 8;

// ---- Units ----
export const VILLAGER = { hp: 20, speed: 2.2 };
export const RAIDER = { hp: 30, speed: 1.7, damage: 4, attackTicks: TICK_HZ, reach: 0.9 };

// ---- The general (M4) ----
/**
 * The general: a sim unit driven by the player's commands. Speeds in m/s, stamina in points,
 * times in ticks. Arcs are cosines of the half-angle (no trig in the sim).
 */
/** 30: stepping out at a squad or a gate: a gate is manned with a soldier within `manned` metres; how many tiles round
 *  the place he looks for free ground (`wallTiles`: from a wall or gate, to its town side); `room`: clear of others (m). */
export const STEP_OUT = { manned: 12, tiles: 5, wallTiles: 2, room: 1 };

export const GENERAL = {
  hp: 150,
  /** Raiders can't stand closer than this to him (body). */
  radius: 0.5,
  walk: 3.4,
  sprint: 5.2,
  /** While blocking, drawing the bow, or swinging. */
  blockSpeed: 1.7,
  busySpeed: 2.2,
  stamina: 100,
  /** Stamina back per second, once he hasn't spent any for restTicks. */
  staminaRegen: 34,
  restTicks: Math.round(0.5 * TICK_HZ),
  sprintCost: 14,
  /** Blocks stop hits from within this cone in front (cos 70°). */
  blockCos: 0.342,
  blockCost: 14,
  /** A hit that the stamina can't pay for breaks the guard: he staggers and takes half. */
  guardBreakTicks: Math.round(0.65 * TICK_HZ),
  /** hp back per second after regenDelay ticks without being hurt. */
  regen: 2,
  regenDelay: 6 * TICK_HZ,
  /** Eye and bow height above the ground (m). */
  eye: 1.62,
};

/**
 * 9: a captured general's ransom (cheap: the owner's pick): gold and food in the first year, and how much more each season
 * after it. beside: he falls within this (m) of a camp and its own men have him. spot: where he's kept, south of
 * the camp's fire (m). hurt: the share of his health he has when he's freed there. The two nearest raiders within `fetch` (m) with a
 * clear way come for him, lift him from `reach` (m) and carry him off at `pace` of their speed, `gap` (m) apart; past `lost` they set him down. lie: he lies at least this long (ticks).
 */
export const CAPTURE = { gold: 30, food: 15, goldMore: 5, foodMore: 3, beside: 45, spot: 4.2, hurt: 0.5, fetch: 40, reach: 1.4, pace: 0.75, gap: 2.7, lost: 5, lie: 2 * TICK_HZ };
/**
 * 9: the general calls squads within `r` (m). A charge goes at the raiders nearest to where he looks, within `ahead` (m) and
 * `cos` of it. Following, the first squad keeps `gap` behind him and each other one `file` more; they look where he is every `every` ticks.
 */
export const CALL = { r: 40, ahead: 60, cos: 0.82, gap: 5, file: 5, every: TICK_HZ };

/**
 * 29 (plunder.ts): a man of a leaving band takes one `sack` of one good (never under `least`), and a band never more than `share` of
 * what the town had of it (owner, 2026-12-27). For `time` ticks they grab, looking round every `look`: a storehouse within `reach` (m) that they
 * can walk into, loaded from `door` off it, or a woman outdoors within `chase`. In the fight and on the way out men on foot go for any villager in the open within `meet`; whoever they reach
 * (`arm`) they kill, or tie up, at most `people` a raid; a soldier or the general within `untie` frees her. The runner goes at `dash` m/s after a villager; `pace`: his speed laden. A captive walks `rope` behind him and slips free past `lost`. Where a band's riders
 * bring down a workplace, up to `work` men within `beside` of it take what it makes. fire: how far from the camp's fire captives sit.
 * price: what one costs to buy back, as a share of the general's ransom. Villagers with a job fetch sacks within `near` (m), the others
 * any they reach before dark, the way `bend` times the straight line.
 */
export const PLUNDER = {
  sack: 10, least: 2, share: 0.5, time: 40 * TICK_HZ, look: 15, reach: 60, door: 1.4, chase: 25, meet: 8, arm: 1.2, untie: 1.8, people: 2, dash: 2.6, pace: 0.85,
  rope: 1.1, lost: 9, work: 2, beside: 20, fire: 2.6, price: 1 / 3, near: 40, bend: 1.4,
};

export type WeaponName = 'sword' | 'mace' | 'axe' | 'bow' | 'crossbow' | 'lance';
/** The weapons on their keys, 1 to 6. */
export const WEAPON_ORDER: readonly WeaponName[] = ['sword', 'mace', 'axe', 'bow', 'crossbow', 'lance'];
export type MeleeName = 'sword' | 'mace' | 'axe';

/** 8b: what he buys, one at a time, for good: where, and its price. He starts with sword, shield, torch and bow (15). */
export type GearItem = Exclude<WeaponName, 'sword' | 'bow'> | 'horse';
export const GEAR: Record<GearItem, { at: 'smithy' | 'stable'; gold: number; iron: number }> = {
  mace: { at: 'smithy', gold: 40, iron: 4 },
  axe: { at: 'smithy', gold: 40, iron: 4 },
  crossbow: { at: 'smithy', gold: 90, iron: 6 },
  lance: { at: 'smithy', gold: 60, iron: 4 },
  horse: { at: 'stable', gold: 120, iron: 0 },
};
/** 8b: weapons he can use in the saddle (the axe and the crossbow need both hands), and on foot. */
export const SADDLE: ReadonlySet<WeaponName> = new Set<WeaponName>(['sword', 'mace', 'bow', 'lance']);
export const ON_FOOT: ReadonlySet<WeaponName> = new Set<WeaponName>(['sword', 'mace', 'axe', 'bow', 'crossbow']);
/** 8b: the torch goes in the shield hand, so only with these. */
export const ONE_HANDED: ReadonlySet<WeaponName> = new Set<WeaponName>(['sword', 'mace']);

/**
 * Melee swings: [first, second] of the two-swing combo. A swing winds up for `windup` ticks,
 * strikes on that tick (9: the `men` nearest within reach and inside the arc: a blade stops in bodies), and is over at `total`.
 * A click after the strike chains the next swing of the combo.
 */
export const MELEE = {
  sword: { windup: [5, 4], total: [13, 11], damage: 16, reach: 2.1, men: 1, cos: 0.643, stamina: 10, stagger: 8 },
  mace: { windup: [7, 6], total: [17, 15], damage: 20, reach: 1.9, men: 1, cos: 0.643, stamina: 12, stagger: 27 },
  axe: { windup: [9, 8], total: [22, 20], damage: 32, reach: 2.3, men: 1, cos: 0.423, stamina: 18, stagger: 16 },
} as const;
/** Staggered raiders slide back from the hit at this speed (m/s): sword 0.8 m, axe 1.6 m. */
export const STAGGER_SPEED = 3;

/** The bow: hold to draw, release to loose. Speed and damage grow with the draw. */
export const BOW = { fullDraw: Math.round(0.8 * TICK_HZ), minDraw: 6, speed0: 18, speed1: 46, damage0: 8, damage1: 30, stamina: 6, gravity: 9.8, ttlTicks: 3 * TICK_HZ, stagger: 4 };

/**
 * 8b: the crossbow: a click looses one flat, heavy bolt, then `reload` ticks to load the next, only while it's
 * in his hands and he isn't sprinting; he walks at `pace` meanwhile. It stays loaded when he swaps away.
 */
export const CROSSBOW = { speed: 70, damage: 48, reload: 3 * TICK_HZ, pace: 2.2, stamina: 4, stagger: 14 };

/**
 * 8b: his war horse. Paces in m/s: walk (reining in, or a light push), trot (W), gallop (Shift), back (S from a
 * stand); gain and brake in m/s a second. It comes round toward where he looks, `turnSlow` ([cos, sin] a tick, 5
 * degrees) at a walk down to `turnFast` (2.5) at the gallop. share: the part of a blow at him that the horse takes. trample: a raider
 * the horse runs into at `trampleAt` or faster takes `damage`, reels, and costs it `slows` of its pace.
 * blow: at the gallop his sword and mace hit this much harder. body: how much farther off raiders stand and
 * hit than from a man on foot (m). call: how near he must be to get on (m). thrown: ticks he's dazed when it's killed.
 * eye: his eyes over the ground in the saddle (m).
 */
export const HORSEBACK = {
  hp: 140, walk: 1.8, trot: 4.6, gallop: 8.2, back: 1.1, gain: 4.5, brake: 9,
  turnSlow: [0.9961947, 0.0871557] as const, turnFast: [0.9990482, 0.0436194] as const,
  share: 0.6, regen: 2, trampleAt: 5.5, trample: { damage: 16, stagger: 24, slows: 0.14, reach: 1.25 },
  blow: 0.5, body: 0.55, call: 2.4, thrown: Math.round(0.9 * TICK_HZ), eye: 2.5,
};
/**
 * 8b: the lance: hold the button to lower it (`ready` ticks), and it strikes the first foe it meets: `jab` damage
 * standing, up to `charge` at the gallop. Then `recover` ticks to raise it again. cos: how nearly straight ahead.
 */
export const LANCE = { ready: 7, recover: 20, jab: 12, charge: 75, reach: 3.3, cos: 0.95, stamina: 8, stagger: 30 };

/** Raiders that go for the general instead of the wall. Their hit is telegraphed by a wind-up. */
export const RAIDER_MELEE = { aggro: 7, windup: Math.round(0.45 * TICK_HZ), cooldown: Math.round(0.85 * TICK_HZ), reach: 1.45, damage: 9, standOff: 1.05, /** 9: this close to landing (ticks) a blow can't be stopped by a hit that staggers less than `heavy`: block it. */ committed: 9, heavy: 14, /** 9: how much harder a blade hits him than a soldier (duel-check: he's worth 4 or 5 of them). */ hard: 1.5, /** 9: they rush him at this (m/s): faster than he backs off fighting, slower than he walks away. */ rush: 2.8 };

/** Building heights the general's arrows stop at (m). */
export const ARROW_STOP_HEIGHT: Record<BuildingKind, number> = { coop: 2.5, pigpen: 2.5, byre: 4, morgue: 3.5, well: 2.5, church: 6.5, brewery: 4, tavern: 5, keep: 9, house: 3.5, woodcutter: 3, forester: 3, builder: 3, quarry: 2.5, wall: 3.4, gate: 3.6, tower: 7.5, stairtower: 6.8, enginetower: 6.8, farm: 3.5, windmill: 6, bakery: 3.5, granary: 4, gatherer: 3, hunter: 3, fisher: 3, smokehouse: 3.5, storehouse: 4, mine: 3, smelter: 4, smithy: 3.5, forge: 4, coppersmith: 3.8, mint: 4.5, weaver: 3.5, market: 3, tradepost: 4, outpost: 7, barracks: 5, stable: 4, scoutpost: 5, lamp: 2.4 };

// ---- Towers ----
export const TOWER = { range: 20, reloadTicks: Math.round(1.2 * TICK_HZ), damage: 12, arrowSpeed: 28, height: 6 };
/**
 * 9l (owner, 2026-12-23): a tower shoots only with people up in it. men: villagers called up to each when raiders
 * come, `share` of the town at most, from within `far` (m); villager, archer: how much of its full speed each one up
 * there gives (archers less, for they loose their own bows as well: at 0.5 each counted twice); range: how much further archers make it shoot; every: how often places are filled (ticks).
 */
export const TOWER_CREW = { men: 2, share: 0.5, far: 90, villager: 0.25, archer: 0.17, range: 1.2, every: Math.round(0.5 * TICK_HZ) };

/**
 * 7n: engines on engine towers. cost: from the stores; ammo: for one shot, taken as it's loaded. range and
 * min: how near and far it can hit (m); at night only what its crew can see. height: of the pivot (or
 * the thrown stone) over the tower's floor. releaseTicks: from the trigger to the shot leaving it.
 * turn: cosine and sine of the angle it turns in a tick (2 degrees; the catapult 1.5). crew: villagers;
 * corner: how far out from the roof's middle they stand, each in a corner clear of the turning engine.
 * lookTicks: how often it looks for a better mark. markHeight: a bolt is aimed to pass its mark this
 * high, so it goes on through the men behind. ramWorth: men a ram counts as when it picks. The
 * ballista's width: how close to its line a man is hit; the catapult's flight: seconds in the air,
 * whatever the distance.
 */
export type EngineKind = 'ballista' | 'catapult';
export const ENGINE = {
  /** 9: the general at a ballista: how far behind its middle he stands (m), how steeply he can aim it (rise per metre, down and up), how far past the crew's reach a bolt flies true, and how fast it drops from there. */
  hand: { back: 1.55, down: -0.62, up: 0.3, true: 6, drop: 30, /** His eye is this far over the bolt (m); the bolt is pointed up to cross his line of sight this far out. */ sight: 0.78, meet: 35 },
  crew: 2, corner: 1.7, lookTicks: 15, markHeight: 1.2,
  ballista: {
    cost: { wood: 40, stone: 0, iron: 10 }, ammo: { wood: 1 }, range: 38, min: 14, height: 1.6,
    reloadTicks: 6 * TICK_HZ, releaseTicks: 1, turn: { cos: 0.9993908, sin: 0.0348995 }, ramWorth: 8,
    speed: 45, muzzle: 1.9, width: 0.55, damage: 60, ramDamage: 110,
  },
  catapult: {
    cost: { wood: 80, stone: 20, iron: 20 }, ammo: { stone: 1 }, range: 44, min: 15, height: 2.8,
    reloadTicks: 8 * TICK_HZ, releaseTicks: 4, turn: { cos: 0.9996573, sin: 0.0261769 }, ramWorth: 2,
    flight: 2.8, gravity: 9.8, radius: 2.6, damage: 40, ramDamage: 60,
  },
  /**
   * 7r: burning bolts and pitch, bought for one engine once the main building is a keep. `ammo`: on top
   * of the plain shot. A burning bolt does `ram` times the harm to a ram; pitch burns on the ground for
   * `pool` seconds, taking `men` and `rams` hp a second within the catapult's circle.
   */
  fire: { cost: { wood: 20, iron: 5, gold: 10 }, ammo: { wood: 1 }, ram: 2, pool: 6, men: 8, rams: 30, heat: 0.4 },
} as const;

/**
 * 7j: standing up top. deck: the floor's height (m) by what stands on the tile (the models' own:
 * the stone wall's walk, the fire lookout's catwalk, the log tower's platform, the stone tower's
 * fighting floor). climbTower/climbStone: ticks up or down a wooden tower's ladder and the small stone
 * tower's (one man at a time), which counts as `ladderFar` m of walking, so men take a stair tower's
 * stairs when there is one. climbWall: ticks to let himself down a bare wall when its last way down is
 * gone, and dropHurt the hp that costs. edgeGeneral: the general walks the wall as it's drawn, which on
 * a curve lies up to this far (m) off its tiles.
 * rangeUp: an archer up top shoots this much further. fall: hp lost when the floor goes from under
 * him. edge: how far off the floor (m) a man may stand (across the corner of a diagonal walk).
 * woodTower: what a fire lookout or a log tower costs (the stone tower keeps the BUILDINGS row).
 * perTower: archers' posts on a tower's floor (one on each tile of a wall walk).
 */
export const WALK = {
  deck: { wall: 2.2, lookout: 5.4, log: 4.1, stone: 5.6 },
  climbTower: Math.round(2 * TICK_HZ),
  climbStone: Math.round(4 * TICK_HZ),
  climbWall: Math.round(3 * TICK_HZ),
  dropHurt: 5,
  ladderFar: 25,
  rangeUp: 4 / 3,
  fall: 15,
  edge: 0.35,
  edgeGeneral: 1.2,
  /** Ticks after a climb before the general's next one starts (so walking on doesn't carry him straight back down). */
  settle: Math.round(1 * TICK_HZ),
  /** Up top only the parapet stops an arrow: this high over the floor (m). */
  parapet: 1.0,
  woodTower: { wood: 30, stone: 0 },
  perTower: 3,
} as const;

// ---- Raids ----
/** 7f: the first raid comes on the first day of the first autumn (spring and summer of year 1 are safe). */
export const FIRST_RAID_DAY = 2 * DAYS_PER_SEASON;
export const FIRST_RAID_SIZE = 4;
/** 7f: a band marching on the main building itself comes out of the wild this many tiles (along its path) from it: about 70 s of marching. */
export const RAID_APPROACH = 60;
/**
 * 28: a band comes out of the wild on land the town doesn't hold, `clear` tiles from it and from any ring of walls,
 * however far out that is. It sets out that much earlier, `most` ticks at the most, and the horn goes a day before it does.
 */
export const MARCH = { clear: 4, most: 1.5 * DAY_TICKS };
/** 28: ticks after a region is lost until its workplaces fall to ruin (a season), and how long before that the town is warned. */
export const LOST = { ruin: DAYS_PER_SEASON * DAY_TICKS, warn: DAY_TICKS };

/**
 * 8: how hard a town is, chosen when it starts and saved with it. raid: raid size (first: in the first
 * year: Hard's is Normal's, because towns have only 7 to 14 people then, 9l); growth: how much
 * bigger raids get each year; start: the goods a town starts with; spoil: how fast food spoils
 * (SPOIL). Normal is the baseline. 9l: no level starts with less stone than START's: the hall takes 40 of it, and the
 * quarry needed the hall until 15 (Hard had 35, and never got one).
 */
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Record<Level, { first: number; raid: number; growth: number; start: number; spoil: number }> = {
  easy: { first: 0.8, raid: 0.62, growth: 0.59, start: 1.5, spoil: 0.6 },
  normal: { first: 1, raid: 1, growth: 1, start: 1, spoil: 1 },
  hard: { first: 1, raid: 1.19, growth: 1.28, start: 0.85, spoil: 1.4 },
};

/**
 * 8: a year's raids, as days into the year, the hour and a share of that year's size. The first year
 * has only its autumn; from year `spring` on one comes in spring too. Every winter brings a siege (8a, SIEGE).
 * `year2` men in the second year's biggest band, `more` a year after that.
 */
export const RAID_YEAR = {
  first: [{ day: 0, hour: 11, share: 0 }, { day: 2, hour: 22, share: 0 }],
  second: 7,
  later: [{ day: DAYS_PER_SEASON, hour: 13, share: 0.6 }, { day: 2 * DAYS_PER_SEASON, hour: 10, share: 0.85 }, { day: 3 * DAYS_PER_SEASON - 1, hour: 2, share: 1 }],
  spring: 4, springRaid: { day: 1, hour: 21, share: 0.6 },
  year2: 17, more: 8,
} as const;

/** 8: raid i of a town: `day` (0 = the town's first), the hour, how many men, and the year (1 on). 8a: the last of each year is the winter's siege. */
export function raidPlan(i: number, level: Level = 'normal'): { day: number; hour: number; size: number; year: number; siege: boolean } {
  const L = LEVELS[level];
  // How many come in a year, its siege among them.
  const count = (y: number): number => (y === 1 ? RAID_YEAR.first.length : RAID_YEAR.later.length + (y >= RAID_YEAR.spring ? 1 : 0)) + 1;
  let year = 1;
  let k = i;
  if (k >= 1e5) (year = Math.floor(k / count(RAID_YEAR.spring))), (k = 0); // the checks' "no raids" index
  while (k >= count(year)) (k -= count(year)), year++;
  const from = (year - 1) * 4 * DAYS_PER_SEASON;
  if (k === count(year) - 1) return { day: from + SIEGE.day, hour: SIEGE.hour, size: siegeForce(year, level).men, year, siege: true };
  if (year === 1) {
    const r = RAID_YEAR.first[k]!;
    return { day: FIRST_RAID_DAY + r.day, hour: r.hour, size: Math.max(3, Math.round((k === 0 ? FIRST_RAID_SIZE : RAID_YEAR.second) * L.first)), year, siege: false };
  }
  const r = year < RAID_YEAR.spring ? RAID_YEAR.later[k]! : k === 0 ? RAID_YEAR.springRaid : RAID_YEAR.later[k - 1]!;
  const men = (RAID_YEAR.year2 + RAID_YEAR.more * (year - 2) * L.growth) * L.raid * r.share;
  return { day: from + r.day, hour: r.hour, size: Math.max(3, Math.round(men)), year, siege: false };
}

/** 8a: what a siege army builds in its camp. The ram is M2's (RAM). */
export type SiegeEngine = 'ram' | 'tower' | 'catapult' | 'trebuchet';

/**
 * 8a: the winter siege. It comes on `day` of the year at `hour`, `approach` tiles along its path from
 * the keep, camps `clear` m from every wall and tower (beyond every engine in ENGINE), builds its
 * engines there and attacks `camp` ticks after it came; `lasts` ticks into the assault it gives up.
 * breaks: it runs when this share of its men is left (`greatBreaks` in the Great Siege). guard: how far
 * men in camp go for a soldier (m). men: by year, then `more` a year.
 */
/** The winter of year 4 (owner, 2026-12-23: "make the big raid at 4 years to speed up the gameplay"; year 5 before). */
export const GREAT_SIEGE_YEAR = 4;
export const SIEGE = {
  day: 3 * DAYS_PER_SEASON, hour: 13, approach: 75, clear: 62, camp: Math.round(DAY_TICKS * 22 / 24), lasts: 225 * TICK_HZ,
  breaks: 0.3, greatBreaks: 0.2, guard: 14,
  /** 32: from year `two` on, about every second winter (`often`) and always in the Great Siege, they camp on two sides, the smaller camp with `small` of the men. */
  two: 3, often: 0.5, small: 0.4,
  men: [9, 23, 38, 60], more: 8,
  /** Ladders and engines by year (the last row for every later year). */
  kit: [
    { ladders: 2, ram: 0, tower: 0, catapult: 0, trebuchet: 0 },
    { ladders: 2, ram: 1, tower: 0, catapult: 0, trebuchet: 0 },
    { ladders: 3, ram: 1, tower: 1, catapult: 1, trebuchet: 0 },
    { ladders: 4, ram: 2, tower: 2, catapult: 2, trebuchet: 2 },
  ],
  /** Seconds in the building, in ticks (9a: stretched with the days, so the camp is spent building and they throw no longer than before); one standing half built has `raw` of its hp. */
  build: { ram: 45 * TICK_HZ, tower: 120 * TICK_HZ, catapult: 100 * TICK_HZ, trebuchet: 130 * TICK_HZ } as Record<SiegeEngine, number>,
  raw: 0.4,
  hp: { ram: 400, tower: 700, catapult: 260, trebuchet: 320 } as Record<SiegeEngine, number>,
  /** m/s; the trebuchet stays where it was built. */
  speed: { ram: 0.7, tower: 0.7, catapult: 0.8, trebuchet: 0 } as Record<SiegeEngine, number>,
  /** Ladders and siege towers: how far along the wall from the nearest spot they go (m), and how far apart. */
  front: 30, apart: 6, climbers: 0.6,
  /** A ladder goes up in `raise`; one man climbs at a time, the next `gap` after him; a man up top pushes it over in `shove` while nobody is on it; it lies `lies`, hurts whoever stands at its foot, and after `falls` it is broken. */
  raise: 3 * TICK_HZ, gap: Math.round(4.5 * TICK_HZ), shove: Math.round(1.2 * TICK_HZ), lies: 8 * TICK_HZ, fallHurt: 8, falls: 3,
  /** A docked siege tower: ticks for the stairs, and between men. */
  towerClimb: Math.round(1.5 * TICK_HZ), towerGap: Math.round(1.3 * TICK_HZ),
  /** How far from the foot the men behind him wait (m). */
  wait: 4.5,
  /** Up top: how near a foe or a ladder a man on the walk goes for (m). */
  top: 5,
} as const;

/** The sides of the town, by a raid's `edge`. */
export const EDGES = ['north', 'east', 'south', 'west'] as const;

/**
 * 31: a siege camp's night. from, to: the hours they sleep. guards: how many stay up, walking a ring `ring` m round the
 * fire, a twenty-fourth of it every `stride` ticks (about 1.1 m/s). beds: rings of sleeping places (m from the fire, every n-th of 24
 * directions), none within `room` of an engine. A guard sees the general within `close` m anyhow (`hoofs` when he's
 * mounted), and within `sight` in light (`fire`: how far the camp's own fire lights) if he's ahead (`ahead`: the cosine). shout: from
 * seeing him to everyone up; blaze: from an engine catching to the same. hears: soldiers this near the fire wake them. leash: how far from it
 * they chase him, and how far off he has to be, for `settle`, before they lie down again. home: this near his main building he's home. hold: E held to set an engine alight, within
 * `reach` (a trebuchet: `reachBig`); burns: till it's gone, giving light `glow` m round. eye: how near the camp the eye shows; warn: it opens this much farther off than they see. easy: their pace to bed.
 */
export const SIEGE_NIGHT = {
  from: DUSK_HOUR + 0.5, to: DAWN_HOUR, guards: (men: number): number => Math.min(5, 1 + Math.round(men / 20)),
  ring: 13, stride: 3 * TICK_HZ, beds: [[3.4, 3], [5.2, 2], [9, 1], [10.8, 1], [15.5, 1], [17.4, 1]] as const, room: 3,
  close: 4, hoofs: 9, sight: 12, fire: 6, ahead: 0.35,
  shout: Math.round(3.5 * TICK_HZ), blaze: 2 * TICK_HZ, hears: 26, leash: 45, settle: 12 * TICK_HZ,
  home: 8, hold: 3 * TICK_HZ, reach: 3, reachBig: 4.5, burns: 12 * TICK_HZ, glow: 8, eye: 55, warn: 1.6, easy: 0.7,
};

/** 8a: the stones they throw. range and min (m), reload and flight as in ENGINE; wall: harm to a building it hits, men: to men within `radius`; spread: how far off it may land (m); pitch: every n-th shot burns, from year `pitchYear`. */
export const SIEGE_SHOT = {
  catapult: { range: 38, min: 10, height: 2.4, reloadTicks: 9 * TICK_HZ, flight: 2.6, wall: 90, men: 25, radius: 1.6, spread: 1.4, pitch: 4 },
  trebuchet: { range: 105, min: 40, height: 7, reloadTicks: 15 * TICK_HZ, flight: 4.6, wall: 150, men: 35, radius: 2.4, spread: 3, pitch: 2 },
  pitchYear: 3,
} as const;

/** 8a: a year's siege at a level: its men, ladders and engines, and whether it's the Great Siege. */
export function siegeForce(year: number, level: Level = 'normal'): { men: number; ladders: number; engines: SiegeEngine[]; great: boolean } {
  const L = LEVELS[level];
  const n = SIEGE.men.length;
  const base = year <= n ? SIEGE.men[Math.max(1, year) - 1]! : SIEGE.men[n - 1]! + SIEGE.more * (year - n);
  const men = Math.max(4, Math.round((SIEGE.men[0]! + (base - SIEGE.men[0]!) * L.growth) * (year <= 1 ? L.first : L.raid)));
  const kit = SIEGE.kit[Math.min(n, Math.max(1, year)) - 1]!;
  const engines = (['ram', 'tower', 'catapult', 'trebuchet'] as const).flatMap((e) => new Array<SiegeEngine>(kit[e]).fill(e));
  return { men, ladders: kit.ladders, engines, great: year === GREAT_SIEGE_YEAR };
}

/**
 * 8: the raiders. speed (m/s), damage and cooldown (ticks) of a blow at a man, aggro: how near a soldier
 * has to come before he fights him hand to hand (m). Shooters: range (m), reload (ticks), shot (damage),
 * hold: tiles short of a closed wall he stops. A torch-bearer throws `throwR` m; a rider is below.
 */
export type RaiderRole = 'axe' | 'sling' | 'bow' | 'firebow' | 'torch' | 'rider';
export const RAIDERS = {
  axe: { hp: RAIDER.hp, speed: RAIDER.speed, damage: 9, aggro: 4, range: 0, reload: 0, shot: 0, hold: 0 },
  sling: { hp: 20, speed: RAIDER.speed, damage: 5, aggro: 1.6, range: 16, reload: Math.round(2 * TICK_HZ), shot: 5, hold: 5 },
  bow: { hp: 24, speed: RAIDER.speed, damage: 5, aggro: 1.6, range: 24, reload: Math.round(2.2 * TICK_HZ), shot: 8, hold: 7 },
  firebow: { hp: 24, speed: RAIDER.speed, damage: 5, aggro: 1.6, range: 24, reload: Math.round(5 * TICK_HZ), shot: 8, hold: 7 },
  torch: { hp: 26, speed: RAIDER.speed, damage: 6, aggro: 2.5, range: 0, reload: Math.round(9 * TICK_HZ), shot: 0, hold: 3 },
  rider: { hp: 55, speed: 5.2, damage: 10, aggro: 0, range: 0, reload: 0, shot: 0, hold: 9 },
} as const satisfies Record<RaiderRole, { hp: number; speed: number; damage: number; aggro: number; range: number; reload: number; shot: number; hold: number }>;

/** 8: a raider's shot. speed (m/s); hit: the chance to hit a man in the open, and one up top behind the parapet; dark: range × this at an unlit man by night; back: shooters step back from a soldier this close (m); fireCatch: the chance a fire arrow stays lit, and its heat (setAlight); torch: throwing range (m), heat, speed. */
export const SHOT = { speed: 26, hit: { open: 0.75, cover: 0.3 }, dark: 0.6, back: 5, fireCatch: 0.5, fireHeat: 0.5, throwR: 7, torchHeat: 0.7, torchSpeed: 12 };

/**
 * 8: raider horsemen. charge: a blow after `runUp` ticks at the gallop (not at a pikeman, who stands
 * braced); see: how far he picks a mark (m); wheel: ticks he rides off after a blow; cooldown between
 * blows. pillage: the share of bands whose riders go for farms and workers instead; loot: ticks they
 * stay at it; chase: a villager within this (m).
 */
export const RIDER = { charge: 30, runUp: Math.round(1.2 * TICK_HZ), see: 45, reach: 2.2, wheel: Math.round(3 * TICK_HZ), cooldown: Math.round(1.1 * TICK_HZ), pillage: 0.25, loot: 60 * TICK_HZ, chase: 14 };

/** 8: who is in a band, as shares of it from a year on (the rest are axes). At least `min` men before a role shows up. */
export const BAND_MIX: readonly { role: RaiderRole; year: number; share: number; min: number }[] = [
  { role: 'sling', year: 1, share: 0.2, min: 7 },
  { role: 'torch', year: 2, share: 0.12, min: 8 },
  { role: 'bow', year: 2, share: 0.12, min: 8 },
  { role: 'firebow', year: 3, share: 0.08, min: 12 },
  { role: 'rider', year: 3, share: 0.18, min: 12 },
];

/** 8: the men of a band of `size` in a year: axes first, then the rest in BAND_MIX's order. */
export function bandMix(size: number, year: number): RaiderRole[] {
  const rest: RaiderRole[] = [];
  for (const m of BAND_MIX) if (year >= m.year && size >= m.min) for (let k = Math.max(1, Math.round(size * m.share)); k > 0; k--) rest.push(m.role);
  return [...new Array<RaiderRole>(Math.max(0, size - rest.length)).fill('axe'), ...rest].slice(0, size);
}

/**
 * 8: how a band fights. It gathers `clear` m from the nearest wall or tower (no archer's arrow reaches
 * that far) until `ready` of it is there, at most `wait` ticks; within `muster` m of the place men go straight to it. entries: gates and weak stretches within
 * this of its way in (m), and `apart` from it; `split`: axes needed for a second and a third way in.
 * breaks: it runs when this share of it is left; `fleeing`: how fast (× speed); `assault`: ticks before it gives up.
 * gone: men going home are off the map this far from every building (m); sight: how near a band is seen (m).
 * brought: a man of the band this near its target when it goes (m): they brought it down themselves (24).
 */
export const BAND = { clear: 34, muster: 45, ready: 0.8, wait: 30 * TICK_HZ, entries: 30, apart: 8, split: [6, 12] as const, breaks: 0.34, fleeing: 1.35, assault: 300 * TICK_HZ, gone: 90, sight: 55, brought: 20 };

/** 24: the alarm at the main building: a blow after `quiet` ticks without one is a new attack; its health shows until `shows` ticks after the last. */
export const KEEP_ALARM = { quiet: 60 * TICK_HZ, shows: 12 * TICK_HZ };

/**
 * 8c: the warlords. Three of these four hold the far valley. mix: shares of his band (the rest are
 * axes); men: his band's size against the year's; goes: what he marches on (the main building; any
 * frontier region near him, as the wild does; or an outpost before all else); night: he comes in the dark; weak: the whole band goes for the weakest stretch of wall;
 * pillage: his riders always plunder; assault: ticks before he gives up; engines: what rolls with an
 * ordinary band, from a year on. Every raid but the first is one lord's turn (`lordOfRaid`); a beaten one's turn is
 * a plain band out of the wild at `wild` of its size. In the Great Siege each one left brings `siege` more men
 * (at the town's level) and `kit`. A lord with none of his small camps left has `alone` of his strength.
 */
export type LordId = 'torch' | 'widow' | 'hammer' | 'rider';
export const LORD_IDS: readonly LordId[] = ['torch', 'widow', 'hammer', 'rider'];
export interface Lord {
  name: string;
  /** "his" or "her". */
  their: string;
  mix: readonly (readonly [RaiderRole, number])[];
  men: number;
  goes: 'keep' | 'any' | 'frontier';
  night: boolean;
  weak: boolean;
  pillage: boolean;
  assault: number;
  engines: readonly { engine: 'ram' | 'catapult'; year: number }[];
  kit: { ladders: number; engines: readonly SiegeEngine[] };
  /** How he fights and what holds him off, for the town's scouts to tell. */
  brings: string;
  against: string;
}
export const LORDS: Record<LordId, Lord> = {
  torch: {
    name: 'the Torchman', their: 'his', mix: [['torch', 0.28], ['firebow', 0.28], ['sling', 0.12]], men: 1, goes: 'any', night: false, weak: false, pillage: false, assault: BAND.assault, engines: [],
    kit: { ladders: 0, engines: [] }, brings: 'fire arrows and torches', against: 'Build in stone and leave gaps between houses.',
  },
  widow: {
    name: 'the Grey Widow', their: 'her', mix: [['bow', 0.25], ['sling', 0.2]], men: 1, goes: 'keep', night: true, weak: true, pillage: false, assault: BAND.assault, engines: [],
    kit: { ladders: 2, engines: [] }, brings: 'archers in the dark, at the weakest wall', against: 'Light braziers, man lookouts and mend your walls.',
  },
  hammer: {
    name: 'the Hammer', their: 'his', mix: [['sling', 0.12]], men: 0.85, goes: 'keep', night: false, weak: false, pillage: false, assault: BAND.assault, engines: [{ engine: 'ram', year: 1 }, { engine: 'catapult', year: 3 }, { engine: 'ram', year: 4 }],
    kit: { ladders: 0, engines: ['ram', 'catapult'] }, brings: 'rams and catapults', against: 'Put engines on towers, or ride out at his.',
  },
  rider: {
    name: 'the Red Rider', their: 'his', mix: [['rider', 0.6]], men: 0.75, goes: 'frontier', night: false, weak: false, pillage: true, assault: 110 * TICK_HZ, engines: [],
    kit: { ladders: 0, engines: [] }, brings: 'horsemen who plunder and leave', against: 'Keep pikemen near your outposts and farms.',
  },
};
/**
 * 9s: parleys (src/sim/parley.ts). The next comes `gap` ticks (from, and up to so much more) after the
 * one before. each: what he asks for each man of his band; wants: in what, for a threat or a truce (a
 * demand is always gold); smaller, bigger: his band's size after it; bluffs: how often a threat is empty;
 * raids: how many a truce covers; breaks: the chance, each time, that he breaks it; haggle: half the
 * price for that much more risk; least: men reckoned for a truce at the very least. First guesses: 9l tunes them.
 */
export const PARLEY = {
  gap: [4 * DAY_TICKS, 2 * DAY_TICKS] as const, each: { demand: 2, threat: 2, truce: 3 }, least: 6,
  wants: { torch: 'wood', widow: 'food', hammer: 'wood', rider: 'food' } as const satisfies Record<LordId, 'wood' | 'food'>,
  smaller: 0.75, bigger: 1.25,
  bluffs: { torch: 0.5, widow: 0.35, hammer: 0.2, rider: 0.6 } satisfies Record<LordId, number>,
  raids: 2, breaks: { torch: 0.35, widow: 0.2, hammer: 0.1, rider: 0.45 } satisfies Record<LordId, number>,
  haggle: { price: 0.5, risk: 0.2 },
};
export const LORD = {
  wild: 0.6, alone: 0.6, siege: 10,
  /** Ticks a band waits at its gathering place while its engines go ahead: until a ram is this near the walls (m), or with no ram the catapults have thrown this many stones. */
  wait: 130 * TICK_HZ, ramNear: 18, stones: 5,
  /** The Grey Widow's band is seen this much nearer than others (× BAND.sight), and looks this far for a weak wall (m). */
  sight: 0.6, weakWithin: 70,
} as const;

/**
 * 8c: strongholds, in tiles. far: from the main building; ring: the stakes' radius; gate: half an
 * opening's width; clearing: no trees or rocks within this; men at the start, one more a season up to
 * the last, each with `tough` times a raider's hp and `hard` times his blow at a soldier; leash and aggro as in CAMP: somebody that near the fire has
 * them gather inside the nearest opening; within `close` m of one of them, he's gone for. Beating one pays `gold` and `weapons`.
 */
export const HOLD = { count: 3, far: 150, ring: 9, gate: 1.8, clearing: 12, men: [15, 25] as const, tough: 2.4, hard: 2, leash: 22, aggro: 20, close: 6, gold: 200, weapons: 12, keepOut: 11 };

/**
 * 33 (chiefs.ts): a warlord in person, worth 4 or 5 raiders. hard: × a raider's blow at a soldier (at the general: DUEL); shot: the
 * part of a shot's damage he takes. From `year` on he leads one raid a year; `men`: what he counts for among his men in the Great Siege.
 * He keeps `behind` (m) his men with `guards` (within `near` m) until `joins` of the band is left. Down, `runs` of the band goes home. He's the general's
 * if the general struck him in the last `claim` ticks, else laid up for `hurt`. grade: the main building a dungeon needs (a manor). held:
 * ticks till he breaks out (from, and up to so much more; owner, 2026-12-27: half a year), signs of it after `sign` and `last` before the end; tied:
 * how long he's held with no dungeon. angry: × his next raid after he broke out. gold: his ransom; risk: × the chance he breaks a truce
 * he was freed for. fire: how far from his fire he stands (m); look: ticks between checks that he's home.
 */
export const CHIEF = {
  hp: 150, hard: 2.5, shot: 0.4, year: 2, men: 4, behind: 10, guards: 2, near: 3, joins: 0.5, runs: 1 / 3, claim: 10 * TICK_HZ,
  hurt: DAYS_PER_SEASON * DAY_TICKS, grade: 2, held: [5 * DAY_TICKS, 2 * DAY_TICKS] as const, sign: DAYS_PER_SEASON * DAY_TICKS, last: DAY_TICKS, tied: DAY_TICKS,
  angry: 1.25, gold: 100, risk: 0.5, fire: 1.6, look: 15,
};

/**
 * 34: how each warlord fights the general (src/sim/duel.ts). A quick blow he can block, and now and then a heavy one that breaks
 * any guard: step aside. windup, cooldown, open: ticks; reach (m); hits: times a raider's blow. A heavy one's place is fixed
 * `lock` ticks before it lands, and it takes in what's within `cos` of that line; one that misses leaves him open for `open`
 * ticks, when blows hurt him `bare` times as much. tires: what blocking his quick blow costs, times a raider's; burns: the part
 * of it that comes through the shield; chance: of a heavy one after each quick one, and `most` quick ones in a row at the most.
 * parry: the part of a blade's damage he takes with his guard up; it's down while he's open or staggers, and after each blow until `guard`
 * of his cooldown is left. A mounted one strikes only quick blows, and is thrown at `thrown` of his health, down for `down` ticks.
 */
export const DUEL = {
  lock: 11, cos: 0.82, bare: 1.5, parry: 0.25, guard: 0.5, tires: 1.5, chance: 0.35, most: 3, thrown: 0.5, down: 45,
  lords: {
    torch: { quick: { windup: 14, reach: 1.6, hits: 1.5 }, heavy: { windup: 33, reach: 2, hits: 2.8 }, cooldown: 24, open: 36, burns: 0.3 },
    widow: { quick: { windup: 15, reach: 2.3, hits: 1.4 }, heavy: { windup: 32, reach: 2.9, hits: 2.6 }, cooldown: 25, open: 34, burns: 0 },
    hammer: { quick: { windup: 18, reach: 1.7, hits: 2 }, heavy: { windup: 40, reach: 2.2, hits: 4 }, cooldown: 30, open: 45, burns: 0 },
    rider: { quick: { windup: 11, reach: 1.5, hits: 1.25 }, heavy: { windup: 27, reach: 1.9, hits: 2.4 }, cooldown: 17, open: 30, burns: 0 },
  } satisfies Record<LordId, { quick: LordBlow; heavy: LordBlow; cooldown: number; open: number; burns: number }>,
};
export interface LordBlow { windup: number; reach: number; hits: number }

/** 8c: the men of a warlord's band: axes first, then his own kinds, at least one of each in a band of 4. */
export function lordMix(size: number, lord: LordId): RaiderRole[] {
  const rest: RaiderRole[] = [];
  if (size >= 4) for (const [role, share] of LORDS[lord].mix) for (let k = Math.max(1, Math.round(size * share)); k > 0; k--) rest.push(role);
  return [...new Array<RaiderRole>(Math.max(0, size - rest.length)).fill('axe'), ...rest].slice(0, size);
}

/** 8: the horn goes this long before a raid (a day). */
export const RAID_WARNING = DAY_TICKS;

/** The test ram (M2; M8 adds the real siege engines): slow, tough, and it only hits gates. */
export const RAM = { hp: 400, speed: 0.7, damage: 60, attackTicks: 2 * TICK_HZ, reach: 1.2 };

// ---- Pathing (M2: flow fields) ----
/** Cost of stepping onto an open tile, in tenths of a tile (diagonals cost 14). */
export const STEP_COST = 10;
/**
 * Path costs use a building's hp as of the last refresh, so a damaged
 * segment gets cheaper and draws the band. Refreshed at most this often
 * (0.5 s of sim time, owner's answer); a breach rebuilds at once.
 */
export const PATH_REFRESH_TICKS = Math.round(0.5 * TICK_HZ);
/**
 * A raider standing at a wall hits it if breaking through here costs at
 * most this much more than the band's best way in (in tenths of a tile:
 * 60 = six tiles of walking). That spreads a band along a wall instead of
 * queueing at one segment.
 */
export const BREACH_SPREAD = 60;
/** Crowding: attackers closer than this (metres) push apart; rams count as wider. */
export const CROWD = { radius: 0.9, ramRadius: 1.6, generalRadius: 1.05, push: 0.9, pushWhileAttacking: 0.3 };

// ---- The army (M7) ----
export type SquadType = 'pike' | 'knight' | 'archer' | 'cavalry';
export const SQUAD_TYPES: readonly SquadType[] = ['pike', 'knight', 'archer', 'cavalry'];
/** Every man on foot walks at this (m/s), so mixed squads keep together (cavalry trot faster). */
export const SOLDIER_SPEED = 2.1;
/**
 * Soldiers by type. hp, speed (m/s; all SOLDIER_SPEED); melee: damage, cooldown (ticks), reach (m); archers also
 * shoot: range (m), reload (ticks), arrow damage. kit: what recruiting one takes from the stores.
 * ranks: how deep the formation stands; gap/depth: spacing across and between ranks (m).
 */
export const SOLDIER = {
  pike: { hp: 45, speed: 2.1, damage: 9, cooldown: Math.round(1.0 * TICK_HZ), reach: 3.0, range: 0, reload: 0, arrow: 0, kit: { weapons: 1 }, ranks: 3, gap: 1.25, depth: 1.3 },
  knight: { hp: 75, speed: 2.1, damage: 12, cooldown: Math.round(0.9 * TICK_HZ), reach: 1.5, range: 0, reload: 0, arrow: 0, kit: { weapons: 1, iron: 2 }, ranks: 2, gap: 1.3, depth: 1.4 },
  archer: { hp: 30, speed: 2.1, damage: 3, cooldown: Math.round(1.0 * TICK_HZ), reach: 1.2, range: 22, reload: Math.round(1.6 * TICK_HZ), arrow: 7, kit: { weapons: 1, wood: 2 }, ranks: 2, gap: 1.7, depth: 1.7 },
  cavalry: { hp: 60, speed: 3.4, damage: 12, cooldown: Math.round(1.1 * TICK_HZ), reach: 2.4, range: 0, reload: 0, arrow: 0, kit: { weapons: 1, iron: 1 }, ranks: 2, gap: 2.0, depth: 3.2 },
} as const satisfies Record<SquadType, { hp: number; speed: number; damage: number; cooldown: number; reach: number; range: number; reload: number; arrow: number; kit: Partial<Record<Resource, number>>; ranks: number; gap: number; depth: number; }>;

/** 7h: who beats whom: a blow's damage is multiplied by VS[striker][struck] (1 when it isn't listed). */
export const VS: Partial<Record<SquadType, Partial<Record<SquadType, number>>>> = {
  pike: { cavalry: 2.5 },
  knight: { pike: 1.2 },
};

/**
 * 7h: cavalry (their horses are bought at a stable, one a rider). gallop: speed going for a foe (m/s; SOLDIER.speed
 * is the trot in formation). After `runUp` ticks at the gallop the lance's first blow does `charge`
 * damage, but not to a pikeman, who stands braced. Armoured horses (the 'bard' order, per squad): iron a rider, and hp more.
 */
export const CAVALRY = { gallop: 5.5, runUp: Math.round(1.2 * TICK_HZ), charge: 30, bardIron: 2, bardHp: 35 };
/** 9e: a squad armed with steel (the 'steel' order, a steel weapon a man): its blows and arrows, and its men's health, times this. */
export const STEEL = { damage: 1.2, hp: 1.15 };
/** 7h: a stable's horses: gold each, and how many one stable holds. */
export const HORSE = {
  gold: 15, perStable: 10,
  /** 9p: foals a horse a day but in winter, from two horses on, and the hay each takes. */
  foals: 0.04, foalHay: 8,
};
/**
 * 7h: scouts. perPost: out at once from each post; look: ticks he spends looking a region over; shy: a foe within
 * this (m) and he runs for home; seen: raiders go for him within this (m); clear: he watches a held camp from
 * this many tiles beyond where its bandits wake.
 */
export const SCOUT = { hp: 25, speed: 2.9, perPost: 2, look: 8 * TICK_HZ, shy: 9, seen: 6, clear: 5 };

/**
 * Squads. size: allowed and default size; perBarracks: squads one barracks trains; trainTicks:
 * a barracks turns out one soldier this often. Tactics (metres unless noted): a soldier fights a
 * raider within `engage` of himself (the front rank) or within his reach (the ranks behind), and
 * strays at most `leash` from his slot while holding; charging, he goes for any raider within
 * `chargeR`. A squad is in a fight while a raider is within `fightR` of any of its men; it breaks
 * when it's down to `breakShare` of the men it had when the fight began, runs to the keep, and
 * rallies `rallyTicks` after it gets there. Archers step back from a raider within `shy` and stand
 * `screen` behind a friendly melee squad whose banner is within `screenR`. A charge on a band
 * another squad is already fighting swings out `flank` to its side first.
 */
export const SQUAD = {
  size: [6, 20] as const,
  defaultSize: 10,
  perBarracks: 2,
  /** 9l: the most men in the hall's own squad (owner, 2026-12-23: "Hall trains one squad"), and the old weapons a new hall has for them. */
  hall: 6, hallArms: 6,
  trainTicks: Math.round(4 * TICK_HZ),
  engage: 3.5,
  leash: 2.5,
  chargeR: 24,
  fightR: 8,
  breakShare: 0.5,
  /** 9: the same while the general is a captive: they lose heart sooner. */
  breakAlone: 0.65,
  rallyTicks: 10 * TICK_HZ,
  shy: 5,
  screen: 6,
  screenR: 16,
  flank: 7,
  /** Melee men manning a wall strike down over it this much further (m). */
  overWall: 1,
  /** Guarding a gate: everyone fights within this of the gate. */
  gateR: 6,
  /** Man the walls: wall tiles within this of the click (m). */
  wallR: 12,
  /** Clear a camp: charge once the banner is this close to the fire (m). */
  campR: 16,
  /** The banner waits while the men are on average further than this from their slots (m). */
  cohesion: 2.2,
};

/**
 * 9l (owner, 2026-12-23: "Defend the town"): what a squad with no order does when raiders come. It goes for those within
 * `near` (m) of its place that it can walk straight to, for those within `touch` of a building of the town within `far`,
 * and for those within `seat` of the main building, then walks back. It won't go out to a band of more than `odds` times
 * the soldiers within `help` of it unless they are at the main building or within `close` of its place. Archers stop
 * `shoot` short. `every`: how often it looks (ticks). Hold keeps a squad where it is.
 */
export const GUARD = { near: 18, touch: 4, far: 60, seat: 9, odds: 2, help: 40, close: 8, shoot: 13, every: Math.round(0.5 * TICK_HZ) };
/**
 * 9l: mercenary companies (owner, 2026-12-23: "Make the hiring for gold be mercenaries that have their own crest and cost
 * gold to hire and upkeep"). One company of each kind (names and crests in mercs.ts), hired whole from the hall on:
 * men, hire: gold at once, keep: gold a man each dawn. They come armed, aren't your villagers, feed themselves and
 * are never refilled. Unpaid, they leave; gone, fallen or sent off, a company can't be hired again for `rest` ticks.
 */
export const MERCS: Record<SquadType, { men: number; hire: number; keep: number }> = {
  pike: { men: 10, hire: 100, keep: 1 },
  archer: { men: 8, hire: 100, keep: 1 },
  knight: { men: 8, hire: 180, keep: 2 },
  cavalry: { men: 8, hire: 220, keep: 2 },
};
export const MERC_REST = 4 * DAY_TICKS;
/** 9l: they come marching in from this many tiles down the road (owner: they "should march into town and take a second to get there"): about 40 s on foot. */
export const MERC_MARCH = 40;

/** 9v: what the player can tell a squad to do besides the plain orders, by who can really do it. */
export type Tactic = 'shields' | 'volley' | 'charge' | 'brace';
export const TACTICS: Record<SquadType, readonly Tactic[]> = { pike: ['brace'], knight: ['shields', 'charge'], archer: ['volley'], cavalry: ['charge'] };
/**
 * 9v: every number of the tactics is a first guess; 9l balances them.
 * Shield wall: a shot from the front (it flies against their facing by at least `cos`) does `shot` of its damage. They
 * walk at `pace`, stand `gap` × as far apart, and hit for `damage`. turnR: they and braced pikemen turn to face an enemy this near (m).
 */
export const SHIELDS = { shot: 0.2, cos: 0.2, pace: 0.5, gap: 0.6, damage: 0.6, turnR: 32 };
/**
 * 9v: braced pikemen don't step out of their places. horse: × a blow at a horseman (on top of VS); foot: × a blow at anyone
 * else; ridden: × a horseman's blow at them. By themselves they brace for horsemen within `see` (m) riding at them, or
 * within `near`, unless more enemies on foot than that are within `crowd`.
 */
export const BRACE = { horse: 2, foot: 0.6, ridden: 0.5, see: 28, near: 8, crowd: 6 };
/**
 * 9v: a volley. r: the ring the arrows come down in (m); range from the archer (m); reload (ticks) for the whole squad; an
 * arrow hits the nearest enemy within `hit` (m) of where it lands, for `damage`. speed (m/s) over the ground; g: how it falls (m/s²).
 */
export const VOLLEY = { r: 3.5, range: 28, reload: Math.round(2.9 * TICK_HZ), hit: 0.9, damage: 16, speed: 20, g: 9.8 };
/**
 * 9v: a charge. speed (m/s) once an enemy is within SQUAD.chargeR; after `runUp` ticks of it the first blow does `blow`, and
 * enemies within `shock` (m) of the man struck are thrown back `push` (m) and can't strike for `stun` ticks. The squad
 * fights on as if told to attack `after` ticks from its first blow.
 */
export const CHARGE = {
  knight: { speed: 3.6, runUp: Math.round(1 * TICK_HZ), blow: 18 },
  cavalry: { speed: 6.5, runUp: Math.round(1.2 * TICK_HZ), blow: 45 },
  shock: 1.3, push: 0.6, stun: Math.round(1.5 * TICK_HZ), after: Math.round(2 * TICK_HZ),
};

/** Raiders fight a soldier within this (m) when nothing blocks the line (the general keeps RAIDER_MELEE.aggro). */
export const RAIDER_VS_SOLDIER = { aggro: 4 };

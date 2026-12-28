// Villagers, raiders, soldiers and the general as animated crowds (src/render/crowd.ts; baked by
// tools/bake-villagers.ts and tools/bake-army.ts), test rams and arrows as instanced boxes, all
// drawn between the last two sim ticks so motion is smooth. Who wears what: castLooks.ts and
// villagerLooks.ts; what they're seen doing: armyActs.ts and villagerActs.ts.
// Render-only "extras" (a knight squad for the M3 look shots) never touch the sim.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FARM_BODIES } from '../data/farmAnimals.ts';
import { FISH_BODIES } from '../data/fish.ts';
import { coatFor, HORSE_COATS, horseBody } from '../data/horseCoats.ts';
import { groundAt } from './city/terrain.ts';
import { footingSpan } from './townView.ts';
import { doorstepAt, floorAt, onWalk } from './wallWalk.ts';
import { climbTicks, deckOf, deckTile, edgeOf, engineTowerAt, heightOf, isHigh, onWall } from '../sim/walks.ts';
import { buildingAt } from '../sim/grid.ts';
import type { Dead, Building, SimState, Squad, Unit, Warlord } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { BUILDINGS, CAPTURE, DUEL, GRID, HORSE, MELEE, RAIDER_MELEE, SOLDIER, TICK_HZ, TILE, WALK } from '../sim/config.ts';

const RAIDER_WINDUP = RAIDER_MELEE.windup;
import { createCrowd, warmCrowds, loadCrowd, type ClipName, type Crowd, type CrowdData, packTint, withCoat } from './crowd.ts';
import { coatOf } from './crest.ts';
import { baseOf, BODY_SCALE, bodyFor, GENERAL_TINTS, outfitOf, raiderFor, sizeOf, tintFor, type Role } from './castLooks.ts';
import { armyGait, easyStand, midSwing, swingLoop, type Mood } from './armyActs.ts';
import { ACLIP, isFall, ARMED, HEAVY, LORD_BODIES, OUTFITS, STREAMER, TORCH_TIPS, withTorch, type ArmyClip } from '../data/armyClips.ts';
import { ALL_BODIES, dressed, personOf, unitRandom, VILLAGER_FALLBACK, type Person } from './villagerLooks.ts';
import { actRate, panics, villagerGait, type Haul } from './villagerActs.ts';
import { ARROW_SPEED, createLife, yardAt, type Life } from './villagerLife.ts';
import { createHearth } from './hearth.ts';
import { createEngineView, ladderAt } from './engineView.ts';
import { towerPose } from './towerPeople.ts';
import { climbOn } from './siegeClimb.ts';
import { createSiegeView } from './siegeView.ts';
import { createBannerView } from './bannerView.ts';
import { LORD_LOOK } from './lordBanners.ts';
import { VCLIP } from '../data/villagerClips.ts';
import type { Kit } from './props.ts';
import { GENERAL_COAT, GENERAL_RIDER, GENERAL_RIDERS, HORSE_SLOTS, horseClip, LANCERS, LORD_COAT, LORD_RIDER, RAIDER_RIDERS, riderClip, RIDERS, WAR_LANCERS } from '../data/riders.ts';
import { REAR_SECONDS, rideGait, SLOT } from './riderActs.ts';
import { STALLS, YARD_FLOOR } from './city/horseYard.ts';
import { createCarts } from './carts.ts';
import { createPlunderView, LED_PACE } from './plunderView.ts';
import { benchDeer } from './catchView.ts';
import { createDeerLife } from './deerLife.ts';
import { createFlockLife } from './flockLife.ts';
import { deckAt } from './jetty.ts';
import { createDoors, doorOf } from './doors.ts';
import { indoors } from '../sim/home.ts';
import { rollOn } from './haulModels.ts';
import { pailAt } from '../sim/fire.ts';
import { tileCentre } from '../sim/grid.ts';
import type { BucketHeld } from './fireView.ts';
import { hash2 } from '../sim/rng.ts';
import { createFallen, fallClip, type Fallen, type Seen } from './fallen.ts';
import { torchLit } from '../sim/gear.ts';
import { eyeOf } from '../sim/general.ts';
import { carriesTorch } from '../sim/lights.ts';
import { rankOf } from '../sim/army.ts';
import { lies, unaware } from '../sim/nightCamp.ts';
import { isMelee, isShooter } from '../sim/raiderTactics.ts';
import { bedYaw } from './siegeCamp.ts';
import { createMissiles } from './missiles.ts';
import { ATTACK, createMotion, ease, unseen, wrap, type Eye, type Body, type Motion } from './motion.ts';

export interface Extra {
  /** A body, or a role ('raider', 'knight', 'villager': a mix of its bodies picked by index) unless `exact`. */
  kind: Char;
  exact?: boolean;
  x: number;
  z: number;
  yaw: number;
  /** One of everyone's clips, or an armed body's own (src/data/armyClips.ts). */
  clip: ClipName | ArmyClip;
  /** 7g: a clip by its place in the body's own file instead (a trot, a lowered lance), and its start: a rider and his horse share both, or they come apart. */
  slot?: number;
  start?: number;
  /** 9f: the ground speed (m/s) its feet should keep up with; left out, the clip plays as it is. */
  pace?: number;
  /** 9t: how big he is drawn, a child for one (default 1). */
  size?: number;
}

export interface UnitView {
  /** Call just before each sim step: remembers where everything was. */
  beforeStep(state: SimState): void;
  /** animTime: seconds of animation (render clock times game speed). `eye`: the camera, for the villagers' light bodies. */
  update(state: SimState, alpha: number, daylight: number, animTime: number, eye?: THREE.Vector3): void;
  /** 4c: every look draws the low-poly people (the voxel look keeps only the world as voxels). */
  setKit(kit: Kit): Promise<void>;
  extras: Extra[];
  /** 9f: the caravan's horse and trader (caravanView.ts sets them each frame). */
  train: Extra[];
  /** 7g: load a body that isn't loaded with the cast (the animals); resolves once it can draw. */
  wantBody(ch: Char): Promise<void>;
  /** Whether crowds cast shadows (M3 measurement). */
  setShadows(on: boolean): void;
  /** 9a: the watchmen's lanterns at night (world positions). */
  readonly lanternPoints: THREE.Vector3[];
  /** Night glow points (torches), world positions. */
  /** 7r: the buckets in bucket lines' hands this frame. */
  readonly buckets: BucketHeld[];
  torchPoints: THREE.Vector3[];
  crowdTriangles(): number;
  /** A unit's position between its last two ticks (M4: the first-person camera rides it). */
  lerpPosition(id: number, x: number, z: number, alpha: number, simOnly?: boolean): [number, number];
  /** First person (M4): the general's own body isn't drawn (the camera is in his head). */
  hideGeneral: boolean;
  /** 8b: where the general's own torch burns (one point, or none). */
  handTorch: THREE.Vector3[];
  /** 7k: who lies dead on the field (render only). */
  readonly fallen: readonly Fallen[];
  /** Round 5: bodies, obstacles and gaits (render only). */
  motion: Motion;
  /** What the villagers are seen doing, and where their hearth is (render only). */
  life: Life;
}

const CHARS = [
  'general', 'general-axe', 'general-bow',
  // 9: held captive, his hands tied; loaded once he is.
  'general-held',
  // 7g: animals and riders (tools/bake-animals.ts); loaded only when asked for (`wantBody`).
  'horse', 'stag', 'doe', 'cow', 'bull',
] as const;
/** 7g: the horse in its other coats, the farm animals and the fish. */
const COATS = [...HORSE_COATS.slice(1).map(horseBody), ...FARM_BODIES, ...FARM_BODIES.map((b) => `${b}-far`), 'cow-far', 'bull-far', ...FISH_BODIES, ...RIDERS];
const LAZY = new Set<string>(['horse', 'stag', 'doe', 'cow', 'bull', ...COATS]);
/** 7g: the animals (and riders): lazy bodies that play animal clips. */
export const isAnimal = (kind: string): boolean => LAZY.has(kind);
/** The villagers (villagerLooks.ts): each body, and its light version for far away. */
const VILLAGERS = ALL_BODIES;
/** The raiders and soldiers (castLooks.ts): three outfits a role, each with its light version. */
const ARMY = ARMED.flatMap((b) => OUTFITS.map((o) => b + o));
/** 34: the warlords, each with a light version. */
const LORDS_CAST = LORD_BODIES.flatMap((b) => [b, `${b}-far`]);
/** Loaded only when asked for (`wantBody`): the animals, the captive general and the warlords. */
const LATE = new Set<string>([...LAZY, 'general-held', ...LORDS_CAST]);
const FILES: string[] = [...CHARS, ...COATS, ...LORDS_CAST, ...ARMY, ...ARMY.map((v) => `${v}-far`), ...VILLAGERS, ...VILLAGERS.map((v) => `${v}-far`)];
/** 12a: raiders and soldiers aren't needed to start playing: fetched behind the game once it's up. */
const AFTER = new Set<string>([...ARMY, ...ARMY.map((v) => `${v}-far`)]);
/** Bodies every kit must have; the others fall back to their role's first body until baked. */
const REQUIRED = new Set<string>(['raider', 'knight', VILLAGER_FALLBACK, 'general', 'general-axe', 'general-bow']);
const ROLES = new Set<string>(['raider', 'knight', 'villager']);
/** A body's file name; 'villager' on its own is the role, a mix of its bodies. */
export type Char = (typeof CHARS)[number] | `horse-${string}` | `pig${string}` | `sheep${string}` | `chicken${string}` | `fish-${string}` | `lancer${string}` | 'villager' | `villager-${string}` | 'raider' | `raider-${string}` | 'knight' | `knight-${string}`;
/**
 * The general's model for the weapon in his hands (M4). 8b: on foot the mace and the crossbow borrow the sword's and the
 * bow's bodies: from overhead he's only seen walking home (his own eyes see the real ones).
 */
const GENERAL_CHAR = { sword: 'general', mace: 'general', axe: 'general-axe', bow: 'general-bow', crossbow: 'general-bow', lance: 'general' } as const;
/** 9: how high a raider of size 1 carries a pole on his shoulder (m). */
const SHOULDER = 1.42;
/** 8b: how long his killed horse lies there (s), sinking away in the last few. */
const HORSE_LIES = 14;
/** 34: thrown from his horse, the Red Rider lies this long (s), then scrambles up till his `timer` is out. */
const THROWN = 0.95;

/** 9: a rough post with a rope round it at the height of a man's hands. */
function heldPost(): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number, y: number, tilt = 0): void => {
    const o = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true }));
    o.position.y = y;
    o.rotation.z = tilt;
    o.castShadow = true;
    g.add(o);
  };
  add(new THREE.CylinderGeometry(0.075, 0.1, 2.3, 7), 0x6b4a2e, 0.95);
  add(new THREE.CylinderGeometry(0.05, 0.075, 0.12, 7), 0xb08a5c, 2.16);
  for (const [y, tilt] of [[0.98, 0.1], [1.04, -0.08], [1.1, 0.05]] as const) add(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 8), 0xc9ae7c, y, tilt);
  g.visible = false;
  return g;
}

/** 9: the pole two raiders carry him on, along +z, with the ropes he hangs in below it. */
function carryPole(): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    const o = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true }));
    o.castShadow = true;
    g.add(o);
  };
  add(new THREE.CylinderGeometry(0.034, 0.045, 3.5, 7).rotateX(Math.PI / 2), 0x6b4a2e);
  for (const z of [-1.76, 1.76]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 7).rotateX(Math.PI / 2).translate(0, 0, z), 0xb08a5c);
  // Slings at his ankles, hips and chest, each with a few turns round the pole.
  for (const [z, w, h] of [[-0.74, 0.12, 0.23], [0.06, 0.2, 0.23], [0.46, 0.24, 0.24]] as const) {
    add(new THREE.TorusGeometry(1, 0.09, 5, 14).scale(w, h, 0.2).translate(0, 0.04 - h, z), 0xc9ae7c);
    add(new THREE.CylinderGeometry(0.056, 0.056, 0.1, 8).rotateX(Math.PI / 2).translate(0, 0, z), 0xc9ae7c);
  }
  g.visible = false;
  return g;
}

/** Arrows in flight, point along +z: twice as thick as the ones in the quivers, so they show from overhead. */
function arrowMesh(scene: THREE.Scene, cap: number): THREE.InstancedMesh {
  const tinted = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => {
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    return g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  };
  const geo = mergeGeometries([
    tinted(new THREE.CylinderGeometry(0.014, 0.014, 0.86, 5, 1, true).rotateX(Math.PI / 2), 0x8a6238),
    tinted(new THREE.ConeGeometry(0.034, 0.13, 4, 1).rotateX(Math.PI / 2).translate(0, 0, 0.47), 0xaab0b8),
    tinted(new THREE.BoxGeometry(0.11, 0.008, 0.18).translate(0, 0, -0.33), 0xe4dcc8),
    tinted(new THREE.BoxGeometry(0.008, 0.11, 0.18).translate(0, 0, -0.33), 0xe4dcc8),
  ])!;
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), cap);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

export function createUnitView(scene: THREE.Scene): UnitView {
  const CAP = 4096;
  const carts = createCarts(scene); // M5
  const plunder = createPlunderView(scene); // 29
  const hearth = createHearth(scene);
  const engines = createEngineView(scene, footingSpan); // 7n
  const crowds = new Map<string, Crowd>();
  const cache = new Map<string, CrowdData>();
  const counts: Record<string, number> = Object.fromEntries(FILES.map((c) => [c, 0]));
  const people = new Map<number, Person>();
  /** The villager with this id (worked out once). */
  const personFor = (id: number): Person => {
    let p = people.get(id);
    if (!p) people.set(id, (p = personOf(id)));
    return p;
  };
  /** 9q: a villager in the clothes of their work, worked out again when their job changes (a scout's `job` is his post: personFor). */
  const working = new Map<number, { job: number; who: Person }>();
  const villagerFor = (state: SimState, u: Unit): Person => {
    let w = working.get(u.id);
    if (!w || w.job !== u.job) working.set(u.id, (w = { job: u.job, who: dressed(u.id, (u.job >= 0 && state.buildings.find((b) => b.id === u.job)?.kind) || null) }));
    return w.who;
  };
  /** Who carries each foot squad's banner: its longest-serving man still up, so the next takes it up when he falls. */
  const bearers = new Map<number, number>();
  const standards = new Map<number, { body: string; size: number; tints: number[] }>();
  const bearerLook = (id: number, type: keyof typeof STREAMER, coat: number): { body: string; size: number; tints: number[] } => {
    let l = standards.get(id);
    if (!l) {
      const body = outfitOf('knight-bearer', id), tints = tintFor(body, id);
      tints[1] = packTint(STREAMER[type]);
      tints[3] = withCoat(tints[3]!, coat); // 9l
      standards.set(id, (l = { body, size: sizeOf(body, id), tints }));
    }
    return l;
  };
  /** An armed unit's outfit, size and colours (worked out once). */
  const looks = new Map<number, { body: string; size: number; tints: number[] }>();
  /** 34: the warlords on the map by unit, and how each looks: one look, no dyes. */
  const lordOf = new Map<number, Warlord>();
  const lordLooks = Object.fromEntries((['torch', 'widow', 'hammer', 'rider'] as const).map((id) => [id, { body: `raider-lord-${id}`, size: BODY_SCALE[`raider-lord-${id}`]!, tints: [packTint(LORD_LOOK[id].cloth), packTint(LORD_LOOK[id].trim), 0, 0] }]));
  /** The horse the Red Rider was thrown from. */
  let lordHorse: { x: number; y: number; z: number; yaw: number; at: number } | null = null;
  /** 31: the horsemen lying asleep, drawn off their horses. */
  const bedded = new Set<number>();
  const lookOf = (u: Unit): { body: string; size: number; tints: number[] } => {
    if (u.kind === 'soldier' && bearers.get(u.squad) === u.id) return bearerLook(u.id, squadById.get(u.squad)!.type as keyof typeof STREAMER, coatOf(squadById.get(u.squad)));
    const lord = lordOf.get(u.id);
    if (lord) return lordLooks[lord.id]!;
    return looks.get(u.id) ?? armedLook(u.id, u.kind === 'raider' ? u.role : null, u.kind === 'soldier' ? squadById.get(u.squad)?.type ?? 'knight' : '', u.kind === 'soldier' ? coatOf(squadById.get(u.squad)) : 0);
  };
  /** The same from a raider's role, or (null) a soldier's squad type. */
  const armedLook = (id: number, role: Unit['role'] | null, type: string, coat = 0): { body: string; size: number; tints: number[] } => {
    let l = looks.get(id);
    if (!l) {
      const body = role !== null ? raiderFor(id, role) : type === 'knight' ? bodyFor('knight', id) : outfitOf(type === 'pike' ? 'knight-spear' : 'knight-archer', id);
      looks.set(id, (l = { body, size: sizeOf(body, id), tints: tintFor(body, id) }));
      l.tints[3] = withCoat(l.tints[3]!, coat); // 9l
    }
    return l;
  };
  /** 7h: a horseman's outfit, colours and horse (worked out once); in armour he wears the same outfit's war body. */
  const rides = new Map<number, { outfit: number; coat: string; tints: number[] }>();
  const rideOf = (id: number, raider = false, crest = 0): { outfit: number; coat: string; tints: number[] } => {
    let l = rides.get(id);
    const list = raider ? RAIDER_RIDERS : LANCERS;
    if (!l) {
      rides.set(id, (l = { outfit: Math.floor(unitRandom(id, 8) * list.length), coat: horseBody(coatFor(unitRandom(id, 12))), tints: tintFor(list[0]!, id) }));
      l.tints[3] = withCoat(l.tints[3]!, crest); // 9l
    }
    return l;
  };
  /** 34: the body a horseman wears and his horse's coat, the Red Rider's own; `size`: how big both are drawn. */
  const riderLook = (u: Unit): { body: string; coat: string; tints: number[]; size: number } => {
    if (lordOf.has(u.id)) return { body: LORD_RIDER, coat: LORD_COAT, tints: lordLooks.rider!.tints, size: BODY_SCALE[LORD_RIDER]! };
    const raider = u.role === 'rider', sq = squadById.get(u.squad), l = rideOf(u.id, raider, coatOf(sq));
    return { body: (raider ? RAIDER_RIDERS : sq?.barded ? WAR_LANCERS : LANCERS)[l.outfit]!, coat: l.coat, tints: l.tints, size: 1 };
  };
  /** 9: the post the captive general is tied to. */
  const post = heldPost();
  scene.add(post);
  const pole = carryPole();
  scene.add(pole);
  /** 9: he has been picked up since he fell: from then on he's drawn tied, on the pole, on a shoulder or dropped. */
  let lifted = false;
  const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
  /** Face down, his head to the man's left; and face down along the way he faces. */
  const laid = (head: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(head.clone().cross(DOWN), head, DOWN));
  const ACROSS = laid(new THREE.Vector3(1, 0, 0)), FLAT = laid(new THREE.Vector3(0, 0, 1));
  let lastState: SimState | null = null;
  const asked = new Set<string>();
  /** Has this lazy body loaded? If not, it's sent for. */
  const ready = (ch: string): boolean => {
    if (crowds.has(ch)) return true;
    if (!asked.has(ch)) {
      asked.add(ch);
      wantBody(ch as Char).catch(() => asked.delete(ch));
    }
    return false;
  };
  let lastSwing = -1;
  let lastWeapon = '';
  /** 8b: he was in the saddle last frame; where his horse was killed under him. */
  let rode = false;
  let horseYaw = 0;
  let lostHorse: { x: number; y: number; z: number; yaw: number; at: number } | null = null;
  const tint: number[] = [0, 0, 0, 0];
  const size = new THREE.Vector3();
  /** The body to draw: the wanted one if its file loaded, else its role's plain outfit, else the kind's first body. */
  const have = (ch: string): string => (crowds.has(ch) ? ch : crowds.has(baseOf(ch)) ? baseOf(ch) : ch.startsWith('raider') ? 'raider' : ch.startsWith('knight') ? 'knight' : ch.startsWith('villager') ? VILLAGER_FALLBACK : ch);
  /** Compose a unit's matrix with his render-only size. */
  const place = (ch: string, id: number): number => {
    const k = sizeOf(ch, id);
    m.compose(pos, q, size.set(k, k, k));
    return k;
  };
  const torchPoints: THREE.Vector3[] = [];
  const lanternPoints: THREE.Vector3[] = [];
  const doors = createDoors(scene); // 9a
  const squadById = new Map<number, Squad>();
  /** Live men in each squad. */
  const menIn = new Map<number, number>();
  const soldiers: Unit[] = [];
  const foes: Unit[] = [];
  /** 7h: whom the town's soldiers fight (raiders, rams, an enemy squad's men), and whom an enemy squad does. */
  const townFoes: Unit[] = [];
  const townsmen: Unit[] = [];
  let shadows = true;
  const extras: Extra[] = [];
  const phase = (id: number): number => ((Math.imul(id, 2654435761) >>> 0) / 4294967296) * 4;
  const tip = new THREE.Vector3();
  const siege = createSiegeView(scene); // 8a
  const banners = createBannerView(scene, groundAt); // 8c
  const engineAt: [number, number, number] = [0, 0, 0];
  const arrows = arrowMesh(scene, CAP);
  const missiles = createMissiles(scene);
  /** 8: which way a raider shot his last fire arrow (a roof, not a man). */
  const aims = new Map<number, number>();

  let prev = new Map<number, number[]>();
  let spare = new Map<number, number[]>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);

  const put = (ch: string, m4: THREE.Matrix4, clip: number, start: number, loop: boolean, rate = 1, tints?: number[], fadeFrom = -1, fadeAt = 0): void => {
    const c = crowds.get(ch);
    const n = counts[ch]!;
    if (!c || n >= c.mesh.instanceMatrix.count) return;
    counts[ch] = n + 1;
    c.set(n, m4, clip, start, loop, rate, tints, fadeFrom, fadeAt);
  };
  /** Draw a body in a clip, fading from the frame he was in when the clip changes. */
  const drawBody = (b: Pick<Body, 'shown' | 'frame' | 'fadeFrom' | 'fadeAt' | 'start' | 'loop' | 'rate'>, body: string, clip: number, t: number, tints?: number[]): void => {
    const c = crowds.get(body);
    if (!c) return;
    if (b.shown !== clip) {
      b.fadeFrom = b.shown < 0 ? -1 : b.frame;
      b.fadeAt = t;
      b.shown = clip;
    }
    b.frame = c.frameAt(clip, b.start, b.loop, b.rate, t);
    put(body, m, clip, b.start, b.loop, b.rate, tints, b.fadeFrom, b.fadeAt);
  };
  /** 13b: remembers a body drawn at `m`, for the frame he may be left as he is in. Only for those with nothing else drawn of them. */
  const keep = (b: Body, body: string, clip: number, tints?: number[]): void => {
    if (!b.far) return;
    const a = (b.again ??= { ok: false, m: new THREE.Matrix4(), pos: new THREE.Vector3(), yaw: 0, body, clip, tints, torch: null });
    a.ok = true;
    a.torch = null;
    a.m.copy(m);
    a.pos.copy(pos);
    a.yaw = Number.isNaN(b.yaw) ? 0 : b.yaw;
    a.body = body;
    a.clip = clip;
    a.tints = tints;
  };
  /** A torch's flame, for the night glow: where the baked torch's tip is in this clip, on a man placed by `pos` and `q`. */
  const torchGlow = (n: number, clip: number, k: number): void => {
    const at = TORCH_TIPS[clip];
    if (at) (torchPoints[n] ??= new THREE.Vector3()).copy(tip.set(at[0], at[1], at[2]).multiplyScalar(k).applyQuaternion(q)).add(pos);
  };
  /** A full body near the camera, the light one far off (with a little slack, so nobody flickers). */
  const lodOf = (body: string, d2: number, near: boolean): string => (d2 < (near ? NEAR_OUT : NEAR_IN) ** 2 || !crowds.has(`${body}-far`) ? body : `${body}-far`);
  let loading: Promise<void> | null = null;
  /** Loads every character file (4c: the same files in every look) and makes its crowd. */
  const wanted = new Set<string>();
  let warmedUp = false;
  const loadCast = async (files: string[]): Promise<void> => {
    const base = import.meta.env.BASE_URL;
    const datas = await Promise.all(
      files.map(async (ch) => {
        if (LATE.has(ch) && !wanted.has(ch)) return null;
        const url = `${base}units/${ch}.bin`;
        let d = cache.get(url);
        if (!d) {
          try {
            d = await loadCrowd(url);
          } catch (err) {
            if (REQUIRED.has(ch)) throw err;
            return null; // not baked yet
          }
          cache.set(url, d);
        }
        return d;
      }),
    );
    files.forEach((ch, i) => {
      const d = datas[i];
      // A lazy body asked for (and there) while these were loading stays: nobody would ask for it again.
      if (!d && LATE.has(ch) && wanted.has(ch)) return;
      crowds.get(ch)?.dispose();
      crowds.delete(ch);
      if (!d) return;
      crowds.set(ch, createCrowd(scene, d, ch.startsWith('general') ? 64 : BODY_CAP, true, { smooth: !ch.endsWith('-far') }));
      crowds.get(ch)!.mesh.castShadow = shadows;
    });
    const first = datas.find((d) => d);
    if (first && !warmedUp) {
      warmedUp = true;
      warmCrowds(scene, first);
    }
  };
  /** 7g: load a lazy body (an animal) and make its crowd. */
  const wantBody = async (ch: Char): Promise<void> => {
    if (crowds.has(ch)) return;
    wanted.add(ch);
    const url = `${import.meta.env.BASE_URL}units/${ch}.bin`;
    let d = cache.get(url);
    if (!d) cache.set(url, (d = await loadCrowd(url)));
    if (crowds.has(ch)) return;
    // 7h: horses and riders blend between frames and movements, both the same way, or they'd come apart.
    crowds.set(ch, createCrowd(scene, d, BODY_CAP, true, { smooth: ch.startsWith('horse') || RIDERS.includes(ch) || (LORD_BODIES as readonly string[]).includes(ch) || ch === 'stag' || ch === 'doe' }));
    crowds.get(ch)!.mesh.castShadow = shadows;
  };
  const motion = createMotion();
  const dead = createFallen(groundAt);
  /** 9m: where a morgue's worker let go of his cart. */
  const parked = new Map<number, { m: THREE.Matrix4; roll: number }>();
  /** 9m: how one of the dead looks who was never seen alive (a loaded game): on his back where he lies. */
  const seenDead = (d: Dead): Seen | null => {
    const at = { x: d.x, y: groundAt(d.x, d.z), z: d.z, yaw: unitRandom(d.id, 73) * Math.PI * 2, low: false, near: false, frame: -1, horseFrame: -1, high: false };
    if (d.kind === 'villager' || d.kind === 'scout') {
      const who = personFor(d.id);
      return { ...at, body: who.body, size: who.size, tints: who.tints };
    }
    if (d.role === 'rider' || d.role === 'cavalry') {
      const look = rideOf(d.id, d.role === 'rider');
      return { ...at, body: (d.role === 'rider' ? RAIDER_RIDERS : LANCERS)[look.outfit]!, coat: look.coat, size: 1, tints: look.tints };
    }
    return { ...at, ...armedLook(d.id, d.kind === 'raider' ? d.role as Unit['role'] : null, d.role) };
  };
  /** 7k: how a unit was last drawn, for one who's just been killed; null if he wasn't. */
  const lastSeen = (state: SimState) => (u: Unit): Seen | null => {
    const b = motion.body(u.id);
    const gen = u.kind === 'general' ? state.general : null; // (in first person he isn't drawn, but he falls all the same)
    if (!b || (b.shown < 0 && !gen)) return null;
    const x = u.x + b.ox, z = u.z + b.oz, climbing = u.climbTo >= 0;
    const at = { x, z, yaw: Number.isNaN(b.yaw) ? 0 : b.yaw, low: false, near: b.near, frame: b.frame, horseFrame: -1, high: !climbing && (u.up || u.tw >= 0), y: climbing ? groundAt(x, z) : feetAt(state, u, x, z) };
    if (gen) return { ...at, yaw: Math.atan2(gen.fx, gen.fz), frame: b.shown < 0 ? -1 : b.frame, body: GENERAL_CHAR[gen.weapon], size: sizeOf(GENERAL_CHAR[gen.weapon], u.id) };
    if (u.kind === 'villager' || u.kind === 'scout') {
      const who = u.kind === 'villager' ? villagerFor(state, u) : personFor(u.id);
      return { ...at, body: who.body, size: who.size, tints: who.tints };
    }
    const squad = squadById.get(u.squad);
    const raider = u.role === 'rider';
    if (raider || (u.kind === 'soldier' && squad?.type === 'cavalry')) {
      return { ...at, ...riderLook(u), low: b.clip >= HORSE_SLOTS.length, horseFrame: b.horseFrame ?? -1 };
    }
    return { ...at, ...lookOf(u) };
  };
  /** What the villagers are seen doing: walking the sim's trail, working, resting, running for shelter. */
  const life = createLife((x, z, r) => motion.obstacles.clear(x, z, r), () => motion.obstacles.rev, (x0, z0, x1, z1) => motion.obstacles.near(x0, z0, x1, z1), (id) => herd.at(id));
  /** 9d: the deer, and the arrows hunters have in the air (render only: the sim's hunter just hits). */
  const herd = createDeerLife();
  let shots: { x: number; z: number; deer: number; at: number }[] = [];
  /** 9p-b: the livestock, and where people walk among it. */
  const flocks = createFlockLife();
  const about: number[] = [];
  const beastPace = (body: string, slot: number): number => crowds.get(`${body}-far`)?.data.clips[slot]?.speed || 1;
  const deerPace = (buck: boolean, slot: number): number => crowds.get(buck ? 'stag' : 'doe')?.data.clips[slot]?.speed || 1;
  /** The ground speeds a villager's clips were baked at. */
  const pacesOf = (body: string): { walk: number; run: number } => {
    const clips = crowds.get(have(body))?.data.clips;
    return { walk: clips?.[VCLIP.walk]?.speed ?? 1.1, run: clips?.[VCLIP.run]?.speed ?? 3 };
  };
  /** The ground speed an armed body's clip was baked at (the same for every outfit). */
  const paceOf = (body: string) => (clip: number): number => crowds.get(have(body))?.data.clips[clip]?.speed ?? 1;
  const paces = { raider: paceOf('raider'), knight: paceOf('knight'), general: paceOf('general') };
  const byId = new Map<number, Building>();
  const buckets: BucketHeld[] = [];
  const raidById = new Map<number, SimState['raids'][number]>();
  let lastAnim = 0;

  return {
    extras,
    train: [],
    wantBody,
    buckets,
    torchPoints,
    lanternPoints,
    hideGeneral: false,
    handTorch: [],
    motion,
    fallen: dead.list,
    life,
    lerpPosition(id, x, z, alpha, simOnly = false) {
      const p = prev.get(id);
      const lx = p ? p[0]! + (x - p[0]!) * alpha : x;
      const lz = p ? p[1]! + (z - p[1]!) * alpha : z;
      if (simOnly) return [lx, lz];
      // Round 5: plus the push that keeps the body out of trees, props and walls.
      const b = motion.body(id);
      return b ? [lx + b.ox, lz + b.oz] : [lx, lz];
    },
    setShadows(on) {
      shadows = on;
      for (const c of crowds.values()) c.mesh.castShadow = on;
      carts.setShadows(on);
      plunder.setShadows(on);
      hearth.setShadows(on);
      engines.setShadows(on);
      siege.setShadows(on);
      banners.setShadows(on);
    },
    crowdTriangles() {
      let n = 0;
      for (const ch of FILES) n += (crowds.get(ch)?.data.triangles ?? 0) * counts[ch]!;
      return n;
    },
    setKit(_kit) {
      // 4c (owner: the voxel people were "too voxeled"): one set of character files for every
      // look, so they load once and a look change keeps the crowds as they are.
      loading ??= loadCast(FILES.filter((ch) => !AFTER.has(ch))).then(
        () => {
          // Until they're in, a raider or soldier in a loaded game simply isn't drawn yet.
          void loadCast([...AFTER]).catch((err: unknown) => console.error(err));
        },
        (err: unknown) => {
          loading = null;
          throw err;
        },
      );
      return loading;
    },
    beforeStep(state) {
      dead.watch(state, lastSeen(state)); // before the bodies of those who are gone go too
      motion.tick(state);
      life.tick(state);
      herd.tick(state);
      motion.obstacles.fire = life.hearth();
      const next = spare;
      next.clear();
      for (const u of state.units) {
        const a = prev.get(u.id);
        if (a) {
          a[0] = u.x;
          a[1] = u.z;
          next.set(u.id, a);
        } else next.set(u.id, [u.x, u.z]);
      }
      for (const a of state.arrows) next.set(a.id, [a.x, a.z, a.y]);
      for (const a of state.bolts) next.set(a.id, [a.x, a.z, a.y]);
      spare = prev;
      prev = next;
    },
    update(state, alpha, daylight, animTime, eye) {
      dead.watch(state, lastSeen(state));
      dead.update(state, animTime, seenDead);
      let nt = 0;
      lanternPoints.length = 0;
      for (const ch of FILES) counts[ch] = 0;
      const torchesOn = daylight < 0.6;
      const gone = Math.max(0, animTime - lastAnim);
      const dt = Math.min(0.1, gone), frameDt = dt;
      lastAnim = animTime;
      byId.clear();
      for (const b of state.buildings) byId.set(b.id, b);
      const genUnit = state.units.find((o) => o.kind === 'general');
      // M7: the squads by id, and the soldiers and their foes (for facing who they fight).
      squadById.clear();
      menIn.clear();
      for (const sq of state.squads) squadById.set(sq.id, sq);
      bearers.clear();
      for (const u of state.units)
        if (u.kind === 'soldier' && u.hp > 0) {
          menIn.set(u.squad, (menIn.get(u.squad) ?? 0) + 1);
          const type = squadById.get(u.squad)?.type;
          if (type && type !== 'cavalry' && u.id < (bearers.get(u.squad) ?? Infinity)) bearers.set(u.squad, u.id);
        }
      soldiers.length = 0;
      foes.length = 0;
      townFoes.length = 0;
      townsmen.length = 0;
      for (const o of state.units) {
        if (o.hp <= 0) continue;
        if (o.kind === 'soldier') {
          soldiers.push(o);
          (squadById.get(o.squad)?.side ? townFoes : townsmen).push(o);
        } else if (o.kind === 'raider' || o.kind === 'ram') foes.push(o);
      }
      townFoes.push(...foes);
      // 13b: far people are brought up to date every other frame (not in another town's first).
      const from: Eye | undefined = eye && state === lastState ? { x: eye.x, y: eye.y, z: eye.z, general: genUnit } : undefined;
      if (state !== lastState) {
        lastState = state;
        looks.clear();
        bedded.clear();
        working.clear();
        rides.clear();
        aims.clear();
        lordHorse = null;
      }
      lordOf.clear();
      for (const w of state.warlords) if (w.unit >= 0) lordOf.set(w.unit, w);
      const thrown = state.events.find((ev) => ev.type === 'lordThrown' && state.tick - ev.tick < DUEL.down);
      if (thrown && !lordHorse) {
        const id = state.warlords.find((w) => w.id === 'rider')?.unit ?? -1, b = motion.body(id);
        if (b) lordHorse = { x: b.x, y: groundAt(b.x, b.z), z: b.z, yaw: Number.isNaN(b.yaw) ? 0 : b.yaw, at: animTime };
        if (b) b.shown = -1; // from the rider's body to his own: nothing to fade from
      }
      raidById.clear();
      for (const r of state.raids) if (!r.done) raidById.set(r.id, r);
      // A beaten raid: the soldiers cheer for a few seconds.
      const won = state.events.some((ev) => ev.type === 'raidSurvived' && state.tick - ev.tick < CHEER_TICKS) && state.raids.some((r) => r.done && (!r.leaving || r.broke));
      life.move(state, Math.min(1, gone));
      motion.place(state, (u) => this.lerpPosition(u.id, u.x, u.z, alpha, true), dt, (id) => life.at(id), from);
      engines.update(state, alpha, dt);
      siege.begin(state, alpha, dt);
      banners.begin(state, (x, z, r) => motion.obstacles.clear(x, z, r), motion.obstacles.rev);
      const turning = ease(dt, 0.09);
      /** A raider or soldier in his outfit, his size and his colours; returns the size. */
      const armed = (b: Body, u: Unit, clip: number): number => {
        const look = lookOf(u);
        const full = have(look.body);
        const body = lodOf(full, eye ? eye.distanceToSquared(pos) : 0, b.near);
        b.near = body === full;
        m.compose(pos, q, size.set(look.size, look.size, look.size));
        drawBody(b, body, clip, animTime, look.tints);
        keep(b, body, clip, look.tints);
        return look.size;
      };
      /** 34: a warlord facing the general: plays his blow, his recovery or his guard; false: he's busy elsewhere, and moves as his men do. */
      const duels = (b: Body, u: Unit, w: Warlord, speed: number, t: number): boolean => {
        const land = (clip: number, impact: number, windup: number): void => {
          const rate = impact / (windup / TICK_HZ), start = t + (u.timer - alpha) / TICK_HZ - impact / rate;
          if (b.clip !== clip || b.rate !== rate || Math.abs(b.start - start) > 0.12) motion.play(b, clip, rate, false, t, true, start);
        };
        const k = DUEL.lords[w.id], since = (t - b.start) * b.rate;
        b.cd = u.attackCd;
        if (u.timer > 0 && w.blow) {
          if (w.blow === 'heavy') land(ACLIP.heavy, HEAVY.impact, k.heavy.windup);
          else land(ACLIP.chop, ATTACK.impact, k.quick.windup);
          return true;
        }
        if (u.timer < 0) {
          // Knocked back; or thrown from his horse: on his back, then up on his feet.
          if (!lordHorse || t - lordHorse.at > DUEL.down / TICK_HZ) motion.play(b, ACLIP.stagger, 1, false, t, false);
          else if (t - lordHorse.at < THROWN) motion.play(b, ACLIP['fall-back'], 1.3, false, t, false);
          else motion.play(b, ACLIP.crouch, 1, true, t, false);
          return true;
        }
        if (b.clip === ACLIP.heavy && since < HEAVY.seconds) {
          // It met him: he comes up at his own pace. It missed: slower, for as long as he's open.
          if (since > HEAVY.impact && state.tick >= w.open) motion.play(b, ACLIP.heavy, 1, false, t, false);
          return true;
        }
        const g = genUnit && genUnit.hp > 0 ? Math.hypot(genUnit.x - u.x, genUnit.z - u.z) : Infinity;
        if (g > RAIDER_MELEE.aggro || w.struck < 0 && u.attackCd === 0 && g > 4 || unaware(raidById.get(u.raid))) return false;
        const foe = nearestOf(soldiers, u.x, u.z, 12);
        if (foe && Math.hypot(foe.x - u.x, foe.z - u.z) < Math.min(g, RAIDER_MELEE.reach + 0.6)) return false;
        if (!midSwing(b, t)) {
          const step = armyGait(speed, b.clip, 'attack', paces.raider, lookOf(u).size, ACLIP.guard, false);
          motion.play(b, step.clip, step.rate, true, t, false, t - phase(u.id));
        }
        return true;
      };
      // His body is sent for as soon as he can be met.
      for (const w of state.warlords) if (w.unit >= 0 && (w.at === 'raid' || state.regions[w.region]?.revealed)) for (const n of [lordLooks[w.id]!.body, `${lordLooks[w.id]!.body}-far`, ...(w.id === 'rider' && w.at === 'raid' ? [LORD_RIDER, LORD_COAT] : [])]) ready(n);
      buckets.length = 0;
      for (const u of state.units) {
        const own = u.kind === 'villager' ? life.at(u.id) : undefined;
        if (own ? own.hidden : u.kind === 'villager' && indoors(u)) continue;
        const gen = u.kind === 'general' ? state.general : null;
        if (gen && this.hideGeneral && !gen.mounted) continue;
        if (unseen(state, u)) continue;
        const b = motion.body(u.id);
        if (!b) continue;
        const again = b.again;
        if (b.skip && again) {
          put(again.body, again.m, again.clip, b.start, b.loop, b.rate, again.tints, b.fadeFrom, b.fadeAt);
          if (u.kind === 'raider') banners.carried(u, again.pos, again.yaw), plunder.man(u, again.pos, again.yaw, lookOf(u).size);
          if (again.torch) (torchPoints[nt++] ??= new THREE.Vector3()).copy(again.torch);
          continue;
        }
        if (again) again.ok = false; // until he's drawn with nothing in his hands (`keep`)
        const dt = b.step, turn = dt === frameDt ? turning : ease(dt, 0.09);
        // 7n: an engine's crew at their places: a step in to its windlass, back out to watch.
        const crew = u.task === 'crew' ? engines.crew(state, u) : null;
        const up = u.post >= 0 && u.kind === 'villager' ? towerPose(state, u, foes) : null; // 9l
        const x = b.x + (crew?.dx ?? 0);
        const z = b.z + (crew?.dz ?? 0);
        // Round 2: feet on the land. 7j: up top, on the floor (over the building's footing).
        let bob = feetAt(state, u, x, z);
        const yard = own ? yardAt(state, x, z) : null;
        if (yard) bob += Math.max(0, footingSpan(yard.x, yard.z, yard.size)[0] + yard.floor - bob) * yard.on;
        // 9d: on the fishing hut's deck and jetty, over the water.
        if (own) bob = Math.max(bob, deckAt(state, x, z) ?? -Infinity);
        // 9a: up a house's step and over its sill.
        const sill = own?.step ? byId.get(own.step.b) : undefined;
        if (sill) bob += Math.max(0, footingSpan(sill.x * TILE, sill.y * TILE, BUILDINGS[sill.kind].size * TILE)[0] + (doorOf(sill)?.floor ?? 0) - bob) * own!.step!.up;
        const speed = Math.hypot(b.vx, b.vz);
        /** Where it wants to face; NaN keeps the last facing. */
        let face = NaN;
        /** Standing or moving in a mood (armyActs.ts); true while he's on the move. */
        const act = (mood: Mood, who: 'raider' | 'knight' | 'general', stand?: number): boolean => {
          const g = armyGait(speed, b.clip, mood, paces[who], who === 'general' ? BODY_SCALE.general! : lookOf(u).size, stand, who === 'general');
          motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
          if (g.moving) face = Math.atan2(b.vx, b.vz);
          return g.moving;
        };
        // 31: asleep in the siege camp: on his back under a blanket (siegeView.ts), feet to the fire, a horseman's horse standing by.
        const kip = u.kind === 'raider' ? raidById.get(u.raid) : undefined;
        const bed = lies(kip, u);
        if (u.role === 'rider' && bed !== bedded.has(u.id)) {
          b.shown = -1; // another body: nothing to fade from
          if (bed) bedded.add(u.id);
          else bedded.delete(u.id);
        }
        if (bed) {
          motion.play(b, ACLIP['fall-back'], 1, false, animTime, false, animTime - 30);
          b.yaw = bedYaw(kip!, u);
        } else if (gen?.mounted) {
          // 8b: man and horse in one movement, as the lancers'; the horse's heading is the sim's, smoothed over its ticks.
          const g = rideGait(speed, b.clip < 0 ? -1 : horseClip(b.clip), (slot) => crowds.get(GENERAL_COAT)?.data.clips[slot]?.speed || 1);
          const same = b.clip >= 0 && g.slot === horseClip(b.clip);
          const low = gen.weapon === 'lance' && (gen.couch > 0 || gen.swing >= 0);
          motion.play(b, riderClip(g.slot, low), g.rate, true, animTime, false, same ? animTime - ((animTime - b.start) * b.rate) / g.rate : animTime);
          const to = Math.atan2(gen.horse!.hx, gen.horse!.hz);
          b.yaw = Number.isNaN(b.yaw) || !rode ? to : b.yaw + wrap(to - b.yaw) * ease(dt, 0.05);
        } else if (gen) {
          const fresh = gen.swingTick !== lastSwing;
          lastSwing = gen.swingTick;
          if (gen.weapon === 'bow') {
            if (fresh) motion.play(b, ACLIP.chop, 1, false, animTime, true); // loosed
            if (gen.draw > 0) {
              // The draw plays with the sim's; on the move he walks with the string back.
              if (speed > 0.6) motion.play(b, ACLIP.advance, Math.min(2.1, speed / paces.general(ACLIP.advance)), true, animTime, false);
              else motion.play(b, ACLIP.guard, 1, false, animTime, false, animTime - gen.draw / TICK_HZ);
            } else if (b.clip !== ACLIP.chop || animTime - b.start > (speed > 0.6 ? 0.35 : 1)) act('easy', 'general');
          } else if (gen.swing >= 0 && gen.weapon !== 'crossbow' && gen.weapon !== 'lance') {
            // The blow lands on the sim's strike tick.
            if (fresh || b.clip !== ACLIP.chop) motion.play(b, ACLIP.chop, ATTACK.impact / (MELEE[gen.weapon].windup[gen.combo === 1 ? 1 : 0] / TICK_HZ), false, animTime, true);
          } else if (gen.stagger > 0) motion.play(b, ACLIP.stagger, 1, false, animTime, false);
          else act(gen.blocking ? 'ready' : 'easy', 'general');
          face = Math.atan2(gen.fx, gen.fz);
          b.yaw = face; // the player's facing, exactly
        } else if (u.kind === 'villager') {
          // Where they are and what they're at comes from villagerLife.ts, which follows the sim's villager.
          if (crew && speed < 0.4) {
            motion.play(b, VCLIP[CREW_CLIP[crew.act]], 1, true, animTime, false, animTime - phase(u.id));
            b.yaw = Number.isNaN(b.yaw) ? crew.face : b.yaw + wrap(crew.face - b.yaw) * ease(dt, 0.18);
          } else if (up && speed < 0.4) {
            // 9l: up in an archer tower: a bow, or eyes on the land.
            if (up.shot >= 0) motion.play(b, VCLIP.shoot, 1, true, animTime, false, animTime - up.shot);
            else motion.play(b, VCLIP.idle, 1, true, animTime, false, animTime - phase(u.id));
            b.yaw = Number.isNaN(b.yaw) ? up.face : b.yaw + wrap(up.face - b.yaw) * ease(dt, 0.18);
          } else if (u.climbTo >= 0) {
            // On the ladder: hands on the rungs.
            motion.play(b, VCLIP.climb, 1, true, animTime, false, animTime - phase(u.id));
            face = ladderAt(state, u)?.face ?? NaN;
          } else if (u.task === 'bucket') {
            // 7r: a bucket in both hands; standing in the line, turned to the fire.
            const who = villagerFor(state, u);
            const g = villagerGait(speed, b.clip, 'crate', pacesOf(who.body), who.size, true, false);
            motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
            if (g.moving) face = Math.atan2(b.vx, b.vz);
            else {
              const end = state.lines.find((l) => l.men.includes(u.id))?.path.at(-1);
              if (end !== undefined) face = Math.atan2(tileCentre(end % GRID) - x, tileCentre(Math.floor(end / GRID)) - z);
            }
          } else if (!own) {
            // On the way there or coming down.
            const who = villagerFor(state, u);
            const g = villagerGait(speed, b.clip, '', pacesOf(who.body), who.size, true, false);
            motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
            if (g.moving) face = Math.atan2(b.vx, b.vz);
          } else if (own.act === 'shoot') motion.play(b, VCLIP.shoot, 1, true, animTime, false);
          else if (own.act) motion.play(b, VCLIP[own.act], actRate(own.act, hash2(u.id, 3)), true, animTime, false, animTime - phase(u.id));
          else {
            const who = villagerFor(state, u);
            const g = villagerGait(own.speed, b.clip, packs(state, u) && own.goods === 'meat' ? '' : HAULS[own.load], pacesOf(who.body), who.size, own.scared, panics(u.id));
            motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
          }
          if (own) face = own.face;
          // A walker takes a corner in a step or so, not on the spot.
          if (!Number.isNaN(b.yaw) && !Number.isNaN(face)) b.yaw += wrap(face - b.yaw) * ease(dt, own?.scared ? 0.1 : 0.2);
          if (!Number.isNaN(b.yaw)) face = NaN;
        } else if (u.kind === 'scout') {
          // 7h: a villager on foot; once there he stands and looks about him.
          const who = personFor(u.id);
          const g = villagerGait(speed, b.clip, '', pacesOf(who.body), who.size, false, false);
          motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
          if (g.moving) face = Math.atan2(b.vx, b.vz);
          else if (u.timer > 0) face = unitRandom(u.id, 60 + Math.floor(u.timer / (2 * TICK_HZ))) * Math.PI * 2;
        } else if (u.role === 'rider' || (u.kind === 'soldier' && squadById.get(u.squad)?.type === 'cavalry')) {
          // 8: the raiders' horsemen move as the town's do.
          // 7h: man and horse in one movement: a trot in formation, a gallop at a foe with the lance
          // down. A blow has no movement of its own; now and then the horse rears on one.
          const raid = u.role === 'rider' ? raidById.get(u.raid) : undefined;
          const sq = u.role === 'rider' ? undefined : squadById.get(u.squad)!;
          const broken = sq ? sq.state === 'broken' : !!raid?.leaving;
          const foe = broken ? null : nearestOf(!sq || sq.side ? townsmen : townFoes, u.x, u.z, 16);
          const d = foe ? Math.hypot(foe.x - u.x, foe.z - u.z) : Infinity;
          const now = b.clip < 0 ? -1 : horseClip(b.clip);
          // A raider's lance comes down as he spurs at his mark (`plant`: ticks at the gallop).
          const lord = lordOf.get(u.id);
          const low = lord ? u.timer > 0 || u.plant > 8 : !broken && ((sq ? u.timer > 0 : u.plant > 8) || d < 7); // 34: the Red Rider's sabre goes down only for a blow
          const hit = u.attackCd > b.cd;
          b.cd = u.attackCd;
          const cheers = !foe && won && sq?.state === 'ready' && !sq.side;
          if (speed < 0.6 && now === SLOT.rear && animTime - b.start < REAR_SECONDS) motion.play(b, b.clip, 1, false, animTime, false);
          else if (speed < 0.6 && ((hit && hash2(u.id, state.tick) < 0.3) || (cheers && hash2(u.id, Math.floor(animTime)) < 0.15))) motion.play(b, riderClip(SLOT.rear, low), 1, false, animTime, true);
          else {
            const g = rideGait(speed, now, (slot) => crowds.get(riderLook(u).coat)?.data.clips[slot]?.speed || 1);
            // Raising or lowering the lance keeps the horse in step.
            const step = g.slot === now ? animTime - ((animTime - b.start) * b.rate) / g.rate : animTime - phase(u.id);
            motion.play(b, riderClip(g.slot, low), g.rate, true, animTime, false, step);
            if (g.slot !== SLOT.idle) face = Math.atan2(b.vx, b.vz);
          }
          if (lord && u.timer > 0 && genUnit) face = Math.atan2(genUnit.x - u.x, genUnit.z - u.z);
          else if (foe && d < 4.5 && speed < 0.6) face = Math.atan2(foe.x - u.x, foe.z - u.z);
          else if (sq && Number.isNaN(face) && !foe) face = Math.atan2(sq.fx, sq.fz);
          // A horse comes round slower than a man.
          if (!Number.isNaN(b.yaw) && !Number.isNaN(face)) b.yaw += wrap(face - b.yaw) * ease(dt, 0.22);
          if (!Number.isNaN(b.yaw)) face = NaN;
        } else if (u.kind === 'ram') {
          siege.engine(u, x, z, b.vx, b.vz, engineAt); // 8a: siegeView.ts draws it, and says where it stands
          [b.x, b.z, b.yaw] = engineAt;
          continue;
        } else if (u.kind === 'soldier') {
          // M7: he swings on the sim's blows (an archer looses and draws again); between fights he
          // stands, marches or trots by his squad's state. He faces the foe he's fighting, else
          // where he walks, else his squad's front.
          const sq = squadById.get(u.squad);
          const type = sq?.type ?? 'knight';
          const archer = type === 'archer';
          const foe = nearestOf(sq?.side ? townsmen : townFoes, u.x, u.z, archer ? 30 : 16);
          const d = foe ? Math.hypot(foe.x - u.x, foe.z - u.z) : Infinity;
          const broken = sq?.state === 'broken';
          let striking = true;
          if (archer) {
            const cd = u.attackCd === 0 ? u.timer : u.attackCd;
            if (cd > b.cd) motion.play(b, ACLIP.chop, 1, true, animTime, true);
            b.cd = cd;
            striking = b.clip === ACLIP.chop && !broken && animTime - b.start < (speed > 0.6 ? 0.4 : SHOT_SECONDS);
          } else if (!broken && u.attackCd > 0 && d < SOLDIER[type].reach + 0.6) swingLoop(motion, b, u.attackCd, SOLDIER[type].cooldown / TICK_HZ, animTime);
          else {
            b.cd = u.attackCd;
            striking = !broken && midSwing(b, animTime);
          }
          // 9v: behind locked shields, or with the pikes planted, he keeps his guard up.
          const set = sq?.stance === 'shields' || sq?.stance === 'brace';
          const mood: Mood = broken ? 'flee' : set ? 'ready' : !foe ? (won ? 'cheer' : 'easy') : sq?.state === 'fighting' || sq?.order === 'attack' || sq?.order === 'charge' ? 'attack' : 'ready';
          // Braced: the front rank goes down low, the pikes behind come over them.
          const low = sq?.stance === 'brace' && !broken && !striking && speed < 0.35 && rankOf(sq, menIn.get(sq.id) ?? 1, u.slot) === 0;
          if (low) motion.play(b, ACLIP.crouch, 1, true, animTime, false, animTime - phase(u.id));
          const walks = !striking && !low && act(mood, 'knight', easyStand(u.id, animTime, false));
          if (sq?.stance === 'volley' && !walks && !broken) face = Math.atan2(sq.aimX - u.x, sq.aimZ - u.z);
          else if (foe && d < (archer ? 24 : 4.5) && !broken && (striking || !walks)) face = Math.atan2(foe.x - u.x, foe.z - u.z);
          else if (!striking && !walks && sq) face = Math.atan2(sq.fx, sq.fz);
        } else if (u.kind === 'raider' && u.climbTo >= 0) {
          // 8a: over the wall, by a ladder or a siege tower.
          const way = climbOn(state, u);
          const clip = way?.act === 'run' ? ACLIP.run : ACLIP.climb;
          motion.play(b, clip, clip === ACLIP.climb ? CLIMB_RATE : 1, true, animTime, false, animTime - phase(u.id));
          if (way) face = way.face;
        } else if (lordOf.has(u.id) && duels(b, u, lordOf.get(u.id)!, speed, animTime)) {
          // 34: his duel with the general: each blow lands when the sim's does; a heavy one falls where he aimed it, and he is slow up from it.
          const w = lordOf.get(u.id)!;
          if (u.timer > 0 && w.blow === 'heavy' && (w.ax || w.az)) face = Math.atan2(w.ax, w.az);
          else if (genUnit && u.timer >= 0 && state.tick >= w.open) face = Math.atan2(genUnit.x - u.x, genUnit.z - u.z);
        } else if (u.timer < 0) {
          motion.play(b, ACLIP.stagger, 1, false, animTime, false); // knocked back
        } else if (u.timer > 0) {
          // Against the general (M4): the wind-up's blow lands as the sim's does.
          if (u.timer === RAIDER_WINDUP) motion.play(b, ACLIP.chop, ATTACK.impact / (RAIDER_WINDUP / TICK_HZ), false, animTime, true);
          else motion.play(b, ACLIP.chop, b.rate, false, animTime, false);
          if (genUnit) face = Math.atan2(genUnit.x - u.x, genUnit.z - u.z);
        } else if (isShooter(u.role) && raidById.get(u.raid)?.tactics) {
          // 8: loose, reach back and draw again (or whirl the next stone) each time the sim shoots, facing the mark.
          const raid = raidById.get(u.raid)!;
          if (u.attackCd > b.cd) {
            motion.play(b, ACLIP.chop, 1, true, animTime, true);
            const roof = u.dest === 0 ? state.arrows.find((a) => a.by === 'fire' && Math.hypot(a.x - u.x, a.z - u.z) < 3) : undefined;
            if (roof) aims.set(u.id, Math.atan2(roof.tx! - u.x, roof.tz! - u.z));
          }
          b.cd = u.attackCd;
          const shooting = !raid.leaving && b.clip === ACLIP.chop && animTime - b.start < (speed > 0.8 ? 0.4 : u.role === 'sling' ? SLING_SECONDS : SHOT_SECONDS);
          const aiming = !raid.leaving && u.dest >= 0 && u.attackCd > 0;
          if (!shooting) act(raid.leaving ? (raid.broke ? 'flee' : 'easy') : aiming ? 'attack' : raid.phase === 'assault' ? 'ready' : 'easy', 'raider', easyStand(u.id, animTime, false));
          if (aiming && speed < 0.8) {
            const mark = u.dest > 0 ? state.units.find((o) => o.id === u.dest) : undefined;
            face = mark ? Math.atan2(mark.x - u.x, mark.z - u.z) : u.dest === 0 ? aims.get(u.id) ?? NaN : NaN;
          }
        } else {
          const foe = nearestOf(soldiers, u.x, u.z, 12);
          const d = foe ? Math.hypot(foe.x - u.x, foe.z - u.z) : Infinity;
          const raid = raidById.get(u.raid);
          const goal = raid && !raid.leaving ? byId.get(raid.target) : undefined;
          // 9v: thrown back by a charge.
          const reeling = isMelee(u.role) && u.attackCd > RAIDER_MELEE.cooldown + RAIDER_MELEE.windup;
          const near = d < 12 || (genUnit && !unaware(raid) && Math.hypot(genUnit.x - u.x, genUnit.z - u.z) < 12) || (goal && Math.hypot((goal.x + 1) * TILE - u.x, (goal.y + 1) * TILE - u.z) < 20);
          // 8: a band that broke runs for the wild.
          const mood: Mood = raid?.leaving && raid.broke ? 'flee' : near ? 'attack' : 'easy';
          // 8: a torch thrown at a roof: one swing, then he waits for the next.
          const threw = u.role === 'torch' && u.attackCd > RAIDER_MELEE.cooldown + RAIDER_MELEE.windup;
          if (reeling) {
            motion.play(b, ACLIP.stagger, 1, false, animTime, false);
            b.cd = u.attackCd;
          } else if (threw) {
            if (u.attackCd > b.cd) {
              motion.play(b, ACLIP.chop, 1, false, animTime, true, animTime - 0.35); // it leaves his hand now
              const brand = state.arrows.find((a) => a.by === 'torch' && Math.hypot(a.x - u.x, a.z - u.z) < 3);
              if (brand) face = b.yaw = Math.atan2(brand.tx! - u.x, brand.tz! - u.z);
            }
            b.cd = u.attackCd;
            if (!midSwing(b, animTime) || speed > 0.8) act(mood, 'raider', easyStand(u.id, animTime, false));
          } else if (u.attackCd > 0 && foe && d < RAIDER_MELEE.reach + 0.6) {
            // M7: a raider fighting a soldier swings on the sim's blows and faces him.
            swingLoop(motion, b, u.attackCd, (RAIDER_MELEE.cooldown + RAIDER_MELEE.windup) / TICK_HZ, animTime);
            face = Math.atan2(foe.x - u.x, foe.z - u.z);
          } else if (u.attackCd > 0 && speed < 0.8) {
            // Pushed back out of reach by the crowd: wait a step behind instead of swinging at air.
            const t = nearestBuilding(state, u.x, u.z, byId);
            if (t && reachOf(t, x, z) > 1.4) {
              b.cd = u.attackCd;
              motion.play(b, ACLIP.guard, 1, true, animTime, false, animTime - phase(u.id));
            } else motion.wallAttack(b, u, animTime);
            if (t) face = faceBuilding(t, x, z);
          } else {
            b.cd = u.attackCd;
            if (!midSwing(b, animTime) || speed > 0.8) act(mood, 'raider', easyStand(u.id, animTime, u.camp >= 0));
          }
        }
        if (!Number.isNaN(face)) b.yaw = Number.isNaN(b.yaw) ? face : b.yaw + wrap(face - b.yaw) * turn;
        const yaw = Number.isNaN(b.yaw) ? 0 : b.yaw;
        q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
        pos.set(x, bob, z);
        if (gen || u.role === 'rider' || u.kind === 'soldier') m.compose(pos, q, one);
        if (u.kind === 'raider' && !bed) banners.carried(u, pos, yaw), plunder.man(u, pos, yaw, u.role === 'rider' ? 0 : lookOf(u).size); // 8c, 29
        if (gen) {
          // Another weapon is another body: nothing to fade from.
          const as = gen.mounted ? `${gen.weapon === 'lance' ? GENERAL_RIDER.lance : GENERAL_RIDER.sword}${this.hideGeneral}` : gen.weapon;
          if (as !== lastWeapon) b.shown = -1;
          lastWeapon = as;
          if (gen.mounted) {
            // In first person: his legs, the saddle and the horse under him. His left hand is on the reins until it is seen at something else.
            const busy = torchLit(gen) || gen.blocking || gen.weapon === 'bow';
            const body = this.hideGeneral ? (busy ? GENERAL_RIDER.eyesFree : GENERAL_RIDER.eyes) : gen.weapon === 'lance' ? GENERAL_RIDER.lance : GENERAL_RIDER.sword;
            const both = [ready(body), ready(GENERAL_COAT)];
            if (both[0] && both[1]) {
              drawBody(b, body, b.clip, animTime, GENERAL_TINTS);
              const from = b.fadeAt === animTime ? b.horseFrame ?? -1 : b.horseFrom ?? -1;
              b.horseFrom = b.fadeFrom < 0 ? -1 : from;
              b.horseFrame = crowds.get(GENERAL_COAT)!.frameAt(horseClip(b.clip), b.start, b.loop, b.rate, animTime);
              put(GENERAL_COAT, m, horseClip(b.clip), b.start, b.loop, b.rate, undefined, b.horseFrom, b.fadeAt);
            }
            continue;
          }
          const body = GENERAL_CHAR[gen.weapon];
          place(body, u.id);
          drawBody(b, body, b.clip, animTime);
        } else if (u.kind === 'villager') {
          const who = villagerFor(state, u);
          const full = have(who.body);
          const d2 = eye ? eye.distanceToSquared(pos) : 0;
          const body = lodOf(full, d2, b.near);
          b.near = body === full;
          m.compose(pos, q, size.set(who.size, who.size, who.size));
          // The crate and the cart are where the baked hands are, so they take the body's size too.
          // 9d: a hunter brings his meat home on his back, and goes out with his bow there.
          const hunts = !!own && packs(state, u), pack = hunts && own.load > 0 && own.goods === 'meat';
          if (pack && own.act !== 'shoot') carts.pack(m);
          else if (hunts && !own.act && own.load === 0) carts.bow(m);
          b.cart = own && !own.act && own.load === 2 && !pack ? rollOn(b.cart, x, z, yaw, who.size) : undefined;
          if (own && b.cart) {
            carts.cart(m, own.goods, b.cart.roll);
            if (own.goods === 'dead' || own.goods === 'bier') parked.set(u.id, { m: m.clone(), roll: b.cart.roll });
          } else if (own?.act && own.load === 2 && parked.has(u.id)) carts.cart(parked.get(u.id)!.m, own.goods, parked.get(u.id)!.roll); // 9m: left standing while he lifts or digs
          else if (own && !own.act && own.load === 1 && !pack) carts.crate(m, own.goods);
          else if (u.task === 'watch' && torchesOn) {
            const at = new THREE.Vector3();
            carts.lantern(m, at);
            lanternPoints.push(at);
          }
          if (u.task === 'bucket') {
            const line = state.lines.find((l) => l.men.includes(u.id));
            buckets.push({ m: m.clone(), full: !!line && pailAt(state, line, line.men.indexOf(u.id)).full });
          }
          drawBody(b, body, b.clip, animTime, who.tints);
          if (own && !hunts && own.load === 0 && !crew && !up && !own.step && u.task !== 'watch' && u.task !== 'bucket') keep(b, body, b.clip, who.tints);
        } else if (u.kind === 'scout') {
          const who = personFor(u.id);
          const full = have(who.body);
          const body = lodOf(full, eye ? eye.distanceToSquared(pos) : 0, b.near);
          b.near = body === full;
          m.compose(pos, q, size.set(who.size, who.size, who.size));
          drawBody(b, body, b.clip, animTime, who.tints);
        } else if (bed && u.role === 'rider') {
          armed(b, u, b.clip);
          const coat = riderLook(u).coat;
          if (ready(coat)) {
            const [sx, cz] = [Math.sin(yaw), Math.cos(yaw)];
            pos.set(x + cz * 1.2 - sx * 0.8, 0, z - sx * 1.2 - cz * 0.8);
            pos.y = groundAt(pos.x, pos.z);
            put(coat, m.compose(pos, q, one), SLOT.idle, -phase(u.id), true, 1);
          }
        } else if (u.role === 'rider' || (u.kind === 'soldier' && squadById.get(u.squad)?.type === 'cavalry')) {
          const look = riderLook(u), body = look.body;
          if (look.size !== 1) m.compose(pos, q, size.set(look.size, look.size, look.size));
          const both = [ready(body), ready(look.coat)];
          if (!both[0] || !both[1]) continue;
          // The horse fades from its own frame in the clip they're leaving.
          const from = b.shown;
          const horse = crowds.get(look.coat)!;
          if (from !== b.clip) b.horseFrom = from < 0 ? -1 : b.horseFrame ?? -1;
          drawBody(b, body, b.clip, animTime, look.tints);
          const hc = horseClip(b.clip);
          b.horseFrame = horse.frameAt(hc, b.start, b.loop, b.rate, animTime);
          put(look.coat, m, hc, b.start, b.loop, b.rate, undefined, b.horseFrom ?? -1, b.fadeAt);
        } else if (u.kind === 'soldier') {
          armed(b, u, b.clip); // M7: swordsmen wear the knights' bodies; spearmen and archers their own
        } else {
          // 7i: the sim's rule (`carriesTorch`: reavers and scouts), so what's lit on screen is what the towers can see.
          const lord = lordOf.get(u.id);
          const bearer = !lord && carriesTorch(state, u) && b.clip !== ACLIP.climb; // (8a: both hands on a ladder)
          const clip = bearer ? withTorch(b.clip) : b.clip;
          const k = armed(b, u, clip);
          if (bearer) {
            torchGlow(nt++, clip, k);
            if (b.far && b.again) b.again.torch = torchPoints[nt - 1]?.clone() ?? null;
          } else if (lord?.id === 'torch' && torchesOn && !bed) (torchPoints[nt++] ??= new THREE.Vector3()).copy(tip.set(-0.34, 1.55, 0.5).multiplyScalar(k).applyQuaternion(q)).add(pos); // 34: his fire-brand
        }
      }
      // 7k: the killed go down where they stood, lie there till the fight is over and sink away.
      const way = state.general.captive?.way;
      if (!way) lifted = false;
      else if (way.up) lifted = true;
      for (const f of dead.list) {
        if (f.kind === 'general' && (this.hideGeneral || lifted || !state.general.captive?.way)) continue; // the camera is falling with him; 9: he's been carried off
        dead.pose(f, animTime, pos, q);
        m.compose(pos, q, size.set(f.size, f.size, f.size));
        if (f.coat) {
          put(f.body, m, riderClip(SLOT.fall, f.low), f.at, false, 1, f.tints, f.frame, f.at);
          put(f.coat, m, SLOT.fall, f.at, false, 1, undefined, f.horseFrame, f.at);
          continue;
        }
        const full = have(f.body), body = f.kind === 'general' ? full : lodOf(full, eye ? eye.distanceToSquared(pos) : 0, f.near);
        f.near = body === full;
        put(body, m, f.kind === 'villager' || f.kind === 'scout' ? VCLIP.death : fallClip(f), f.at, false, 1, f.tints, f.frame, f.at);
      }
      // 9: a captive: tied to a post by the camp's fire, seen from the south.
      const front = way?.up && way.mate >= 0 ? state.units.find((u) => u.id === way.by) : undefined, back = front && state.units.find((u) => u.id === way!.mate);
      pole.visible = !!back;
      if (front && back) {
        // Slung face down under a pole on the two men's right shoulders, his head to the front.
        const [fx, fz] = this.lerpPosition(front.id, front.x, front.z, alpha), [bx, bz] = this.lerpPosition(back.id, back.x, back.z, alpha);
        const fy = groundAt(fx, fz) + SHOULDER * lookOf(front).size, by = groundAt(bx, bz) + SHOULDER * lookOf(back).size;
        const yaw = Math.atan2(fx - bx, fz - bz);
        pole.position.set((fx + bx) / 2 - Math.cos(yaw) * 0.21, (fy + by) / 2, (fz + bz) / 2 + Math.sin(yaw) * 0.21);
        pole.quaternion.setFromEuler(e.set(-Math.atan2(fy - by, Math.max(1, Math.hypot(fx - bx, fz - bz))), yaw, 0, 'YXZ'));
        e.order = 'XYZ';
        if (ready('general-held')) {
          const k = BODY_SCALE['general-held']!;
          pos.set(0, -0.28, -0.9).applyQuaternion(pole.quaternion).add(pole.position);
          m.compose(pos, q.copy(pole.quaternion).multiply(FLAT), size.set(k, k, k));
          put('general-held', m, ACLIP.rest, 0, true, 1, GENERAL_TINTS);
        }
      } else if (way && lifted && ready('general-held')) {
        // Alone: across his shoulders, behind his neck; or dropped, on his face in the grass.
        const k = BODY_SCALE['general-held']!, man = way.up ? state.units.find((u) => u.id === way.by) : undefined, b = man && motion.body(man.id);
        const [x, z] = man ? this.lerpPosition(man.id, man.x, man.z, alpha) : [way.x, way.z];
        const yaw = b && !Number.isNaN(b.yaw) ? b.yaw : 0;
        q.setFromEuler(e.set(0, yaw, 0)).multiply(man ? ACROSS : FLAT);
        // His feet: half his length from the middle of the man's shoulders.
        pos.set(man ? -1.02 : 0, man ? 1.5 : 0.2, man ? -0.24 : -0.9).applyAxisAngle(UP, yaw);
        pos.x += x;
        pos.y += groundAt(x, z);
        pos.z += z;
        m.compose(pos, q, size.set(k, k, k));
        put('general-held', m, ACLIP.rest, 0, true, 1, GENERAL_TINTS);
      }
      const jail = state.general.captive && !way ? valleyFor(state.seed).regions[state.general.captive.region] : undefined;
      post.visible = !!jail;
      if (jail) {
        const x = (jail.hx + 0.5) * TILE, z = (jail.hy + 0.5) * TILE + CAPTURE.spot;
        post.position.set(x, groundAt(x, z - 0.44), z - 0.44);
        if (ready('general-held')) {
          const k = BODY_SCALE['general-held']!;
          m.compose(pos.set(x, groundAt(x, z), z), q.identity(), size.set(k, k, k));
          put('general-held', m, ACLIP.rest, 0, true, 1, GENERAL_TINTS);
        }
      }
      // 8b: the general's horse: waiting where he left it, or killed under him; its bodies are asked for as soon as he owns one.
      const gen = state.general;
      if (gen.horse) for (const n of [GENERAL_COAT, ...GENERAL_RIDERS]) ready(n);
      if (rode && !gen.mounted && !gen.horse && genUnit) lostHorse = { x: genUnit.x, y: feetAt(state, genUnit, genUnit.x, genUnit.z), z: genUnit.z, yaw: horseYaw, at: animTime };
      rode = gen.mounted;
      if (gen.horse) horseYaw = Math.atan2(gen.horse.hx, gen.horse.hz);
      const tack = (clip: number, start: number, loop: boolean): void => {
        put(GENERAL_COAT, m, clip, start, loop);
        put(GENERAL_RIDER.tack, m, clip, start, loop, 1, GENERAL_TINTS);
      };
      if (gen.horse?.out && !gen.mounted && ready(GENERAL_COAT) && ready(GENERAL_RIDER.tack)) {
        pos.set(gen.horse.x, groundAt(gen.horse.x, gen.horse.z), gen.horse.z);
        m.compose(pos, q.setFromEuler(e.set(0, horseYaw, 0)), one);
        tack(SLOT.idle, -1.3, true);
      }
      if (lordHorse) {
        const t = animTime - lordHorse.at, k = BODY_SCALE[LORD_RIDER]!;
        if (t > HORSE_LIES || t < 0) lordHorse = null;
        else if (ready(LORD_COAT)) {
          pos.set(lordHorse.x, lordHorse.y - Math.max(0, t - HORSE_LIES + 4) * 0.35, lordHorse.z);
          put(LORD_COAT, m.compose(pos, q.setFromEuler(e.set(0, lordHorse.yaw, 0)), size.set(k, k, k)), SLOT.fall, lordHorse.at, false);
        }
      }
      if (lostHorse) {
        const t = animTime - lostHorse.at;
        if (t > HORSE_LIES || t < 0) lostHorse = null;
        else {
          pos.set(lostHorse.x, lostHorse.y - Math.max(0, t - HORSE_LIES + 4) * 0.35, lostHorse.z);
          m.compose(pos, q.setFromEuler(e.set(0, lostHorse.yaw, 0)), one);
          tack(SLOT.fall, lostHorse.at, false);
        }
      }
      // 8b: his torch lights the ground from where he holds it: ahead of him and to his left.
      this.handTorch.length = 0;
      const gb = genUnit && torchLit(gen) ? motion.body(genUnit.id) : undefined;
      if (gb) {
        const l = Math.hypot(gen.fx, gen.fz) || 1, fx = gen.fx / l, fz = gen.fz / l;
        this.handTorch.push(new THREE.Vector3(gb.x + fx * 0.75 + fz * 0.4, feetAt(state, genUnit!, gb.x, gb.z) + eyeOf(gen) + 0.12, gb.z + fz * 0.75 - fx * 0.4));
      }
      // 7h: the horses waiting in the stables' yards, some with their heads down.
      let idle = state.horses;
      for (const b of idle > 0 ? state.buildings : []) {
        if (b.kind !== 'stable' || b.work > 0) continue;
        const here = Math.min(HORSE.perStable, idle);
        idle -= here;
        const half = (BUILDINGS.stable.size * TILE) / 2;
        const top = footingSpan(b.x * TILE, b.y * TILE, half * 2)[0] + YARD_FLOOR;
        const ry = (b.turn * Math.PI) / 2;
        for (let i = 0; i < Math.min(here, STALLS.length); i++) {
          const [sx, sz, face] = STALLS[i]!;
          const coat = horseBody(coatFor(hash2(b.id, i + 11)));
          if (!ready(coat)) continue;
          pos.set(b.x * TILE + half + sx * Math.cos(ry) + sz * Math.sin(ry), top, b.y * TILE + half - sx * Math.sin(ry) + sz * Math.cos(ry));
          m.compose(pos, q.setFromEuler(e.set(0, ry + face, 0)), one);
          put(coat, m, hash2(b.id, i + 31) < 0.4 ? SLOT.graze : SLOT.idle, -phase(b.id * 8 + i), true);
        }
        if (idle <= 0) break;
      }
      let na = 0;
      missiles.begin();
      for (const a of [...state.arrows, ...state.bolts]) {
        if (na >= CAP) break;
        const p = prev.get(a.id);
        const px = p ? p[0]! : a.x;
        const pz = p ? p[1]! : a.z;
        const py = p ? p[2]! : a.y;
        pos.set(px + (a.x - px) * alpha, py + (a.y - py) * alpha, pz + (a.z - pz) * alpha);
        // The sim's arrow height is over flat ground; lift it by the land under it.
        pos.y += groundAt(pos.x, pos.z);
        dir.set(a.x - px, a.y - py, a.z - pz);
        if (dir.lengthSq() > 1e-8) q.setFromUnitVectors(Z, dir.normalize());
        // 8: raiders' stones, fire arrows and thrown torches.
        const by = 'by' in a ? a.by : undefined;
        if (by === 'stone' || by === 'torch') {
          missiles.add(by, pos, q, a.id, animTime);
        } else {
          // 8b: a crossbow's bolt is short and thick.
          m.compose(pos, q, 'heavy' in a && a.heavy ? size.set(1.7, 1.7, 0.6) : one);
          arrows.setMatrixAt(na++, m);
          if (by === 'fire') missiles.add('fire', pos, q, a.id, animTime);
        }
        if (torchesOn && (by === 'fire' || by === 'torch')) (torchPoints[nt++] ??= new THREE.Vector3()).copy(pos).addScaledVector(dir, by === 'fire' ? 0.44 : 0); // on the arrow's head
      }
      [...extras, ...this.train].forEach((ex, i) => {
        q.setFromEuler(e.set(0, ex.yaw, 0));
        pos.set(ex.x, groundAt(ex.x, ex.z), ex.z);
        const id = i + 7919;
        let body = have(!ex.exact && ROLES.has(ex.kind) ? bodyFor(ex.kind as Role, id) : ex.kind);
        if (body.startsWith('villager')) {
          const k = personOf(id, body).size * (ex.size ?? 1);
          body = lodOf(body, eye ? eye.distanceToSquared(pos) : 0, false);
          m.compose(pos, q, size.set(k, k, k));
        } else {
          const k = place(body, id);
          if (ex.clip.endsWith('-torch') && torchesOn) torchGlow(nt++, ACLIP[ex.clip as ArmyClip], k);
          if (!ex.exact || ARMY.includes(body)) body = lodOf(body, eye ? eye.distanceToSquared(pos) : 0, false);
        }
        const once = ex.slot === undefined ? isFall(ex.clip) : LAZY.has(body) && HORSE_SLOTS[horseClip(ex.slot)] === 'fall';
        put(body, m, ex.slot ?? ACLIP[ex.clip], ex.start ?? (once ? 0 : -phase(id)), !once, ex.pace ? Math.min(2, ex.pace / paceOf(body)(ex.slot ?? ACLIP[ex.clip])) : 1, tintFor(body, id, tint));
      });
      // 9d: the deer, and an arrow on its way to one.
      for (const d of herd.place(state, alpha, dt, animTime, (x0, z0, x1, z1) => motion.obstacles.near(x0, z0, x1, z1), deerPace, life)) {
        const body = d.buck ? 'stag' : 'doe';
        if (eye && Math.hypot(d.x - eye.x, d.z - eye.z) > DEER_FAR) continue;
        if (!ready(body)) continue;
        m.compose(pos.set(d.x, groundAt(d.x, d.z), d.z), q.setFromEuler(e.set(0, d.yaw, 0)), one);
        drawBody(d, body, d.clip, animTime);
      }
      // 9n: what the general laid on a hunting hut's bench.
      for (const h of state.buildings) {
        if (h.kind !== 'hunter' || h.rack < 1 || h.work > 0) continue;
        for (let k = 0; k < h.rack; k++) {
          const at = benchDeer(h, k), body = 'doe'; // (a stag's antlers would go through the bench)
          if ((eye && Math.hypot(at.x - eye.x, at.z - eye.z) > DEER_FAR) || !ready(body)) continue;
          put(body, m.compose(pos.set(at.x, at.y, at.z), q.setFromEuler(e.set(0, at.yaw, 0)), one), SLOT.fall, animTime - 60, false, 1);
        }
      }
      // 9p-b: hens, pigs, sheep and cows: light bodies, the full ones only right by the camera.
      about.length = 0;
      if (state.pastures.length) for (const u of state.units) {
        const b = motion.body(u.id);
        if (b && (u.kind === 'villager' || u.kind === 'general' || u.kind === 'soldier')) about.push(b.x, b.z);
      }
      for (const a of flocks.place(state, dt, animTime, about, beastPace)) {
        const far = eye ? Math.hypot(a.x - eye.x, a.z - eye.z) : 0;
        if (far > BEAST_FAR[a.kind]) continue;
        const floor = a.b ? footingSpan(a.b.x * TILE, a.b.y * TILE, BUILDINGS[a.b.kind].size * TILE)[0] + 0.04 : groundAt(a.x, a.z);
        const close = eye !== undefined && Math.hypot(far, eye.y - floor) < BEAST_NEAR[a.kind] * (a.near ? 1.15 : 1);
        a.near = close && ready(a.body);
        const body = a.near ? a.body : `${a.body}-far`;
        if (!ready(body)) continue;
        m.compose(pos.set(a.x, floor + a.up, a.z), q.setFromEuler(e.set(0, a.yaw, 0)), size.set(a.size, a.size, a.size));
        drawBody(a, body, a.clip, animTime);
      }
      for (const a of life.shots) shots.push({ ...a, at: animTime });
      life.shots.length = 0;
      shots = shots.filter((a) => {
        const d = herd.at(a.deer);
        if (!d || na >= CAP) return false;
        dir.set(d.x - a.x, groundAt(d.x, d.z) + 0.95 - groundAt(a.x, a.z) - 1.45, d.z - a.z);
        const far = dir.length(), f = ((animTime - a.at) * ARROW_SPEED + 0.8) / far;
        if (f >= 1 || animTime < a.at) return false;
        pos.set(a.x, groundAt(a.x, a.z) + 1.45, a.z).addScaledVector(dir, f);
        arrows.setMatrixAt(na++, m.compose(pos, q.setFromUnitVectors(Z, dir.normalize()), one));
        return true;
      });
      // 29: the captives, on a rope or by a camp's fire, in their own bodies.
      for (const c of plunder.update(state, dt)) {
        const who = dressed(c.id, null), full = have(who.body);
        pos.set(c.x, c.y, c.z);
        m.compose(pos, q.setFromEuler(e.set(0, c.yaw, 0)), size.set(who.size, who.size, who.size));
        put(lodOf(full, eye ? eye.distanceToSquared(pos) : 0, false), m, VCLIP[c.clip], -phase(c.id), true, c.clip === 'walk' ? LED_PACE / pacesOf(who.body).walk : 1, who.tints);
      }
      for (const ch of FILES) {
        const c = crowds.get(ch);
        if (!c) continue;
        c.finish(counts[ch]!);
        c.setTime(animTime);
      }
      missiles.finish();
      carts.finish();
      doors.update(life.doors, byId, (b) => footingSpan(b.x * TILE, b.y * TILE, BUILDINGS[b.kind].size * TILE)[0], daylight);
      const fire = life.hearth();
      hearth.update(fire, fire ? groundAt(fire.x, fire.z) : 0, animTime);
      if (fire) (torchPoints[nt] ??= new THREE.Vector3()).copy(hearth.light);
      torchPoints.length = nt + (fire ? 1 : 0);
      arrows.count = na;
      siege.finish((x, z, r) => motion.obstacles.clear(x, z, r), animTime);
      for (const l of siege.lights) torchPoints.push(l);
      banners.finish(siege.banners);
      arrows.instanceMatrix.needsUpdate = true;
    },
  };
}

/** People nearer than this (m) get their full body; past NEAR_OUT they go back to the light one. */
const NEAR_IN = 24;
const NEAR_OUT = 28;
/** 9d: past this (m) from the camera a deer is a pixel or two, and isn't drawn. */
const DEER_FAR = 260;
/** 9p-b: past this (m) livestock isn't drawn; nearer than the other it gets its full body. */
const BEAST_FAR = { hen: 140, pig: 240, sheep: 260, cow: 300 } as const;
const BEAST_NEAR = { hen: 6, pig: 9, sheep: 9, cow: 14 } as const;
/** 7n: what an engine's crew are seen doing. */
const CREW_CLIP = { wind: 'wind', watch: 'idle', duck: 'cower' } as const;
const HAULS = ['', 'crate', 'cart'] as const satisfies readonly Haul[];
/** Room for this many of each body. */
const BODY_CAP = 1024;

/** An archer's shot: loose, reach back, nock and draw again (s). */
const SHOT_SECONDS = 1.6;
/** 8a: the climb clip's rate, so its rungs match the three seconds a ladder takes. */
const CLIMB_RATE = 1.4;
/** 8: a slinger's: let go, load, twice round over his head (s; the sim's reload). */
const SLING_SECONDS = 2;
/** How long soldiers cheer a beaten raid. */
const CHEER_TICKS = 6 * TICK_HZ;

/** 9d: at work for a hunting hut. */
const packs = (s: SimState, u: Unit): boolean => u.job > 0 && (u.task === 'toWork' || u.task === 'work' || u.task === 'toKeep') && s.buildings.find((b) => b.id === u.job)?.kind === 'hunter';

/** M7: the nearest of `list` within r of (x, z), or null. */
function nearestOf(list: Unit[], x: number, z: number, r: number): Unit | null {
  let best: Unit | null = null;
  let bd = r * r;
  for (const o of list) {
    const d = (o.x - x) ** 2 + (o.z - z) ** 2;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** Round 5: the facing from (x, z) toward the nearest point of a building's footprint. */
function faceBuilding(b: Building, x: number, z: number): number {
  const size = BUILDINGS[b.kind].size;
  const px = Math.min((b.x + size) * TILE, Math.max(b.x * TILE, x));
  const pz = Math.min((b.y + size) * TILE, Math.max(b.y * TILE, z));
  if (Math.abs(px - x) < 1e-3 && Math.abs(pz - z) < 1e-3) return Math.atan2((b.x + size / 2) * TILE - x, (b.y + size / 2) * TILE - z);
  return Math.atan2(px - x, pz - z);
}

/** Round 5: how far (x, z) is from a building's footprint, in metres. */
function reachOf(b: Building, x: number, z: number): number {
  const size = BUILDINGS[b.kind].size;
  const dx = Math.max(b.x * TILE - x, 0, x - (b.x + size) * TILE);
  const dz = Math.max(b.y * TILE - z, 0, z - (b.y + size) * TILE);
  return Math.hypot(dx, dz);
}

/** The building on the tiles round (x, z) whose footprint is nearest. */
function nearestBuilding(state: SimState, x: number, z: number, byId: Map<number, Building>): Building | null {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(z / TILE);
  let best: Building | null = null;
  let bd = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = tx + dx;
      const gy = ty + dy;
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
      const id = state.grid[gy * GRID + gx];
      if (!id) continue;
      const b = byId.get(id);
      if (!b) continue;
      const cx = (gx + 0.5) * TILE;
      const cz = (gy + 0.5) * TILE;
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
  }
  return best;
}

/** 7j: where a unit's feet are: the land, or a wall walk's or a tower's floor over its footing (eased on a ladder). */
export function feetAt(state: SimState, u: Unit, x: number, z: number): number {
  const g = groundAt(x, z);
  if (u.climbTo < 0) {
    // 7m: in a stair tower and on a wall, by what's drawn there.
    const f = u.tw >= 0 || (u.up && onWall(state, u)) ? floorAt(u, x, z, g) : null;
    if (f !== null) return f;
    if (!u.up) return Math.max(g, doorstepAt(x, z));
  }
  const way = u.climbTo >= 0 ? climbOn(state, u) : null; // 8a
  if (way) return way.y;
  const rung = u.climbTo >= 0 ? ladderAt(state, u) : null;
  if (rung) {
    const b = engineTowerAt(state, u.up ? deckTile(state, u.x, u.z, edgeOf(u)) : u.climbTo)!;
    return g + (footingSpan(b.x * TILE, b.y * TILE, 2 * TILE)[0] - g) * rung.up + rung.h;
  }
  const h = heightOf(state, u);
  if (h <= 0) return g;
  const floor = (t: number): number => {
    if (t < 0) return g;
    const b = engineTowerAt(state, t); // 7n: one floor over four tiles
    return b ? footingSpan(b.x * TILE, b.y * TILE, 2 * TILE)[0] : footingSpan((t % GRID) * TILE, Math.floor(t / GRID) * TILE, TILE)[0];
  };
  const here = u.up ? deckTile(state, u.x, u.z, edgeOf(u)) : -1;
  if (u.climbTo < 0) return Math.max(g, floor(here)) + h;
  // On a ladder, or down a wall's face: from the floor he left to the one he's bound for.
  const from = (u.tw >= 0 || (u.up && onWall(state, u)) ? floorAt(u, x, z, g) : null) ?? (u.up ? floor(here) + deckOf(state, here) : g);
  const [cx, cz] = [((u.climbTo % GRID) + 0.5) * TILE, (Math.floor(u.climbTo / GRID) + 0.5) * TILE];
  const to = !isHigh(state, u.climbTo) ? groundAt(cx, cz) : buildingAt(state, u.climbTo % GRID, Math.floor(u.climbTo / GRID))?.kind === 'wall' ? (onWalk(cx, cz)?.y ?? floor(u.climbTo)) + WALK.deck.wall : floor(u.climbTo) + deckOf(state, u.climbTo);
  const left = Math.max(0, Math.min(1, u.climb / climbTicks(state, u)));
  return from * left + to * (1 - left);
}

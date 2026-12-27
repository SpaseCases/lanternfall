// The world around the town: renderer, camera, sun and moon, sky and haze, the valley floor,
// the hills and woods beyond its edge, and the build grid overlay. Lighting follows the sim's
// clock. M3c: filmic tone mapping, a gradient sky dome, exponential haze, terrain, woods.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../sim/config.ts';
import { setBreeze, setWindStrength, tickWind, windOf } from './city/wind.ts';
import { createTownProps } from './city/townProps.ts';
import { PLANT_FIELDS, QUALITY, type QualityDef } from './quality.ts';
import { newAir, type AirDef } from './atmosphere.ts';
import { createPixelPass, LOOKS, type LookName } from './look.ts';
import { seasonOf } from '../sim/clock.ts';
import type { SimState } from '../sim/types.ts';
import { createTurn, seasonAhead } from './ahead.ts';
import { createGround } from './city/ground.ts';
import { createPathView } from './city/pathView.ts';
import { turf } from './city/turf.ts';
import { createForest } from './city/forest.ts';
import type { TreeLook } from './fallingView.ts';
import { createTerrain, resetGroundTable, splitAD, seamNormals, terrainHeight } from './city/terrain.ts';
import type { Kit } from './props.ts';
import { createWater } from './city/water.ts';
import { setRoofSnow } from './city/roofSnow.ts';
import { leanScene, placeScene, splitLand, unwarm } from './lean.ts';
import { createReadyLevel, shaderKey } from './readyLevel.ts';
import { createCasters, keepStillShadows } from './stillShadows.ts';
import { setGroundWeather } from './veil.ts';
import type { Sky } from '../sim/weather.ts';

export const SPAN = GRID * TILE;
/** 7c: the build grid is drawn fully within GRID_NEAR metres of the ghost and fades out by GRID_FAR. */
export const GRID_NEAR = 5;
export const GRID_FAR = 13;
/** 13b: how far (radians) the sun goes before the shadows follow it: about 5 times a second at normal speed, a few centimetres each. */
const SUN_STEP = 0.005;


/** Exposure for the ACES filmic curve: keeps mid-tones about where M3b had them, rolls highlights off. */
const EXPOSURE = 0.9;
/** 13: how wide (m) the squares are that the valley floor is drawn in. */
const FLOOR_CELL = 128;
/** Haze density (FogExp2): the town stays clear, hills a few hundred metres out fade blue-grey. */
const HAZE = 0.0021;

export interface World {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** 13b, for the dev hook: frames that used the kept shadows again, and frames that drew them anew. */
  readonly shadowTally: { kept: number; drawn: number };
  /** The valley floor's material: what rises from it to meet the buildings wears it too. */
  groundMat: THREE.Material;
  grid: THREE.LineSegments;
  /** 0 at full night, 1 at full day. */
  daylight: number;
  setClock(hour: number, season: Season): void;
  /** 9h: the sky's clouds, gloom, rain and snow, and lightning's flash (0..1), before `setClock`. `time` (s) drifts the clouds. */
  setWeather(sky: Sky, flash: number, time: number): void;
  resize(): void;
  setKit(kit: Kit): void;
  /** The valley floor follows the town: worn paths, tufts and rocks (repaints on a grid change). */
  setTown(state: SimState): void;
  /** Round 4: graphics quality (grass, flowers, ferns, forest floor, far woods, yard clutter, wind, shadows). */
  setQuality(q: QualityDef): void;
  /** 13b: has the shaders of a level made beside the game (readyLevel.ts); change to it once this resolves. `wanted` false: no longer. */
  readyFor(q: QualityDef, wanted: () => boolean): Promise<void>;
  /** 19: how a sim tree is drawn, for its fall. */
  treeLook(state: SimState, k: number): TreeLook | null;
  /** Night glow points of the town's lantern posts (round 4 yard props). */
  propLights: THREE.Vector3[];
  /** Yard props standing (dev hook). */
  propCount(): number;
  /** Round 5: what units walk round (standing valley trees, bushes, logs, boulders, yard props), and a key that changes with it. */
  obstacles(): { key: string; lists: Float32Array[] };
  /** First person (M4): the arms and weapons on layer 1, drawn over the world after it; null when overhead. */
  viewModel: THREE.Object3D | null;
  /** 11a: the air effects drawn (dev hook: turn one off to see it or its cost); null: the quality's own. */
  airOnly: Partial<AirDef> | null;
  /** Draws one frame in a look; returns the pixels shaded by the main pass. */
  draw(look: LookName): number;
  /** M6: rebuilds the land (terrain, valley floor, grid lines, woods, grass) after `useValley` changed it for a new town's seed. */
  setLand(): void;
  /**
   * 6d: where the view is: the overhead camera's look-at point and distance (dist 0 in first
   * person). Near and far planes, haze, the sky dome, the sun's shadow box and tree detail follow it.
   */
  /** `eyeNear`: the near plane in first person (dist 0). */
  setView(x: number, z: number, dist: number, eyeNear?: number): void;
  /** 7c: the build grid shows only round this point (the ghost), fading out; null hides it. */
  setGridFocus(p: [number, number] | null): void;
}

/** Everything a builder added to the scene, so it can be taken out and freed again (M6 land rebuild). */
function added(scene: THREE.Scene, make: () => void): THREE.Object3D[] {
  const before = new Set(scene.children);
  make();
  return scene.children.filter((c) => !before.has(c));
}
function freeAll(scene: THREE.Scene, objs: THREE.Object3D[]): void {
  for (const o of objs) {
    scene.remove(o);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        (mat as THREE.MeshLambertMaterial).map?.dispose();
        mat.dispose();
      }
      if (c instanceof THREE.InstancedMesh) c.dispose();
    });
  }
}

/** 0 at full night, 1 at full day, by the hour (the sun's height eased); 7d: also used for the glow under always-daylight. */
export function daylightAt(hour: number): number {
  return THREE.MathUtils.smoothstep(Math.sin(((hour - 6) / 12) * Math.PI), -0.12, 0.22);
}

/** 13: over how many frames the woods and props follow a change of buildings or roads. */
const FOLLOW = 12;
export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  // 13b: asking whether each shader came out right makes the game wait for it; only while developing.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // Filmic: soft highlight roll-off and gentler colour. The pixel looks render into a linear
  // target and tone map in their blit (src/render/look.ts); the full-resolution looks tone map
  // in the materials as they draw to the screen.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  const pixelPass = createPixelPass(renderer);
  const casters = createCasters();

  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false; // 13b: `placeScene` does it
  scene.background = new THREE.Color(0xb9c4c8);
  scene.fog = new THREE.FogExp2(0xb9c4c8, HAZE);

  // Far enough for the skyline ridges and the sky dome around the camera.
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1300);

  // Sky light from a blue-grey sky, bounce from brown-green ground; a warm, lowish sun.
  const hemi = new THREE.HemisphereLight(0xb8c4d2, 0x968760, 1.15); // M4: brighter warm bounce so shaded walls read at eye level
  scene.add(hemi);
  hemi.layers.enable(1); // the first-person arms (M4) are lit too
  const sun = new THREE.DirectionalLight(0xffe3bd, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -80;
  sc.right = 80;
  sc.top = 80;
  sc.bottom = -80;
  sc.near = 10;
  sc.far = 520;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.target.position.set(SPAN / 2, 0, SPAN / 2);
  scene.add(sun, sun.target);
  sun.layers.enable(1);
  const shadowTally = keepStillShadows(renderer, sun, casters);
  /** 13b: the way to the light as the sky shows it. The shadows' own light moves in small steps (`SUN_STEP`). */
  const skyLight = new THREE.Vector3();
  // First-person arms (M4): pass 1 pushes the depth under them back to the far plane (no colour),
  // pass 2 draws them normally, so they sort among themselves, sit over any wall the general
  // stands against, and leave their real depth for the pixel look's outlines.
  const depthReset = new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragDepth = 1.0; gl_FragColor = vec4(0.0); }',
    colorWrite: false,
    depthFunc: THREE.AlwaysDepth,
  });
  // 13: they are drawn from a scene of their own, borrowing the lights. Drawing the town's scene again for them walked all
  // of it twice more, and without its lanterns: every material in town was then set up anew for the other set of lights.
  const levels = createReadyLevel(renderer, scene, camera, sun, hemi);
  /** Whether the picture goes through the effects' pass before the screen. */
  let look_: LookName = 'lowpoly';
  const offscreen = (q: QualityDef): boolean => LOOKS[look_].pixel > 0 || q.air === QUALITY.high.air;
  const viewScene = new THREE.Scene();
  viewScene.matrixWorldAutoUpdate = false; // the town's pass has just placed them all
  let handsReady = false;
  const viewPass = (): void => {
    const hands = world.viewModel;
    if (!hands || (!hands.visible && handsReady)) return;
    // 13: drawn once with no size while the game loads, so their shaders are ready before the first look through his eyes.
    const seen = hands.visible;
    if (!seen) {
      hands.visible = true;
      hands.traverse((o) => void o.matrixWorld.makeScale(0, 0, 0));
      leanScene(hands); // Their materials as they'll be drawn.
    }
    handsReady = true;
    const auto = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    viewScene.children = [hemi, sun, hands];
    viewScene.environment = scene.environment;
    camera.layers.set(1);
    viewScene.overrideMaterial = depthReset;
    renderer.render(viewScene, camera);
    viewScene.overrideMaterial = null;
    renderer.render(viewScene, camera);
    camera.layers.set(0);
    hands.visible = seen;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.autoClear = auto;
  };

  // The sky: a gradient dome around the camera (zenith to a paler, hazier horizon, a soft glow
  // toward the sun). Its horizon colour is the haze colour, so far hills melt into it.
  const skyUniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    cloud: { value: 0 }, // 9h
    cloudLit: { value: new THREE.Color() },
    cloudDark: { value: new THREE.Color() },
    time: { value: 0 },
    moonDir: { value: new THREE.Vector3(-60, 120, -40).normalize() }, // 11a
    night: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 glow;
      uniform vec3 sunDir;
      uniform float cloud;
      uniform vec3 cloudLit;
      uniform vec3 cloudDark;
      uniform float time;
      varying vec3 vDir;
      uniform vec3 moonDir;
      uniform float night;
      float dot2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(dot2(i), dot2(i + vec2(1.0, 0.0)), f.x), mix(dot2(i + vec2(0.0, 1.0)), dot2(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        // Pale near the horizon (thick air), deepening overhead; below it, the horizon haze.
        float up = max(d.y, 0.0);
        vec3 c = mix(horizon, zenith, pow(up, 0.55));
        float s = max(dot(d, sunDir), 0.0);
        c += glow * (pow(s, 6.0) * 0.35 + pow(s, 48.0) * 0.5) * (1.0 - up * 0.6) * (1.0 - cloud * 0.9);
        // 11a: the sun's disc by day; stars and a moon by night.
        c += glow * smoothstep(0.9988, 0.9994, dot(d, sunDir)) * 5.0 * (1.0 - night) * (1.0 - cloud);
        if (night > 0.01 && up > 0.0) {
          vec3 g = d * 110.0;
          vec3 cell = floor(g);
          float pick = dot2(cell.xy + cell.z * 17.3);
          vec3 off = fract(g) - 0.5;
          float star = step(0.975, pick) * smoothstep(0.32, 0.1, length(off)) * (0.35 + 0.65 * fract(pick * 731.0));
          float clear_ = night * (1.0 - cloud) * smoothstep(0.03, 0.3, up);
          c += vec3(0.62, 0.72, 0.95) * star * clear_ * 0.8;
          float m = dot(d, moonDir);
          c += vec3(0.75, 0.82, 0.95) * (smoothstep(0.9990, 0.9993, m) * 0.9 + pow(max(m, 0.0), 220.0) * 0.12) * night * (1.0 - cloud * 0.8);
        }
        // 9h: a flat layer of cloud overhead, thinning into the haze at the horizon.
        if (up > 0.02) {
          vec2 q = d.xz / (up + 0.12) * 1.5 + vec2(time * 0.012, time * 0.005);
          float n = noise(q) * 0.55 + noise(q * 2.3 + 7.0) * 0.3 + noise(q * 5.1 + 3.0) * 0.15;
          float edge = mix(0.68, 0.12, cloud);
          float a = smoothstep(edge, edge + 0.2, n) * smoothstep(0.02, 0.2, up);
          c = mix(c, mix(cloudLit, cloudDark, smoothstep(edge, edge + 0.55, n)), a * 0.92);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
  skyDome.scale.setScalar(1000);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -1;
  scene.add(skyDome);

  // The valley floor (the build area). The ground texture carries the season's grass, meadow
  // patches and the worn paths (src/render/city/ground.ts).
  // Worn paths: where the villagers walk (src/render/paths.ts), drawn by the floor's shader.
  const paths = createPathView();
  /** The painted bare tiles and the trodden ones: yard things keep off both. */
  const offLimits = new Uint8Array(GRID * GRID);
  let offKey = '';
  let townSeen: SimState | null = null;
  let townRev = '';
  /** Frames until the props have caught up with a change of buildings or roads (the woods: half as many). */
  let follow = 0;
  let beat = 0;
  let offRev = 0;
  let floor!: ReturnType<typeof createGround>;
  let floorObjs = added(scene, () => (floor = createGround(scene, paths)));
  const groundMat = turf(new THREE.MeshLambertMaterial({ map: floor.texture }), paths.uniforms);
  // Round 2: the floor follows the land (1 m quads), so the build area has its knolls and dips.
  // 13: in squares, so what lies out of view isn't drawn.
  let ground = splitLand(valleyFloorGeometry(), groundMat, FLOOR_CELL);
  scene.add(ground);
  // The land beyond: rolling hills to a ridged skyline (src/render/city/terrain.ts) and the
  // woods on them (src/render/city/forest.ts).
  let terrain = createTerrain();
  /** The land outside has its season's colours, but not yet the floor's along the edge. */
  let edgeOpen = false;
  scene.add(terrain.mesh);
  let forest!: ReturnType<typeof createForest>;
  let forestObjs = added(scene, () => (forest = createForest(scene)));
  // 6d: the river's water.
  let water = createWater(scene);
  /** Bumped by each land rebuild (the forest's obstacle count starts again). */
  let landRev = 0;
  let kit_: Kit = 'smooth';
  let quality_: QualityDef = QUALITY.high;
  /** 22: the woods and ground are new and haven't been given a quality. */
  let unset = true;
  const props = createTownProps(scene);

  // Build grid lines, shown only while a build tool is picked, draped over the land.
  // 7c (owner: "Fix the placing grid, it's very confusing"): only round the ghost, fading out.
  const gridFocus = { value: new THREE.Vector2(-1e5, -1e5) };
  const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false });
  gridMat.onBeforeCompile = (sh) => {
    sh.uniforms.uGridFocus = gridFocus;
    sh.vertexShader = 'varying vec2 vGridXZ;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vGridXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader =
      'uniform vec2 uGridFocus;\nvarying vec2 vGridXZ;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  gl_FragColor.a *= 1.0 - smoothstep(${GRID_NEAR.toFixed(1)}, ${GRID_FAR.toFixed(1)}, distance(vGridXZ, uGridFocus));`);
  };
  const grid = new THREE.LineSegments(gridGeometry(), gridMat);
  grid.visible = false;
  grid.frustumCulled = false;
  scene.add(grid);


  // Sky colours by time of day (sRGB; THREE.Color keeps them linear).
  const ZENITH = { day: new THREE.Color(0x5d86b4), dusk: new THREE.Color(0x5a679c), night: new THREE.Color(0x050b18) };
  const HORIZON = { day: new THREE.Color(0xbfc8cb), dusk: new THREE.Color(0xf0b07c), night: new THREE.Color(0x121d30) };
  const SUN_DAY = new THREE.Color(0xffe3bd);
  const SUN_DUSK = new THREE.Color(0xff9a4a);
  const MOON = new THREE.Color(0x93bcff);
  const SKY_DAY = new THREE.Color(0xb8c4d2);
  const SKY_NIGHT = new THREE.Color(0x365a80);
  const SKY_DUSK = new THREE.Color(0xc4bcbc);
  // 11a: light thrown back up by the land.
  const LAND = { day: new THREE.Color(0x968760), dusk: new THREE.Color(0xb98a5c), night: new THREE.Color(0x4c5b66) };
  const air = newAir();
  const zen = new THREE.Color();
  const hor = new THREE.Color();
  const tmp = new THREE.Color();
  let lastSeason: Season | null = null;
  let season_: Season = 'spring';
  const turn = createTurn((step, season) => {
    if (step === 'land') terrain.setSeason(season);
    else if (step === 'floor') season_ = season; // `setTown` paints it
    else if (step === 'edge') edgeOpen = true;
    else forest.setSeason(season);
  });
  /** 6d: the sun and its shadow box follow the view (snapped to 8 m so shadows don't crawl as it pans). */
  const focus = new THREE.Vector3(SPAN / 2, 0, SPAN / 2);
  const gaze = new THREE.Vector3();
  let shadowHalf = 80;
  /** 9h: the weather as `setWeather` last gave it. */
  let sky_: Sky = { cloud: 0, gloom: 0, rain: 0, snow: 0, wet: 0, lying: 0 };
  let flash_ = 0;
  let skyTime = 0;
  let windy = true;
  const OVERCAST = { day: new THREE.Color(0x9aa5ac), storm: new THREE.Color(0x525e69), night: new THREE.Color(0x0c111c) };
  const grey = new THREE.Color();
  const FLASH = new THREE.Color(0xdfe8ff);

  const world: World = {
    renderer, scene, camera, groundMat, grid, daylight: 1,
    viewModel: null,
    airOnly: null,
    shadowTally,
    propLights: props.lights,
    propCount: () => props.count(),
    readyFor: (q, wanted) => levels.ready(q, offscreen(q), wanted, world.viewModel),
    setQuality(q) {
      levels.has(shaderKey(q, offscreen(q)));
      // 22: laying the woods out again is a long frame: only when something about them changed.
      if (unset || PLANT_FIELDS.some((k) => q[k] !== quality_[k])) {
        floor.setQuality(q);
        forest.setQuality(q);
      }
      unset = false;
      quality_ = q;
      props.setQuality(q);
      windy = q.wind;
      sun.castShadow = q.shadowMap > 0;
      if (q.shadowMap > 0 && sun.shadow.mapSize.x !== q.shadowMap) {
        sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    },
    setWeather(sky, flash, time) {
      sky_ = sky;
      flash_ = flash;
      skyTime = time;
      setBreeze(windOf(sky));
    },
    setClock(hour, season) {
      const now = performance.now() / 1000;
      tickWind(now);
      // Sun height: +1 at noon, -1 at midnight.
      const elev = Math.sin(((hour - 6) / 12) * Math.PI);
      const day = daylightAt(hour);
      const dusk = Math.max(0, 1 - Math.abs(elev) / 0.32);
      // 11a: golden light while the sun is low: most in the first and last hour, gone by mid-morning.
      const gold = (1 - THREE.MathUtils.smoothstep(elev, 0.08, 0.62)) * THREE.MathUtils.smoothstep(elev, -0.12, 0.04);
      world.daylight = day;
      const ang = ((hour - 6) / 12) * Math.PI;
      if (day > 0.02) {
        // Sun crosses east to west, well to the south and never very high: long, soft shadows.
        const stepped = Math.round(ang / SUN_STEP) * SUN_STEP;
        sun.position.set(focus.x + Math.cos(stepped) * 120, focus.y + 24 + Math.max(0, Math.sin(stepped)) * 96, focus.z + 85);
        skyLight.set(Math.cos(ang) * 120, 24 + Math.max(0, elev) * 96, 85).normalize();
        sun.color.copy(SUN_DAY).lerp(SUN_DUSK, gold * 0.85);
        // 11a: a low sun only grazes the ground, so it is stronger then, and fades out at the horizon.
        sun.intensity = (0.4 + 2.25 * day) * (1 + 1.1 * gold) * THREE.MathUtils.smoothstep(day, 0.02, 0.4);
      } else {
        sun.position.set(focus.x - 60, focus.y + 120, focus.z - 40);
        skyLight.set(-60, 120, -40).normalize();
        sun.color.copy(MOON);
        // Lifted for the filmic curve, which darkens the deepest tones (M3c). 11a: rises after the last of the sun.
        sun.intensity = 1.3 * THREE.MathUtils.smoothstep(-elev, 0.1, 0.3);
      }
      // Night keeps a cool ambient lift so dark stone and dark cloaks still read (M3b QA);
      // M3c lifts it again for the filmic curve, keeping the silhouettes as the owner likes them.
      hemi.intensity = 1.5 + (1 - day) * 0.05 + 0.3 * gold; // M4: more day fill for shaded walls at eye level; night unchanged (1.55); 11a: day 1.3 → 1.5, contact shading keeps the corners dark
      hemi.color.copy(SKY_NIGHT).lerp(SKY_DAY, day).lerp(SKY_DUSK, gold * 0.7);
      hemi.groundColor.copy(LAND.night).lerp(LAND.day, day).lerp(LAND.dusk, gold * 0.7);
      // The eye opens a little to a low sun.
      renderer.toneMappingExposure = EXPOSURE * (1 + 0.22 * gold);
      // 9h: clouds take the sun first and some of the sky's light; a storm is dusky but never black.
      const { cloud, gloom } = sky_;
      sun.intensity *= Math.max(0.12, 1 - 0.12 * cloud - 0.72 * gloom);
      hemi.intensity = hemi.intensity * (1 + 0.3 * cloud - 0.22 * gloom + 0.25 * sky_.snow) + flash_ * 1.4;
      grey.copy(OVERCAST.day).lerp(OVERCAST.storm, gloom).lerp(OVERCAST.night, 1 - day);
      if (cloud > 0) sun.color.lerp(grey, cloud * 0.5);
      setWindStrength(windy ? 1 + 1.1 * Math.max(sky_.rain, sky_.snow) : 0);
      // Shadows of single clouds: most under a half-clouded sky, none once it's all grey.
      // All winter a dusting stays on the roofs, as the ground stays white; what falls lies on top.
      setRoofSnow(Math.max(season === 'winter' ? 0.42 : 0, sky_.lying));
      setGroundWeather(day * Math.max(0, 1 - Math.abs(cloud - 0.55) / 0.35), sky_.wet, skyTime);
      zen.copy(ZENITH.night).lerp(ZENITH.day, day).lerp(ZENITH.dusk, Math.max(dusk * 0.6, gold * 0.4));
      hor.copy(HORIZON.night).lerp(HORIZON.day, day).lerp(HORIZON.dusk, Math.max(dusk * 0.7, gold * 0.6));
      zen.lerp(grey, cloud * 0.85).lerp(FLASH, flash_ * 0.25);
      hor.lerp(grey, cloud * 0.8).lerp(FLASH, flash_ * 0.25);
      if (sky_.snow > 0) hor.lerp(tmp.setRGB(0.62, 0.66, 0.7).multiplyScalar(0.12 + 0.88 * day), sky_.snow * 0.6);
      skyUniforms.cloud.value = cloud;
      skyUniforms.time.value = skyTime;
      skyUniforms.cloudLit.value.copy(hor).lerp(FLASH, 0.5 * day * (1 - gloom)).multiplyScalar(1 + 0.15 * day);
      skyUniforms.cloudDark.value.copy(skyUniforms.cloudLit.value).multiplyScalar(0.82 - 0.35 * gloom);
      skyUniforms.zenith.value.copy(zen);
      skyUniforms.horizon.value.copy(hor);
      skyUniforms.sunDir.value.copy(skyLight);
      skyUniforms.glow.value.copy(day > 0.02 ? tmp.copy(sun.color).multiplyScalar(0.6 * day) : tmp.setRGB(0.05, 0.06, 0.1));
      (scene.background as THREE.Color).copy(hor);
      water.update(now, hor, day, skyUniforms.sunDir.value, season === 'winter' ? 1 : 0);
      (scene.fog as THREE.FogExp2).color.copy(hor);
      // 11a: what the air effects need. Mist gathers before dawn and burns off by mid-morning; rain leaves a little.
      const dawn = THREE.MathUtils.smoothstep(hour, 4, 6) * (1 - THREE.MathUtils.smoothstep(hour, 7.4, 9.6));
      skyUniforms.night.value = 1 - day;
      air.time = skyTime;
      air.night = 1 - day;
      air.mist = Math.max(dawn * (season === 'summer' ? 0.6 : 1) * (1 - 0.7 * sky_.rain), 0.25 * sky_.wet * (1 - sky_.rain));
      air.wet = season === 'winter' ? 0 : sky_.wet;
      air.ice = season === 'winter' ? 1 : 0;
      air.shafts = day > 0.02 ? 0.55 * (0.25 + 0.75 * gold) * day * Math.max(0, 1 - 1.1 * cloud) : 0;
      air.sunDir.copy(skyUniforms.sunDir.value);
      air.sunCol.copy(sun.color);
      air.horizon.copy(hor);
      air.zenith.copy(zen);
      if (season !== lastSeason) {
        turn.start(season);
        if (lastSeason === null) turn.finish();
        lastSeason = season;
      }
    },
    setGridFocus(p) {
      if (p) gridFocus.value.set(p[0], p[1]);
      else gridFocus.value.set(-1e5, -1e5);
    },
    setView(x, z, dist, eyeNear = 0.3) {

      // Depth precision: the near plane moves out as the camera does (0.3 m close in, 8 m at the whole valley).
      const near = dist > 0 ? Math.min(8, Math.max(0.3, dist * 0.012)) : eyeNear;
      const far = 1300 + dist * 1.6;
      if (near !== camera.near || far !== camera.far) {
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      skyDome.scale.setScalar(far * 0.85);
      // Haze thins as the camera pulls back, so the whole valley still reads (0.00125 at the default 70 m and at eye level).
      // Nature look: clearer than before (0.6), so the range shows its woods and rock and isn't a flat pale wall.
      (scene.fog as THREE.FogExp2).density = Math.min(0.00125, 0.42 / (Math.max(dist, 5) + 220)) * (1 + 1.6 * sky_.rain + 3.2 * sky_.snow); // 9h: rain and snow thicken it
      // 11a: tighter close up, for crisp shadows at eye level: it reaches ahead of the eye, not behind it.
      // 13b: in steps of 4 m, so the kept shadows aren't drawn anew all through a zoom.
      const half = Math.ceil(Math.min(260, Math.max(Math.min(80, 48 + dist * 0.55), dist * 0.8)) / 4) * 4;
      if (half !== shadowHalf) {
        shadowHalf = half;
        sc.left = -half;
        sc.right = half;
        sc.top = half;
        sc.bottom = -half;
        sc.updateProjectionMatrix();
      }
      const ahead = Math.max(0, 1 - dist / 58) * half * 0.6;
      camera.getWorldDirection(gaze).setY(0).normalize();
      const fx = Math.round((x + gaze.x * ahead) / 8) * 8;
      const fz = Math.round((z + gaze.z * ahead) / 8) * 8;
      air.dist = dist;
      air.low = terrainHeight(Math.round(x), Math.round(z)) - 0.6;
      focus.set(fx, terrainHeight(fx, fz), fz);
      sun.target.position.copy(focus);
      sun.target.updateMatrixWorld();
      const cx = camera.position.x;
      const cz = camera.position.z;
      const above = Math.max(0, camera.position.y - terrainHeight(cx, cz));
      // 13: the grass and the trees round the view aren't both laid out in one frame; the trees go in the next.
      if (!floor.setView(x, z, cx, cz, above)) forest.setView(cx, cz, above, fx, fz, half * 1.45);
    },
    treeLook: (state, k) => forest.treeLook(state, k),
    obstacles: () => ({ key: `${landRev}|${forest.obstacleRev}|${props.obstacleRev}`, lists: [forest.obstacles, props.obstacles] }),
    setKit(kit) {
      kit_ = kit;
      forest.setKit(kit);
      floor.setKit(kit);
      props.setKit(kit);
    },
    setTown(state) {
      // 13: after a change of buildings or roads the woods follow a few frames later and the props a few after that. Not in frames next to each other: several heavy ones in a row show as one long one.
      const rev = `${state.gridRev}|${state.roadRev}`;
      if (state !== townSeen) follow = 0;
      else if (follow > 0) follow--;
      else if (rev !== townRev) follow = FOLLOW;
      if (state !== townSeen) turn.finish();
      else if (follow === 0) turn.frame();
      townSeen = state;
      townRev = rev;
      // (Every fourth frame, and the ground's rows between, so it costs next to nothing.)
      beat = (beat + 1) % 4;
      if (beat === 0 && seasonOf(state.tick) === season_) {
        const { next, due } = seasonAhead(state.tick);
        terrain.prepare(next, due);
      }
      // 13b: nor does the ground follow in the frame that changed them (the sim's own work is in that one), nor in the same frame as the roads on it.
      const since = FOLLOW - follow;
      if (follow === 0 || since === 2) floor.update(state, season_, beat === 2);
      if (edgeOpen) {
        edgeOpen = false;
        terrain.matchEdge(floor.colourAt);
      }
      const worn = follow === 0 || since === 4 ? paths.update(state, season_) : null;
      if (worn) floor.rewear(worn);
      if (follow > FOLLOW / 2) return;
      forest.update(state, floor.bare, floor.bareRev, paths.trodden, paths.troddenRev);
      const off = `${landRev}|${floor.bareRev}|${paths.troddenRev}`;
      if (off !== offKey) {
        offKey = off;
        offRev++;
        for (let t = 0; t < offLimits.length; t++) offLimits[t] = floor.bare[t] || paths.trodden[t] ? 1 : 0;
      }
      if (follow === 0) props.update(state, offLimits, offRev);
    },
    setLand() {
      resetGroundTable();
      scene.remove(ground);
      for (const o of ground.children) (o as THREE.Mesh).geometry.dispose();
      ground = splitLand(valleyFloorGeometry(), groundMat, FLOOR_CELL);
      scene.add(ground);
      grid.geometry.dispose();
      grid.geometry = gridGeometry();
      freeAll(scene, [terrain.mesh]);
      terrain = createTerrain();
      scene.add(terrain.mesh);
      freeAll(scene, forestObjs);
      forestObjs = added(scene, () => (forest = createForest(scene)));
      if (water.mesh) freeAll(scene, [water.mesh]);
      water = createWater(scene);
      freeAll(scene, floorObjs);
      floorObjs = added(scene, () => (floor = createGround(scene, paths)));
      groundMat.map?.dispose();
      groundMat.map = floor.texture;
      groundMat.needsUpdate = true;
      landRev++;
      // The new pieces take the current look, quality and season.
      if (kit_ !== 'smooth') {
        forest.setKit(kit_);
        floor.setKit(kit_);
      }
      unset = true;
      world.setQuality(quality_);
      lastSeason = null;
    },
    draw(look) {
      renderer.info.reset();
      // 6d: the fog of war's veil on anything new in the scene; 13: and nothing sent or set up that isn't drawn.
      // 13b: it also places everything, and three.js is handed only the children with something to draw.
      skyDome.position.copy(camera.position);
      const all = scene.children, some = placeScene(scene, casters);
      const def = LOOKS[look];
      look_ = look;
      // 11a: the air effects go over the finished picture. The smooth look only has High's: at full resolution they cost far more.
      const own = quality_.air;
      const fx = own && { def: world.airOnly ? { ...own, ...world.airOnly } : own, air };
      try {
        scene.children = some;
        if (def.pixel > 0) return pixelPass.render(scene, camera, def.pixel, def.steps, viewPass, fx ?? undefined);
        if (fx && quality_.air === QUALITY.high.air) return pixelPass.render(scene, camera, 0, 0, viewPass, fx);
        renderer.render(scene, camera);
        viewPass();
      } finally {
        scene.children = all;
        unwarm();
      }
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      return s.x * s.y;
    },
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
  };
  return world;
}

/** Build grid lines over the land (2 m tiles, lifted a little). */
function gridGeometry(): THREE.BufferGeometry {
  const pts: number[] = [];
  const lift = 0.06;
  for (let i = 0; i <= GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const a = i * TILE;
      const b0 = j * TILE;
      const b1 = (j + 1) * TILE;
      pts.push(a, terrainHeight(a, b0) + lift, b0, a, terrainHeight(a, b1) + lift, b1);
      pts.push(b0, terrainHeight(b0, a) + lift, a, b1, terrainHeight(b1, a) + lift, a);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/** The valley floor: a quad per tile on its corners (6d; 1 m quads before), split as the land runs (the same split `terrainHeight` reads), UVs matching the ground texture (v = 1 at z = 0). */
function valleyFloorGeometry(): THREE.BufferGeometry {
  const n = GRID + 1;
  const pos = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos[k * 3] = i * TILE;
      pos[k * 3 + 1] = terrainHeight(i * TILE, j * TILE);
      pos[k * 3 + 2] = j * TILE;
      uv[k * 2] = i / GRID;
      uv[k * 2 + 1] = 1 - j / GRID;
    }
  }
  const idx = new Uint32Array(GRID * GRID * 6);
  let o = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      if (splitAD(pos[a * 3 + 1]!, pos[b * 3 + 1]!, pos[c * 3 + 1]!, pos[d * 3 + 1]!)) idx.set([a, c, d, a, d, b], o);
      else idx.set([a, c, b, b, c, d], o);
      o += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  seamNormals(geo);
  geo.computeBoundingSphere();
  return geo;
}

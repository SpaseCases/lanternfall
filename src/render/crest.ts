// The player's crest on everything drawn (4b part 2; 9j: a pattern, a symbol and two dyes, made before the
// town). Surcoats and cloaks take the two dyes from uniforms: their baked bodies mark those faces with
// crest slots (src/render/crowd.ts). Flags, shields and hung cloth show the drawing itself
// (crestArt.ts), from two small textures, wherever a model has `arms` (heraldry.ts). Set once, before
// the town's models are made.

import * as THREE from 'three';
import { SQUAD_TYPES, type SquadType } from '../sim/config.ts';
import { COMPANIES } from '../sim/mercs.ts';
import { DYES, type Crest } from '../sim/noble.ts';
import { drawCrest, type Ground } from './crestArt.ts';
import { wearCrest, wornCrest } from './heraldry.ts';

function texture(on: Ground): THREE.DataTexture {
  const { w, h, data } = drawCrest(wornCrest(), on, 128);
  return tuned(new THREE.DataTexture(data, w, h, THREE.RGBAFormat));
}
function tuned<T extends THREE.Texture>(t: T): T {
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** 9l: the crests people wear: the town's, then each company of mercenaries'. */
const worn = (): Crest[] => [wornCrest(), ...SQUAD_TYPES.map((t) => COMPANIES[t].crest)];
export const COATS = SQUAD_TYPES.length + 1;
/** Whose crest a soldier wears, as his place in `worn`. */
export const coatOf = (q: { hired: boolean; type: SquadType } | undefined): number => (q?.hired ? SQUAD_TYPES.indexOf(q.type) + 1 : 0);

/** Shared by every crowd. Linear colours, one for each coat. */
export const crestUniforms = {
  crestField: { value: worn().map((c) => new THREE.Color(DYES[c.field])) },
  crestCharge: { value: worn().map((c) => new THREE.Color(DYES[c.charge])) },
};
/** 9l: the shields' drawings, a layer for each coat. */
const shields = { crestShields: { value: null as THREE.DataArrayTexture | null } };
function shieldLayers(): THREE.DataArrayTexture {
  const all = worn().map((c) => drawCrest(c, 'shield', 128));
  const { w, h, data } = all[0]!;
  const px = new Uint8Array(data.length * all.length);
  all.forEach((d, i) => px.set(d.data, i * data.length));
  const t = new THREE.DataArrayTexture(px, w, h, all.length);
  t.format = THREE.RGBAFormat;
  return tuned(t);
}
/** The two drawings, made when a material first needs them. */
const drawings = { crestShield: { value: null as THREE.DataTexture | null }, crestFlag: { value: null as THREE.DataTexture | null } };
function drawn(): typeof drawings {
  drawings.crestShield.value ??= texture('shield');
  drawings.crestFlag.value ??= texture('flag');
  return drawings;
}

export function setCrest(c: Crest): void {
  wearCrest(c);
  crestUniforms.crestField.value[0]!.set(DYES[c.field]);
  crestUniforms.crestCharge.value[0]!.set(DYES[c.charge]);
  if (shields.crestShields.value) {
    shields.crestShields.value.dispose();
    shields.crestShields.value = shieldLayers();
  }
  for (const [k, on] of [['crestShield', 'shield'], ['crestFlag', 'flag']] as const) {
    if (!drawings[k].value) continue;
    drawings[k].value.dispose();
    drawings[k].value = texture(on);
  }
}

/** Shows the crest's drawing where a model's `arms` says so (nothing on models without it: a missing attribute reads 0). */
export function crested<M extends THREE.Material>(mat: M): M {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    prev.call(mat, sh, renderer);
    Object.assign(sh.uniforms, drawn());
    sh.vertexShader = 'attribute vec3 arms;\nvarying vec3 vArms;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vArms = arms;');
    sh.fragmentShader = 'uniform sampler2D crestShield;\nuniform sampler2D crestFlag;\nvarying vec3 vArms;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 armsDx = dFdx(vArms.xy), armsDy = dFdy(vArms.xy);
      if (vArms.z > 1.5) diffuseColor.rgb = textureGrad(crestFlag, vArms.xy, armsDx, armsDy).rgb;
      else if (vArms.z > 0.5) diffuseColor.rgb = textureGrad(crestShield, vArms.xy, armsDx, armsDy).rgb;`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|crest`;
  return mat;
}

/** 9l: the same on the shields of a crowd (crowd.ts), each man's from his own coat's drawing. */
export function crestedCrowd(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    prev.call(mat, sh, renderer);
    shields.crestShields.value ??= shieldLayers();
    Object.assign(sh.uniforms, shields);
    sh.vertexShader = 'attribute vec3 arms;\nvarying vec3 vArms;\nvarying float vCoat;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vArms = arms;\n  vCoat = float(crowdCoat());');
    sh.fragmentShader = 'uniform sampler2DArray crestShields;\nvarying vec3 vArms;\nvarying float vCoat;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 armsDx = dFdx(vArms.xy), armsDy = dFdy(vArms.xy);
      if (vArms.z > 0.5) diffuseColor.rgb = textureGrad(crestShields, vec3(vArms.xy, floor(vCoat + 0.5)), armsDx, armsDy).rgb;`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|crests`;
}

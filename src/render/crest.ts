// The player's crest on everything drawn (4b part 2; 9j: a pattern, a symbol and two dyes, made before the
// town). Surcoats and cloaks take the two dyes from uniforms: their baked bodies mark those faces with
// crest slots (src/render/crowd.ts). Flags, shields and hung cloth show the drawing itself
// (crestArt.ts), from two small textures, wherever a model has `arms` (heraldry.ts). Set once, before
// the town's models are made.

import * as THREE from 'three';
import { DYES, type Crest } from '../sim/noble.ts';
import { crestSizes, type Ground } from './crestArt.ts';
import { wearCrest, wornCrest } from './heraldry.ts';

function texture(on: Ground): THREE.DataTexture {
  // 11: every smaller size has its own drawing, so a flag a few pixels high still shows two clean dyes and a symbol.
  const sizes = crestSizes(wornCrest(), on, on === 'flag' ? 256 : 128);
  const t = new THREE.DataTexture(sizes[0]!.data, sizes[0]!.width, sizes[0]!.height, THREE.RGBAFormat);
  t.mipmaps = sizes;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapNearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Shared by every crowd and town material. Linear colours. */
export const crestUniforms = {
  crestField: { value: new THREE.Color(DYES[wornCrest().field]) },
  crestCharge: { value: new THREE.Color(DYES[wornCrest().charge]) },
};
/** The two drawings, made when a material first needs them. */
const drawings = { crestShield: { value: null as THREE.DataTexture | null }, crestFlag: { value: null as THREE.DataTexture | null } };
function drawn(): typeof drawings {
  drawings.crestShield.value ??= texture('shield');
  drawings.crestFlag.value ??= texture('flag');
  return drawings;
}

export function setCrest(c: Crest): void {
  wearCrest(c);
  crestUniforms.crestField.value.set(DYES[c.field]);
  crestUniforms.crestCharge.value.set(DYES[c.charge]);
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
      // 11: a little under the true size, so a flag seen at a slant doesn't fall to the next smaller drawing.
      vec2 armsDx = dFdx(vArms.xy) * 0.6, armsDy = dFdy(vArms.xy) * 0.6;
      if (vArms.z > 1.5) diffuseColor.rgb = textureGrad(crestFlag, vArms.xy, armsDx, armsDy).rgb;
      else if (vArms.z > 0.5) diffuseColor.rgb = textureGrad(crestShield, vArms.xy, armsDx, armsDy).rgb;`);
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|crest`;
  return mat;
}

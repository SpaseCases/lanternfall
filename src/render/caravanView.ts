// 9f: the caravan on its road: a horse in the shafts, the covered wagon trailing him round the bends,
// and the trader walking at his head. Reads state.trade.caravan; the horse and the man are drawn by
// unitView.ts (`train`).

import * as THREE from 'three';
import { TRADE } from '../sim/config.ts';
import { hash2 } from '../sim/rng.ts';
import type { SimState } from '../sim/types.ts';
import { coatFor, horseBody } from '../data/horseCoats.ts';
import { smoothGeometry } from './props.ts';
import { groundAt } from './city/terrain.ts';
import { SLOT } from './riderActs.ts';
import type { Char, Extra, UnitView } from './unitView.ts';
import { HITCH, WAGON_WHEELS, wagonParts, wagonWheel, wheelRadius } from './wagon.ts';

export interface CaravanView {
  update(s: SimState, dt: number, units: UnitView): void;
}

export function createCaravanView(scene: THREE.Scene): CaravanView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  let body: THREE.Mesh | null = null;
  let wheels: THREE.InstancedMesh | null = null;
  /** Built when the first caravan comes. */
  const make = (): void => {
    body = new THREE.Mesh(smoothGeometry(wagonParts()), mat);
    wheels = new THREE.InstancedMesh(smoothGeometry(wagonWheel()), mat, 4);
    for (const m of [body, wheels]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      scene.add(m);
    }
  };
  // Where the horse is drawn, the wagon's middle behind him, and how far it has rolled.
  let visit = -1;
  let hx = 0, hz = 0, wx = 0, wz = 0, yaw = 0, roll = 0, moving = 0;
  const m = new THREE.Matrix4();
  const w = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const size = new THREE.Vector3();
  let last: SimState | null = null;

  return {
    update(s, dt, units) {
      const c = s.trade.caravan;
      units.train.length = 0;
      const seen = c !== null;
      if (body) body.visible = wheels!.visible = seen;
      if (!c) return void (visit = -1);
      if (!body) make();
      if (visit !== s.trade.visits || s !== last || Math.hypot(c.x - hx, c.z - hz) > 12) {
        visit = s.trade.visits;
        last = s;
        (hx = c.x), (hz = c.z), (wx = c.x - c.fx * HITCH), (wz = c.z - c.fz * HITCH);
      }
      // The horse eases after the sim's straight steps from tile to tile, which rounds the corners.
      const k = 1 - Math.exp(-dt * 2.2);
      const [ox, oz] = [hx, hz];
      hx += (c.x - hx) * k;
      hz += (c.z - hz) * k;
      const step = Math.hypot(hx - ox, hz - oz);
      if (dt > 0) moving += ((step / dt > 0.35 ? 1 : 0) - moving) * Math.min(1, dt * 6);
      // The wagon is drawn along by him at a fixed length.
      const dx = hx - wx, dz = hz - wz, d = Math.hypot(dx, dz) || 1;
      const go = d - HITCH;
      if (Math.abs(go) > 1e-4) (wx += (dx / d) * go), (wz += (dz / d) * go), (roll += go);
      yaw = Math.atan2(hx - wx, hz - wz);
      const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
      const front = groundAt(wx + sx, wz + sz), back = groundAt(wx - sx, wz - sz);
      e.set(-Math.atan2(front - back, 2), yaw, 0, 'YXZ');
      m.compose(at.set(wx, (front + back) / 2, wz), q.setFromEuler(e), one);
      body!.matrix.copy(m);
      body!.matrixWorldNeedsUpdate = true;
      let n = 0;
      for (const [x, z, r] of WAGON_WHEELS) for (const side of [-1, 1]) {
        w.compose(at.set(side * x, wheelRadius(r), z), q.setFromEuler(e.set(roll / wheelRadius(r), 0, 0, 'XYZ')), size.set(r, r, r)).premultiply(m);
        wheels!.setMatrixAt(n++, w);
      }
      wheels!.instanceMatrix.needsUpdate = true;
      const coat = horseBody(coatFor(hash2(s.seed + s.trade.visits, 5))) as Char;
      const walks = moving > 0.5;
      const pace = walks ? TRADE.speed : 0;
      const horse: Extra = { kind: coat, exact: true, x: hx, z: hz, yaw, clip: 'idle', slot: walks ? SLOT.walk : SLOT.idle, pace };
      // The trader at his head, a step out from the near side.
      const man: Extra = { kind: 'villager-trader' as Char, exact: true, x: hx + sx * 0.9 - sz * 0.95, z: hz + sz * 0.9 + sx * 0.95, yaw: walks ? yaw : yaw + Math.PI * 0.6, clip: walks ? 'walk' : 'idle', pace };
      void units.wantBody(coat);
      units.train.push(horse, man);
    },
  };
}

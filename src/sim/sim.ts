// One fixed tick of the whole town. Everything the player does arrives as a
// Command; the UI never writes the state.

import { START, VILLAGERS_PER_HOUSE, VILLAGER_SPAWN_TICKS } from './config.ts';
import { build, buildWall, demolish } from './build.ts';
import { stepArrows, stepTowers } from './combat.ts';
import { spawnRaid, stepSchedule } from './raids.ts';
import { addVillager, emit } from './state.ts';
import type { Command, GeneralInput, SimState, UnitInput } from './types.ts';
import { commandGeneral, generalAct, generalGone, generalUnit, raiderVsGeneral, stepBolts, tickGeneral } from './general.ts';
import { crowdPushes } from './crowd.ts';
import { refreshPathCosts } from './field.ts';
import { buildRoad } from './roads.ts';
import { IDLE, applyInput, assignJobs, ramBrain, raiderBrain, villagerBrain } from './units.ts';

export function housingCap(s: SimState): number {
  return START.villagers + VILLAGERS_PER_HOUSE * s.buildings.filter((b) => b.kind === 'house').length;
}

/**
 * Applies the player's commands. `step` calls it at the start of a tick;
 * the game also calls it on its own while paused, so you can build with time
 * stopped. Returns the player-driven units' inputs for this tick.
 */
export interface PlayerInputs {
  units: Map<number, UnitInput>;
  /** The general's input this tick (the last one sent wins). */
  general: GeneralInput | null;
}

export function applyCommands(s: SimState, commands: readonly Command[]): PlayerInputs {
  const playerInputs: PlayerInputs = { units: new Map<number, UnitInput>(), general: null };
  if (s.outcome !== 'playing') return playerInputs;
  for (const c of commands) {
    switch (c.t) {
      case 'build': build(s, c.kind, c.x, c.y); break;
      case 'wall': buildWall(s, c.x0, c.y0, c.x1, c.y1); break;
      case 'road': buildRoad(s, c.x0, c.y0, c.x1, c.y1); break;
      case 'demolish': demolish(s, c.x, c.y); break;
      case 'raid': {
        const rams = Math.max(0, Math.min(20, Math.floor(c.rams ?? 0)));
        spawnRaid(s, Math.max(rams > 0 ? 0 : 1, Math.min(400, Math.floor(c.size))), c.edge, rams);
        break;
      }
      case 'unit': playerInputs.units.set(c.id, c.input); break;
      case 'general': commandGeneral(s, c.on); break;
      case 'gen': playerInputs.general = c.input; break;
    }
  }
  return playerInputs;
}

export function step(s: SimState, commands: readonly Command[] = []): void {
  if (s.outcome !== 'playing') return;
  const playerInputs = applyCommands(s, commands);

  stepSchedule(s);
  tickGeneral(s);

  // New villagers while there's housing.
  const villagers = s.units.filter((u) => u.kind === 'villager').length;
  if (villagers < housingCap(s)) {
    if (++s.spawnTimer >= VILLAGER_SPAWN_TICKS) {
      s.spawnTimer = 0;
      addVillager(s);
      emit(s, 'villagerBorn', 'A new villager has moved in.');
    }
  } else s.spawnTimer = 0;
  assignJobs(s);

  refreshPathCosts(s);
  const raidOn = s.raids.some((r) => !r.done);
  const push = crowdPushes(s);
  const units = s.units;
  // The general (M4): raiders near him fight him instead of the wall.
  const gen = generalUnit(s);
  for (let i = 0; i < units.length; i++) {
    const u = units[i]!;
    if (u.hp <= 0) continue;
    if (u.kind === 'general') {
      generalAct(s, u, playerInputs.general);
      continue;
    }
    let input: UnitInput | null = null;
    if (u.kind === 'raider' && u.ctrl === 'ai') {
      if (gen) input = raiderVsGeneral(s, u, gen, push[i * 2]!, push[i * 2 + 1]!);
      else if (u.timer !== 0) u.timer = 0; // he left mid-fight: forget the wind-up or stagger
    }
    input ??=
      u.ctrl === 'player' ? (playerInputs.units.get(u.id) ?? IDLE)
      : u.kind === 'raider' ? raiderBrain(s, u, push[i * 2]!, push[i * 2 + 1]!)
      : u.kind === 'ram' ? ramBrain(s, u)
      : villagerBrain(s, u, raidOn);
    applyInput(s, u, input);
    if (s.outcome !== 'playing') break;
  }

  stepTowers(s);
  stepArrows(s);
  stepBolts(s);

  // The fallen leave; a band with no one left is a raid survived.
  if (s.units.some((u) => u.hp <= 0)) {
    for (const u of s.units) {
      if (u.hp > 0 || u.kind === 'villager') continue;
      if (u.kind === 'general') {
        generalGone(s, u);
        continue;
      }
      s.stats.raidersKilled++;
      const r = s.raids.find((q) => q.id === u.raid);
      if (r && --r.alive <= 0 && !r.done) {
        r.done = true;
        s.stats.raidsSurvived++;
        emit(s, 'raidSurvived', `Raid survived: all ${r.size} raiders are down.`);
      }
    }
    s.units = s.units.filter((u) => u.hp > 0);
  }
  s.tick++;
}

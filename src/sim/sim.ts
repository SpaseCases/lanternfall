// One fixed tick of the whole town. Everything the player does arrives as a
// Command; the UI never writes the state.

import { START, VILLAGERS_PER_HOUSE, VILLAGER_SPAWN_TICKS } from './config.ts';
import { build, buildWall, demolish } from './build.ts';
import { stepArrows, stepTowers } from './combat.ts';
import { spawnRaid, stepSchedule } from './raids.ts';
import { addVillager, emit } from './state.ts';
import type { Command, SimState, UnitInput } from './types.ts';
import { IDLE, applyInput, assignJobs, raiderBrain, villagerBrain } from './units.ts';

export function housingCap(s: SimState): number {
  return START.villagers + VILLAGERS_PER_HOUSE * s.buildings.filter((b) => b.kind === 'house').length;
}

/**
 * Applies the player's commands. `step` calls it at the start of a tick;
 * the game also calls it on its own while paused, so you can build with time
 * stopped. Returns the player-driven units' inputs for this tick.
 */
export function applyCommands(s: SimState, commands: readonly Command[]): Map<number, UnitInput> {
  const playerInputs = new Map<number, UnitInput>();
  if (s.outcome !== 'playing') return playerInputs;
  for (const c of commands) {
    switch (c.t) {
      case 'build': build(s, c.kind, c.x, c.y); break;
      case 'wall': buildWall(s, c.x0, c.y0, c.x1, c.y1); break;
      case 'demolish': demolish(s, c.x, c.y); break;
      case 'raid': spawnRaid(s, Math.max(1, Math.min(400, Math.floor(c.size))), c.edge); break;
      case 'unit': playerInputs.set(c.id, c.input); break;
    }
  }
  return playerInputs;
}

export function step(s: SimState, commands: readonly Command[] = []): void {
  if (s.outcome !== 'playing') return;
  const playerInputs = applyCommands(s, commands);

  stepSchedule(s);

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

  const raidOn = s.raids.some((r) => !r.done);
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    const input = u.ctrl === 'player' ? (playerInputs.get(u.id) ?? IDLE) : u.kind === 'raider' ? raiderBrain(s, u) : villagerBrain(s, u, raidOn);
    applyInput(s, u, input);
    if (s.outcome !== 'playing') break;
  }

  stepTowers(s);
  stepArrows(s);

  // The fallen leave; a band with no one left is a raid survived.
  if (s.units.some((u) => u.hp <= 0)) {
    for (const u of s.units) {
      if (u.hp > 0 || u.kind !== 'raider') continue;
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

// One fixed tick of the whole town. Everything the player does arrives as a
// Command; the UI never writes the state.

import { setTakeAll } from './wildlife.ts';
import { layDead } from './burials.ts';
import { layField, layPasture, layYard } from './build.ts';
import { setCrop } from './fields.ts';
import { CHIEF, RAIDERS, SIEGE } from './config.ts';
import { chiefDown, chiefOf, freeLord, ransomLord, stepChiefs } from './chiefs.ts';
import { build, buildRoadAcross, buildWall, demolish, payLine, placeSite, placeWall } from './build.ts';
import { offGround, stepWalks, walkTop } from './walks.ts';
import { upgradeHouses } from './upgrades.ts';
import { setGateHold, stepGates, upgrade } from './walls.ts';
import { setStaff } from './work.ts';
import { hire } from './mercs.ts';
import { callUp, postBrain } from './towerCrew.ts';
import { crewBrain, setEngine, setEngineFire, stepEngines, stepShots } from './engines.ts';
import { setAlight, stepFire } from './fire.ts';
import { setFirst } from './repairs.ts';
import { stepEconomy, villagerBrain } from './economy.ts';
import { isNight } from './clock.ts';
import { findBuilding } from './grid.ts';
import { stepArrows, stepTowers } from './combat.ts';
import { setBrazier, setTorch, stepLights } from './lights.ts';
import { chase, kipBrain } from './nightCamp.ts';
import { stepLost } from './lostLand.ts';
import { endRaid, spawnRaid, stepSchedule } from './raids.ts';
import { buyBack, catchBrain, dropSack, grabBrain, stepPlunder } from './plunder.ts';
import { bandBrain } from './raiderTactics.ts';
import { engineBrain, stepLadders, topBrain } from './siege.ts';
import { emit } from './state.ts';
import type { Command, GeneralInput, SimState, UnitInput } from './types.ts';
import { buyGear, giveGear } from './gear.ts';
import { bearerBrain, bearsGeneral, capture, payRansom, stepCaptive } from './capture.ts';
import { commandGeneral, generalAct, generalGone, generalUnit, raiderVsGeneral, stepBolts } from './general.ts';
import { crowdPushes } from './crowd.ts';
import { refreshPathCosts } from './field.ts';
import { IDLE, applyInput, raiderBrain } from './units.ts';
import { growCamps, holdAware, holdBrain, siegeNews, standing } from './warlords.ts';
import { banditBrain, banditChase, banditsWake, checkCamps, clearCamp, revealWalkers } from './territory.ts';
import { armSteel, armyOut, bard, callSquads, campSoldier, disband, orderSquad, raiderFoe, raiderVsSoldier, recruit, resizeSquad, soldierBrain, spawnSquad, stepArmy } from './army.ts';
import { raise } from './seat.ts';
import { buyHorses } from './stable.ts';
import { setOrder, tradeLots } from './trade.ts';
import { chooseParley } from './parley.ts';
import { chooseTown } from './townEvents.ts';
import { scoutBrain, scoutNear, sendScout, stepScouts } from './scouts.ts';
import { stepWeather } from './weather.ts';
import { stepStory, toll } from './story.ts';

export { housingCap } from './economy.ts';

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
  if (s.outcome === 'won' && commands.some((c) => c.t === 'playOn')) s.outcome = 'playing'; // 8a
  if (s.outcome !== 'playing') return playerInputs;
  for (const c of commands) {
    switch (c.t) {
      case 'build': (c.now ? build : placeSite)(s, c.kind, c.x, c.y, c.turn); break;
      case 'wall': (c.now ? buildWall : placeWall)(s, c.x0, c.y0, c.x1, c.y1, c.grade ?? 0); break;
      case 'road': buildRoadAcross(s, c.x0, c.y0, c.x1, c.y1, c.cobble === true); break;
      case 'upgrade': upgrade(s, c.x, c.y); break;
      case 'raise': raise(s); break;
      case 'repairFirst': setFirst(s, c.id, c.on); break;
      case 'gate': setGateHold(s, c.id, c.hold); break;

      case 'yard': layYard(s, c.x0, c.y0, c.x1, c.y1); break; // 9m
      case 'pasture': layPasture(s, c.x0, c.y0, c.x1, c.y1, c.animal); break; // 9p
      case 'field': layField(s, c.x0, c.y0, c.x1, c.y1, c.crop); break;
      case 'crop': setCrop(s, c.id, c.crop); break;
      case 'takeAll': setTakeAll(s, c.id, c.on); break; // 9d
      case 'tax': s.tax = Math.max(0, Math.min(2, Math.floor(c.level) || 0)); break;
      case 'trade': tradeLots(s, c.good, Math.trunc(c.lots) || 0); break; // 9f
      case 'tradeOrder': setOrder(s, c.good, c.above, c.below); break;
      case 'town': chooseTown(s, c.no, c.choice); break; // 9t
      case 'parley': chooseParley(s, c.no, c.choice); break; // 9s
      case 'demolish': demolish(s, c.x, c.y); break;
      case 'torch': setTorch(s, c.x, c.y, c.on); break;
      case 'brazier': setBrazier(s, c.x, c.y, c.on); break;
      case 'engine': setEngine(s, c.kind, c.x, c.y); break;
      case 'engineFire': setEngineFire(s, c.x, c.y, c.on); break;
      case 'alight': setAlight(s, c.x, c.z, c.heat ?? 1); break;
      case 'raid': {
        const rams = Math.max(0, Math.min(20, Math.floor(c.rams ?? 0)));
        spawnRaid(s, Math.max(rams > 0 ? 0 : 1, Math.min(400, Math.floor(c.size))), { edge: c.edge, rams, mix: c.mix, tactics: c.tactics, siege: Math.max(0, Math.floor(c.siege ?? 0)), lord: c.lord });
        break;
      }
      case 'unit': playerInputs.units.set(c.id, c.input); break;
      case 'general': commandGeneral(s, c.on, c); break;
      case 'clearCamp': clearCamp(s, c.region); break;
      case 'gen': playerInputs.general = c.input; break;
      case 'reserve': s.reserve = Math.max(0, Math.min(99, Math.floor(c.n))); break;
      case 'call': callSquads(s, c.order); break;
      case 'ransom': payRansom(s); break;
      case 'buyBack': buyBack(s, c.region); break;
      case 'lordRansom': ransomLord(s, c.lord); break; // 33
      case 'lordFree': freeLord(s, c.lord); break;
      case 'hire': hire(s, c.type); break;
      case 'recruit': recruit(s, c.barracks, c.type, c.size); break;
      case 'order': orderSquad(s, c); break;
      case 'resize': resizeSquad(s, c.squad, c.size); break;
      case 'disband': disband(s, c.squad); break;
      case 'squad': spawnSquad(s, c.type, c.size, c.x, c.z, c.fx, c.fz, c.side); break;
      case 'bard': bard(s, c.squad); break;
      case 'steel': armSteel(s, c.squad); break;
      case 'horses': buyHorses(s, c.n); break;
      case 'gear': buyGear(s, c.item); break;
      case 'giveGear': for (const item of c.items) giveGear(s, item); break;
      case 'scout': sendScout(s, c.region, c.on); break;
      case 'staff': setStaff(s, c.id, c.n, c.set === true); break;
      case 'upgradeHouses': upgradeHouses(s, c.ids); break; // 25
    }
  }
  payLine(s); // 18
  return playerInputs;
}

export function step(s: SimState, commands: readonly Command[] = []): void {
  if (s.outcome === 'lost') return;
  const playerInputs = applyCommands(s, commands);
  if (s.outcome !== 'playing') return;

  stepSchedule(s);
  growCamps(s); // 8c
  siegeNews(s); // 9l

  stepLost(s); // 28

  // M5: trees regrow, villagers move in, the dawn upkeep, jobs.
  stepEconomy(s);
  // 7i: lamps lit at dusk (paid in firewood), villagers' lamp posts.
  stepLights(s);

  refreshPathCosts(s);
  // 7c: gates open in peace and shut when raiders come near.
  stepGates(s);
  // M7: training, the squads' states and banners (before anyone moves).
  stepWalks(s);
  stepLadders(s); // 8a
  stepArmy(s);
  stepScouts(s); // 7h
  const army = armyOut();
  // 8a: while a siege army sits in its camp, life in the town goes on; 28: and while a band is still far off.
  const raidOn = s.raids.some((r) => !r.done && r.near && !(r.siege > 0 && r.phase !== 'assault'));
  callUp(s, raidOn); // 9l: villagers up to the archer towers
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
      // M6: bandits only leave their fire for the general when he comes near the camp.
      // 8: a band that broke only runs.
      const raid = u.raid >= 0 ? s.raids.find((r) => r.id === u.raid) : undefined;
      if (bearsGeneral(s, u)) {
        u.timer = 0;
        applyInput(s, u, bearerBrain(s, u, push[i * 2]!, push[i * 2 + 1]!)); // 9: he has the fallen general
        continue;
      }
      // 31: a siege camp asleep: in their beds or on the guards' round.
      const kip = raid?.camp?.asleep && u.dest !== -2 && !offGround(u) ? kipBrain(s, u, raid, push[i * 2]!, push[i * 2 + 1]!) : null;
      if (kip) {
        u.timer = 0;
        applyInput(s, u, kip);
        continue;
      }
      const running = raid?.broke === true || u.dest === -2;
      const hold = u.camp >= 0 ? standing(s, u.camp) : null; // 8c
      const woke = gen !== null && u.camp >= 0 && (hold ? holdAware(hold, u, gen.x, gen.z) : banditsWake(s, u, gen));
      if (gen && (!running || u.timer < 0) && (u.camp < 0 || u.timer !== 0 || woke)) input = raiderVsGeneral(s, u, gen, push[i * 2]!, push[i * 2 + 1]!);
      else if (u.timer !== 0) u.timer = 0; // he left mid-fight: forget the wind-up or stagger
      // M7: a raider turns on a soldier in arm's reach with a clear line; bandits on soldiers near their camp.
      if (!input && army && !running && !hold) {
        const m = u.camp >= 0 ? campSoldier(s, u) : raiderFoe(s, u, u.up ? SIEGE.top : raid?.siege && raid.phase === 'gather' && u.role === 'axe' ? SIEGE.guard : RAIDERS[u.role || 'axe'].aggro);
        if (m) input = raiderVsSoldier(u, m, push[i * 2]!, push[i * 2 + 1]!, chiefOf(s, u) ? CHIEF.hard : 1);
      }
      // 7h: and on a scout who comes too near.
      if (!input) {
        const m = scoutNear(s, u);
        if (m) input = raiderVsSoldier(u, m, push[i * 2]!, push[i * 2 + 1]!);
      }
      if (!input && offGround(u)) input = topBrain(s, u, raid); // 8a
      if (!input && raid && (raid.leaving || u.dest === -2)) input = grabBrain(s, u, raid, push[i * 2]!, push[i * 2 + 1]!); // 29
      if (!input && raid && u.dest === -2) input = raiderBrain(s, u, push[i * 2]!, push[i * 2 + 1]!, -2); // 9: sent home (he helped carry the general off)
      if (!input && raid && gen && !running) input = chase(s, u, raid, gen, push[i * 2]!, push[i * 2 + 1]!); // 31
      if (!input && raid && !running) input = catchBrain(s, u, raid, push[i * 2]!, push[i * 2 + 1]!); // 29
      if (!input && raid) input = bandBrain(s, u, raid, gen, push[i * 2]!, push[i * 2 + 1]!);
      if (!input && hold) input = holdBrain(s, u, hold, gen, push[i * 2]!, push[i * 2 + 1]!);
      if (!input && u.camp >= 0) input = woke ? banditChase(u, gen!, push[i * 2]!, push[i * 2 + 1]!) : banditBrain(s, u);
    }
    input ??=
      u.ctrl === 'player' ? (playerInputs.units.get(u.id) ?? IDLE)
      : u.kind === 'raider' ? raiderBrain(s, u, push[i * 2]!, push[i * 2 + 1]!)
      : u.kind === 'ram' ? engineBrain(s, u)
      : u.kind === 'soldier' ? soldierBrain(s, u, push[i * 2]!, push[i * 2 + 1]!)
      : u.kind === 'scout' ? scoutBrain(s, u)
      : postBrain(s, u) // 9l: up to the tower they're called to
        ?? crewBrain(s, u, raidOn || isNight(s.tick)) // 7n: up to their engine; 9a: and all night
        ?? (offGround(u) ? walkTop(s, u, -1, 0, 0) // 7m: sent home from the wall: down first
        : villagerBrain(s, u, raidOn));
    applyInput(s, u, input);
    if (s.outcome !== 'playing') break;
  }

  stepTowers(s);
  stepArrows(s);
  stepBolts(s);
  // 7n: engines on towers, and what they have in the air.
  stepEngines(s);
  stepShots(s);
  stepWeather(s); // 9h
  stepFire(s); // 7r

  // The fallen leave; a band with no one left is a raid survived.
  if (s.units.some((u) => u.hp <= 0)) {
    for (const u of s.units) {
      if (u.hp > 0) continue;
      const kept = u.raid !== -2 && u.kind === 'raider' && chiefDown(s, u); // 33
      if (u.raid !== -2 && !kept) layDead(s, u); // 9m
      if (u.kind === 'raider') dropSack(s, u); // 29
      if (u.kind === 'villager') {
        toll(s, 'people'); // 35
        // Killed in a fall: the job is free for another.
        const b = u.job >= 0 ? findBuilding(s, u.job) : null;
        if (b) b.workers = b.workers.filter((id) => id !== u.id);
        continue;
      }
      if (u.kind === 'general') {
        if (generalGone(s, u)) capture(s, u); // 9
        continue;
      }
      if (u.kind === 'soldier') {
        const q = s.squads.find((o) => o.id === u.squad);
        if (q) q.lost++;
        toll(s, 'soldiers');
        continue;
      }
      if (u.kind === 'scout') {
        emit(s, 'scoutLost', 'A scout has been killed.', u);
        continue;
      }
      if (u.raid === -2) continue; // M6: walked off home into the wild, not killed
      if (!kept) s.stats.raidersKilled++;
      const r = s.raids.find((q) => q.id === u.raid);
      if (r && --r.alive <= 0) endRaid(s, r);
    }
    s.units = s.units.filter((u) => u.hp > 0);
    checkCamps(s);
  }
  stepCaptive(s); // 9
  stepPlunder(s); // 29
  stepChiefs(s); // 33
  stepStory(s); // 35
  revealWalkers(s);
  s.tick++;
}

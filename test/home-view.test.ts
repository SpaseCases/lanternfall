// 9a: a night as it's drawn: home through open doors, nobody through a shut one, out again in the morning.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPEN, doorOf } from '../src/render/doors.ts';
import { townLife } from '../src/render/townView.ts';
import { createLife } from '../src/render/villagerLife.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { hourOf, tickAt } from '../src/sim/clock.ts';
import { BUILDINGS, TICK_HZ, TILE } from '../src/sim/config.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';

test('one night in town: in by the door, to bed, the watch out, and up again; a night raid lights the windows', () => {
  const s = createState(4); // 9k: here (and on seeds 3 and 6) two or three sleepers stood outside all night; 9l: those with far to walk are in by 3:00; 15: by 4:00, a cutter in the far woods
  s.nextRaid = NO_RAIDS;
  const bot = (): void => step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  while (s.tick < tickAt(14, 16)) bot();
  const life = createLife();
  let inside = 0, opened = 0, deep = false;
  const was = new Map<number, boolean>();
  while (s.tick < tickAt(15, 9)) {
    life.tick(s);
    bot();
    life.move(s, 1 / TICK_HZ);
    for (const v of life.doors.values()) if (v >= OPEN) opened++;
    for (const u of s.units) {
      const a = u.kind === 'villager' ? life.at(u.id) : undefined;
      if (!a) continue;
      if (was.get(u.id) === false && a.hidden) inside++;
      was.set(u.id, a.hidden);
      if (a.hidden) continue;
      for (const b of s.buildings) {
        const d = b.kind === 'house' || b.kind === 'keep' ? doorOf(b) : null; // 11: yards are theirs to work in
        if (!d) continue;
        const half = (BUILDINGS[b.kind].size * TILE) / 2;
        if (Math.abs(a.x - b.x * TILE - half) < half - 0.3 && Math.abs(a.z - b.y * TILE - half) < half - 0.3) assert.ok((life.doors.get(b.id) ?? 0) >= OPEN * 0.9, `villager ${u.id} is in house ${b.id} with its door shut at ${hourOf(s.tick).toFixed(1)}`);
      }
    }
    if (!deep && hourOf(s.tick) >= 4 && hourOf(s.tick) < 5) {
      deep = true;
      const out = s.units.filter((u) => u.kind === 'villager' && !life.at(u.id)?.hidden);
      assert.ok(out.length > 0 && out.every((u) => s.watch.includes(u.id)), `out at 4:00: ${out.map((u) => u.task)}`);
      assert.equal(life.doors.size, 0, 'a door left open');
      const { home } = townLife(s);
      assert.ok(home.size > 1 && [...home.values()].every((up) => !up));
      const raid = JSON.parse(JSON.stringify(s)) as typeof s;
      step(raid, [{ t: 'raid', size: 3 }]);
      assert.ok([...townLife(raid).home.values()].some((up) => up), 'they wake');
    }
  }
  assert.ok(inside >= 6 && opened > 0);
  for (const u of s.units) if (u.kind === 'villager' && !s.watch.includes(u.id)) assert.equal(life.at(u.id)!.hidden, false, `villager ${u.id} never came out`);
});

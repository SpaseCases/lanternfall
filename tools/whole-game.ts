// 9k: whole games by the bot mayor, camp to Great Siege (winter of year 4), raids on.
//   node tools/whole-game.ts --seed=3 [--level=normal|easy|hard] [--house=vale] [--no-raids] [--days=48] [--stone=50] --out=<dir>
//     plays one game and writes <dir>/<level>-<house>-<seed>.json (one process a game: run them side by side);
//     --stone: start with that much stone instead (Hard's own 35 can't pay for a hall, so nothing else can be measured)
//   node tools/whole-game.ts --sum=<dir> [--charts=<dir>] [--verbose] [--goods] [--parleys]
//     adds the games up per level and house, and draws each level's curves; --goods: the stores at each year's end, and who built what
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY_TICKS, DAYS_PER_SEASON, GREAT_SIEGE_YEAR, LEVELS, RESOURCES, type Level } from '../src/sim/config.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { foodOf } from '../src/sim/larder.ts';
import type { NobleId } from '../src/sim/noble.ts';
import { seatLevel } from '../src/sim/seat.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';

const arg = (n: string, d = ''): string => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const has = (n: string): boolean => process.argv.includes(`--${n}`);
const YEAR = DAYS_PER_SEASON * 4;
export const GAME_DAYS = GREAT_SIEGE_YEAR * YEAR;

export interface Game {
  seed: number;
  level: Level;
  house: string;
  raidsOn: boolean;
  outcome: string;
  /** The day it ended (0 is the first). */
  day: number;
  /** The day the main building reached each level (-1: never). */
  seat: number[];
  regions: number;
  villagers: number;
  /** One row a day: [day, villagers, soldiers, towers, happiness, food, ...RESOURCES]. */
  curve: number[][];
  /** Each band: the day it came, men, a siege or not, buildings and people lost by the time it was over. */
  raids: { day: number; men: number; siege: boolean; over: boolean; lost: number; people: number }[];
  /** Kinds of building that ever stood, with the most at once; orders the bot sent, by kind. */
  built: Record<string, number>;
  orders: Record<string, number>;
  stats: SimState['stats'];
  secs: number;
}
const COLS = ['villagers', 'soldiers', 'towers', 'happiness', 'food', ...RESOURCES];

export function playGame(seed: number, level: Level, house: string, raidsOn: boolean, days: number, stone = 0): Game {
  const t0 = performance.now();
  const s = createState(seed, { level, ...(house === 'none' ? {} : { noble: house as NobleId }) });
  if (!raidsOn) s.nextRaid = 1e6;
  if (stone) s.stone = stone;
  const seat = [0, -1, -1, -1];
  const [curve, built, orders]: [number[][], Record<string, number>, Record<string, number>] = [[], {}, {}];
  const raids = new Map<number, Game['raids'][number] & { lost0: number; people0: number }>();
  const people = (): number => s.units.filter((u) => u.kind === 'villager' || u.kind === 'soldier').length;
  while (s.tick < days * DAY_TICKS && s.outcome === 'playing') {
    const cmds = s.tick % BOT_EVERY === 0 ? botCommands(s) : [];
    for (const c of cmds) orders[c.t] = (orders[c.t] ?? 0) + 1;
    step(s, cmds);
    if (s.tick % 30 === 0) for (const r of s.raids) {
      let q = raids.get(r.id);
      if (!q) raids.set(r.id, (q = { day: +(s.tick / DAY_TICKS).toFixed(2), men: r.men, siege: !!r.siege, over: false, lost: 0, people: 0, lost0: s.stats.buildingsLost, people0: people() }));
      if (q.over) continue;
      q.lost = s.stats.buildingsLost - q.lost0;
      q.people = Math.max(0, q.people0 - people());
      q.over = r.done;
    }
    if (s.tick % DAY_TICKS) continue;
    const lv = seatLevel(s);
    if (seat[lv] === -1) seat[lv] = s.tick / DAY_TICKS;
    const n: Record<string, number> = {};
    for (const b of s.buildings) if (b.work <= 0) n[b.kind] = (n[b.kind] ?? 0) + 1;
    for (const [k, v] of Object.entries(n)) built[k] = Math.max(built[k] ?? 0, v);
    curve.push([s.tick / DAY_TICKS, villagerCount(s), s.units.filter((u) => u.kind === 'soldier').length, (n.tower ?? 0) + (n.enginetower ?? 0), Math.round(s.mood.score), Math.round(foodOf(s)), ...RESOURCES.map((r) => Math.round(s[r]))]);
  }
  return {
    seed, level, house, raidsOn, outcome: s.outcome, day: +(s.tick / DAY_TICKS).toFixed(2), seat, regions: s.regions.filter((r) => r.claimed).length, villagers: villagerCount(s), curve,
    raids: [...raids.values()].map(({ lost0: _a, people0: _b, ...r }) => r), built, orders, stats: s.stats, secs: Math.round((performance.now() - t0) / 1000),
  };
}

/** Each column's games as thin lines and their mean as a thick one (while more than half still play), day by day. */
function chart(games: Game[], title: string): string {
  const [W, H, PAD, cols] = [230, 110, 34, 5];
  const rows = Math.ceil(COLS.length / cols);
  const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * (W + PAD) + 10}" height="${rows * (H + 52) + 40}" font-family="sans-serif" font-size="11"><rect width="100%" height="100%" fill="#fbfaf7"/><text x="${PAD}" y="22" font-size="15" font-weight="600" fill="#333">${esc(title)}</text>`;
  COLS.forEach((name, k) => {
    const [ox, oy] = [(k % cols) * (W + PAD) + PAD, Math.floor(k / cols) * (H + 52) + 56];
    const max = Math.max(1, ...games.flatMap((g) => g.curve.map((r) => r[k + 1]!)));
    const x = (d: number): string => (ox + (d / GAME_DAYS) * W).toFixed(1);
    const y = (v: number): string => (oy + H - (v / max) * H).toFixed(1);
    svg += `<text x="${ox}" y="${oy - 6}" font-weight="600" fill="#333">${name} (most ${Math.round(max)})</text><line x1="${ox}" y1="${oy + H}" x2="${ox + W}" y2="${oy + H}" stroke="#bbb"/>`;
    for (let yr = 1; yr < GREAT_SIEGE_YEAR; yr++) svg += `<line x1="${x(yr * YEAR)}" y1="${oy}" x2="${x(yr * YEAR)}" y2="${oy + H}" stroke="#e4e1da"/>`;
    for (const g of games) svg += `<polyline points="${g.curve.map((r) => `${x(r[0]!)},${y(r[k + 1]!)}`).join(' ')}" fill="none" stroke="#7aa6c2" stroke-opacity="0.45"/>`;
    const mean: string[] = [];
    for (let d = 1; d <= GAME_DAYS; d++) {
      const at = games.map((g) => g.curve[d - 1]).filter((r) => r !== undefined);
      if (at.length * 2 > games.length) mean.push(`${x(d)},${y(at.reduce((a, r) => a + r[k + 1]!, 0) / at.length)}`);
    }
    svg += `<polyline points="${mean.join(' ')}" fill="none" stroke="#1f4e79" stroke-width="2"/>`;
  });
  return `${svg}</svg>`;
}

const mean = (l: number[]): number => (l.length ? l.reduce((a, v) => a + v, 0) / l.length : NaN);
function sum(dir: string): void {
  const games = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Game);
  const key = (g: Game): string => `${g.level}${g.raidsOn ? '' : ' (no raids)'}${g.house === 'none' ? '' : ` ${g.house}`}`;
  for (const k of [...new Set(games.map(key))].sort()) {
    const l = games.filter((g) => key(g) === k).sort((a, b) => a.seed - b.seed);
    const at = (d: number, c: number): number => mean(l.map((g) => g.curve[d - 1]?.[c]).filter((v) => v !== undefined));
    const won = l.filter((g) => (g.raidsOn ? g.outcome === 'won' : g.outcome !== 'lost')).length;
    console.log(`\n== ${k}: ${l.length} games, ${won} ${l[0]!.raidsOn ? 'won' : 'still standing'} (${Math.round((won / l.length) * 100)}%)`);
    console.log(`   lost on day: ${l.filter((g) => g.outcome === 'lost').map((g) => Math.floor(g.day) + 1).sort((a, b) => a - b).join(' ') || 'none'}; not over: ${l.filter((g) => g.outcome === 'playing').length}`);
    console.log(`   people at the end of years 1 to 4: ${[1, 2, 3, 4].map((y) => at(Math.min(y * YEAR, GAME_DAYS - (y === 4 ? 3 : 0)), 1).toFixed(0)).join(' / ')}; happiness ${[1, 2, 3].map((y) => at(y * YEAR, 4).toFixed(0)).join(' / ')}; soldiers ${[1, 2, 3].map((y) => at(y * YEAR, 2).toFixed(0)).join(' / ')}; hungry mornings ${mean(l.map((g) => g.stats.hungryMornings)).toFixed(0)}, left ${mean(l.map((g) => g.stats.villagersLeft)).toFixed(1)}`);
    console.log(`   hall / manor / keep: ${[1, 2, 3].map((v) => { const d = l.map((g) => g.seat[v]!).filter((x) => x >= 0); return d.length ? `${d.length} by day ${mean(d).toFixed(0)}` : 'never'; }).join(', ')}; regions ${mean(l.map((g) => g.regions)).toFixed(1)}`);
    if (has('parleys') && l[0]!.raidsOn) {
      // 9l: warlords' cards a game by answer (0 is the first, usually paying), and the bands that came (not the sieges) with what each cost.
      const tally: Record<string, number> = {};
      for (const g of l) for (const [k2, n] of Object.entries(g.stats.town)) if (/^(demand|threat|truce) /.test(k2)) tally[k2] = (tally[k2] ?? 0) + n / l.length;
      console.log(`   parleys a game: ${Object.keys(tally).sort().map((k2) => `${k2}: ${tally[k2]!.toFixed(1)}`).join(', ') || 'none'}`);
      for (const y of [1, 2, 3, 4]) {
        const r = l.flatMap((g) => g.raids.filter((q) => Math.floor(q.day / YEAR) === y - 1));
        const part = (list: typeof r): string => (list.length ? `${(list.length / l.length).toFixed(1)} a game of ${mean(list.map((q) => q.men)).toFixed(0)} men, costing ${mean(list.map((q) => q.lost)).toFixed(1)} buildings and ${mean(list.map((q) => q.people)).toFixed(1)} people` : 'none');
        console.log(`   year ${y}: raids ${part(r.filter((q) => !q.siege))}; sieges ${part(r.filter((q) => q.siege))}`);
      }
    }
    if (has('goods')) {
      // 9l: what lies in the stores at the end of each year (games still going), and in how many towns each building ever stood.
      const rows = ['wood', 'stone', 'gold', 'ale', 'barley', 'ore', 'coal', 'copper', 'goldore', 'iron', 'steel', 'weapons', 'steelarms', 'wares', 'cloth'];
      console.log(`   in store, years 1 to 4: ${rows.map((r) => `${r} ${[1, 2, 3, 4].map((y) => at(Math.min(y * YEAR, GAME_DAYS - (y === 4 ? 3 : 0)), COLS.indexOf(r) + 1).toFixed(0)).join('/')}`).join(', ')}`);
      const kinds = ['quarry', 'mine', 'smelter', 'smithy', 'forge', 'coppersmith', 'mint', 'brewery', 'tavern', 'market', 'tradepost', 'barracks', 'stable', 'builder', 'church'];
      console.log(`   towns that had one: ${kinds.map((k2) => `${k2} ${l.filter((g) => g.built[k2]).length}`).join(', ')}; hired ${mean(l.map((g) => g.orders.hire ?? 0)).toFixed(1)}, squads raised ${mean(l.map((g) => g.orders.recruit ?? 0)).toFixed(1)}`);
    }
    if (has('verbose')) for (const g of l) console.log(`   seed ${g.seed}: ${g.outcome} day ${Math.floor(g.day) + 1}, ${g.villagers} people, seat ${g.seat.slice(1).join('/')}, raids ${g.raids.map((r) => `${r.siege ? 'S' : ''}${r.men}${r.lost ? `-${r.lost}b` : ''}${r.people ? `-${r.people}p` : ''}`).join(' ')} (${g.secs} s)`);
  }
  if (arg('charts')) {
    mkdirSync(arg('charts'), { recursive: true });
    for (const level of Object.keys(LEVELS) as Level[]) {
      const l = games.filter((g) => g.level === level && g.house === 'none' && g.raidsOn);
      if (l.length) writeFileSync(join(arg('charts'), `curves-${level}.svg`), chart(l, `Lanternfall, ${level}: ${l.length} bot games to the end of year ${GREAT_SIEGE_YEAR}, raids on`));
    }
  }
}

if (import.meta.main) {
  if (arg('sum')) sum(arg('sum'));
  else {
    const [level, house, seed] = [arg('level', 'normal') as Level, arg('house', 'none'), Number(arg('seed', '1'))];
    const g = playGame(seed, level, house, !has('no-raids'), Number(arg('days', String(GAME_DAYS))), Number(arg('stone', '0')));
    mkdirSync(arg('out', '.'), { recursive: true });
    writeFileSync(join(arg('out', '.'), `${level}${g.raidsOn ? '' : '-calm'}-${house}-${seed}.json`), JSON.stringify(g));
    console.log(`${level} ${house} seed ${seed}: ${g.outcome} on day ${Math.floor(g.day) + 1}, ${g.villagers} people, ${g.secs} s`);
  }
}

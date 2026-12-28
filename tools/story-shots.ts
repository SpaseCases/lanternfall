// 35: the pages of the town's story for made-up towns, without the game: one sheet, by a headless Chrome of its own (4 s).
// node tools/story-shots.ts <out.png> [towns, e.g. won,lost,quiet,fled]

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DAY_TICKS } from '../src/sim/config.ts';
import { keepOf } from '../src/sim/grid.ts';
import { HOUSE_CREST } from '../src/sim/noble.ts';
import { createState } from '../src/sim/state.ts';
import { claimStartPair } from '../src/sim/territory.ts';
import type { SimState, StoryNight } from '../src/sim/types.ts';
import { storyPicture } from '../src/ui/storyArt.ts';
import { storyPages } from '../src/ui/storyWords.ts';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const night = (o: Partial<StoryNight>): StoryNight => ({ tick: 23 * DAY_TICKS, night: true, hit: true, lord: '', edge: 1, band: 20, size: 24, siege: 0, great: false, people: 0, taken: 0, soldiers: 0, buildings: 0, burnt: 0, walls: 0, gate: -1, kills: 0, fell: false, ...o });
function town(day: number, level: number, f: (s: SimState) => void): SimState {
  const s = createState(5);
  claimStartPair(s);
  s.tick = day * DAY_TICKS;
  keepOf(s)!.grade = level;
  keepOf(s)!.work = 0;
  f(s);
  return s;
}
const TOWNS = {
  won: () => town(46, 3, (s) => {
    Object.assign(s, { outcome: 'won' });
    s.story.won = s.tick; s.stats.raidsSurvived = 11; s.general.kills = 43; s.story.general = { fights: 7, fell: 1 };
    s.story.worst = night({ lord: 'hammer', gate: 1, buildings: 4, burnt: 4, people: 11, kills: 9 });
    s.warlords.find((w) => w.id === 'rider')!.beaten = true; s.warlords.find((w) => w.id === 'hammer')!.at = 'held';
    s.story.lords.forEach((l) => Object.assign(l, l.id === 'hammer' ? { came: 3, taken: 1 } : l.id === 'widow' ? { came: 2 } : l.id === 'rider' ? { came: 1 } : {}));
  }),
  lost: () => town(28, 2, (s) => {
    Object.assign(s, { outcome: 'lost' });
    s.general.kills = 8; s.general.weapon = 'axe'; s.story.general = { fights: 2, fell: 0 };
    s.story.worst = night({ tick: 18 * DAY_TICKS, night: false, lord: 'widow', soldiers: 3, buildings: 1, burnt: 1, fell: true }); s.story.now = night({ lord: 'rider' });
    s.story.lords.forEach((l) => Object.assign(l, l.id === 'widow' ? { came: 2, taken: 1, escaped: 1 } : l.id === 'rider' ? { came: 2 } : {}));
  }),
  quiet: () => town(5, 0, (s) => { Object.assign(s, { outcome: 'lost' }); s.story.now = night({}); }),
  fled: () => town(22, 1, (s) => {
    Object.assign(s, { outcome: 'lost' });
    s.story.worst = night({ tick: 4 * DAY_TICKS, lord: 'hammer', size: 9 }); s.story.now = night({ siege: 2 }); s.general.captive = { region: -1, since: 0, way: null }; s.story.general.fell = 1;
    s.story.lords.forEach((l) => Object.assign(l, l.id === 'hammer' ? { came: 1 } : {}));
  }),
};
const out = resolve(process.argv[2] ?? 'story.png');
const which = (process.argv[3]?.split(',') ?? ['won', 'lost']) as (keyof typeof TOWNS)[];
const work = mkdtempSync(join(tmpdir(), 'story-'));
const page = join(work, 'page.html');
const columns = which.map((k, i) => {
  const s = TOWNS[k](), crest = Object.values(HOUSE_CREST)[(i * 2 + 2) % 6]!;
  return `<div>${storyPages(s, i % 2 ? 'Stonebrook' : 'Oakford').map((p) => `<img src="data:image/svg+xml,${encodeURIComponent(storyPicture(p.id, s, crest)).replace(/'/g, '%27')}"><b>${p.title}</b><p>${p.text}</p>`).join('')}</div>`;
});
const [w, h] = [which.length * 800, 2320];
writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#edd79c;width:${w}px;display:grid;grid-template-columns:repeat(${which.length},1fr);font:16px Georgia}img{width:780px;display:block}div{padding:10px}p{margin:2px 0 14px;height:44px}</style>${columns.join('')}`);
execFileSync(CHROME, ['--headless=new', `--user-data-dir=${join(work, 'profile')}`, '--no-first-run', '--hide-scrollbars', `--window-size=${w},${h}`, '--virtual-time-budget=4000', `--screenshot=${out}`, pathToFileURL(page).href], { timeout: 60_000, stdio: 'ignore' });
console.log(out);

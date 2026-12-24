// 9h: the weather sign by the clock: what it's like now, what today still brings, and tomorrow.

import { DAY_TICKS, TICK_HZ, WEATHER } from '../sim/config.ts';
import { dayIndex, hourOf } from '../sim/clock.ts';
import type { SimState, Weather } from '../sim/types.ts';
import { forecast, soaked, weatherNow } from '../sim/weather.ts';

const NAME: Record<Weather, string> = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', storm: 'Storm', snow: 'Snow', blizzard: 'Heavy snow' };
// \uFE0E asks for the plain sign, not the coloured emoji.
const SIGN: Record<Weather, string> = { clear: '\u2600\uFE0E', cloudy: '\u2601\uFE0E', rain: '\u2602\uFE0E', storm: '\u26A1\uFE0E', snow: '\u2744\uFE0E', blizzard: '\u2744\uFE0E' };
const pct = (k: number): string => `${Math.round(Math.abs(1 - k) * 100)}%`;
const DOES: Record<Weather, string> = {
  clear: '',
  cloudy: '',
  rain: `Rain puts out fires, and crops grow ${pct(WEATHER.crops)} faster on wet ground.`,
  storm: `A storm shortens everyone's shooting range by ${pct(WEATHER.range)}, except at someone who stands and fights. Its lightning can start fires; its rain puts most of them out.`,
  snow: 'Light snow: only for the look of it.',
  blizzard: `Heavy snow slows everyone by ${pct(WEATHER.pace)}, raiders too.`,
};

/** The sign's text and its tooltip; null when there is no weather (scripted towns). */
export function weatherSign(s: SimState): { text: string; tip: string } | null {
  if (!s.territory && !s.weather) return null;
  const now = weatherNow(s);
  const day = dayIndex(s.tick);
  const today = forecast(s, day);
  const next = forecast(s, day + 1);
  const tips = [DOES[now]];
  let text = `${SIGN[now]} ${NAME[now]}`;
  if (today && today.kind !== 'cloudy' && today.kind !== 'clear' && s.tick < today.from) {
    text += `, ${NAME[today.kind].toLowerCase()} from ${Math.floor(hourOf(today.from))}:00`;
    tips.push(DOES[today.kind]);
  }
  if (next) {
    text += ` \u00B7 tomorrow ${SIGN[next.kind]} ${NAME[next.kind].toLowerCase()}`;
    if (next.kind !== now) tips.push(DOES[next.kind]);
  }
  if (now !== 'rain' && now !== 'storm' && soaked(s)) tips.unshift(`The ground is still wet: crops grow ${pct(WEATHER.crops)} faster.`);
  return { text, tip: [...new Set(tips.filter(Boolean))].join('\n') || `Fair weather. Rain, storms and snow last a few hours of the day (a day is ${Math.round(DAY_TICKS / TICK_HZ / 60)} minutes).` };
}

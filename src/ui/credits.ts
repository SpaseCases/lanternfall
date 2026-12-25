// 14: the credits, opened from the title screen: a short list, by the owner's choice (2026-12-24). Every asset
// in the game is CC0 and asks for no credit; `CREDITS.md` has them all.

import { el } from './housePicker.ts';
import { VERSION } from './version.ts';

const CREDITS: [string, string][] = [
  ['Made by', 'Case and Claude'],
  ['Music', 'RandomMind'],
  ['Character rigging and animals', 'Quaternius'],
];

export function creditsPage(): HTMLElement {
  return el('div', 'credits', '',
    el('dl', '', '', ...CREDITS.flatMap(([what, who]) => [el('dt', '', what), el('dd', '', who)])),
    el('p', 'sub', `Lanternfall ${VERSION}`));
}

// M10a: the help, on the sheet of the title screen or the pause menu: a list of pages, then one of them.

import { el } from './housePicker.ts';
import { TOPICS, type Topic } from './helpWords.ts';
import type { Sheet } from './pauseMenu.ts';
import type { SettingsHooks } from './settingsPages.ts';

function body(t: Topic, pad: boolean): HTMLElement {
  const page = el('div', 'scroll help');
  page.tabIndex = 0; // the arrows scroll it
  for (const part of t.parts(pad)) {
    page.append(el('h2', '', part.head));
    for (const line of part.lines ?? []) page.append(el('p', '', line));
    if (part.rows) page.append(el('dl', 'ways', '', ...part.rows.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)])));
  }
  return page;
}

export function showHelp(sheet: Sheet, h: SettingsHooks, back: () => void): void {
  const list = (): void => sheet.page('Help', el('div', 'topics', '', ...TOPICS.map((t) => {
    const b = el('button', '', t.title);
    b.type = 'button';
    b.addEventListener('click', () => sheet.page(t.title, body(t, h.settings.pointer === 'trackpad'), list));
    return b;
  })), back);
  list();
}

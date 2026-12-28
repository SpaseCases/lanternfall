// M10: a sheet of paper over everything, with one page at a time: `mountSheet` for any set of pages (the
// title screen's too), and the pause menu made of it. The game waits while the pause menu is up.

import { showHelp } from './helpPage.ts';
import { controlsPage, settingsPage, type SettingsHooks } from './settingsPages.ts';
import { el } from './housePicker.ts';

export interface Entry { label: string; go(): void; main?: boolean }
export interface Sheet {
  /** A short list of buttons under a title; `back` is what Escape does. */
  list(title: string, sub: string, entries: Entry[], back?: () => void, foot?: string): void;
  /** A wide page with one way back. */
  page(title: string, body: HTMLElement, back: () => void): void;
  /** A line under the buttons. */
  say(words: string): void;
  close(): void;
}

export function mountSheet(root: HTMLElement, cls = ''): Sheet {
  const back = el('div', `menu-back ${cls}`);
  back.hidden = true;
  root.append(back);
  let onBack: (() => void) | undefined;
  const say = el('p', 'say');
  say.setAttribute('role', 'status');
  back.addEventListener('keydown', (e) => {
    e.stopPropagation(); // the game's keys rest
    if (e.key === 'Escape' && !e.repeat) onBack?.();
  });
  const show = (kind: string, title: string, inside: HTMLElement[], goBack?: () => void): void => {
    onBack = goBack;
    say.textContent = '';
    const h = el('h1', '', title);
    h.tabIndex = -1;
    const box = el('div', `sheet menu ${kind}`, '', h, ...inside);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);
    back.replaceChildren(box);
    back.hidden = false;
    // Nothing behind it can be reached with Tab.
    for (const c of root.children) if (c !== back && c instanceof HTMLElement) c.inert = true;
    h.focus();
  };
  const press = ({ label, go, main }: Entry): HTMLButtonElement => {
    const b = el('button', main ? 'main' : '', label);
    b.type = 'button';
    b.addEventListener('click', go);
    return b;
  };
  return {
    list: (title, sub, entries, goBack, foot) => show('', title, [el('p', 'sub', sub), el('div', 'stack', '', ...entries.map(press)), say, ...(foot ? [el('p', 'sub credit', foot)] : [])], goBack),
    page: (title, body, goBack) => show('wide', title, [body, el('div', 'foot', '', press({ label: 'Back', go: goBack }))], goBack),
    say: (words) => { say.textContent = words; },
    close() {
      back.hidden = true;
      back.replaceChildren();
      onBack = undefined;
      for (const c of root.children) if (c instanceof HTMLElement) c.inert = false;
    },
  };
}

export interface PauseMenu {
  readonly open: boolean;
  show(): void;
  hide(): void;
}

export function mountPauseMenu(root: HTMLElement, h: SettingsHooks & {
  name: string;
  paused(): boolean;
  setPaused(on: boolean): void;
  /** Saves now; null when this town is never saved. */
  save: (() => Promise<boolean>) | null;
  /** 26: returns the file's name. */
  toFile(): string;
  leave(): void;
}): PauseMenu {
  const sheet = mountSheet(root);
  let open = false;
  let wasPaused = false;
  const hide = (): void => {
    if (!open) return;
    open = false;
    sheet.close();
    h.setPaused(wasPaused);
  };
  const first = (): void => sheet.list(h.name || 'Lanternfall', 'The town waits for you', [
    { label: 'Play on', go: hide, main: true },
    ...(h.save ? [{ label: 'Save now', go: () => void h.save!().then((ok) => sheet.say(ok ? 'Saved.' : 'This town could not be saved.')) }] : []),
    { label: 'Save to a file', go: () => sheet.say(`Saved as ${h.toFile()}.`) },
    { label: 'Settings', go: () => sheet.page('Settings', settingsPage(h), first) },
    { label: 'Controls', go: () => sheet.page('Controls', controlsPage(h), first) },
    { label: 'Help', go: () => showHelp(sheet, h, first) },
    { label: h.save ? 'Save and leave' : 'Leave', go: h.leave },
  ], hide);
  return {
    get open() { return open; },
    show() {
      if (open) return;
      open = true;
      wasPaused = h.paused();
      h.setPaused(true);
      first();
    },
    hide,
  };
}

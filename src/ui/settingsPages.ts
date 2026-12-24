// M10: the settings and the controls, as pages for a sheet of paper: the title screen and the pause menu
// show the same two. They write the settings and say which one changed; the caller saves and applies it.

import type { Settings } from '../core/settings.ts';
import { ACTIONS, boundTo, key, keyLabel, keyTaken, rebind, useBinds, type Action } from '../game/binds.ts';
import type { ScrollMode } from '../game/wheel.ts';
import type { Quality } from '../render/quality.ts';
import { el } from './housePicker.ts';

export interface SettingsHooks {
  settings: Settings;
  /** A setting has a new value: save it, and draw or play by it. */
  changed(what: keyof Settings): void;
}

const button = (text: string, go: () => void, cls = ''): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', go);
  return b;
};

/** A row of choices, one of them picked; `why` says what the picked one does. */
function choice<K extends keyof Settings>(h: SettingsHooks, what: K, name: string, all: readonly (readonly [Settings[K], string])[], why: string | ((v: Settings[K]) => string) = '', after?: () => void): HTMLElement {
  const picks = el('div', 'picks');
  picks.setAttribute('role', 'group');
  picks.setAttribute('aria-label', name);
  const note = el('div', 'why');
  const bs = all.map(([v, label]) => {
    const b = button(label, () => {
      h.settings[what] = v;
      h.changed(what);
      mark();
      after?.();
    });
    picks.append(b);
    return b;
  });
  const mark = (): void => {
    bs.forEach((b, i) => b.setAttribute('aria-pressed', String(all[i]![0] === h.settings[what])));
    note.textContent = typeof why === 'string' ? why : why(h.settings[what]);
  };
  mark();
  return el('div', 'set', '', el('div', 'name', name), picks, note);
}
const ON_OFF = [[true, 'On'], [false, 'Off']] as const;

const QUALITY_SAYS: Record<Quality, string> = {
  low: 'Fastest: no grass, flowers or forest floor, simpler trees that stand still.',
  medium: 'Less grass and fewer flowers than High.',
  high: 'Everything: full grass, flowers, ferns and the forest floor.',
};

export function settingsPage(h: SettingsHooks): HTMLElement {
  const speed = el('input');
  speed.type = 'range';
  Object.assign(speed, { min: '0.25', max: '3', step: '0.05', value: String(h.settings.cameraSpeed) });
  speed.setAttribute('aria-label', 'Camera speed');
  const now = el('span', '', '');
  const says = (): void => { now.textContent = `${Math.round(h.settings.cameraSpeed * 100)}%`; };
  speed.addEventListener('input', () => {
    h.settings.cameraSpeed = Number(speed.value);
    says();
    h.changed('cameraSpeed');
  });
  says();
  return el('div', 'scroll', '',
    el('h2', '', 'Graphics'),
    choice(h, 'quality', 'Detail', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], (q) => QUALITY_SAYS[q]),
    choice(h, 'pixels', 'Pixel look', ON_OFF, (on) => (on ? 'The world is drawn in big pixels.' : 'The plain models, sharp. The graphics chip draws four times the pixels: turn this back on if the game stutters.')),
    choice(h, 'weather', 'Weather', ON_OFF, (on) => (on ? '' : 'Clear skies. Rain and snow still count; the sign by the clock tells you.')),
    choice(h, 'alwaysDay', 'Always daylight', ON_OFF, (on) => (on ? 'Night still counts: towers and archers need light.' : '')),
    choice(h, 'blood', 'Blood', ON_OFF),
    el('h2', '', 'View and help'),
    el('div', 'set', '', el('div', 'name', 'Camera speed'), el('div', 'picks', '', speed, now)),
    choice(h, 'invertOrbit', 'Turning the view', [[false, 'Usual'], [true, 'Reversed']]),
    choice(h, 'hints', 'Hints', ON_OFF, 'Turning them on again starts them from the first.'),
    choice(h, 'showFps', 'Frame rate', ON_OFF, 'A small readout in the corner.'));
}

/** What the mouse or the trackpad does, by the keys as they are now. */
const ways = (pad: boolean): [string, string][] => {
  const k = (id: string): string => key(id) || '(no key)';
  return pad
    ? [
        ['Move the view', `Slide two fingers, or ${k('up')} ${k('left')} ${k('down')} ${k('right')}`],
        ['Zoom', 'Pinch'],
        ['Turn the view', `${k('turnLeft')} and ${k('turnRight')}, or hold ${k('turnDrag')} and drag`],
        ['Choose squads', 'Click a soldier, or drag a box round them'],
        ['Send squads', `${k('order')}, then click. Drag to lay their line; click raiders to attack`],
        ['As the general', `Click or ${k('strike')} to strike, hold ${k('block')} to block`],
      ]
    : [
        ['Move the view', `${k('up')} ${k('left')} ${k('down')} ${k('right')} or the arrows`],
        ['Zoom', 'The wheel'],
        ['Turn the view', `Drag with the right button, or ${k('turnLeft')} and ${k('turnRight')}`],
        ['Choose squads', 'Click a soldier, or drag a box round them'],
        ['Send squads', 'Right-click. Right-drag to lay their line; right-click raiders to attack'],
        ['As the general', 'Left button strikes, right button blocks'],
      ];
};

export function controlsPage(h: SettingsHooks): HTMLElement {
  const page = el('div', 'scroll');
  const say = el('p', 'say');
  say.setAttribute('role', 'status');
  /** Lets go of the key being waited for. */
  let stop = (): void => {};

  const keep = (keys: Settings['keys']): void => {
    h.settings.keys = keys;
    useBinds(keys);
    h.changed('keys');
  };
  function keyRow(a: Action): HTMLElement {
    const b = button(keyLabel(boundTo(h.settings.keys, a)) || 'none', () => {
      stop();
      b.textContent = 'press a key';
      b.classList.add('waiting');
      say.textContent = `A new key for “${a.name}”. Esc leaves it as it was, Backspace takes its key away.`;
      const got = (e: KeyboardEvent): void => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const code = e.code === 'Backspace' ? '' : e.code;
        if (e.code !== 'Escape') {
          const no = code && keyTaken(a, code);
          if (no) return void (say.textContent = no);
          const before = h.settings.keys;
          const next = rebind(before, a.id, code);
          const other = ACTIONS.find((x) => x !== a && boundTo(before, x) !== boundTo(next, x));
          keep(next);
          stop();
          draw();
          say.textContent = other ? `“${other.name}” had that key: it now has ${keyLabel(boundTo(next, other)) || 'none'}.` : '';
          page.querySelector<HTMLElement>(`[data-id="${a.id}"]`)?.focus({ preventScroll: true });
          return;
        }
        stop();
      };
      const away = (): void => stop();
      window.addEventListener('keydown', got, true);
      b.addEventListener('blur', away);
      stop = () => {
        stop = () => {};
        window.removeEventListener('keydown', got, true);
        b.removeEventListener('blur', away);
        b.classList.remove('waiting');
        b.textContent = keyLabel(boundTo(h.settings.keys, a)) || 'none';
        say.textContent = '';
      };
      b.focus();
    });
    b.dataset.id = a.id;
    b.setAttribute('aria-label', `${a.name}: ${b.textContent}`);
    return el('div', '', '', el('span', '', a.name), b);
  }

  function draw(): void {
    const at = page.scrollTop;
    const pad = h.settings.pointer === 'trackpad';
    const list = el('dl', 'ways');
    for (const [what, how] of ways(pad)) list.append(el('dt', '', what), el('dd', '', how));
    const groups = (['Both views', 'Overhead', 'As the general', 'Building'] as const).flatMap((g) => [el('h2', '', `Keys: ${g.toLowerCase()}`), el('div', 'keys', '', ...ACTIONS.filter((a) => a.group === g).map(keyRow))]);
    page.replaceChildren(
      el('h2', '', 'Mouse or trackpad'),
      choice(h, 'pointer', 'I play with', [['mouse', 'A mouse'], ['trackpad', 'A trackpad']], pad ? 'Nothing needs a right click.' : '', () => {
        // Two fingers slide the view on a trackpad; with a mouse the game goes by what it sees.
        h.settings.scrollMode = h.settings.pointer === 'trackpad' ? 'pan' : 'auto';
        h.changed('scrollMode');
        draw();
      }),
      choice(h, 'scrollMode', 'Scrolling', [['auto', 'By itself'], ['pan', 'Moves the view'], ['zoom', 'Zooms']] as [ScrollMode, string][], (m) => (m === 'auto' ? 'A wheel zooms; two fingers move the view.' : '')),
      list,
      ...groups,
      el('p', 'why', 'These stay as they are: Esc, the arrows, Shift, 1 to 6 for the general’s weapons, and Shift with H, L, B, C or V for a squad’s tactics.'),
      button('Put all keys back', () => { stop(); keep({}); draw(); }),
    );
    page.scrollTop = at;
  }
  draw();
  const whole = el('div', 'controls', '', page, say);
  return whole;
}

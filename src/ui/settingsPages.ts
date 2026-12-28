// M10: the settings and the controls, as pages for a sheet of paper: the title screen and the pause menu
// show the same two. They write the settings and say which one changed; the caller saves and applies it.

import { eraseAll } from '../core/saveStore.ts';
import { ways } from './helpWords.ts';
import type { Settings } from '../core/settings.ts';
import { ACTIONS, boundTo, keyLabel, keyTaken, rebind, useBinds, type Action } from '../game/binds.ts';
import type { ScrollMode } from '../game/wheel.ts';
import { LIGHT_PICKS, PLANT_PICKS, SHADOW_PICKS, type Picks, type Quality } from '../render/quality.ts';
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

const QUALITY_SAYS: Record<Quality | 'auto', string> = {
  auto: 'Picks the level by how smoothly the game runs, and changes it when that changes.',
  low: 'Fastest: no grass, flowers or forest floor, simpler trees that stand still.',
  medium: 'Less grass and fewer flowers than High.',
  high: 'Everything: full grass, flowers, ferns and the forest floor.',
};

/** A slider with its value beside it, in percent. */
function slider(h: SettingsHooks, what: 'cameraSpeed' | 'music' | 'effects' | 'nature', name: string, min: number, max: number, why = ''): HTMLElement {
  const bar = el('input');
  bar.type = 'range';
  Object.assign(bar, { min: String(min), max: String(max), step: '0.05', value: String(h.settings[what]) });
  bar.setAttribute('aria-label', name);
  const now = el('span', '', '');
  const says = (): void => {
    now.textContent = `${Math.round(h.settings[what] * 100)}%`;
    bar.style.setProperty('--lit', String((h.settings[what] - min) / (max - min))); // M21: the lit part of the line
  };
  bar.addEventListener('input', () => {
    h.settings[what] = Number(bar.value);
    says();
    h.changed(what);
  });
  says();
  return el('div', 'set', '', el('div', 'name', name), el('div', 'picks', '', bar, now), ...(why ? [el('div', 'why', why)] : []));
}

const SAME = 'Goes up and down with Detail.';
const SHADOWS_SAY: Record<Picks['shadows'], string> = {
  detail: SAME,
  off: 'No shadows from sun or moon. The town looks flatter.',
  low: 'Soft, rough edges.',
  medium: 'Clearer edges.',
  high: 'The sharpest edges.',
};
const PLANTS_SAY: Record<Picks['plants'], string> = {
  detail: SAME,
  low: 'No grass, flowers or forest floor; simpler trees; no breeze.',
  medium: 'About half the grass and flowers; leaves and flags move.',
  high: 'All the grass and flowers, and full trees further away.',
};
const LIGHTS_SAY: Record<Picks['lights'], string> = {
  detail: SAME,
  off: 'Lamps only glow on the ground. No mist, soft shading or glow round fires.',
  low: '',
  medium: 'Lamplight on walls, mist, soft shading and glow round fires.',
  high: 'More lamplight, sun shafts and mirrored water.',
};
const PICK_NAMES = { detail: 'Same as Detail', off: 'Off', low: 'Low', medium: 'Medium', high: 'High' } as const;
const named = <P extends keyof typeof PICK_NAMES>(all: P[]): [P, string][] => all.map((p) => [p, PICK_NAMES[p]]);
/** 12b: wipes every town and setting, after asking, and starts the game as a first visit. */
function startOver(): HTMLElement {
  const picks = el('div', 'picks');
  const note = el('div', 'why');
  note.setAttribute('role', 'status');
  const first = (): void => {
    picks.replaceChildren(button('Erase everything', sure));
    note.textContent = 'Every town and setting, and the opening plays again.';
  };
  const sure = (): void => {
    const yes = button('Yes, erase it all', () => {
      yes.disabled = true;
      eraseAll().then(() => window.location.replace(window.location.pathname), () => { note.textContent = 'This browser wouldn’t erase it. Close the game’s other tabs and try again.'; });
    });
    picks.replaceChildren(yes, button('Keep it', first));
    note.textContent = 'This can’t be undone. Your saved towns are gone for good.';
  };
  first();
  return el('div', 'set', '', el('div', 'name', 'Start over'), picks, note);
}

export function settingsPage(h: SettingsHooks): HTMLElement {
  return el('div', 'scroll', '',
    el('h2', '', 'Graphics'),
    choice(h, 'quality', 'Detail', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], (q) => QUALITY_SAYS[q]),
    choice(h, 'shadows', 'Shadows', named(SHADOW_PICKS), (p) => SHADOWS_SAY[p]),
    choice(h, 'plants', 'Grass and trees', named(PLANT_PICKS), (p) => PLANTS_SAY[p]),
    choice(h, 'lights', 'Light effects', named(LIGHT_PICKS), (p) => LIGHTS_SAY[p]),
    choice(h, 'pixels', 'Pixel look', ON_OFF, (on) => (on ? 'The world is drawn in big pixels.' : 'The plain models, sharp. The graphics chip draws four times the pixels: turn this back on if the game stutters.')),
    choice(h, 'weather', 'Weather', ON_OFF, (on) => (on ? '' : 'Clear skies. Rain and snow still count; the sign by the clock tells you.')),
    choice(h, 'alwaysDay', 'Always daylight', ON_OFF, (on) => (on ? 'Night still counts: towers and archers need light.' : '')),
    choice(h, 'blood', 'Blood', ON_OFF),
    el('h2', '', 'Sound'),
    slider(h, 'music', 'Music', 0, 1),
    slider(h, 'effects', 'Battle and town', 0, 1, 'Horns, fighting, building and people.'),
    slider(h, 'nature', 'Nature', 0, 1, 'Wind, water, weather and birds.'),
    el('h2', '', 'View and help'),
    slider(h, 'cameraSpeed', 'Camera speed', 0.25, 3),
    choice(h, 'invertOrbit', 'Turning the view', [[false, 'Usual'], [true, 'Reversed']]),
    choice(h, 'slowForRaids', 'Slow down for raids', ON_OFF, (on) => (on ? 'Drops to 1× when raiders are first seen, and when they reach your main building.' : 'The speed stays as you set it.')),
    choice(h, 'hints', 'Hints', ON_OFF, 'Turning them on again starts them from the first.'),
    choice(h, 'showFps', 'Frame rate', ON_OFF, 'A small readout in the corner.'),
    startOver());
}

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
      const none = a.code === 'Backspace' ? 'Delete' : 'Backspace'; // 24: going home may have Backspace itself
      say.textContent = `A new key for “${a.name}”. Esc leaves it as it was, ${keyLabel(none)} takes its key away.`;
      const got = (e: KeyboardEvent): void => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const code = e.code === none ? '' : e.code;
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

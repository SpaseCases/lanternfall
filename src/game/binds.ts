// M10: the keys the player can change. The game's code goes on asking for the usual key codes ("is KeyW
// down?"); this translates the key that was pressed into the usual one for what it now does, so nothing but
// the labels and the controls page knows about changed keys. Pure but for the one live set (`useBinds`).

import { TOOL_KEYS, TOOL_NAMES, TOOLS, type Tool } from '../data/tools.ts';

/** Where an action works: overhead, in the general's eyes, or both. The same key may do one thing in each. */
export type Place = 'over' | 'general' | 'both';
export interface Action {
  id: string;
  name: string;
  group: 'Both views' | 'Overhead' | 'As the general' | 'Building';
  place: Place;
  /** The usual key's code, which is also what the game's code asks for; `tool:…` for a tool with no usual key. */
  code: string;
}
const act = (group: Action['group'], place: Place, rows: [id: string, name: string, code: string][]): Action[] => rows.map(([id, name, code]) => ({ id, name, group, place, code }));

export const ACTIONS: readonly Action[] = [
  ...act('Both views', 'both', [
    ['up', 'Forward', 'KeyW'], ['down', 'Back', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'],
    ['pause', 'Pause', 'Space'], ['general', 'Take or leave the general', 'KeyF'],
  ]),
  ...act('Overhead', 'over', [
    ['turnLeft', 'Turn the view left', 'KeyQ'], ['turnRight', 'Turn the view right', 'KeyE'], ['turnDrag', 'Hold and left-drag to turn the view', 'AltLeft'],
    ['order', 'Send squads: then left-click or left-drag', 'KeyM'], ['raiders', 'Look at the raiders', 'KeyN'], ['home', 'Go to the main building and back', 'Backspace'], ['turnBuilding', 'Turn the building', 'KeyZ'],
    ['faster', 'Faster', 'Equal'], ['slower', 'Slower', 'Minus'],
  ]),
  ...act('As the general', 'general', [
    ['strike', 'Strike or shoot', 'KeyG'], ['block', 'Hold to block', 'KeyR'], ['use', 'Use, pick up, mount', 'KeyE'], ['swap', 'Last weapon', 'KeyQ'], ['torch', 'Torch', 'KeyT'],
    ['follow', 'Squads follow me', 'KeyC'], ['charge', 'Squads charge', 'KeyV'], ['hold', 'Squads hold', 'KeyX'], ['answer', 'Answer a waiting card', 'KeyB'], ['face', 'Turn to the raiders', 'KeyN'],
  ]),
  ...TOOLS.map((t): Action => ({ id: `tool:${t}`, name: TOOL_NAMES[t], group: 'Building', place: 'over', code: TOOL_KEYS[t] ?? `tool:${t}` })),
];
const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/** The player's changes: an action's id and its key's code ('' for none). What isn't here has its usual key. */
export type Binds = Record<string, string>;
export const boundTo = (b: Binds, a: Action): string => b[a.id] ?? (a.code.startsWith('tool:') ? '' : a.code);

const meets = (a: Place, b: Place): boolean => a === b || a === 'both' || b === 'both';
/** Keys that keep their own meaning: menus, tactics (Shift + a letter), the arrows, and the general's weapon numbers. */
export function keyTaken(a: Action, code: string): string | null {
  if (/^(Escape|Tab|Enter|NumpadEnter|Shift|Control|Meta|Arrow|F\d|CapsLock|ContextMenu)/.test(code) || !code) return 'That key is kept for something else.';
  if (a.place !== 'over' && /^Digit[1-6]$/.test(code)) return '1 to 6 are the general’s weapons.';
  return null;
}

/** Gives an action a key. Whatever had it gets this action's old key, if that's free where it works, or none. */
export function rebind(b: Binds, id: string, code: string): Binds {
  const a = BY_ID.get(id);
  if (!a || (code && keyTaken(a, code))) return b;
  const old = boundTo(b, a);
  const next: Binds = { ...b, [id]: code };
  for (const o of code ? ACTIONS : []) {
    if (o === a || !meets(o.place, a.place) || boundTo(next, o) !== code) continue;
    const free = old && !keyTaken(o, old) && !ACTIONS.some((x) => x !== o && meets(x.place, o.place) && boundTo(next, x) === old);
    next[o.id] = free ? old : '';
  }
  for (const x of ACTIONS) if (x.id in next && next[x.id] === boundTo({}, x)) delete next[x.id];
  return next;
}

/** Saved binds, with whatever isn't an action or a key left out. */
export function readBinds(v: unknown): Binds {
  const out: Binds = {};
  if (v && typeof v === 'object') for (const [id, code] of Object.entries(v)) {
    const a = BY_ID.get(id);
    if (a && typeof code === 'string' && (code === '' || !keyTaken(a, code))) out[id] = code;
  }
  return out;
}

/** The usual code for what a pressed key does here, or '' if the player took its job away. */
export function toGame(b: Binds, general: boolean, pressed: string): string {
  const here = ACTIONS.filter((a) => meets(a.place, general ? 'general' : 'over'));
  const a = here.find((x) => boundTo(b, x) === pressed);
  if (a) return a.code;
  return here.some((x) => x.code === pressed) ? '' : pressed;
}
/** The key to look at when the game asks whether a usual code is down. */
export function toKey(b: Binds, general: boolean, code: string): string {
  const a = ACTIONS.find((x) => x.code === code && meets(x.place, general ? 'general' : 'over'));
  return a ? boundTo(b, a) : code;
}

const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
const SIGNS: Record<string, string> = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', AltLeft: mac ? 'Option' : 'Alt', AltRight: mac ? 'Right Option' : 'Right Alt', Backspace: mac ? 'Delete' : 'Backspace', Delete: mac ? 'Forward delete' : 'Delete' };
export const keyLabel = (code: string): string => SIGNS[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');

// ---- The live set ----
let live: Binds = {};
let rev = 0;
export function useBinds(b: Binds): void { live = b; rev++; }
export const binds = (): Binds => live;
/** Goes up when the keys change, so labels are written again. */
export const bindsRev = (): number => rev;
/** The label of an action's key now; '' if it has none. */
export const key = (id: string): string => keyLabel(boundTo(live, BY_ID.get(id)!));
/** The tool a (usual) code picks, if any. */
export const toolForKey = (code: string): Tool | null => TOOLS.find((t) => (TOOL_KEYS[t] ?? `tool:${t}`) === code) ?? null;

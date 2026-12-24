// M10: the note the first-time hints are shown on, and which of them this browser has seen.

import { readStored, writeStored } from '../core/storage.ts';
import type { SimState } from '../sim/types.ts';
import { nextHint, type Hint } from './hintWords.ts';

const STORE = 'hints.v1';
export interface Hints {
  /** `pose`: anything that changes when the view moves. */
  update(s: SimState, ui: { on: boolean; trackpad: boolean; pose: string }): void;
  /** Shows them all again. */
  again(): void;
}
export function mountHints(root: HTMLElement, off: () => void): Hints {
  const box = document.createElement('div');
  box.className = 'panel hint';
  box.hidden = true;
  box.innerHTML = '<b></b><p></p><div class="acts"><button>Got it</button><button>No more hints</button></div>';
  box.setAttribute('role', 'status');
  root.append(box);
  const [title, text] = [box.querySelector('b')!, box.querySelector('p')!];
  const [got, none] = box.querySelectorAll('button');
  let seen = new Set<string>();
  try { seen = new Set((JSON.parse(readStored(STORE) ?? '[]') as unknown[]).filter((x): x is string => typeof x === 'string')); } catch { /* none kept */ }
  let kept = seen.size;
  let now: Hint | null = null;
  let start = '';
  got!.addEventListener('click', () => now && seen.add(now.id));
  none!.addEventListener('click', off);
  return {
    update(s, ui) {
      start ||= ui.pose;
      now = ui.on ? nextHint(s, ui.pose !== start, seen) : null;
      if (seen.size !== kept) writeStored(STORE, JSON.stringify([...seen])), (kept = seen.size);
      box.hidden = !now;
      if (!now) return;
      const words = now.text(ui.trackpad);
      if (title.textContent !== now.title) title.textContent = now.title;
      if (text.textContent !== words) text.textContent = words;
    },
    again() { seen = new Set(); kept = -1; start = ''; },
  };
}

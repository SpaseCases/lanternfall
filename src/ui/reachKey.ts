// 9u: a line at the foot of the screen that says what each ring on the ground means, while one is drawn.

import './reach.css';
import type { Reach } from '../sim/reach.ts';
import { REACH_LOOK, reachSays } from './reachWords.ts';

export function mountReachKey(root: HTMLElement): { update(reaches: readonly Reach[]): void } {
  const box = document.createElement('div');
  box.className = 'reach-key';
  box.hidden = true;
  root.appendChild(box);
  let was = '';
  return {
    update(reaches) {
      const key = reaches.map((r) => `${r.what} ${r.r}`).join();
      if (key === was) return;
      was = key;
      box.hidden = !reaches.length;
      box.replaceChildren(...reaches.map((r, i) => {
        const one = document.createElement('span');
        const mark = document.createElement('i');
        const colour = `#${REACH_LOOK[r.what].colour.toString(16).padStart(6, '0')}`;
        mark.style.border = `2px ${i ? 'dashed' : 'solid'} ${colour}`;
        if (!i) mark.style.background = `${colour}66`;
        one.append(mark, reachSays(r));
        return one;
      }));
    },
  };
}

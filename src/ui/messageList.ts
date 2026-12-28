// 26: the button by the clock, and the list of messages it opens. A line that happened somewhere takes
// the camera there.

import { TILE } from '../sim/config.ts';
import type { SimEvent } from '../sim/types.ts';
import { counted, logEvent, whenWords, type LogLine } from './messageLog.ts';

export interface MessageList {
  add(e: SimEvent): void;
  /** Another town: its list starts empty. */
  clear(): void;
  /** Shuts it; false if it wasn't open. */
  close(): boolean;
}

export function mountMessageList(clock: HTMLElement, under: HTMLElement, go: (x: number, z: number) => void): MessageList {
  const open = document.createElement('button');
  open.textContent = 'News';
  open.className = 'news';
  open.title = 'Messages\nWhat has happened lately; click a line to go there';
  open.setAttribute('aria-expanded', 'false');
  clock.append(open);
  const box = document.createElement('div');
  box.className = 'panel messages';
  box.hidden = true;
  under.after(box);
  const lines: LogLine[] = [];

  const draw = (): void => {
    if (box.hidden) return;
    const top = box.scrollTop;
    box.replaceChildren(...(lines.length ? lines.map(row) : [Object.assign(document.createElement('p'), { textContent: 'Nothing has happened yet.' })]));
    box.scrollTop = top;
  };
  const row = (l: LogLine): HTMLElement => {
    const at = l.at;
    const r = document.createElement(at ? 'button' : 'div');
    r.className = `line ${l.type}`;
    const when = document.createElement('small');
    when.textContent = whenWords(l.tick);
    r.append(when, counted(l.msg, l.count));
    if (at) {
      r.title = 'Go there';
      r.addEventListener('click', () => go((at.x + 0.5) * TILE, (at.y + 0.5) * TILE));
    }
    return r;
  };
  const show = (on: boolean): void => {
    box.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    box.scrollTop = 0;
    draw();
  };
  open.addEventListener('click', () => show(box.hidden !== false));

  let waiting = false;
  /** Once, after all of this frame's messages. */
  const soon = (): void => {
    if (waiting) return;
    waiting = true;
    queueMicrotask(() => ((waiting = false), draw()));
  };
  return {
    add: (e) => (logEvent(lines, e), soon()),
    clear: () => ((lines.length = 0), soon()),
    close: () => {
      const was = !box.hidden;
      show(false);
      return was;
    },
  };
}

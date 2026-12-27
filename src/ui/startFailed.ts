// 16: the page when the game itself couldn't start: why, as far as the browser tells, and a way back. Before this
// it stayed at "Founding…", or blank, for good.

import { el } from './housePicker.ts';

const no3d = (): boolean => {
  try { return !document.createElement('canvas').getContext('webgl2'); } catch { return true; }
};

export function startFailed(root: HTMLElement): void {
  const again = el('button', 'main', 'Try again');
  again.type = 'button';
  again.addEventListener('click', () => window.location.reload());
  const box = el('div', 'menu sheet', '',
    el('h1', '', 'The town won’t open'),
    el('p', 'sub', no3d()
      ? 'This browser can’t draw in 3D right now. Turn on hardware acceleration in its settings, or try another browser.'
      : 'Something went wrong while the game was loading. Check your connection and try again.'),
    el('div', 'stack', '', again));
  box.setAttribute('role', 'alert');
  root.append(el('div', 'menu-back failed', '', box));
  again.focus();
}

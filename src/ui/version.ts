// 14: which version this is, in the bottom right corner of every screen (`package.json` has the same number).

import { el } from './housePicker.ts';

export const VERSION = '0.95 alpha';

export function mountVersion(root: HTMLElement): void {
  root.append(el('div', 'version', VERSION));
}

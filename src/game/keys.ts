// Which keys are held, by KeyboardEvent.code. Cleared when the window loses focus.
// M10: the game asks for the usual codes; `binds.ts` turns them into the player's own keys and back.

import { binds, toGame, toKey } from './binds.ts';

export class Keys {
  private held = new Set<string>();
  private general: () => boolean;
  /** `general`: are we in his eyes (a key may do something else there)? `onPress` gets the usual code. */
  constructor(general: () => boolean, onPress: (code: string, e: KeyboardEvent) => void) {
    this.general = general;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey) return; // the browser's own shortcuts
      // Alt alone would open the browser's menu.
      if (e.code === 'Space' || e.code === 'Tab' || e.code === 'Backspace' || e.code.startsWith('Alt')) e.preventDefault();
      const code = toGame(binds(), general(), e.code);
      if (!e.repeat) onPress(code, e);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }
  down(code: string): boolean {
    return this.held.has(toKey(binds(), this.general(), code));
  }
}

// Which keys are held, by KeyboardEvent.code. Cleared when the window loses focus.

export class Keys {
  private held = new Set<string>();
  constructor(onPress: (code: string, e: KeyboardEvent) => void) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (!e.repeat) onPress(e.code, e);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }
  down(code: string): boolean {
    return this.held.has(code);
  }
}

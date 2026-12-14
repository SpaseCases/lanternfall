// The general's HUD (M4): a crosshair, health and stamina, the weapon slots, controls, a red
// edge when he's hurt and a flash when a block holds. Overhead, one button to take him (F),
// or how long until he can ride out again. Writes the DOM only when something changes.

import { BOW, GENERAL, TICK_HZ, WEAPON_ORDER } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';

const LABEL = { sword: 'Sword', axe: 'Axe', bow: 'Bow' } as const;

export interface GeneralHud {
  update(s: SimState, ui: { firstPerson: boolean; locked: boolean; alive: boolean }): void;
}

export function mountGeneralHud(root: HTMLElement, take: () => void): GeneralHud {
  const el = document.createElement('div');
  el.className = 'gen';
  el.innerHTML = `
    <div class="gen-hurt"></div>
    <div class="gen-block"></div>
    <div class="gen-cross"><i></i><i></i></div>
    <div class="gen-draw"><b></b></div>
    <div class="gen-bars panel"><div class="gen-bar hp"><b></b></div><div class="gen-bar st"><b></b></div></div>
    <div class="gen-slots">${WEAPON_ORDER.map((w, i) => `<span data-w="${w}">${i + 1} ${LABEL[w]}</span>`).join('')}</div>
    <div class="gen-help">Mouse look · WASD move · Shift sprint · left click swing (hold: keep swinging; bow: hold to draw, let go to loose) · right hold block · 1 2 3 / Q weapons · F back overhead</div>
    <div class="gen-click panel">Click to fight</div>`;
  const takeBtn = document.createElement('button');
  takeBtn.className = 'gen-take';
  takeBtn.title = 'Drop into the general in first person';
  takeBtn.addEventListener('click', take);
  root.append(el, takeBtn);
  const q = <T extends HTMLElement>(sel: string): T => el.querySelector(sel) as T;
  const hurt = q('.gen-hurt');
  const blockFx = q('.gen-block');
  const hp = q('.gen-bar.hp b');
  const st = q('.gen-bar.st b');
  const draw = q('.gen-draw');
  const drawBar = q('.gen-draw b');
  const click = q('.gen-click');
  const slots = [...el.querySelectorAll<HTMLElement>('.gen-slots span')];
  const last: Record<string, string> = {};
  const set = (key: string, v: string, fn: () => void): void => {
    if (last[key] === v) return;
    last[key] = v;
    fn();
  };
  let hurtTick = -1;
  let blockTick = -1;
  let hurtA = 0;
  let blockA = 0;

  return {
    update(s, ui) {
      const g = s.general;
      set('fp', String(ui.firstPerson), () => (el.style.display = ui.firstPerson ? '' : 'none'));
      const label = g.respawn > 0 ? `General: back in ${Math.ceil(g.respawn / TICK_HZ)} s` : g.unit >= 0 && !g.driven ? 'F · General (going home)' : 'F · Take the general';
      set('take', `${ui.firstPerson}|${label}`, () => {
        takeBtn.style.display = ui.firstPerson ? 'none' : '';
        takeBtn.textContent = label;
        takeBtn.disabled = g.respawn > 0;
      });
      if (!ui.firstPerson) return;
      set('click', String(ui.locked), () => (click.style.display = ui.locked ? 'none' : ''));
      const unit = g.unit >= 0 ? s.units.find((u) => u.id === g.unit) : undefined;
      const hpK = unit ? Math.max(0, unit.hp) / GENERAL.hp : 0;
      set('hp', hpK.toFixed(3), () => (hp.style.width = `${hpK * 100}%`));
      const stK = g.stamina / GENERAL.stamina;
      set('st', stK.toFixed(3), () => (st.style.width = `${stK * 100}%`));
      set('stOut', String(g.stamina < 1), () => st.parentElement!.classList.toggle('out', g.stamina < 1));
      set('w', g.weapon, () => slots.forEach((sl) => sl.classList.toggle('on', sl.dataset.w === g.weapon)));
      const dk = g.weapon === 'bow' && g.draw > 0 ? Math.min(1, g.draw / BOW.fullDraw) : 0;
      set('draw', dk.toFixed(2), () => {
        draw.style.display = dk > 0 ? '' : 'none';
        drawBar.style.width = `${dk * 100}%`;
        draw.classList.toggle('full', dk >= 1);
      });
      // Flashes: hurt (red edge, stronger when low) and a held block (pale flash).
      if (g.hurtTick !== hurtTick) {
        if (hurtTick >= 0 || g.hurtTick > 0) hurtA = 1;
        hurtTick = g.hurtTick;
      }
      if (g.blockTick !== blockTick) {
        if (blockTick >= 0 || g.blockTick > 0) blockA = 1;
        blockTick = g.blockTick;
      }
      hurtA = Math.max(0, hurtA - 0.04);
      blockA = Math.max(0, blockA - 0.08);
      const low = hpK < 0.35 ? 0.35 : 0;
      set('hurtA', (Math.max(hurtA * 0.8, low)).toFixed(2), () => (hurt.style.opacity = String(Math.max(hurtA * 0.8, low))));
      set('blockA', blockA.toFixed(2), () => (blockFx.style.opacity = String(blockA * 0.5)));
    },
  };
}

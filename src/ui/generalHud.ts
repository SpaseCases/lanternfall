// The general's HUD (M4): a crosshair, health and stamina, the weapon slots, controls, a red
// edge when he's hurt and a flash when a block holds. Overhead, one button to take him (F),
// or how long until he can ride out again. Writes the DOM only when something changes.

import { BOW, CROSSBOW, GENERAL, HORSEBACK, LANCE, ONE_HANDED, TICK_HZ, WEAPON_ORDER } from '../sim/config.ts';
import { canHold } from '../sim/gear.ts';
import { canMount } from '../sim/ride.ts';
import type { SimState } from '../sim/types.ts';

const LABEL = { sword: 'Sword', mace: 'Mace', axe: 'Axe', bow: 'Bow', crossbow: 'Crossbow', lance: 'Lance' } as const;
/** 8b: what the mouse does with what he holds. */
const USE = {
  sword: 'left swing · right block', mace: 'left swing · right block', axe: 'left swing · right block',
  bow: 'hold left to draw, let go to loose', crossbow: 'left shoot · it loads again unless you run', lance: 'hold left to lower it',
} as const;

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
    <div class="gen-bars panel"><div class="gen-bar hp"><b></b></div><div class="gen-bar st"><b></b></div><div class="gen-bar horse"><b></b></div></div>
    <div class="gen-prompt"></div>
    <div class="gen-slots">${WEAPON_ORDER.map((w, i) => `<span data-w="${w}">${i + 1} ${LABEL[w]}</span>`).join('')}<span data-t>T Torch</span></div>
    <div class="gen-help"></div>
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
  const horse = q('.gen-bar.horse b');
  const prompt = q('.gen-prompt');
  const help = q('.gen-help');
  const torch = q('.gen-slots [data-t]');
  const draw = q('.gen-draw');
  const drawBar = q('.gen-draw b');
  const click = q('.gen-click');
  const slots = [...el.querySelectorAll<HTMLElement>('.gen-slots [data-w]')];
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
      // 8b: what isn't his, or not where he is, is greyed out; the torch goes with a one-handed weapon.
      set('owned', `${g.owned.join()}|${g.mounted}`, () =>
        slots.forEach((sl) => {
          const w = sl.dataset.w as (typeof WEAPON_ORDER)[number];
          sl.classList.toggle('off', !canHold(g, w));
          sl.title = '';
        }),
      );
      set('torch', `${g.torch}|${g.weapon}`, () => {
        torch.classList.toggle('on', g.torch && ONE_HANDED.has(g.weapon));
        torch.classList.toggle('off', !ONE_HANDED.has(g.weapon));
      });
      const hk = g.horse && (g.mounted || g.horse.hp < HORSEBACK.hp) ? g.horse.hp / HORSEBACK.hp : -1;
      set('horse', hk.toFixed(3), () => {
        horse.parentElement!.style.display = hk < 0 ? 'none' : '';
        horse.style.width = `${Math.max(0, hk) * 100}%`;
      });
      set('prompt', unit && !g.mounted && canMount(s, unit) ? 'E · Get on' : '', () => (prompt.textContent = last.prompt!));
      set('help', `${g.weapon}|${g.mounted}`, () => (help.textContent = `${g.mounted ? 'W S pace · Shift gallop · the horse turns where you look · E get off' : 'WASD move · Shift sprint'} · ${USE[g.weapon]} · 1-6 / Q weapons · F overhead`));
      // The bow's draw, the crossbow's loading and the lance coming down share the bar under the crosshair.
      const dk = g.weapon === 'bow' && g.draw > 0 ? Math.min(1, g.draw / BOW.fullDraw) : g.weapon === 'crossbow' && g.load > 0 ? 1 - g.load / CROSSBOW.reload : g.weapon === 'lance' && g.couch > 0 ? g.couch / LANCE.ready : 0;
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

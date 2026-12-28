// The general's HUD (M4): a crosshair, health and stamina, the weapon slots, controls, a red
// edge when he's hurt and a flash when a block holds. Overhead, one button to take him (F),
// or, when he's a captive (9), where he's held and what they ask for him. Writes the DOM only when something changes.

import { BOW, CROSSBOW, ENGINE, GENERAL, HORSEBACK, LANCE, ONE_HANDED, SIEGE_NIGHT, WEAPON_ORDER } from '../sim/config.ts';
import { watched } from '../sim/nightCamp.ts';
import { ransomPrice, ransomProblem } from '../sim/capture.ts';
import { engineInReach, handEngine } from '../sim/engines.ts';
import { handsFull } from '../sim/gear.ts';
import { canMount } from '../sim/ride.ts';
import type { SimState } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { bindsRev, key } from '../game/binds.ts';
import { mountCompass } from './compassStrip.ts';
import { handSays, slotKeys, slotOf } from './handWords.ts';

const LABEL = { sword: 'Sword', mace: 'Mace', axe: 'Axe', bow: 'Bow', crossbow: 'Crossbow', lance: 'Lance' } as const;
/** 8b: what the mouse does with what he holds. */
const useSays = (w: (typeof WEAPON_ORDER)[number], pad: boolean): string => {
  const hit = pad ? `click or ${key('strike')}` : 'left button';
  if (w === 'bow') return `hold ${hit} to draw, let go to loose`;
  if (w === 'crossbow') return `${hit} shoots · it loads again unless you run`;
  if (w === 'lance') return `hold ${hit} to lower it`;
  return `${hit} strikes · ${pad ? `hold ${key('block')}` : 'right button'} blocks`;
};

/** 31: the eye below the crosshair: shut, half open, wide open and red. */
const lid = (h: number, iris: string): string => `<svg viewBox="-24 -14 48 28"><path d="M-21 0Q0 ${-h} 21 0Q0 ${h} -21 0Z"/>${iris}</svg>`;
const EYES = [
  '<svg viewBox="-24 -14 48 28"><path class="shut" d="M-21 -3Q0 9 21 -3M-14 3l-4 6M0 5v7M14 3l4 6"/></svg>',
  lid(13, '<circle r="4.5"/>'),
  lid(25, '<circle r="7.5"/>'),
] as const;

export interface GeneralHud {
  update(s: SimState, ui: { firstPerson: boolean; locked: boolean; alive: boolean; trackpad: boolean; /** Where he looks. */ yaw: number; /** 30: the squad or gate F puts him at, or ''. */ place: string }): void;
}

export function mountGeneralHud(root: HTMLElement, h: { take: () => void; ransom: () => void; look: () => void }): GeneralHud {
  const el = document.createElement('div');
  el.className = 'gen';
  el.innerHTML = `
    <div class="gen-hurt"></div>
    <div class="gen-block"></div>
    <div class="gen-cross"><i></i><i></i></div>
    <div class="gen-draw"><b></b></div>
    <div class="gen-eye" hidden></div>
    <div class="gen-bars panel"><div class="gen-bar hp"><b></b></div><div class="gen-bar st"><b></b></div><div class="gen-bar horse"><b></b></div></div>
    <div class="gen-prompt"></div>
    <div class="gen-slots">${WEAPON_ORDER.map((w, i) => `<span data-w="${w}">${i + 1} ${LABEL[w]}</span>`).join('')}<span data-t></span></div>
    <div class="gen-help"></div>
    <div class="gen-click panel">Click to fight</div>`;
  const takeBtn = document.createElement('button');
  takeBtn.className = 'gen-take';
  takeBtn.title = 'Drop into the general in first person';
  takeBtn.addEventListener('click', h.take);
  // 9: the captive's panel stands where that button was.
  const held = document.createElement('div');
  held.className = 'gen-held panel';
  held.innerHTML = '<div></div><button data-pay></button><button data-look>Show the camp</button>';
  const heldText = held.querySelector('div')!;
  const pay = held.querySelector<HTMLButtonElement>('[data-pay]')!;
  const look = held.querySelector<HTMLButtonElement>('[data-look]')!;
  pay.addEventListener('click', h.ransom);
  look.addEventListener('click', h.look);
  root.append(el, takeBtn, held);
  const q = <T extends HTMLElement>(sel: string): T => el.querySelector(sel) as T;
  const compass = mountCompass(el);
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
  const eye = q('.gen-eye');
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
      const cap = ui.firstPerson ? null : g.captive;
      const price = ransomPrice(s);
      const why = cap ? ransomProblem(s) : null;
      set('held', cap ? `${cap.region}|${cap.way ? (cap.way.up ? 'up' : 'down') : ''}|${price.gold}|${price.food}|${why ?? ''}` : '', () => {
        held.hidden = !cap; // style.css moves the side panels up while it shows
        if (!cap) return;
        const reg = valleyFor(s.seed).regions[cap.region];
        const way = cap.way;
        heldText.textContent = way ? (way.up ? 'The raiders are carrying the general off to their camp!' : 'The general is down. The raiders want to carry him off.') : reg ? `The general is a captive at the camp in ${reg.name}. Pay, or send a squad to clear it.` : 'The general is a captive in the wild.';
        pay.textContent = `Pay ${price.gold} gold, ${price.food} food`;
        pay.disabled = why !== null;
        pay.title = why ?? 'He is back at the keep at once';
        pay.style.display = way ? 'none' : '';
        look.textContent = way ? 'Show him' : 'Show the camp';
        look.style.display = reg || way ? '' : 'none';
      });
      const label = g.unit >= 0 && !g.driven ? `${key('general')} · General (going home)` : `${key('general')} · Take the general${ui.place && ` ${ui.place}`}`;
      set('take', `${ui.firstPerson || !!cap}|${label}`, () => {
        takeBtn.style.display = ui.firstPerson || cap ? 'none' : '';
        takeBtn.textContent = label;
      });
      if (!ui.firstPerson) return;
      set('click', String(ui.locked), () => (click.style.display = ui.locked ? 'none' : ''));
      const unit = g.unit >= 0 ? s.units.find((u) => u.id === g.unit) : undefined;
      if (unit) compass.update(s, unit.x, unit.z, ui.yaw);
      const hpK = unit ? Math.max(0, unit.hp) / GENERAL.hp : 0;
      set('hp', hpK.toFixed(3), () => (hp.style.width = `${hpK * 100}%`));
      const stK = g.stamina / GENERAL.stamina;
      set('st', stK.toFixed(3), () => (st.style.width = `${stK * 100}%`));
      set('stOut', String(g.stamina < 1), () => st.parentElement!.classList.toggle('out', g.stamina < 1));
      const hands = handsFull(g);
      set('w', `${g.weapon}|${hands}`, () => slots.forEach((sl) => sl.classList.toggle('on', !hands && sl.dataset.w === g.weapon)));
      // 8b, 16: what isn't his has no slot, and what he can't use where he is (on foot, in the saddle) is grayed out; the torch goes with a one-handed weapon.
      set('owned', `${g.owned.join()}|${g.mounted}`, () =>
        slots.forEach((sl) => {
          const slot = slotOf(g, sl.dataset.w as (typeof WEAPON_ORDER)[number]);
          sl.hidden = slot === 'none';
          sl.classList.toggle('off', slot === 'off');
        }),
      );
      set('torch', `${g.torch}|${g.weapon}|${hands}`, () => {
        torch.classList.toggle('on', !hands && g.torch && ONE_HANDED.has(g.weapon));
        torch.classList.toggle('off', !ONE_HANDED.has(g.weapon));
      });
      const hk = g.horse && (g.mounted || g.horse.hp < HORSEBACK.hp) ? g.horse.hp / HORSEBACK.hp : -1;
      set('horse', hk.toFixed(3), () => {
        horse.parentElement!.style.display = hk < 0 ? 'none' : '';
        horse.style.width = `${Math.max(0, hk) * 100}%`;
      });
      // 9: the ballista he has in hand, or could take.
      const engine = handEngine(s, g)?.engine;
      const hand = unit && !engine ? handSays(s, unit) : ''; // 9n
      set('prompt', engine ? (engine.loaded || engine.load > 0 ? '' : 'No wood for bolts') : unit && engineInReach(s, unit) ? 'E · Take the ballista' : hand ? hand : unit && !g.mounted && canMount(s, unit) ? 'E · Get on' : '', () => (prompt.textContent = last.prompt!.replace(/^(Hold )?E ·/, (_, hold = '') => `${hold}${key('use')} ·`)));
      const load = g.deer >= 0 || g.fish > 0 || g.logs > 0;
      set('help', `${g.owned.join()}|${hands}|${load}|${g.weapon}|${g.mounted}|${!!engine}|${s.squads.length > 0}|${s.raids.some((r) => !r.done && r.seen)}|${bindsRev()}|${ui.trackpad}`, () => {
        const out = `${key('general')} overhead`;
        if (engine) return void (help.textContent = `look to aim · ${ui.trackpad ? `click or ${key('strike')}` : 'left button'} shoots · ${key('use')} let go of it · ${out}`);
        const move = `${key('up')}${key('left')}${key('down')}${key('right')}`;
        help.textContent = [
          ...(s.squads.length ? [`squads: ${key('follow')} follow, ${key('charge')} charge, ${key('hold')} hold`] : []),
          g.mounted ? `${key('up')} ${key('down')} pace · Shift gallop · the horse turns where you look · ${key('use')} get off` : `${move} move · Shift sprint`,
          hands ? `${slotKeys(g)} ${load ? 'drop it and ' : ''}draw a weapon` : `${useSays(g.weapon, ui.trackpad)} · ${slotKeys(g)} or ${key('swap')} weapons`,
          ...(s.raids.some((r) => !r.done && r.seen) ? [`${key('face')} look to the raiders`] : []),
          out,
        ].join(' · ');
      });
      set('torchKey', key('torch'), () => (torch.textContent = `${key('torch')} Torch`.trim()));
      // The bow's draw, the crossbow's loading and the lance coming down share the bar under the crosshair.
      const dk = g.kindle > 0 ? g.kindle / SIEGE_NIGHT.hold : hands ? 0 : engine ? (engine.load > 0 ? 1 - engine.load / ENGINE.ballista.reloadTicks : 0) : g.weapon === 'bow' && g.draw > 0 ? Math.min(1, g.draw / BOW.fullDraw) : g.weapon === 'crossbow' && g.load > 0 ? 1 - g.load / CROSSBOW.reload : g.weapon === 'lance' && g.couch > 0 ? g.couch / LANCE.ready : 0;
      set('draw', dk.toFixed(2), () => {
        draw.style.display = dk > 0 ? '' : 'none';
        drawBar.style.width = `${dk * 100}%`;
        draw.classList.toggle('full', dk >= 1);
      });
      // 31: near the besiegers' camp by night: can anyone there see him?
      const seen = watched(s);
      set('eye', String(seen), () => {
        eye.hidden = seen === null;
        if (seen === null) return;
        eye.innerHTML = EYES[seen];
        eye.title = ['Nobody can see him', 'Nearly seen', 'Seen'][seen]!;
        eye.classList.toggle('seen', seen === 2);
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

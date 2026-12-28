// 35: the town's story as a book of five paper pages, opened from the end screen, won or lost, and the one sheet of paper you can
// save as a picture. The words are storyWords.ts, the pictures storyArt.ts. Reads the sim, never writes it.

import './storyBook.css';
import { LORDS } from '../sim/config.ts';
import type { SimState } from '../sim/types.ts';
import { fileName } from '../game/saves.ts';
import type { NewTown } from '../game/newTown.ts';
import { el } from './housePicker.ts';
import { GOLD, papered, PALE, sheet, SHEET_PAD, slip } from './paper.ts';
import { frames, lordSvg, PIC_H, PIC_W, shieldSvg, storyPicture } from './storyArt.ts';
import { fateWords, lordsOf, sheetWords, storyPages } from './storyWords.ts';

const url = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
async function picture(src: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}

const [W, H] = [1200, 1560];
/** The sheet you save: the crest, the town's name and age, its worst night and its warlords. */
export async function storySheet(s: SimState, town: NewTown): Promise<HTMLCanvasElement> {
  const words = sheetWords(s, town.name);
  const lords = lordsOf(s);
  const paper = sheet(W - SHEET_PAD * 2, H - SHEET_PAD * 2).slice(5, -2); // out of its CSS url("…")
  const [back, shield, night, ...faces] = await Promise.all([picture(paper), picture(url(shieldSvg(town.crest))), picture(url(storyPicture('night', s, town.crest))), ...lords.map((id) => picture(url(lordSvg(s, id)))),
    document.fonts.load('700 80px "Grenze Gotisch"'), document.fonts.load('30px Grenze')]) as HTMLImageElement[];
  const c = document.createElement('canvas');
  [c.width, c.height] = [W, H];
  const g = c.getContext('2d')!;
  g.fillStyle = '#15111c';
  g.fillRect(0, 0, W, H);
  g.drawImage(back!, 0, 0, W, H);
  g.textAlign = 'center';
  const line = (text: string, y: number, font: string, colour = '#21160c', most = 1000): void => { g.font = font; g.fillStyle = colour; g.fillText(text, W / 2, y, most); };
  const h = 210, w = (h * shield!.width) / shield!.height;
  g.drawImage(shield!, (W - w) / 2, 84, w, h);
  line(words.title, 386, '700 88px "Grenze Gotisch"');
  line(`${words.age}. ${words.end}.`, 436, 'italic 32px Grenze', '#5d4526');
  g.fillStyle = '#1d130c';
  g.fillRect(96, 466, 1008, 484);
  g.drawImage(night!, 100, 470, 1000, (1000 * PIC_H) / PIC_W);
  line(words.night.title, 1002, '700 46px "Grenze Gotisch"');
  g.font = '29px Grenze';
  let y = 1044, row = '';
  for (const word of words.night.text.split(' ')) {
    if (row && g.measureText(`${row} ${word}`).width > 960) { line(row, y, '29px Grenze'); y += 36; row = word; } else row = row ? `${row} ${word}` : word;
  }
  line(row, y, '29px Grenze');
  const fw = 168, step = 268;
  // (`faces` ends with the two fonts' answers.)
  lords.forEach((id, i) => {
    const x = W / 2 + (i - (lords.length - 1) / 2) * step;
    g.drawImage(faces[i]!, x - fw / 2, 1160, fw, (fw * 336) / 260);
    g.font = '700 25px Grenze'; g.fillStyle = '#21160c'; g.fillText(`${cap(LORDS[id].name)}`, x, 1402);
    g.font = 'italic 23px Grenze'; g.fillStyle = '#5d4526'; g.fillText(fateWords(s, id), x, 1428);
  });
  line('Lanternfall', 1484, '600 30px "Grenze Gotisch"', '#5d4526');
  return c;
}
async function savePicture(s: SimState, town: NewTown): Promise<string> {
  const c = await storySheet(s, town);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('no picture');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName(town.name).replace(/json$/, 'png');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return a.download;
}

/** Opens the book over everything; `closed` when it is shut again. */
export function openStory(s: SimState, town: NewTown, closed: () => void): void {
  const pages = storyPages(s, town.name);
  const lords = lordsOf(s);
  let at = 0;
  const back = el('div', 'story-back');
  const book = el('div', 'story');
  book.setAttribute('role', 'dialog');
  book.setAttribute('aria-modal', 'true');
  book.setAttribute('aria-label', 'The town’s story');
  papered(book, (w, h) => { book.style.setProperty('--sheet', sheet(w, h)); return ''; });
  const scene = el('div', 'story-scene');
  const title = el('h2');
  title.tabIndex = -1;
  const text = el('p', 'story-text');
  const button = (label: string, colour: string, go: () => void): HTMLButtonElement => {
    const b = el('button', '', label);
    b.type = 'button';
    papered(b, (w, h) => slip(w, h, colour));
    b.addEventListener('click', go);
    return b;
  };
  const before = button('Back', PALE, () => turn(-1));
  const next = button('Next', GOLD, () => turn(1));
  const save = button('Save as a picture', GOLD, () => {
    save.disabled = true;
    savePicture(s, town).then((name) => { said.textContent = `Saved as ${name}`; }, (e) => { console.warn('The picture could not be saved:', e); said.textContent = 'The picture could not be saved.'; }).finally(() => { save.disabled = false; });
  });
  const shut = button('Close', PALE, () => close());
  const said = el('span', 'story-said');
  said.setAttribute('aria-live', 'polite');
  book.append(scene, title, text, el('div', 'story-foot', '', before, said, save, next, shut));
  back.append(book);

  // Each picture is drawn once onto a canvas (dungeonCard.ts says why): this page's, then the next one's.
  const drawn = new Map<number, HTMLCanvasElement>();
  const draw = (i: number): HTMLCanvasElement => {
    let c = drawn.get(i);
    if (c) return c;
    c = document.createElement('canvas');
    const k = Math.min(devicePixelRatio, 1.5);
    [c.width, c.height] = [PIC_W * k, PIC_H * k];
    drawn.set(i, c);
    const to = c;
    picture(url(storyPicture(pages[i]!.id, s, town.crest))).then((img) => {
      to.getContext('2d')!.drawImage(img, 0, 0, to.width, to.height);
      to.classList.add('drawn');
      if (i === at && i + 1 < pages.length) draw(i + 1);
    }, (e) => console.warn('A page of the story could not be drawn:', e));
    return c;
  };
  function show(): void {
    const p = pages[at]!;
    scene.replaceChildren(draw(at));
    if (at + 1 < pages.length && drawn.get(at)!.classList.contains('drawn')) draw(at + 1);
    if (p.id === 'lords') frames(lords.length).forEach((f, i) => {
      const c = el('div', 'story-lord', '', el('b', '', cap(LORDS[lords[i]!].name)), el('i', '', fateWords(s, lords[i]!)));
      c.style.left = `${((f.x + f.w / 2) / PIC_W) * 100}%`;
      scene.append(c);
    });
    title.textContent = p.title;
    text.textContent = p.text;
    said.textContent = `${at + 1} of ${pages.length}`;
    before.disabled = at === 0;
    next.hidden = at === pages.length - 1;
    save.hidden = !next.hidden;
    title.focus({ preventScroll: true });
  }
  function turn(by: number): void {
    const to = Math.max(0, Math.min(pages.length - 1, at + by));
    if (to === at) return;
    at = to;
    show();
  }
  // Keys: before the game hears them; the browser's own stay the browser's.
  const key = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1);
    else if (e.key === 'Tab') {
      // The keys stay in the book.
      const all = [before, save, next, shut].filter((b) => !b.hidden && !b.disabled);
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + all.length) % all.length]!.focus();
    } else return; // Enter and Space press the button they're on.
    e.preventDefault();
  };
  function close(): void {
    window.removeEventListener('keydown', key, true);
    back.remove();
    closed();
  }
  window.addEventListener('keydown', key, true);
  back.addEventListener('click', (e) => e.target === back && close());
  document.body.append(back);
  show();
}

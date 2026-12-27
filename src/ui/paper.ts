// 9s: the paper and ink the parley card is made of: a yellowed sheet with a rough edge and a woodcut
// border, and buttons as coloured paper under an inked outline. Backgrounds as SVG images, so each is
// drawn once. M10 carries this look to the rest of the UI.

export const PAPER = '#edd79c';
export const PALE = '#f4e5b8';
export const GOLD = '#eab548';
export const RED = '#d4633e';
const INK = '#1d130c';

const image = (w: number, h: number, pad: number, inside: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}"><defs><filter id="i" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="3" seed="5" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="4"/></filter><filter id="s" x="-8%" y="-8%" width="116%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="3" seed="11" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="7" result="o"/><feDropShadow in="o" dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity=".6"/></filter></defs>${inside}</svg>`)}")`;

/** How far a sheet's picture reaches past its box, for the shadow and the rough edge. */
export const SHEET_PAD = 24;
/** A sheet w by h with a thick and a thin black line round it; `plain`: one thin line, for small notes. */
export const sheet = (w: number, h: number, plain = false): string =>
  image(w, h, SHEET_PAD, `<path d="M2 2H${w - 2}V${h - 2}H2Z" fill="${PAPER}" filter="url(#s)"/><g fill="none" stroke="${INK}" filter="url(#i)">${plain ? `<path d="M9 9H${w - 9}V${h - 9}H9Z" stroke-width="3"/>` : `<path d="M16 16H${w - 16}V${h - 16}H16Z" stroke-width="7"/><path d="M27 27H${w - 27}V${h - 27}H27Z" stroke-width="2"/>`}</g>`);
/** A button's paper: the colour printed a little off its outline. */
export const slip = (w: number, h: number, colour: string): string =>
  image(w, h, 0, `<path d="M4 4H${w - 4}V${h - 4}H4Z" fill="${colour}" transform="translate(-2 2)"/><path d="M4 4H${w - 4}V${h - 4}H4Z" fill="none" stroke="${INK}" stroke-width="4" filter="url(#i)"/>`);

const round = (inside: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="-12 -12 112 112">${inside}</svg>`)}`;
/** 9u: a scrap of paper torn round, 88 across with 12 to spare for its shadow: rough edge, darker rim, grain and stains. */
export const SCRAP = round(`<defs><radialGradient id="g"><stop offset=".55" stop-color="${PALE}"/><stop offset=".86" stop-color="${PAPER}"/><stop offset="1" stop-color="#b98f4e"/></radialGradient><filter id="t" x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="4" seed="8" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="11" xChannelSelector="R" yChannelSelector="G" result="o"/><feTurbulence type="fractalNoise" baseFrequency=".16" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 .4  0 0 0 0 .24  0 0 0 0 .08  0 2.6 0 0 -1.15"/><feComposite in2="o" operator="in" result="n"/><feMerge result="p"><feMergeNode in="o"/><feMergeNode in="n"/></feMerge><feDropShadow in="p" dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity=".6"/></filter></defs><circle cx="44" cy="44" r="43" fill="url(#g)" filter="url(#t)"/>`);
/** The hand-inked lines on it, either side of a bar at radius 33. */
export const SCRAP_INK = round(`<defs><filter id="i" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="5" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g fill="none" stroke="${INK}" filter="url(#i)"><circle cx="44" cy="44" r="37.5" stroke-width="3.2"/><circle cx="44" cy="44" r="28.5" stroke-width="2"/></g>`);

/** Draws an element's paper at the size it has, and again when that changes. */
export function papered(e: HTMLElement, draw: (w: number, h: number) => string): void {
  let was = '';
  new ResizeObserver(() => {
    const [w, h] = [e.offsetWidth, e.offsetHeight];
    if (!w || !h || was === `${w} ${h}`) return;
    was = `${w} ${h}`;
    e.style.backgroundImage = draw(w, h);
  }).observe(e);
}

// ---- M10: paper on every box ----
// One picture a kind, cut in nine and stretched round any box by `border-image` (style.css), so a panel that
// changes its size or its words is never drawn again.

/** How far a box's own edge lies inside its picture: room for the shadow and the rough edge. */
const ROOM = 14;
const nine = (inside: string, w = 360, h = 240): string => {
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><filter id="i" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="5" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="3.6" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="s" x="-8%" y="-10%" width="116%" height="124%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="11" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="o"/><feDropShadow in="o" dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".55"/></filter></defs>${inside}</svg>`)}")`;
};
const rim = (m: number, w = 360, h = 240): string => `M${m} ${m}H${w - m}V${h - m}H${m}Z`;
/** A button's picture is about a button's size, or its edge would be squeezed into teeth. */
const [BW, BH] = [120, 44];
const page = (fill: string, ink = INK): string => nine(`<path d="${rim(ROOM)}" fill="${fill}" filter="url(#s)"/><path d="${rim(ROOM + 5)}" fill="none" stroke="${ink}" stroke-width="2.6" filter="url(#i)"/>`);
const strip = (fill: string): string => nine(`<path d="${rim(3.5, BW, BH)}" fill="${fill}" transform="translate(-1 1)" filter="url(#i)"/><path d="${rim(3.5, BW, BH)}" fill="none" stroke="${INK}" stroke-width="2.2" filter="url(#i)"/>`, BW, BH);
const KINDS: Record<string, () => string> = {
  panel: () => page(PAPER),
  picked: () => page(GOLD),
  alarm: () => page('#b83a20'),
  good: () => page('#a9bd6c'),
  sheet: () => nine(`<path d="${rim(ROOM)}" fill="${PAPER}" filter="url(#s)"/><g fill="none" stroke="${INK}" filter="url(#i)"><path d="${rim(ROOM + 11)}" stroke-width="6"/><path d="${rim(ROOM + 20)}" stroke-width="1.8"/></g>`),
  slip: () => strip(PALE),
  gold: () => strip(GOLD),
  red: () => strip(RED),
  // M21: the lantern that slides along a setting's line.
  lantern: () => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="26" height="34"><g stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"><path d="M9 6Q13 0 17 6" fill="none" stroke-width="2"/><path d="M5 12H21L19 29H7Z" fill="#f0b33c"/><path d="M3 12L13 5L23 12Z" fill="#8f3a1c"/><path d="M5 29H21V32H5Z" fill="#8f3a1c"/></g><path d="M13 15.5Q17.500 22 13 26Q8.500 22 13 15.500" fill="#fff1b8"/></svg>`)}")`,
};
/** Sets the pictures as `--paper-…` on the page. Called once, by the page's first script. */
export function dressPage(): void {
  for (const [name, draw] of Object.entries(KINDS)) document.documentElement.style.setProperty(`--paper-${name}`, draw());
}

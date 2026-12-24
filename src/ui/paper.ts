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

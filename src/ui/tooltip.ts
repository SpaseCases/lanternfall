// M10a: the tooltips. Anything with a `title` shows it on a slip of paper after a short wait, under the pointer
// or the keyboard's focus. While it's hovered the title is taken off the element, so the browser's own
// yellow box doesn't show too, and put back when the pointer leaves. A title of several lines has its
// first as the name. So the panels only ever set `title`.

const WAIT = 450;

export function mountTooltips(doc: Document = document): void {
  const tip = doc.createElement('div');
  tip.className = 'tip';
  tip.id = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  doc.body.append(tip);
  let at: HTMLElement | null = null;
  let words = '';
  let timer = 0;
  const write = (): void => {
    const lines = words.split('\n');
    tip.replaceChildren(...lines.map((line, i) => {
      const d = doc.createElement('div');
      d.textContent = line;
      if (i === 0 && lines.length > 1) d.className = 'name';
      return d;
    }));
  };
  const place = (): void => {
    if (!at) return;
    const r = at.getBoundingClientRect();
    const [w, h] = [tip.offsetWidth, tip.offsetHeight];
    const view = doc.documentElement;
    const below = r.bottom + 8 + h <= view.clientHeight;
    tip.style.left = `${Math.max(4, Math.min(view.clientWidth - w - 4, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(4, below ? r.bottom + 8 : r.top - h - 8)}px`;
  };
  const show = (): void => {
    if (!at?.isConnected || !words) return;
    write();
    tip.hidden = false;
    place();
  };
  /** Takes the element's title, so only ours shows. */
  const take = (): void => {
    const t = at?.getAttribute('title');
    if (t === null || t === undefined) return;
    at!.removeAttribute('title');
    if (t === words) return;
    words = t;
    if (!tip.hidden) {
      if (words) write(), place();
      else tip.hidden = true;
    }
  };
  const watch = new MutationObserver(take);
  const leave = (): void => {
    clearTimeout(timer);
    tip.hidden = true;
    if (!at) return;
    watch.disconnect();
    at.removeAttribute('data-tip');
    at.removeAttribute('aria-describedby');
    if (words) at.setAttribute('title', words);
    at = null;
    words = '';
  };
  const enter = (e: HTMLElement): void => {
    leave();
    at = e;
    e.setAttribute('data-tip', ''); // style.css keeps it hoverable with its title off
    e.setAttribute('aria-describedby', tip.id);
    take();
    watch.observe(e, { attributes: true, attributeFilter: ['title'] });
    timer = window.setTimeout(show, WAIT);
  };
  const titled = (t: EventTarget | null): HTMLElement | null => (t instanceof Element ? t.closest<HTMLElement>('[title], [data-tip]') : null);
  doc.addEventListener('pointerover', (ev) => {
    if (ev.pointerType === 'touch') return;
    const e = titled(ev.target);
    if (!e) leave();
    else if (e !== at) enter(e);
  });
  doc.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget) leave(); }); // out of the window
  doc.addEventListener('focusin', (ev) => {
    const e = titled(ev.target);
    if (e && (ev.target as Element).matches(':focus-visible')) enter(e);
  });
  doc.addEventListener('focusout', (ev) => { if (at && ev.target === at) leave(); });
  // A click or a key hides it, and it stays hidden until the pointer moves to something else.
  const hush = (): void => { clearTimeout(timer); tip.hidden = true; };
  doc.addEventListener('pointerdown', hush, true);
  doc.addEventListener('keydown', (ev) => { if (ev.key !== 'Tab' && ev.key !== 'Shift') hush(); }, true);
  doc.addEventListener('wheel', hush, { capture: true, passive: true });
  // What's under the pointer may be hidden or thrown away without it moving.
  setInterval(() => { if (at && (!at.isConnected || !at.getClientRects().length)) leave(); }, 250);
}

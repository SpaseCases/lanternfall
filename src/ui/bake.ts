// 12b: the cut-paper pictures are SVGs with filters, slow to draw. A weak machine hadn't drawn them by the time
// they moved, or while the game was building, and showed them faint or blurred. So each is drawn once into a canvas
// of the size it is shown at, and the canvas takes the picture's place: moving it costs next to nothing.

/** `share`: how much of the 16:9 stage's width the picture covers. Leaves the picture as it is if it can't. */
export async function bake(img: HTMLImageElement, share: number): Promise<void> {
  try {
    await img.decode();
    const stage = Math.min(2000, Math.max(window.innerWidth, (window.innerHeight * 16) / 9) * window.devicePixelRatio);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(Math.min(2400, stage * share)));
    c.height = Math.max(1, Math.round((c.width * img.naturalHeight) / img.naturalWidth));
    const g = c.getContext('2d');
    if (!g) return;
    g.drawImage(img, 0, 0, c.width, c.height);
    c.className = img.className;
    c.style.cssText = img.style.cssText;
    img.replaceWith(c);
  } catch {
    // The picture itself stays.
  }
}

// M21. Playwright MCP snippet (browser_run_code_unsafe filename=tools/text-fit.js): text that is cut off or runs
// out of its box, on every menu page and in a bot town with its panels open, on the preview build
// (`npm run preview`, port 4180) at 1280×800. In a browser context of its own, so no saved town is touched.
// 16: also panels lying on each other in the town (written without a browser to try it in; first run: on the PC).
// Returns { screen: [text, what is wrong, by how many pixels] }; `clean`: nothing wrong; `unopened`: buildings whose panel a click didn't open. About a minute.
// Pictures go to `window.__textFit.out` (an absolute folder, set in the page first), if any.
async (page0) => {
  const cfg = (await page0.evaluate(() => window.__textFit).catch(() => null)) ?? {};
  const ctx = await page0.context().browser().newContext({ viewport: { width: cfg.w ?? 1280, height: cfg.h ?? 800 }, deviceScaleFactor: 1 });
  const bad = {}, clean = [], unopened = [];
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    const look = async (name) => {
      await page.waitForTimeout(250);
      const found = await page.evaluate(() => {
        const out = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode()); ) {
          const words = n.data.trim(), e = n.parentElement;
          if (!words || !e || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('script,style')) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          const t = r.getBoundingClientRect();
          if (!t.width) continue;
          let scrolls = false;
          for (let p = e; p && p !== document.body; p = p.parentElement) {
            const s = getComputedStyle(p), b = p.getBoundingClientRect();
            if (/auto|scroll/.test(s.overflowY)) scrolls = true;
            const boxed = s.borderImageSource !== 'none' || p.tagName === 'BUTTON' || s.overflowX === 'hidden';
            const over = Math.max(t.right - b.right, b.left - t.left, scrolls ? 0 : t.bottom - b.bottom, scrolls ? 0 : b.top - t.top);
            if (boxed && over > 1.5) { out.push([words.slice(0, 50), `out of ${p.tagName.toLowerCase()}.${p.className}`, Math.round(over)]); break; }
          }
          if (!scrolls && (t.right > innerWidth + 1 || t.left < -1 || t.bottom > innerHeight + 1 || t.top < -1)) out.push([words.slice(0, 50), 'off the screen', 0]);
        }
        // 16: panels that cover each other. A menu, a card or a new town's page is meant to lie over the town.
        const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        if (![...document.querySelectorAll('.menu-back, .newtown, .town-card, .parley')].some(seen)) {
          const boxes = [...document.querySelectorAll('.panel, .toast, .build-why, .town-tag, .lord-tag, .gen-take, .gen-help, .gen-slots span, .version')].filter((e) => seen(e) && !e.parentElement.closest('.panel'));
          boxes.forEach((a, i) => {
            for (const b of boxes.slice(i + 1)) {
              const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
              const over = Math.min(p.right, q.right) - Math.max(p.left, q.left), down = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
              if (over > 2 && down > 2) out.push([a.className, `lies on ${b.className}`, Math.round(Math.min(over, down))]);
            }
          });
        }
        return out;
      });
      if (found.length) bad[name] = found; else clean.push(name);
      if (cfg.out) await page.screenshot({ path: `${cfg.out}/fit-${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 80 });
    };
    const press = (name) => page.getByRole('button', { name, exact: true }).first().click();
    await page.goto(`http://localhost:${cfg.port ?? 4180}/`);
    await page.evaluate(() => document.fonts.ready);
    await look('title');
    for (const p of ['Settings', 'Controls', 'Credits', 'Help']) { await press(p); await look(p); if (p !== 'Help') await press('Back'); }
    const topics = await page.locator('.topics button').allTextContents();
    for (const t of topics) { await press(t); await look(`help ${t}`); await press('Back'); }
    await press('Back');
    await press('Found a town');
    await look('houses');
    await page.locator('.newtown footer button.main').click();
    await look('crest');
    await press('Found the town');
    await look('founding');
    await page.waitForFunction(() => !!window.__lanternfall && !document.querySelector('.newtown'), null, { timeout: 40000 });
    await page.waitForTimeout(800);
    await look('new town');
    await page.evaluate(() => { const h = window.__lanternfall; h.botTown(1, 40); h.pause(true); });
    await page.waitForTimeout(1500);
    await look('town');
    for (const b of await page.locator('.build-tabs button').all()) { const t = (await b.textContent()).trim(); await b.click().catch(() => {}); await look(`tab ${t}`); }
    await page.keyboard.press('Escape'); // lets go of Demolish
    const kinds = await page.evaluate(() => { const seen = {}; for (const b of window.__lanternfall.state.buildings) seen[b.kind] ??= [b.x, b.y]; return Object.entries(seen); });
    for (const [kind, [x, y]] of kinds) {
      if (/road|wall|lamp|torch/.test(kind)) continue;
      await page.evaluate(([x, y]) => window.__lanternfall.camPose({ tx: (x + 0.9) * 2, tz: (y + 0.9) * 2, yaw: 0.5, pitch: 1.3, dist: 45 }), [x, y]);
      await page.waitForTimeout(120);
      await page.mouse.click((cfg.w ?? 1280) / 2, (cfg.h ?? 800) / 2);
      const shut = page.locator('#hud button:visible', { hasText: /^Close$/ });
      await page.waitForTimeout(150);
      if (!(await shut.count())) { unopened.push(kind); continue; }
      await look(`panel ${kind}`);
      await shut.first().click();
    }
  } catch (e) { bad.stopped = String(e).slice(0, 300); } finally { await ctx.close(); }
  return { bad, clean: clean.join(', '), unopened: unopened.join(', ') };
}

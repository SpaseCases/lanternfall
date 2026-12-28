// The page's first script (9j, M10): the title screen, the saved towns, or a new one's house, crest and rules, then the game.
// The town's walls and flags are baked into its models, so all of it is settled before main.ts builds anything.

import './style.css';
import { sound } from './audio/index.ts';
import { readStored } from './core/storage.ts';
import { listTowns } from './core/saveStore.ts';
import { choose, chosenInAddress, keepChoice, rulesInAddress, type Play } from './game/newTown.ts';
import { REOPEN, type TownCard } from './game/saves.ts';
import { pickHouse } from './ui/housePicker.ts';
import { opensWithStory, SEEN } from './ui/openingPlan.ts';
import { dressPage } from './ui/paper.ts';
import { showTitle } from './ui/title.ts';
import { startFailed } from './ui/startFailed.ts';
import { mountTooltips } from './ui/tooltip.ts';
import { sceneUrl } from './ui/titleScene.ts';
import { pickTown } from './ui/townList.ts';
import { mountVersion } from './ui/version.ts';

const address = new URLSearchParams(window.location.search);

dressPage();
mountTooltips();
mountVersion(document.body);

async function ask(): Promise<Play> {
  sound.title(); // M12: heard from the first click or key on
  document.documentElement.style.setProperty('--scene', sceneUrl());
  const behind = document.createElement('div');
  behind.className = 'scene';
  document.body.append(behind);
  for (;;) {
    let towns: TownCard[] | null;
    try { towns = await listTowns(); } catch { towns = null; }
    // 26: "Open the newer one" loads the page afresh and goes straight back into that place.
    const slot = sessionStorage.getItem(REOPEN);
    sessionStorage.removeItem(REOPEN);
    const newer = slot === null ? undefined : towns?.find((t) => t.slot === Number(slot));
    const want = newer ? { go: 'on' as const, town: newer } : await showTitle(document.body, towns ?? []);
    const pick = want.go === 'new' ? { slot: towns ? 0 : null, open: null } : await pickTown(document.body, towns ?? [], want.go === 'on' ? want.town : undefined);
    if (!pick) continue; // back to the title
    if (pick.open) return pick;
    const town = await pickHouse(document.body, { back: true, saves: pick.slot !== null, story: opensWithStory(towns && towns.length, readStored(SEEN)) });
    if (!town) continue;
    keepChoice(town);
    return { town, slot: pick.slot, open: null };
  }
}

const arms = chosenInAddress(address);
choose(arms ? { town: { ...arms, ...rulesInAddress(address), name: '' }, slot: null, open: null } : await ask());
try {
  await import('./main.ts');
} catch (e) {
  startFailed(document.body); // 16: it used to say "Founding…" for good
  throw e;
}
document.querySelector('.newtown')?.remove();
document.querySelector('.scene')?.remove();

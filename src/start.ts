// The page's first script (9j, M10): the saved towns, or a new one's house, crest and rules, then the game.
// The town's walls and flags are baked into its models, so all of it is settled before main.ts builds anything.

import './style.css';
import { listTowns } from './core/saveStore.ts';
import { choose, chosenInAddress, keepChoice, rulesInAddress, type Play } from './game/newTown.ts';
import type { TownCard } from './game/saves.ts';
import { pickHouse } from './ui/housePicker.ts';
import { pickTown } from './ui/townList.ts';

const address = new URLSearchParams(window.location.search);

async function ask(): Promise<Play> {
  for (;;) {
    let towns: TownCard[] | null;
    try { towns = await listTowns(); } catch { towns = null; }
    const pick = towns?.length ? await pickTown(document.body, towns) : { slot: towns ? 0 : null, open: null };
    if (pick.open) return pick;
    const town = await pickHouse(document.body, { back: !!towns?.length, saves: pick.slot !== null });
    if (!town) continue; // back to the list
    keepChoice(town);
    return { town, slot: pick.slot, open: null };
  }
}

const arms = chosenInAddress(address);
choose(arms ? { town: { ...arms, ...rulesInAddress(address), name: '' }, slot: null, open: null } : await ask());
await import('./main.ts');
document.querySelector('.newtown')?.remove();

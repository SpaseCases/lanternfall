// M10: the title screen: go on with the newest town, the list of towns, a new town, settings and controls.

import { sound } from '../audio/index.ts';
import { loadSettings, saveSettings } from '../core/settings.ts';
import { useBinds } from '../game/binds.ts';
import { refusal, type TownCard } from '../game/saves.ts';
import { lastChoice } from '../game/newTown.ts';
import { HOUSE_CREST } from '../sim/noble.ts';
import { creditsPage } from './credits.ts';
import { showHelp } from './helpPage.ts';
import { playOpening } from './opening.ts';
import { mountSheet, type Entry } from './pauseMenu.ts';
import { controlsPage, settingsPage, type SettingsHooks } from './settingsPages.ts';

export type TitlePick = { go: 'on'; town: TownCard } | { go: 'towns' } | { go: 'new' };

export function showTitle(root: HTMLElement, towns: TownCard[]): Promise<TitlePick> {
  const settings = loadSettings();
  useBinds(settings.keys);
  const h: SettingsHooks = { settings, changed: () => { saveSettings(settings); sound.volumes(settings); } };
  const sheet = mountSheet(root, 'title');
  const newest = towns.filter((t) => t.outcome !== 'lost' && refusal(t.version) === null).sort((a, b) => b.saved - a.saved)[0];
  return new Promise((done) => {
    const pick = (p: TitlePick) => (): void => { sheet.close(); root.querySelector('.menu-back')?.remove(); done(p); };
    const first = (): void => {
      const entries: Entry[] = [
        ...(newest ? [{ label: `Continue ${newest.name}`, go: pick({ go: 'on', town: newest }), main: true }] : []),
        ...(towns.length
          ? [{ label: 'Your towns', go: pick({ go: 'towns' }), main: !newest }]
          : [{ label: 'Found a town', go: pick({ go: 'new' }), main: true }, { label: 'Open a town from a file', go: pick({ go: 'towns' }) }]),
        { label: 'Settings', go: () => sheet.page('Settings', settingsPage(h), first) },
        { label: 'Controls', go: () => sheet.page('Controls', controlsPage(h), first) },
        { label: 'Help', go: () => showHelp(sheet, h, first) },
        { label: 'Watch the opening', go: () => void playOpening(lastChoice()?.crest ?? HOUSE_CREST.frontier).then(sound.title) },
        { label: 'Credits', go: () => sheet.page('Credits', creditsPage(), first) },
      ];
      sheet.list('Lanternfall', 'Hold the valley until the snow melts', entries);
    };
    first();
  });
}

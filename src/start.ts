// The page's first script (9j): asks for the house and the crest, then starts the game. The town's
// walls and flags are baked into its models, so the choice comes before main.ts builds anything.

import './style.css';
import { choose, chosenInAddress, keepChoice } from './game/newTown.ts';
import { pickHouse } from './ui/housePicker.ts';

const given = chosenInAddress(new URLSearchParams(window.location.search));
if (given) choose(given);
else {
  const town = await pickHouse(document.body);
  keepChoice(town);
  choose(town);
}
await import('./main.ts');
document.querySelector('.newtown')?.remove();

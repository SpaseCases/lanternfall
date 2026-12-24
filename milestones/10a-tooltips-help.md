# Milestone 10a: Tooltips and help (☁🖥 Either, branch `m10a-tooltips-help`)

Goal and done-when: `GAME_DESIGN.md` row 10a. Sonnet 5.6 medium. Starts from `main` once 10 is merged.

## Open questions
1. Tooltips on a trackpad or by keyboard: show on hover after a short wait (recommended), or only while a key is held?
2. How long is the help screen: one short page per system, picked from a list (recommended), or one long page?
3. Should the help say exact numbers (costs, days, damage), or only costs and what a thing needs (recommended)?

## Scope
- A tooltip on every build button, panel, resource and order: what it is, what it costs, what it needs.
- A help screen from the title and pause menus: the controls (overhead and as the general) and the main systems.
- Numbers come from `config.ts`, keys from `binds.ts` (`key(id)`), so neither goes stale.
- A test that every building, order and resource has its text.

## Where things are (from 10)
- `src/data/tools.ts`: `TOOLS`, `TABS`: the list of what can be built. `src/ui/hud.ts`: the build bar, goods strip and Stores sheet; many boxes still carry a plain browser `title`, which these tooltips replace.
- `src/ui/pauseMenu.ts` (`mountSheet`, `mountPauseMenu`), `title.ts` (`showTitle`), `settingsPages.ts` (`controlsPage` already lists the keys): add Help beside them.
- `src/ui/hintWords.ts`: the hints' words; keep the help's wording in step with them.
- `src/ui/paper.ts` `dressPage` and `style.css`: the paper classes (`slip` suits a tooltip).
- `src/ui/armyPanel.ts`: the squad orders. `foodWords.ts`: the food tips.

## Result (2026-12-24)
Owner's answers: tooltips "Hover, short wait"; help "Short pages from a list"; numbers "Costs and needs".

- `tooltip.ts` shows every `title` as a paper slip after 0.45 s (pointer or keyboard focus), so new panels only need a `title`.
- Build tools: name and key, what it is, `Costs:`, `Needs:`. Goods, panels, squad orders and tactics have theirs.
- Help on the title and pause menus: 12 pages (two of controls).
- Damage, range and worker figures were taken out of the old tool tips. Recipes and costs come from `config.ts`.
- Pictures: `10a-shots/`.

Checked: typecheck, `npm test`, build; the title-screen help and two tooltips in the browser pane. Not looked at: the pause menu's Help button, panel tooltips inside a late town, keyboard focus, a trackpad.

Playtest (owner): learn one new system (say the army) from the tooltips and help alone, and report what they didn't answer.

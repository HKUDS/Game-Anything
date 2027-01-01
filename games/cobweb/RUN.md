# Farm Lab v0.3.5

Open `game/index.html` directly in your browser or run the following command from the repository root.

```sh
node harness/cli/ga.mjs serve games/cobweb
```

## Ten levels

Use the menu above the title to switch between the free lab and any level you have unlocked.
Switching modes starts a new run. Your browser saves the highest level you have unlocked.

To win, your balance after 120 months must be at least one cent higher than that of every other farm.
During the final production cycle, all farms sell their remaining animals and stop buying new ones.
The settings for all ten levels are in `game/rules.js`. All farms pay the same cost per animal within a level.

## Level 6 – Converging cobweb diagram

All nine competing farms base their decisions solely on the most recent market price.
Keep your production at 100 animals per month. In month 24, open the office and turn to the fourth page.
With a six-month production delay, each delivery reduces the gap between market supply and equilibrium
to at most 84% of its previous size.

## Free lab

Set the production time before you start. You can adjust the other sliders at any time.
The simulation has no time limit and pauses when you enter the office.

Each of the nine competing farms uses a different moving average based on the most recent
1, 2, 3, 4, 5, 6, 9, 12, or 18 monthly prices available.
Each farm starts with a production target of 100 animals. For every euro its average price rises above
or falls below €200, the farm raises or lowers its target by one ninth of the total competitor response
you set.

The orange line shows the highest balance among your competitors each month.
Each animal on screen represents a group of animals of the same age.

## Source code

`game/rules.js` defines the market rules, and `game/farm.js` draws the farm.
`game/main.js` connects both to the controls and charts.

## Tests

Run the following command from the repository root to test all ten levels, monthly settlements,
and the free lab without a browser.

```sh
node games/cobweb/market.test.mjs
```

## Languages and version

The game uses your browser language and falls back to English if that language is unavailable.
To override the language, append a query parameter such as `?lang=fr` to the URL.

After editing `game/i18n/*.json` or changing the version in `ga.json`, run the following command
from the repository root to regenerate `game/locales.js` for offline use.

```sh
node games/cobweb/build-i18n.mjs
```

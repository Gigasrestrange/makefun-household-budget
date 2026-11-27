# Larder — the household budget, kept in order

[![make.fun · best-household-budget-site-20261126-1457](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/Gigasrestrange/makefun-household-budget/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/Gigasrestrange/makefun-household-budget/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)

Larder is a household budget site made of plain static files: no build step, no framework, no
network requests. Everything a household enters stays in its own browser (localStorage).

## Pages

| Page | What it does |
| --- | --- |
| Dashboard | Income, spending, left to spend and savings rate for the month; spending by category; six-month trend; categories closest to their limit; bills due next; savings goals; latest transactions |
| Budget | A monthly limit per category with progress bars, the plan check (income − budgets − savings) and a 50/30/20 check |
| Transactions | Add, edit, delete (with undo), search, filter by category and month, sort by any column |
| Bills | Recurring bills, a calendar of due dates, paid / due / overdue, mark paid |
| Savings goals | Progress, monthly contribution, projected date, a 24-month projection chart |
| Debt payoff | Snowball against avalanche against minimums only, with a balance chart |
| What-if | Change pay or any category's cost, add a one-off cost, and see the next twelve months |
| Reports & CSV | Month-by-month tables, top payees, CSV export and import |

It opens with a sample household — the fictional Marlowe family of four — generated up to today's
date, so every figure on every page is added up from the same list of transactions.

## Layout

- `app/` — the site. `index.html`, `styles.css`, `app.js` (routes and shell), `core/` (store, sums,
  charts, formatting, CSV, debt simulation, sample data) and `pages/` (one file per page, loaded
  when first opened).
- `main.ts` — the hand-in program: copies `app/` and `screenshots/` to the output folder and writes
  `dossier.json` with `vendor/makefun-frontend.ts` (the kit's file, unchanged).
- `serve.ts` — a local preview server: `node serve.ts`, then open http://127.0.0.1:8080/.
- `screenshots/` — real renders of the site in headless Chromium.

## Run

```sh
node serve.ts                              # preview
MAKEFUN_OUTPUT_DIR=out node main.ts        # hand-in output
```

Charts are SVG drawn in code, with tooltips on hover, touch and focus; arrow keys walk the values.
Light and dark mode follow the system and can be switched with the button in the top bar.

MIT licensed.

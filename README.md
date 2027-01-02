# Varv

A running plan and log that shows one run at a time. *Varv* is Swedish for a lap.

Static site: plain JS, no build step. Nothing personal is in this repository. The plan, the runs, the sleep and the ticks are JSON files in a private one, `varv-log`, which the app reads with a token that opens only that.

- [Vision, principles and persona](docs/vision.md)
- [Learning log](docs/learning-log.md)
- [Ideas parking lot](docs/ideas.md)
- [Changelog](CHANGELOG.md)

Run locally: `python3 -m http.server` and open it in a browser. The themes come from the launchpad's site (repo `ivaturi.github.io`); without it, Varv shows its built-in simple look. Test after any change: `node tools/test.mjs`.

## How it's put together

- `js/plan.js`: the plan as days, how it moves when a run is missed, which run belongs to which day, and what a run says. No screens, so the test can try it.
- `js/plan.js` also takes what you changed: the days you picked for a week, and single runs. Without them the plan comes out as written.
- `js/make.js` makes a plan from a few answers, in the same shape as `plan.json`.
- `js/guide.js`: the kinds of runs and the notes. Every number comes from the plan.
- `js/store.js`: the ticks on this device, and the sync. The token is under `varv.repo.token`.
- `js/wrapped.js`: the cards of a month's or a year's wrapped.
- `js/quotes.js`: the quotes on home until a run is done.
- `js/tales.js`: the quotes on home after a run.
- `js/chart.js`: the small graphs. `js/ran.js`: the graphs in bars, of a run and of trends, and the finger that reads them. `js/wheels.js`: the two wheels that pick the period in trends.
- `js/app.js`: the screens. `js/theme.js`: the theme, the texture, the typeface and light or dark.
- New runs and sleep are fetched from Garmin by a job in `varv-log`. "done" starts it; it also runs a few times a day.
- `coach.json` comes from the same job, which asks Claude and uses `js/plan.js` from here, so the coach and the app agree on the plan.
- For a new version, change the number in `js/app.js`, `index.html` and `CHANGELOG.md`; the test checks that they agree.

A push to `main` runs the test and deploys.

MIT, see [LICENSE](LICENSE). The Inter font has [its own licence](fonts/Inter-OFL.txt).

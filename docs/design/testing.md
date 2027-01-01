# Testing: what the suite costs and why it is shaped this way

> Design notes, moved out of `AGENTS.md`. Read this before touching `tests/`, `playwright.config.js` or the CI workflows.
> The rules in short, and every other area, are in [AGENTS.md](../../AGENTS.md).

## Every test boots its own playground

`npm test` on its own runs against whatever `dist/` already holds, so on a fresh
clone it fails as a 30-second `webServer` timeout rather than as "nothing is
built" — `npm run check` is the entry point that cannot be typed in the wrong
order. It leaves out exactly one thing `check.yml` does: `npx playwright install
chromium`, a browser download rather than a step, which `npm test` then asks for
by name (CONVENTIONS section 3 asks for that omission to be named here).

Every test boots its own playground - about three and a half seconds of
the four seconds a typical test takes - and that is deliberate, measured
and kept. Two ways of spending less were looked at on 2026-10-10. Fewer
workers than Playwright's default of half the cores (a boot keeps three
threads busy, so "a worker per three cores"): on 4 cores the shell, boot,
embed and editor specs took 215 s on two workers and 317 s on one, because
a boot's three threads are not busy at once and two of them idle for most
of a test. And one boot per file with a shared page for the specs that
only read: there are almost none - `bfcache.spec.js` boots nothing,
`site-memory.spec.js` is about what each visit leaves in storage,
`view-edit.spec.js` saves on every test, and `shell.spec.js` edits, shares,
switches Auto and moves the splitter; the handful that only look (the bar's
two ends, the phone layouts) each need a viewport of their own. A shared
page would have bought a minute and cost the isolation that lets a failure
be read on its own. The full suite is 422 tests and more, and about
twenty-five minutes on 4 cores in one run - which is why CI runs it in four
shards (three thirds of Chromium and WebKit on its own), and the wall clock
is the build plus the slowest shard. (It was 382 tests and about sixteen
minutes when the measurement above was taken.)

The tests are the gate: everything runs through a real browser, and
`tests/samples.spec.js` imports the list of samples the page carries (`build/samples/index.json`) and drives every entry —
a sample without a test is not possible. CI:

| | |
|---|---|
| `check.yml` | every non-main branch and pull request: the composite build action (`.github/actions/build`, with caches for `deps/`, `~/.ui5` and the downport), the size budget, `npm test`. The tests run in **four shards**, one runner each: three thirds of the Chromium project (`--project=chromium --shard=n/3`) and the WebKit project on its own (`--project=webkit`, the only runner that installs WebKit) - split by test count over one combined list, the near-free file checks filled the first shard and every WebKit boot landed in the last. The build is two minutes with its caches warm, so the wall clock is the build plus the slowest shard. In CI, two Playwright workers per runner, traces on a retry only, and the service worker blocked in every spec but `worker.spec.js` (`playwright.config.js`) |
| `pages.yml` | pushes to `main`, and nightly: the same four test shards, a fifth runner that builds the artefact beside them, then deploy `dist/` to GitHub Pages once all five are green and the `lint` job with them — a red test never publishes |
| `lint` (in both) | one runner beside the shards: `npm run lint`, `npm run typecheck`, `npm run test:unit` - no build, no browser |
| `upstream.yml` | weekly: build and test against upstream `HEAD` without moving the pins, and open or extend an issue when that fails, so a bump stays a two-line commit |

## Every spec starts with the first steps closed

A fresh browser profile is a first visit, and a first visit on the default
sample gets the first-steps strip between the editor and the panel
([panel.md](panel.md)) - which no test but one is about. So
`playwright.config.js` gives every test a `use.storageState` with
`abap2ui5-playground:first-steps=closed` for the test server's origin (in the
config rather than `tests/helpers.mjs`, because most specs open the page with
`page.goto( )`). `tests/onboarding.spec.js` empties it again
(`test.use({ storageState: … })`); a context a test makes for itself with
`browser.newContext( )` starts empty and sees the strip.

## What the newer specs hold

- `onboarding.spec.js` - the first-steps strip (when it shows and when not,
  its four buttons, closing for good) and the lesson bar.
- `original.spec.js` - Compare with the original (the diff dialog) and Reset
  to it, one Ctrl+Z away.
- `csp.spec.js` - the playground's own Content-Security-Policy: no violation
  through boot, Run, the debugger, the samples dialog and both AI pages.
- `a11y.spec.js` - axe-core's WCAG 2.0, 2.1 and 2.2 A/AA rules and its best
  practices over the page's own markup (Monaco and the app frame left out):
  after boot, the samples, share and about dialogs, light and dark, and the
  phone's row and menu. Every finding fails, whatever its impact, with no
  allowance. Its first run found the ⋯ menu's Reset and
  Compare named differently from what they show (`label-content-name-mismatch`),
  and the tool's name in the accent at 4.35:1 on the sunken page - since
  2026-11 it is `--accent-text` (one-site.md). Since 2027-01 also the site's
  other documents (`OTHER_PAGES`: the AI App Builder, the AI Agent, the 404
  page, the embed page), each light, dark and on a phone - the workbench had
  been the only page opened, and the first run over the rest found the AI
  Agent's app strip a `tablist` owning buttons that are not tabs (now a
  group of pressed buttons), the 404 footer's links at the same 4.35:1, its
  search button named without the word on it, the embed page's code blocks
  scrolling out of the keyboard's reach and, on a phone, the two AI pages'
  brand link left without a name. WCAG 2.2 and the best practices, and the
  impacts below serious, came later the same month and found three more: the
  samples dialog's filter boxes and the lesson bar's buttons under 24px with
  no room of their own (`target-size`), and the embed page with no landmark.
  Two things the spec does for itself, both learned from a red run that was
  not the page's fault: `check( )` waits for every animation that ends
  before it lets axe look (the studio's panes fade in for a third of a
  second, and a bar at 70% opacity is a contrast finding - one run in
  thirty), and an opened menu is checked on its own (`within`), because what
  it half covers is a target too small for as long as it is open. Last, what
  axe cannot see: **forced colours** (`forcedColors: "active"`, Windows'
  contrast themes), where a state shown by a background is not shown - the
  spec holds that the open panel tab, the open file, the studio's stage and
  the Agent's app on screen still differ from their neighbour, and that the
  editor takes Monaco's contrast theme and gives it back.
- `node/doc-paths.test.mjs` - a file the guidance names is a file that is
  there: every repository path in backticks in `AGENTS.md`, `README.md`,
  `CONTRIBUTING.md` and `SECURITY.md`, and every test a design doc names
  (three had moved to `tests/node/` and the sentences had not). What is
  named on purpose and is not here - history, another repository's file -
  is its `ELSEWHERE`, with the reason.
- `ui5-floor.spec.js` - the bar's UI5 select and Config → abap2UI5 lint kept in step,
  stored, and the check run again.
- `help.spec.js` - `?` on the workbench, the studio and the Pilot: "<tool> -
  help", what this tool does and the key table, each about its own page; the
  status right after the main controls; Share through Export; the phone's
  pill tabs alike on all three pages.
- `palette.spec.js` - the command palette: Ctrl+K outside the editor and not
  inside it, filter, arrows, Enter running Run, an appearance and an Export
  entry, the ⌕ in the ⋯ menu, the studio's and the Pilot's commands.
- `layout-editor.spec.js` - Open in Layout Editor's two hand-overs (`?src=`
  for an unchanged GitHub class, clipboard + `#playground=` otherwise).
- `tables.spec.js` - a table of the reader's own, created afresh at every Run.
- `state.spec.js` - the State tab, attributes per roundtrip with the changes
  marked.
- `isolation.spec.js` - the AI pages' app frame on an opaque origin, reaching
  neither page, location, storage nor `caches`; a forged message ignored; the
  playground's frame offered no page object; the runtime worker, and an app's
  `WRITE '@KERNEL'`, finding no cache, database or nested worker.
- `worker.spec.js` also plants a forged `shell.mjs` and chunk in the cache:
  not run, the cache restored.

## The second layer: `tests/node/`

Playwright used to be the only test layer. The pure modules - the builder
chain read, written and patched, share links, the zip, gists, deep links,
the matcher, the parser hint, the sample markers, the tables, Format's rules
- are now held by `node:test` as well (`npm run test:unit`, over
`tests/node/*.test.mjs`): no build and no browser, seconds rather than
minutes. `tests/node/dom.mjs` gives them a DOM over `@xmldom/xmldom` where
they need one, and the chain tests run on a fixture copied from
abap2UI5/samples (`z2ui5_cl_smp_app_494`, `tests/node/fixtures/`).
`playwright.config.js` ignores `node/**`, so neither runner picks up the
other's files. CI runs them in the `lint` job with `npm run lint` and
`npm run typecheck`, beside the shards.

`PORT` moves the test server and the tests' `baseURL` together
(`playwright.config.js`), so two checkouts can test at once:
`PORT=8091 npm test`.


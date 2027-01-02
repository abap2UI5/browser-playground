# AGENTS.md

The abap2UI5 browser playground: a static page on GitHub Pages - Monaco and
abaplint on the left, a real abap2UI5 app on the right. The ABAP is transpiled
to JavaScript in the browser and runs against the actual framework (itself
transpiled at build time from a pinned commit), with no backend of any kind.
On the same origin: the AI App Builder (`/ai/`), the AI Agent (`/pilot/`), the
embed kit documentation pages use, and `samples/apps.json` with the forwards
of the old catalogue addresses.

This file is rules and commands. **Why** a rule exists - the measurement, what
was tried and refused - is in `docs/design/<area>.md` (index at the end); read
the one for the area you touch. Which module does what is
[docs/modules.md](docs/modules.md), generated from the modules' own opening
comments. [README.md](README.md) is for users.

## Layout

`deps/`, `build/`, `dist/` and `dist-artifact/` are generated and gitignored - never commit them.

| Folder | What |
| --- | --- |
| `src/shell/` | The page every tool shares: boot (`main.mjs`), which page this is (`page.mjs`), layout, status, storage, theme, help, the bar's menus, `index.html`, `shell.css`, `sw.js`, the frame's `frontend-bridge.js` |
| `src/workbench/` | The playground: Run, the app frame, the panel and its tabs, the debugger, View edit, samples, drafts, lessons |
| `src/editor/` | Monaco and the registry worker: abaplint, the abap2UI5 linter, the transpiler, Format |
| `src/runtime/` | The transpiled framework in a worker: roundtrips, classes, SQLite, unit tests, the debugger's hooks |
| `src/protocol/` | `channels.mjs`: what each postMessage channel may carry |
| `src/share/` | Share links, `?src=`, gists, the Share dialog, abapGit export, the embed messages |
| `src/ai/`, `src/pilot/` | The AI App Builder and the AI Agent (chunks, their pages only) |
| `src/family/` | `@abap2ui5/site-kit`: what the four tools agree on; imports nothing outside itself |
| `src/catalogue/`, `src/embed/`, `src/examples/`, `src/abap/`, `src/fonts/`, `src/types/` | The 404's styles, the embed loader, `?src=` test targets, `zcl_pg_bridge`, Inter, the type check's declarations |
| `src/vendor/agent/` | abap2UI5/mcp-server's agent client, copied unchanged by `tools/vendor-agent.mjs` - never edited here |
| `tools/` | The build (`build.mjs`: deps → framework + UI5 → catalogue → site), budgets, dev server, `module-index.mjs` |
| `tests/*.spec.js`, `tests/node/` | Playwright against the built `dist/`; `node:test` over pure modules |

## Commands

```sh
npm ci
npm run build      # first run takes minutes
npm run serve      # dist/ on http://localhost:8080, also under a subpath - this machine only; HOST=0.0.0.0 for a phone on the network
npm run build:artifact  # dist-artifact/ from dist/: the workbench as a Claude artifact (about 140 files; not publishable as it stands - docs/design/build-pipeline.md)
npm run check      # check:fast -> build -> check:size -> check:instrument -> test (what check.yml runs)
npm run check:fast # lint, typecheck, test:unit, check:search-engine - check.yml's lint job: seconds, no build, no browser
npm test           # Playwright against whatever dist/ holds (fails as a webServer timeout on a fresh clone)
npm run lint       # ESLint
npm run typecheck  # tsc over src/ (see Types)
npm run test:unit  # node:test, no build, no browser - includes the channel, site-kit and module-index checks
node tools/module-index.mjs   # rewrite docs/modules.md after adding, moving or re-describing a module
```

`PORT=8091` moves the test server; `PW_WEBKIT=1` adds WebKit; `PG_DEBUG=1`
builds unminified with source maps. `npx playwright install chromium` is the
one download `npm test` asks for by name. Two measurements are not part of
`npm test`: `RUNNABLE_JSON=… npm test -- docs-examples` (the documentation's
Run buttons) and `AI_EVAL_KEY=… npm test -- ai-eval` (billed to the key).

## CI

| | |
|---|---|
| `check.yml` | Branches and PRs: a `lint` job (lint, typecheck, test:unit, check:search-engine) beside four test shards (Chromium ×3, WebKit), each building with `.github/actions/build` and checking the size budget and the debug build |
| `pages.yml` | `main` and nightly: the same, plus the artefact; deploys only when all are green |
| `upstream.yml` | Weekly: build and test against upstream `HEAD`, issue on failure |
| `docs-examples.yml`, `ai-eval.yml` | Weekly measurements, not gates |
| `bump-linter.yaml`, `bump-sources.yaml`, `dependabot.yml` | Pin moves behind the full gate |

The tests are the gate: everything user-visible runs through a real browser,
`tests/samples.spec.js` drives every carried sample, a red test never publishes.

## Toolchain and types

Node 22. Every npm dependency is pinned exactly - the transpiler, abaplint and
the linter end up in the bundle a visitor downloads. Actions are pinned to
commits. The linter moves weekly by `bump-linter.yaml`; the framework and
samples pins by `bump-sources.yaml` (or by hand in `tools/fetch-deps.mjs`).

Every module under `src/` that `jsconfig.json` covers starts with
`// @ts-check` and passes `npm run typecheck`; `tests/node/ts-check.test.mjs`
fails on one that does not. That is the page's modules and what runs beside
the page - the runtime worker (`src/runtime/`), `sw.js`, the frame's
`frontend-bridge.js` and the embed loader; what a file cannot say for itself
(the names the build writes into `sw.js`, UI5's `sap`, the injected `Buffer`)
is declared in `src/types/globals.d.ts`. The two byte copies
(`src/vendor/agent/`, `src/family/search-engine.mjs`) are checked where they
are written.

## Rules

Each group names the design doc that explains it. Keep them true.

**Build** ([build-pipeline.md](docs/design/build-pipeline.md), [build-traps.md](docs/design/build-traps.md))
- No samples live here: class names in `src/editor/sample-list.mjs`, resolved against the samples pin; a missing class fails the build.
- Every build step is cached by a stamp over its inputs and checks its outputs exist. abaplint and the transpiler run from `node_modules/.bin`, never `npx`.
- The transpiler's `addCommonJS` and the esbuild flags (`keepNames`, injected `Buffer`, console/crypto shims) are load-bearing; the generated frontend (`z2ui5_cl_ui5f_*`) is a stub.
- `build-ui5.mjs` fails loudly if `frameOptions="trusted"` or the ComponentSupport `data-settings` it patches are gone.
- Generated markers (`modulepreload`, `__EDITOR_PRELOADS__`, `__EDITOR_CSS__`, `__THEME_BOOT__`, `__THEME_MENU__`, the precache list) are written by the build, never by hand.

**Runtime** ([runtime.md](docs/design/runtime.md))
- The frame POSTs to its own URL (component data `endpoint: "index.html"`, `ownsPage: true`; `COMPONENT_DATA` in the bridge, compared by the build). The bridge intercepts by origin and pathname only.
- Frame and page exchange messages only, never reach into each other's window. Nothing secret goes to a frame. The frame is sandboxed without `allow-same-origin` on `/ai/` and `/pilot/`, and on every page for code a stranger's link brought (`linked-code.mjs`): a new way to open code says whose it is (`holdLinkedCode( )`).
- Every message name is in `src/protocol/channels.mjs`; `tests/node/channels.test.mjs` reads both ends of each channel against it.
- The runtime worker imports `lockdown.mjs` first.
- The workbench and both AI pages carry `playgroundPolicy()` (`tools/html.mjs`): no `unsafe-eval`, scripts by hash; a new host goes into the policy or `tests/csp.spec.js` fails.
- Run = a fresh database and the app restarted in place where possible. The first app may start from the build's own compile of the default sample (`headStart( )`, `editor/first-run.json`) - only for exactly those files under the default abaplint settings, and the first `run( )` takes it over rather than starting again.

**Debugger** ([debugger.md](docs/design/debugger.md))
- The playground's page runs the debug build; an embed only with `?debug=1`; `?view=app`/`full` and the AI Agent the plain build, byte for byte.
- A hook goes on an existing line, never a new one; an instrumented chunk is parsed before it leaves the worker and falls back to the plain one; `check-instrument.mjs` stays green over the corpus.
- Nothing typed is evaluated as code: watches, conditions and hover are paths (`parsePath()`).
- Debugger commands bypass the worker queue; Stop terminates the worker (`DEBUG_STOPPED`). The chunk imports no shell module.

**Load time** ([load-time.md](docs/design/load-time.md))
- Both workers start from the inline script in `index.html`; preloads match what the page fetches. The frame's first-load preloads in `app/index.html` are written by `build-ui5.mjs` from `appFirstLoad( )`, never by hand.
- The service worker caches a core asset only if it hashes to the build and verifies a hit before serving it (`verifiedHit()`); a new document goes into `DOCUMENTS` in `sw.js` and `writeServiceWorker()`.
- A chunk never imports a shell module - what it needs is handed to its setup function.
- The size budget (`check-size.mjs`) holds; the shell entry stays free of Monaco; the corpus parses in 256 KB of stack.
- Never `window.prompt()`/`alert()`; never `blur` as cancel in a shell input; every `localStorage`/`sessionStorage` access through `storage.mjs` (bar `theme-boot.mjs`); nothing keeps a page out of the back/forward cache (`tests/bfcache.spec.js`).

**Editor and checkers** ([checkers.md](docs/design/checkers.md), [format.md](docs/design/format.md), [panel.md](docs/design/panel.md))
- An abaplint error blocks Run; an abap2UI5 linter finding never does; separate marker owners.
- A stored setting is validated like a typed one, forgotten at its default, never restored in an embed. A file set identical to a carried sample is not stored as a draft.
- Format, Fix them, View edit, Reset: one edit per file (one Ctrl+Z), nothing guessed. `FORMAT_RULES` is layout only.
- View edit refuses with a sentence what it cannot do; a written chain's layout is the linter's (`@abap2ui5/linter/chain-write`), no second writer.

**The bar and the panel** ([phone.md](docs/design/phone.md), [panel.md](docs/design/panel.md))
- The workbench row carries undo, redo, Samples, Run, Auto, the status and Export. Everything marked `data-overflow="menu"` is behind ⋯ at every width; below 820px the bare `data-overflow` controls join it. Every control in the menu is also a palette command.
- The panel strip carries Problems, View, Roundtrips, Debugger; the six `is-secondary` views are behind More and stand in the strip while open.
- The first-steps strip is a row between editor and panel, never over the code; it never shows on an embed, an app-only page, the AI pages or anything a link opened.
- Below 820px: one toolbar row, the panel starts folded, Run brings the app forward only when it started one, autorun never moves the caret or the pane.

**AI** ([ai-chat.md](docs/design/ai-chat.md), [ai-pilot.md](docs/design/ai-pilot.md))
- A key is held in memory for the visit, never stored, and goes only to the server it was typed for. The Pilot opens a link's code only after asking.
- The model's tools go through the reader's paths (`replaceWith()`, `run()`); the conversation is append-only; agent chunks stay out of the precache.
- The studio's target system is abaplint's `version`, nothing of its own.

**Public surfaces and the family** ([public-surfaces.md](docs/design/public-surfaces.md), [sample-catalogue.md](docs/design/sample-catalogue.md), [one-site.md](docs/design/one-site.md))
- Share links, `?src=`, `?gist=`, `?embed=`, `?view=`, `?readonly=`, `?lines=`, the embed loader and its messages, `abap-highlight.mjs`'s export and `apps.json`'s fields are contracts with abap2UI5/docs and abap2UI5/samples-site; a docs change needing new behaviour ships after the playground deploy. `#playground=` is read by the layout editor too.
- An embedded playground never reads or writes the stored draft or settings.
- The catalogue build degrades per repository and never fails the build.
- The four tools wear one look (the studio's). What they agree on is `src/family/` (`@abap2ui5/site-kit`); until it is published, the layout editor carries `family.mjs` byte for byte as `src/family.js`, and `search-engine.mjs` is abap2UI5/docs' `scripts/lib/search-engine.js` byte for byte (`npm run check:search-engine`). A palette change goes to the layout editor's `styles.css` and `src/catalogue/catalogue.css` too.

**Tests** ([testing.md](docs/design/testing.md))
- Anything user-visible is tested through a real browser against `dist/`; logic that needs no DOM is a `node:test` in `tests/node/`, not a browser spec.
- Every spec starts with the first-steps strip closed; only `tests/onboarding.spec.js` clears it. A control that may be in a menu is pressed with `pressBar()` / `openPanelTab()` from `tests/helpers.mjs`.
- A new document of the site goes into `OTHER_PAGES` in `tests/a11y.spec.js`: axe runs over every page, light, dark and on a phone - WCAG 2.2 AA and the best practices, every impact. A state shown by a background alone (selected, pressed, current) also gets a line in the `forced-colors` block at the end of `shell.css` or `pilot.css`.
- A file moved or removed is renamed in the documents that name it: `tests/node/doc-paths.test.mjs` holds `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md` and the tests the design docs name to the tree.

## Deliberate limits - do not "fix" these

- **The first file is the app** - positional, so a deep link never renames what it points at.
- **Only what the transpiler implements**, reported in the panel; no fallback.
- **Only the UI5 libraries in `UI5_LIBRARIES`** (`src/shell/ui5-libraries.mjs`); SAPUI5-only libraries cannot join an OpenUI5 build.
- **No IndexedDB persistence of the drafts database**: Run starts fresh, tables included.
- **The corpus ships whole**, method bodies included, wherever there is an editor - reading the framework is the playground (numbers in [load-time.md](docs/design/load-time.md)). The pages without one (`?view=app`, `?view=full`, the AI Agent) take `corpus-slim.json`, the same objects without the bodies.
- **The generated frontend is a stub**, and the open-abap classes nobody reaches stay in the bundle (measured, not worth it).
- **The debugger stops in the reader's classes only.**
- **The `?src=` host allow list stays short.**

## Read the design doc before touching…

| You are touching | Read |
| --- | --- |
| `tools/`, build steps, pins, stamps, esbuild, splitting | [build-pipeline.md](docs/design/build-pipeline.md), [build-traps.md](docs/design/build-traps.md) |
| `src/runtime/`, the frame bridge, `frame-link.mjs`, `run.mjs`, restart in place, tables | [runtime.md](docs/design/runtime.md) |
| Boot order, workers, preloads, chunks, `sw.js`, `check-size.mjs`, `storage.mjs` | [load-time.md](docs/design/load-time.md) |
| The narrow layout, the bar and its menu, Auto | [phone.md](docs/design/phone.md) |
| Format | [format.md](docs/design/format.md) |
| abaplint, the linter, Config, stored settings, drafts, Fix them, Reset | [checkers.md](docs/design/checkers.md) |
| The debugger | [debugger.md](docs/design/debugger.md) |
| The panel, View edit, unit tests, dumps, first steps and lessons | [panel.md](docs/design/panel.md) |
| `src/ai/` | [ai-chat.md](docs/design/ai-chat.md) |
| `src/pilot/` | [ai-pilot.md](docs/design/ai-pilot.md) |
| `src/share/`, `?src=`, embeds, the samples dialog | [public-surfaces.md](docs/design/public-surfaces.md) |
| `src/catalogue/`, `build-catalogue.mjs`, redirects, the 404 | [sample-catalogue.md](docs/design/sample-catalogue.md) |
| `src/family/`, the look, anything shared with other abap2UI5 sites | [one-site.md](docs/design/one-site.md) |
| `tests/`, `playwright.config.js`, CI | [testing.md](docs/design/testing.md) |

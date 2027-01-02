# Security policy

## Reporting a vulnerability

Please use the GitHub Security Advisory
["Report a Vulnerability"](https://github.com/abap2UI5/browser-playground/security/advisories/new)
tab. Do not open a public issue for a security report.

Expect an acknowledgement within a few days. This project is developed
alongside other work, so a fix is agreed rather than promised by a date — the
advisory is where that conversation happens.

## Supported versions

Only what is **currently deployed** at
[abap2ui5.github.io/browser-playground](https://abap2ui5.github.io/browser-playground/) is
supported. There are no released versions to patch: `main` is the site, and a
fix is deployed by merging it.

## What this site is, from a security point of view

- **There is no server of ours.** The ABAP in the editor is transpiled to
  JavaScript and run **in the visitor's own browser**, against a bundled
  OpenUI5. No backend, no SAP system, no account. The site is static files on
  GitHub Pages, and the playground itself sends nothing a visitor types
  anywhere. Three things leave the browser, each only when the visitor asks
  for it:
  - **a linked file is fetched** - `?src=` from the hosts below, `?gist=` from
    `api.github.com`;
  - **a gist is written** with a GitHub token the visitor types into the Share
    dialog: the open files go to `api.github.com` under that token
    (`src/share/gist.mjs`);
  - **the AI App Builder (`/ai/`) and the AI Agent (`/pilot/`) talk to a
    model**: the conversation, the code and what the running app shows go to
    `api.anthropic.com` under the visitor's own API key - or to the
    OpenAI-compatible server they typed instead, which may be one on their own
    machine (`src/ai/llm-provider.mjs`).

  A key or token is **held in memory for the visit and never stored**, and
  goes only to the server it was typed for. Each page's Content Security
  Policy names what it may reach (`playgroundPolicy()` in `tools/html.mjs`):
  the playground only GitHub's three hosts; the two AI pages any `https:`
  host, because a model server is whatever the visitor types.
- **The code you write is yours and stays local.** A share link carries every
  open file in the **URL fragment** (deflate-raw, `src/share/share.mjs`), and a
  fragment is never sent to a server by the browser. Anyone you hand the link
  to can read it, which is the point of sharing — treat a share link as public.
- **`?src=` has a host allow list, deliberately short.** The playground fetches
  on behalf of whoever opened the link, so an unrestricted parameter would make
  it a small proxy for reading arbitrary URLs into a page on this origin. It
  accepts same-origin URLs and `https://raw.githubusercontent.com` or
  `https://gist.githubusercontent.com`, and refuses everything else by name
  (`src/share/deep-link.mjs`). Widening that list is a security decision, not a
  convenience one — a report that the check can be bypassed is very welcome.
- **Somebody else's code arrives by a link, three ways**: a share link (the
  fragment), `?src=` and `?gist=`. Opened on the playground it runs without a
  question, which is what a link is for. What it can reach depends on the page
  (`src/workbench/linked-code.mjs` is the full account):
  - **On the playground, its embeds and `?view=app` the app runs in a frame on
    the same origin**, not sandboxed away from the shell. A script an app puts
    into its view therefore runs with the privileges of the page: it can read
    the page's fields, this origin's `localStorage` (the stored draft and
    settings) and what is typed while it runs. The one secret typed there is
    the Gist token, so once code from a link has run in the page the Share
    dialog takes no token until the visitor has ticked that they know - and
    asks again on the next visit when that code comes back as the last
    session. That is a warning, not a wall: a page where the link's code
    never ran, and which was not opened from one where it did, is the safe
    place for a token or a key.
  - **On `/ai/` and `/pilot/`, where an API key is typed, the frame is
    sandboxed onto an opaque origin** (no `allow-same-origin`) and talks to
    the page by message only: an app's script reaches neither the page, its
    storage nor the key. The AI Agent opens a link's code only after asking,
    because the app is also what the model reads and acts on.
  - **The ABAP itself runs in a worker** on every page: no DOM, no
    `localStorage`, and it gives up the origin's CacheStorage, IndexedDB and
    nested workers before the first line runs (`src/runtime/lockdown.mjs`).
    It keeps `fetch`, as any page has.
- **A service worker caches the heavy assets** (`src/shell/sw.js`), which makes
  it a same-origin request interceptor with storage that outlives the tab — so
  it is deliberately as small as that job allows. It answers only `GET`, only
  for its own origin and its own directory, and only for an allow list of the
  site's own build outputs: the shell bundle and its chunks, the registry
  worker, the framework, the corpus, SQLite, the fonts and the UI5 build.
  Outside `app/` a query string is refused outright; under `app/` the
  version-pinned queries UI5 puts on its stylesheets and manifest are kept.
  Linked ABAP and the search index are never cached; the two documents and the
  catalogue's three files are cached only as a fallback behind a network-first
  fetch. It never rewrites a response, and it caches only a clean `200`.
  Each cache is named after the build that filled it and the previous one is
  deleted when a new worker takes over, so nothing survives a deploy.
- **Every dependency is pinned exactly**, including the transpiler, abaplint
  and the linter, because all three end up inside the bundle a visitor
  downloads.

## Out of scope

- What the checkers *report* about your ABAP — that is the product, not a
  vulnerability. Open an issue; rule questions belong in
  [abap2UI5/linter](https://github.com/abap2UI5/linter/issues).
- Anything a visitor does to their own browser tab with code they wrote
  themselves.

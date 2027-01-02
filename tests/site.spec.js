import { test, expect } from "@playwright/test";
import { getSource, MAIN_CLASS, open, setSource, isBrowserNoise } from "./helpers.mjs";

test("the page loads clean", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !isBrowserNoise(m.text())) errors.push(m.text());
  });

  await page.goto("/");
  await expect(page.locator(".brand")).toContainText("abap2UI5");
  // The runtime is 8 MB and boots asynchronously; the status line is the page
  // telling us it got there.
  await expect(page.locator("#status")).toContainText("running", { timeout: 120000 });

  expect(errors).toEqual([]);
});

test("the tab wears the abap2UI5 mark", async ({ page, request }) => {
  await page.goto("/");
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute("href", "favicon.png");
  for (const file of ["favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]) {
    const answer = await request.get(`/${file}`);
    expect(answer.status(), `${file} is served`).toBe(200);
    expect(answer.headers()["content-type"]).toContain("image/png");
  }
});

test("the page is installable: a manifest with icons, relative to wherever the site lives", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "manifest.webmanifest");
  const answer = await request.get("/manifest.webmanifest");
  expect(answer.status()).toBe(200);
  const manifest = await answer.json();
  expect(manifest.name).toBe("abap2UI5 Playground");
  expect(manifest.display).toBe("standalone");
  // Relative, not rooted: the site is served under /<repo>/ on GitHub Pages
  // and at the root here, and one manifest has to be right for both.
  expect(manifest.start_url).toBe("./");
  expect(manifest.scope).toBe("./");
  expect(manifest.icons.map((i) => i.sizes).sort()).toEqual(["192x192", "512x512"]);
  for (const icon of manifest.icons) expect(icon.src).not.toMatch(/^\//);
  // The installed app's menu reaches the two AI pages: relative as well, and
  // each a page of this site.
  expect(manifest.shortcuts.map((s) => s.url)).toEqual(["ai/", "pilot/"]);
  for (const shortcut of manifest.shortcuts) expect((await request.get(`/${shortcut.url}`)).status()).toBe(200);
});

// ai/ and pilot/ are the playground's document under a title of their own,
// and described themselves as the playground everywhere else a machine reads:
// the description, the preview a chat draws from og:*, the WebApplication
// block - with og:url naming the playground as the address of what was
// shared. asDoor( ) in tools/site-documents.mjs writes each its own.
test("each of the three pages describes itself, not the playground", async ({ request }) => {
  const ROOT = "https://abap2ui5.github.io/browser-playground/";
  const read = async (dir) => {
    const html = await (await request.get(`/${dir}`)).text();
    const meta = (attr, name) => new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`).exec(html)?.[1];
    return {
      title: /<title>([^<]*)<\/title>/.exec(html)?.[1],
      h1: /<h1[^>]*>([^<]*)<\/h1>/.exec(html)?.[1],
      description: meta("name", "description"),
      canonical: /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1],
      ogTitle: meta("property", "og:title"),
      ogDescription: meta("property", "og:description"),
      ogUrl: meta("property", "og:url"),
      twitterTitle: meta("name", "twitter:title"),
      twitterDescription: meta("name", "twitter:description"),
      ld: JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]),
    };
  };
  const pages = { "": await read(""), "ai/": await read("ai/"), "pilot/": await read("pilot/") };
  for (const [dir, p] of Object.entries(pages)) {
    expect(p.canonical, dir).toBe(ROOT + dir);
    expect(p.ogUrl, dir).toBe(ROOT + dir);
    expect(p.ld.url, dir).toBe(ROOT + dir);
    expect(p.ogTitle, dir).toBe(p.title);
    expect(p.twitterTitle, dir).toBe(p.title);
    expect(p.ogDescription, dir).toBe(p.description);
    expect(p.twitterDescription, dir).toBe(p.description);
    expect(p.ld.description, dir).toBe(p.description);
    expect(p.ld.featureList.length, dir).toBeGreaterThan(2);
  }
  expect(pages["ai/"].title).toBe("AI App Builder · abap2UI5");
  expect(pages["pilot/"].title).toBe("AI Agent · abap2UI5");
  expect(pages["ai/"].ld.name).toBe("abap2UI5 AI App Builder");
  expect(pages["pilot/"].ld.name).toBe("abap2UI5 AI Agent");
  // ...and the page's one heading, which a screen reader reads first.
  for (const [dir, p] of Object.entries(pages)) expect(p.h1, dir).toBe(p.ld.name);
  // Three descriptions, not one said three times.
  expect(new Set(Object.values(pages).map((p) => p.description)).size).toBe(3);
  expect(new Set(Object.values(pages).map((p) => p.ld.featureList.join())).size).toBe(3);
});

// The machine's map of the site names every page of it: the embed page
// beside the three, and in llms.txt the two AI pages and the gist link.
test("the sitemap and llms.txt name every page of the site", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const dir of ["", "ai/", "pilot/", "embed/"]) {
    expect(sitemap).toContain(`<loc>https://abap2ui5.github.io/browser-playground/${dir}</loc>`);
  }
  const llms = await (await request.get("/llms.txt")).text();
  for (const said of ["/ai/", "/pilot/", "/embed/", "?gist=<id>", "?src=<raw URL"]) expect(llms).toContain(said);
  // What it used to say, and the AI pages and the gist made untrue.
  expect(llms).not.toContain("nothing leaves the browser");
  const embed = await (await request.get("/embed/")).text();
  expect(embed).toContain('<link rel="canonical" href="https://abap2ui5.github.io/browser-playground/embed/">');
  expect(embed).toMatch(/<meta name="description" content="[^"]{50,}"/);
});

test("the bar names the framework version it is running", async ({ page }) => {
  await page.goto("/");
  // Read out of the transpiled z2ui5_if_app=>version, so a wrong lookup shows
  // as "unknown" rather than as nothing at all.
  await expect(page.locator("#versions")).toHaveText(/^abap2UI5 \d+\.\d+\.\d+$/, { timeout: 120000 });
});

// The corpus the editor thinks with, as it is served. Two things are worth
// holding here rather than in the build: what has to be in it, and the one
// thing that must not.
test("the corpus carries the framework and leaves out its generated frontend", async ({ request }) => {
  const corpus = await (await request.get("/editor/corpus.json")).json();
  const names = Object.keys(corpus);

  // What the editor cannot answer anything without.
  expect(names).toContain("z2ui5_if_app.intf.abap");
  expect(names).toContain("z2ui5_cl_ui5_view_builder.clas.abap");
  expect(names.filter((n) => n.startsWith("cl_abap_"))).not.toHaveLength(0);

  // And what it must never carry again. abap2UI5's src/01/03 is its UI5
  // frontend generated into ABAP string constants for a real system to serve;
  // the playground builds the same frontend from source into dist/app and never
  // reads these. Each of them is one enormous concatenated statement, and
  // abaplint parses an expression with recursive combinators - so they took the
  // boot parse from 130 KB of JavaScript stack to over 610 KB, which is inside
  // what Chrome hands out and outside what mobile Safari does. The playground
  // started on every desk and on no phone. tools/check-size.mjs measures the
  // stack itself; this says which sources are allowed to be in the number.
  expect(names.filter((n) => n.startsWith("z2ui5_cl_ui5f_"))).toEqual([]);
});

// And the same directory stays out of the framework bundle, for the bytes this
// time: the classes holding the frontend's source as string constants (69 of
// them until abap2UI5 put them together into five bundle texts), read by
// nothing the playground ever runs - see generatedFrontendStubPlugin in
// tools/esbuild-plugins.mjs. The marker is a method of the frontend's own
// core/Server.js, which of all the ABAP only those classes carry, as text.
//
// It used to be `z2ui5.checkLocal`, which left the frontend with the
// window.z2ui5 global (abap2UI5#2777) - and from then on this test would have
// passed on a bundle carrying the whole frontend. So the marker is first
// found in the frontend the frame loads: a rename upstream fails here, and
// says to pick another, rather than turning this into a test of nothing.
// `_combineSignals` went that way with abap2UI5 1.151.0.
//
// Asserted as booleans on purpose: a toContain( ) over a six-megabyte string
// prints the whole string when it fails.
test("the framework bundle leaves the generated frontend out as well", async ({ request }) => {
  const marker = "_csrfTokenRequired";
  const server = await (await request.get("/app/core/Server.js")).text();
  expect(server.includes(marker), `${marker} is not in the frontend's core/Server.js any more - pick another marker`).toBe(true);
  const bundle = await (await request.get("/runtime/framework.mjs")).text();
  expect(bundle.includes(marker), "the generated frontend is in the bundle").toBe(false);
  // The classes are still there by name, so a reference to one fails with a
  // sentence rather than with "undefined".
  expect(bundle.includes("Z2UI5_CL_UI5F_PRELOAD"), "the stub for the generated frontend is missing").toBe(true);
  expect(bundle.includes("which the playground does not carry"), "the stub's message is missing").toBe(true);
});

// The framework runs in a worker of the page's, started by index.html before
// the shell bundle has arrived - so its evaluation, the better part of a second
// on a desk, overlaps the corpus parse instead of sitting in front of it. Both
// halves are held here: that the worker exists, and that the page itself never
// evaluated the bundle on its own thread.
test("the ABAP runtime runs in a worker, not on the page's thread", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("running", { timeout: 120000 });

  const workers = page.workers().map((w) => new URL(w.url()).pathname);
  expect(workers).toContain("/runtime/framework.mjs");
  // And so does the abaplint registry, whose corpus parse is the boot's
  // largest single cost - off the page's thread as well.
  expect(workers).toContain("/editor/registry.mjs");
  // The bundle registers the framework under globalThis.abap wherever it is
  // evaluated - so the page not having one is the page not having paid for it.
  expect(await page.evaluate(() => typeof globalThis.abap)).toBe("undefined");
});

// SQLite's .wasm used to be asked for only by db-setup.mjs, which runs once
// the whole of framework.mjs has downloaded and been evaluated - so it
// travelled after the framework rather than beside it. The inline script in
// index.html now fetches it at low priority the moment the workers are
// started, into the HTTP cache the worker's own request hits. What a test can
// see of that is the order: a request for the .wasm that began before the
// framework bundle had finished arriving can only be the page's.
test("SQLite's .wasm is asked for while the framework is still downloading", async ({ page }) => {
  let frameworkDone = false;
  let wasmBeforeFramework = false;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/runtime/sql-wasm.wasm") && !frameworkDone) wasmBeforeFramework = true;
  });
  page.on("requestfinished", (request) => {
    if (new URL(request.url()).pathname.endsWith("/runtime/framework.mjs")) frameworkDone = true;
  });
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("running", { timeout: 120000 });
  expect(wasmBeforeFramework, "the page asked for sql-wasm.wasm before framework.mjs had arrived").toBe(true);
});

test("a registry worker that will not start is reported, not waited for", async ({ page }) => {
  await page.route("**/editor/registry.mjs", (route) => route.fulfill({ status: 503, body: "" }));

  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });
  // Named either by the browser's error event (Chromium does fire one for a
  // 503, with an empty message) or by the HEAD probe that stands in for it.
  await expect(page.locator(".log-body")).toContainText("editor/registry.mjs");
});

test("a runtime that will not start is reported, not waited for", async ({ page }) => {
  await page.route("**/runtime/framework.mjs", (route) => route.fulfill({ status: 503, body: "" }));

  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });
  // Whatever the browser could say about a worker that never started, rather
  // than an empty line: a worker fails with an ErrorEvent, not an exception.
  await expect(page.locator(".log-body")).not.toBeEmpty();
});

// The runtime fails in a fifth of a second and the registry parses for
// seconds more, knowing nothing of it: its progress was written over the
// failure - "the playground could not start" stood for a moment, then
// "checking the sources… 40%", and the line ended on "loading the ABAP
// runtime…" for good. The test above saw the moment and passed. Here the
// corpus is held back until the failure is on screen, so the registry's
// whole parse comes after it, and the line is read once that is over.
for (const [name, path] of [["the playground", "/"], ["the AI Agent", "/pilot/"]]) {
  test(`a start that failed still says so when the sources have been checked - ${name}`, async ({ page }) => {
    await page.route("**/runtime/framework.mjs", (route) => route.fulfill({ status: 503, body: "" }));
    let release;
    const failed = new Promise((ok) => { release = ok; });
    let corpusServed = 0;
    await page.route("**/editor/corpus*.json", async (route) => {
      await failed;
      await route.continue();
      corpusServed += 1;
    });
    const statuses = [];
    await page.exposeFunction("__status", (text) => statuses.push(text));
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const el = document.getElementById("status");
        new MutationObserver(() => window.__status(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
      });
    });

    await page.goto(path);
    await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });
    const before = statuses.length;
    release();
    await expect.poll(() => corpusServed, { timeout: 30000 }).toBeGreaterThan(0);
    // The parse of what has just arrived: two seconds here, a few on a
    // runner. Nothing on the page says when it is over - that is the point.
    await page.waitForTimeout(8000);
    expect(statuses.slice(before)).toEqual([]);
    await expect(page.locator("#status")).toHaveText("the playground could not start");
    await expect(page.locator("#status")).toHaveClass(/error/);
    await expect(page.locator(".log-body")).toContainText("could not be started");
  });
}

// ai/ and pilot/ are the playground's document one directory down, and until
// their room had opened they showed the playground: "Playground" in the bar,
// Samples and Run beside it, an empty editor. While it arrives an AI page
// shows the mark and the status line and nothing of the workbench (shell.css,
// "Arriving on an AI page") - held here by keeping the page's bundle back.
for (const [name, path, room] of [["the AI App Builder", "/ai/", "is-studio"], ["the AI Agent", "/pilot/", "is-pilot"]]) {
  test(`${name} shows nothing of the playground while it arrives`, async ({ page }) => {
    let release;
    const held = new Promise((ok) => { release = ok; });
    await page.route("**/assets/shell.mjs", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(path, { waitUntil: "commit" });
    await expect(page.locator(".toolbar .brand")).toBeVisible();
    await expect(page.locator("#status")).toBeVisible();
    await expect(page.locator("#status")).toHaveText("starting…");
    for (const gone of ['.tool-switch[data-tool="playground"]', "#examples", "#run", "#autorun", "#export", "#files", "#app-placeholder"]) {
      await expect(page.locator(gone), gone).toBeHidden();
    }
    release();
    await expect(page.locator("body")).toHaveClass(new RegExp(room), { timeout: 120000 });
    await expect(page.locator(".toolbar")).toBeHidden();
  });

  // ...and a start that fails has no room coming: the workbench is what says
  // why, as on the playground's own page.
  test(`${name} shows the workbench's panel when it cannot start`, async ({ page }) => {
    await page.route("**/runtime/framework.mjs", (route) => route.fulfill({ status: 503, body: "" }));
    await page.goto(path);
    await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });
    await expect(page.locator("#status")).toBeVisible();
    await expect(page.locator(".log-body")).toBeVisible();
    await expect(page.locator(".log-body")).toContainText("could not be started");
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  // The markup alone is a bar whose buttons do nothing and a status that
  // says "starting…" for ever; it says what is missing instead.
  for (const path of ["/", "/ai/", "/pilot/"]) {
    test(`${path} says that it needs JavaScript`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(".noscript")).toBeVisible();
      await expect(page.locator(".noscript")).toContainText("needs JavaScript");
    });
  }
});

test("a startup failure says what went wrong, not only where", async ({ page }) => {
  // The corpus is the one asset boot( ) cannot do without, so refusing it is
  // the shortest way to a real startup failure.
  await page.route("**/editor/corpus.json", (route) => route.fulfill({ status: 503, body: "" }));

  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });

  // The message, not just the frames. This used to be String(e.stack), which
  // reads correctly in Chrome only because V8 puts the message at the top of a
  // stack - WebKit and Gecko do not, and there the whole report was minified
  // frames with nothing saying what had happened. See describeError( ) in
  // src/shell/ui.mjs.
  await expect(page.locator(".log-body")).toContainText("corpus.json: 503");
});

// What the page itself got wrong carries a prefilled issue, opened in a new
// tab and sent nowhere until it is submitted there; the code goes along only
// when asked. What is about the reader's own code does not.
test("a startup failure offers a prefilled issue, with the code only on request", async ({ page }) => {
  await page.route("**/editor/corpus.json", (route) => route.fulfill({ status: 503, body: "" }));
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText("the playground could not start", { timeout: 120000 });
  const report = page.locator(".log-report a");
  await expect(report).toHaveText("Report this");
  await expect(report).toHaveAttribute("target", "_blank");
  const url = new URL(await report.getAttribute("href"));
  expect(url.origin + url.pathname).toBe("https://github.com/abap2UI5/browser-playground/issues/new");
  expect(url.searchParams.get("title")).toMatch(/^Startup: /);
  expect(url.searchParams.get("body")).toContain("corpus.json: 503");
  expect(url.searchParams.get("body")).not.toContain("The code:");

  await page.locator(".log-report input[type=checkbox]").check();
  await expect.poll(async () => new URL(await report.getAttribute("href")).searchParams.get("body")).toContain("- The code: http");
});

test("a file that does not match its class is the reader's to fix, and offers no report", async ({ page }) => {
  await open(page);
  await setSource(page, (await getSource(page)).replaceAll(MAIN_CLASS, "zcl_mine"));
  await page.locator("#run").click();
  await expect(page.locator("#status")).toHaveText("the playground cannot start this");
  await expect(page.locator(".log-report")).toHaveCount(0);
});

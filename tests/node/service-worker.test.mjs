// The service worker's fetch path (src/shell/sw.js) where the browser's cache
// storage itself fails - which no browser test can bring about.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SITE = "https://site.test/play/";
const source = readFileSync(new URL("../../src/shell/sw.js", import.meta.url), "utf8")
  .replace("__CHUNKS__", "[]")
  .replace("__APP_FIRST_LOAD__", "[]")
  .replace("__CORE__", "{}")
  .replace("__DOCS__", "{}")
  .replace("__ASSET_HASHES__", "{}");

/** What the worker answers `path` with, over `caches` and a network that has everything. */
async function answer(path, mode, caches) {
  const handlers = {};
  const self = { registration: { scope: SITE }, addEventListener: (type, fn) => { handlers[type] = fn; } };
  vm.runInNewContext(source, {
    self, caches, crypto, URL, Response, TextDecoder, Uint8Array, setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
    fetch: async (request) => new Response(`network: ${request.url}`),
  });
  let answered;
  const pending = [];
  handlers.fetch({
    request: { method: "GET", url: new URL(path, SITE).href, mode },
    respondWith: (p) => { answered = p; },
    waitUntil: (p) => pending.push(p),
  });
  const text = await (await answered).text();
  await Promise.all(pending);
  return text;
}

const broken = async () => { throw new Error("UnknownError: Internal error."); };
const requests = [["ai/?x=1", "navigate"], ["assets/shell-AB.mjs", "no-cors"], ["samples/apps.json", "cors"]];

test("a cache storage that cannot be opened leaves the site to the network", async () => {
  for (const [path, mode] of requests) {
    assert.equal(await answer(path, mode, { open: broken }), `network: ${SITE}${path}`);
  }
});

test("a cache that opens and cannot be read or written leaves the site to the network", async () => {
  for (const [path, mode] of requests) {
    assert.equal(await answer(path, mode, { open: async () => ({ match: broken, put: broken, delete: broken }) }), `network: ${SITE}${path}`);
  }
});

// Both ends of every message channel, read against src/protocol/channels.mjs.
// A name one end sends and the other never handles is a message nobody
// answers - this is where that fails, without a build or a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EMBED_IN,
  EMBED_OUT,
  FRAME_CALLS,
  FRAME_TO_PAGE,
  PAGE_TO_FRAME,
  REGISTRY_EVENTS,
  REGISTRY_OPS,
  RUNTIME_EVENTS,
  RUNTIME_OPS,
} from "../../src/protocol/channels.mjs";

const root = new URL("../../", import.meta.url);
// The code without its comments: the modules describe their messages in
// prose, and a name in a comment is neither sent nor handled.
const code = (...files) =>
  files
    .map((f) => readFileSync(new URL(f, root), "utf8"))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const all = (text, re) => new Set([...text.matchAll(re)].map((m) => m[1]));
// A message's name, written as a property (`type: "x"`) or assigned
// (`now.type = "x"`); a DOM element's or a worker's type is not a message.
const NOT_MESSAGES = new Set(["button", "submit", "text", "file", "checkbox", "module", "string", "number", "STANDARD"]);
const sent = (text) => new Set([...all(text, /\btype(?::\s*|\s*=\s*)"([A-Za-z]+)"/g)].filter((n) => !NOT_MESSAGES.has(n)));
const handled = (text) =>
  new Set([
    ...[...all(text, /\btype\s*[!=]==\s*"([A-Za-z]+)"/g)].filter((n) => !NOT_MESSAGES.has(n)),
    ...all(text, /\bcase\s+"([A-Za-z]+)"\s*:/g),
    ...all(text, /\bonFrameMessage\(\s*"([A-Za-z]+)"/g),
  ]);
const called = (text, fn = "call") => all(text, new RegExp(`\\b(?:${fn})\\(\\s*"([A-Za-z]+)"`, "g"));
// The keys of an object literal `const NAME = { ... };` at the top level.
const tableKeys = (text, name) => {
  const start = text.indexOf(`${name} = {`);
  assert.ok(start >= 0, `${name} is there`);
  let depth = 0;
  let i = text.indexOf("{", start);
  const keys = [];
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) break;
    else if (depth === 1) {
      const m = /^\s*(?:async\s+)?([A-Za-z]+)\s*(?::|\()/.exec(text.slice(i, i + 80));
      if (m && /[\n{,]/.test(text[i - 1] ?? "\n") || (m && i === text.indexOf("{", start) + 1)) {
        keys.push(m[1]);
        i += m[0].length - 1;
      }
    }
  }
  return keys;
};
const same = (actual, expected, what) => assert.deepEqual([...actual].sort(), [...expected].sort(), what);
const within = (actual, allowed, what) => {
  const extra = [...actual].filter((n) => !allowed.includes(n));
  assert.deepEqual(extra, [], `${what}: not in src/protocol/channels.mjs`);
};

test("the runtime worker answers exactly RUNTIME_OPS, and the page asks for nothing else", () => {
  const worker = code("src/runtime/worker.mjs");
  same(tableKeys(worker, "const OPS"), RUNTIME_OPS, "OPS in worker.mjs");
  within(called(code("src/workbench/runtime-client.mjs")), RUNTIME_OPS, "call( ) in runtime-client.mjs");
});

test("the runtime worker's events are sent by the worker and handled by the page", () => {
  same(sent(code("src/runtime/worker.mjs", "src/runtime/loaded.mjs", "src/runtime/debug.mjs")), RUNTIME_EVENTS, "sent by the worker");
  const client = handled(code("src/workbench/runtime-client.mjs"));
  for (const name of RUNTIME_EVENTS) assert.ok(client.has(name), `runtime-client.mjs handles "${name}"`);
});

test("the registry worker answers exactly REGISTRY_OPS, and the page asks for nothing else", () => {
  same(tableKeys(code("src/editor/registry-worker.mjs"), "const OPS"), REGISTRY_OPS, "OPS in registry-worker.mjs");
  within(called(code("src/editor/registry.mjs")), REGISTRY_OPS, "call( ) in registry.mjs");
});

test("the registry worker's events are sent by the worker and handled by the page", () => {
  same(sent(code("src/editor/registry-worker.mjs")), REGISTRY_EVENTS, "sent by registry-worker.mjs");
  const page = handled(code("src/editor/registry.mjs"));
  for (const name of REGISTRY_EVENTS) assert.ok(page.has(name), `registry.mjs handles "${name}"`);
});

test("the app frame and the page agree on every message and every call", () => {
  const bridge = code("src/shell/frontend-bridge.js");
  const page = code("src/workbench/frame-link.mjs", "src/workbench/run.mjs", "src/share/embed.mjs", "src/workbench/view-sheet.mjs");
  same(sent(bridge), FRAME_TO_PAGE, "sent by frontend-bridge.js");
  same(handled(bridge), PAGE_TO_FRAME, "handled by frontend-bridge.js");
  const pageSends = sent(code("src/workbench/frame-link.mjs", "src/workbench/run.mjs"));
  same(pageSends, PAGE_TO_FRAME, "sent by the page to the frame");
  const pageHears = handled(page);
  for (const name of FRAME_TO_PAGE) assert.ok(pageHears.has(name), `the page handles "${name}"`);
  same(tableKeys(bridge, "var CALLS"), FRAME_CALLS, "CALLS in frontend-bridge.js");
  within(called(code("src/workbench/frame-link.mjs", "src/workbench/run.mjs", "src/workbench/view-sheet.mjs"), "call|quietly|link\\.call|d\\.call"), FRAME_CALLS, "calls to the frame");
});

test("an embedded playground sends EMBED_OUT and hears EMBED_IN, and the loader sends nothing else", () => {
  const embed = code("src/share/embed.mjs");
  same(sent(embed), EMBED_OUT, "sent by embed.mjs");
  const loader = code("src/embed/abap2ui5-embed.js");
  same(sent(loader), EMBED_IN, "sent by abap2ui5-embed.js");
  within(handled(loader), EMBED_OUT, "handled by abap2ui5-embed.js");
  assert.ok(handled(embed).has("reset"), "embed.mjs handles reset");
});

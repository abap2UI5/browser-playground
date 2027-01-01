// Every module under the type check starts with `// @ts-check`, except the
// ones still listed in tools/ts-debt.json - and that list only shrinks: a
// module that has been typed must leave it, and nothing new may join it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = new URL("../../", import.meta.url);
const jsconfig = fs.readFileSync(new URL("jsconfig.json", root), "utf8");
const include = JSON.parse(jsconfig.replace(/^\s*\/\/.*$/gm, "")).compilerOptions && JSON.parse(jsconfig.replace(/^\s*\/\/.*$/gm, "")).include;
// A byte-for-byte copy of another repository's file cannot take a comment
// here; it is checked where it is written.
const COPIES = new Set(["src/family/search-engine.mjs"]);
const debt = new Set(JSON.parse(fs.readFileSync(new URL("tools/ts-debt.json", root), "utf8")));

const modules = include.flatMap((glob) => {
  const dir = path.dirname(glob);
  // .mjs and the three plain scripts the page, the frame and a documentation
  // page load as they are (sw.js, frontend-bridge.js, abap2ui5-embed.js); a
  // .d.ts declares and has nothing to check.
  return fs.readdirSync(new URL(dir + "/", root)).filter((f) => /\.m?js$/.test(f)).map((f) => `${dir}/${f}`);
}).filter((f) => !COPIES.has(f));
const checked = (file) => fs.readFileSync(new URL(file, root), "utf8").trimStart().startsWith("// @ts-check");

test("a module outside tools/ts-debt.json is type-checked", () => {
  const unchecked = modules.filter((f) => !debt.has(f) && !checked(f));
  assert.deepEqual(unchecked, [], "start these with // @ts-check (and make npm run typecheck pass)");
});

test("tools/ts-debt.json lists only modules that are there and still unchecked", () => {
  const stale = [...debt].filter((f) => !modules.includes(f) || checked(f));
  assert.deepEqual(stale, [], "take these out of tools/ts-debt.json");
});

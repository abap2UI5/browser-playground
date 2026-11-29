// docs/modules.md is generated from the modules' own opening comments
// (tools/module-index.mjs); a module added, moved or re-described without
// regenerating it fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { moduleIndex, OUT, purposeOf } from "../../tools/module-index.mjs";

test("docs/modules.md is what tools/module-index.mjs writes", () => {
  assert.equal(fs.readFileSync(OUT, "utf8"), moduleIndex(), "run: node tools/module-index.mjs");
});

test("a module's purpose is the first sentence of its opening comment", () => {
  assert.equal(purposeOf("// @ts-check\n// The share link. Files in the fragment.\nexport {};"), "The share link");
  assert.equal(purposeOf("/**\n * The loader: one script.\n */"), "The loader");
  assert.equal(purposeOf("export const x = 1;"), "");
});

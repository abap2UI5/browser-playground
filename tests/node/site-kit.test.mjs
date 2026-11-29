// src/family/ is the package @abap2ui5/site-kit: it may import nothing
// outside itself, and every module in it is one of its exports - otherwise
// what another repository installs is not what the playground runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dir = new URL("../../src/family/", import.meta.url);
const pkg = JSON.parse(fs.readFileSync(new URL("package.json", dir), "utf8"));
const modules = fs.readdirSync(dir).filter((f) => f.endsWith(".mjs"));

test("every module of src/family is exported, and every export is a module there", () => {
  const exported = Object.values(pkg.exports).map((p) => path.basename(p));
  assert.deepEqual([...exported].sort(), [...modules].sort());
});

test("src/family imports nothing outside itself", () => {
  for (const file of modules) {
    const source = fs.readFileSync(new URL(file, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const m of source.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*"([^"]+)"|\bimport\(\s*"([^"]+)"\s*\)/gm)) {
      const spec = m[1] ?? m[2];
      assert.ok(spec.startsWith("./") && !spec.slice(2).includes("/"), `${file} imports ${spec}, which is not in src/family`);
    }
  }
});

test("each export loads on its own", async () => {
  for (const file of modules) await import(new URL(file, dir).href);
});

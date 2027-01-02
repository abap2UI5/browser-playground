import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import * as esbuild from "esbuild";
import { expect } from "./expect.mjs";
import { MONACO_CSS, abap2ui5LinterPlugin, monacoCssPlugin } from "../../tools/esbuild-plugins.mjs";

// The two plugins that act for one package only (tools/esbuild-plugins.mjs),
// in a checkout whose path has a space and whose node_modules is a symlink:
// a worktree sharing the main checkout's install.

async function inLinkedTree(files, run) {
  const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pg plugins ")));
  const root = path.join(top, "work tree");
  try {
    fs.mkdirSync(root);
    for (const [name, text] of Object.entries(files)) {
      const at = path.join(top, name);
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, text);
    }
    fs.symlinkSync(path.join(top, "install", "node_modules"), path.join(root, "node_modules"), "dir");
    await run(root);
  } finally {
    fs.rmSync(top, { recursive: true, force: true });
  }
}
const bundle = (root, plugin) => esbuild.build({
  entryPoints: [path.join(root, "main.mjs")],
  absWorkingDir: root, bundle: true, format: "esm", write: false, outdir: "out", metafile: true, logLevel: "silent", plugins: [plugin],
});

test("Monaco's stylesheets are taken out of the bundle through a symlinked node_modules", () =>
  inLinkedTree({
    "work tree/main.mjs": 'import "monaco-editor/editor.js";',
    "install/node_modules/monaco-editor/editor.js": 'import "./editor.css"; export const editor = 1;',
    "install/node_modules/monaco-editor/editor.css": ".monaco { color: red }",
  }, async (root) => {
    const { metafile, outputFiles } = await bundle(root, monacoCssPlugin(root));
    expect(Object.keys(metafile.inputs).filter((i) => i.startsWith(`${MONACO_CSS}:`)).length).toBe(1);
    expect(outputFiles.filter((f) => f.path.endsWith(".css")).length, "no stylesheet beside the bundle").toBe(0);
  }));

test("the linter's metadata is baked in through a symlinked node_modules", () =>
  inLinkedTree({
    "work tree/main.mjs": 'export { icons } from "@abap2ui5/linter/lib/icons.mjs";',
    "install/node_modules/@abap2ui5/linter/lib/icons.mjs":
      'import fs from "node:fs"; export const icons = fs.readFileSync("../data/icons.json");',
    "install/node_modules/@abap2ui5/linter/data/icons.json": '["sap-icon://add"]',
    "install/node_modules/@abap2ui5/linter/data/properties.json": "{}",
  }, async (root) => {
    const { outputFiles } = await bundle(root, abap2ui5LinterPlugin(root));
    expect(outputFiles[0].text).toContain("sap-icon://add");
  }));

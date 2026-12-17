// tools/build-artifact.mjs: the cut of UI5, the .properties shim and the folder
// it writes, over a dist/ of its own - no build, no browser. Whether the result
// runs in the artifact viewer is checked by hand with the artifact emulator
// (docs/design/build-pipeline.md, "The artifact build").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { ui5Files, withShim, PROPERTIES_SHIM, buildArtifact, MAX_FILES } from "../../tools/build-artifact.mjs";

test("ui5Files: the bootstrap, and per library its preloads, texts and two themes; a theme library adds none", () => {
  const files = ui5Files(["sap.ui.core", "sap.m", "themelib_sap_horizon"], ["sap_horizon"]);
  assert.ok(files.includes("sap-ui-core.js"));
  assert.ok(files.includes("sap/m/library-preload.js"));
  assert.ok(files.includes("sap/m/messagebundle_en.properties"));
  assert.ok(files.includes("sap/m/themes/sap_horizon/library.css"));
  assert.ok(files.includes("sap/ui/core/themes/sap_horizon/fonts/SAP-icons.woff2"));
  assert.ok(!files.some((f) => f.includes("themelib")));
  assert.equal(new Set(files).size, files.length);
});

test("the shim points a .properties request at its .txt copy, by XMLHttpRequest and by fetch", () => {
  const opened = [];
  const fetched = [];
  class XHR { open(m, u) { opened.push(u); } }
  const sandbox = { XMLHttpRequest: XHR, window: { fetch: (u) => fetched.push(u) }, Request: class { constructor(u) { this.url = u; } } };
  sandbox.window.XMLHttpRequest = XHR;
  vm.runInNewContext(PROPERTIES_SHIM.replace(/window\.fetch/g, "window.fetch"), sandbox);
  new XHR().open("GET", "resources/sap/m/messagebundle_en.properties?x=1");
  new XHR().open("GET", "resources/sap/m/library-preload.js");
  sandbox.window.fetch("resources/sap/ui/core/messagebundle.properties");
  assert.deepEqual(opened, ["resources/sap/m/messagebundle_en.properties.txt?x=1", "resources/sap/m/library-preload.js"]);
  assert.deepEqual(fetched, ["resources/sap/ui/core/messagebundle.properties.txt"]);
});

test("withShim: the shim first in <head>, the preloads renamed too, its hash beside a script-src", () => {
  const html = '<html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'"><script>["resources/sap/m/messagebundle_en.properties","fetch"]</script></head></html>';
  const out = withShim(html);
  assert.ok(out.indexOf(PROPERTIES_SHIM) < out.indexOf("messagebundle_en.properties.txt"));
  assert.match(out, /script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/);
  assert.throws(() => withShim("<html></html>"), /no <head>/);
});

test("buildArtifact: the workbench and the cut, the rest left out, the texts as .txt", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pg-artifact-"));
  const dist = path.join(tmp, "dist");
  const put = (rel, text = "x") => {
    fs.mkdirSync(path.dirname(path.join(dist, rel)), { recursive: true });
    fs.writeFileSync(path.join(dist, rel), text);
  };
  try {
    put("index.html", "<html><head></head></html>");
    put("assets/shell.mjs");
    put("samples/apps.json");
    put("ai/index.html");
    put("sw.js");
    put("app/index.html", "<html><head></head></html>");
    put("app/Component-preload.js");
    put("app/resources/sap/m/Button.js");
    for (const f of ui5Files(["sap.ui.core", "sap.m"], ["sap_horizon"])) if (!/-lazy\.js$/.test(f)) put(`app/resources/${f}`);
    // the real library list asks for more than this dist has: the build says which
    assert.throws(() => buildArtifact({ dist, out: path.join(tmp, "x") }), /dist\/ lacks/);
    const r = buildArtifact.call(null, { dist, out: path.join(tmp, "out"), libraries: ["sap.ui.core", "sap.m"], themes: ["sap_horizon"] });
    const files = [];
    const walk = (d, rel = "") => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const n = rel ? `${rel}/${e.name}` : e.name; if (e.isDirectory()) walk(path.join(d, e.name), n); else files.push(n); } };
    walk(r.out);
    assert.equal(r.files, files.length);
    assert.ok(files.length <= MAX_FILES);
    assert.ok(files.includes("assets/shell.mjs"));
    assert.ok(files.includes("app/resources/sap/m/messagebundle_en.properties.txt"));
    assert.ok(!files.some((f) => f.endsWith(".properties")));
    for (const gone of ["samples/apps.json", "ai/index.html", "sw.js", "app/resources/sap/m/Button.js"]) assert.ok(!files.includes(gone), gone);
    assert.ok(fs.readFileSync(path.join(r.out, "app", "index.html"), "utf8").includes(PROPERTIES_SHIM));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

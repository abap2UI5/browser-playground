// The registry as the editor keeps it in step (src/editor/registry-core.mjs),
// over an empty corpus: what is asked here is which answers a change reaches,
// not what the framework declares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseFiles, buildRegistry, updateFiles } from "../../src/editor/registry-core.mjs";
import { starterTable } from "../../src/editor/tables.mjs";

const caller = (statement) => ({
  name: "zcl_a.clas.abap",
  source: `CLASS zcl_a DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    METHODS run.\nENDCLASS.\nCLASS zcl_a IMPLEMENTATION.\n  METHOD run.\n    ${statement}\n  ENDMETHOD.\nENDCLASS.\n`,
});
const called = (method) => ({
  name: "zcl_b.clas.abap",
  source: `CLASS zcl_b DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    CLASS-METHODS ${method}.\nENDCLASS.\nCLASS zcl_b IMPLEMENTATION.\n  METHOD ${method}.\n  ENDMETHOD.\nENDCLASS.\n`,
});

/** What the Problems list would say, per file with anything in it. */
const problems = (files) => {
  updateFiles(files);
  return Object.entries(analyseFiles(files).diagnostics).flatMap(([name, list]) => list.map((d) => `${name}: ${d.message?.value ?? d.message}`));
};

test("a change in one file is heard in the files that depend on it", async () => {
  // abaplint keeps an object's findings until that object changes: the class
  // that called a class not there yet stayed wrong, and Run blocked, after
  // the class was added.
  const a = caller("zcl_b=>hello( ).");
  await buildRegistry({}, Promise.resolve([a]), () => {});
  assert.deepEqual(problems([a]), ["zcl_a.clas.abap: Class zcl_b not found"]);
  assert.deepEqual(problems([a, called("hello")]), []);
  assert.match(problems([a, called("other")]).join(), /^zcl_a\.clas\.abap: Method "hello" not found/);
  assert.deepEqual(problems([a, called("hello")]), []);
  assert.deepEqual(problems([a]), ["zcl_a.clas.abap: Class zcl_b not found"]);
});

test("a type that changed is heard through a class in between", async () => {
  const typed = (field) => ({
    name: "zcl_b.clas.abap",
    source: `CLASS zcl_b DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    TYPES: BEGIN OF ty, ${field} TYPE i, END OF ty.\nENDCLASS.\nCLASS zcl_b IMPLEMENTATION.\nENDCLASS.\n`,
  });
  const between = {
    name: "zcl_c.clas.abap",
    source: "CLASS zcl_c DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    DATA x TYPE zcl_b=>ty.\nENDCLASS.\nCLASS zcl_c IMPLEMENTATION.\nENDCLASS.\n",
  };
  const a = caller("DATA o TYPE REF TO zcl_c. CREATE OBJECT o. o->x-f = 1.");
  await buildRegistry({}, Promise.resolve([a, between, typed("f")]), () => {});
  assert.deepEqual(problems([a, between, typed("f")]), []);
  assert.deepEqual(problems([a, between, typed("g")]), ['zcl_a.clas.abap: Component "f" not found in structure']);
  assert.deepEqual(problems([a, between, typed("f")]), []);
});

test("a table broken and made whole again leaves nothing behind in the class that reads it", async () => {
  const a = caller("DATA row TYPE zplain. row-stock = 1.");
  const { table } = starterTable("zplain");
  // No data element, so the empty corpus can resolve it.
  table.source = table.source.replace(/ {4}<DD03P>\n {5}<FIELDNAME>MANDT[\s\S]*?<\/DD03P>\n/, "");
  const block = / {4}<DD03P>\n {5}<FIELDNAME>STOCK[\s\S]*?<\/DD03P>\n/.exec(table.source)[0];
  const twice = { ...table, source: table.source.replace(block, block + block) };
  await buildRegistry({}, Promise.resolve([a, table]), () => {});
  assert.deepEqual(problems([a, table]), []);
  // Threw out of the analysis, which then said nothing new about any file.
  assert.ok(problems([a, twice]).includes("zplain.tabl.xml: The field STOCK is there twice."));
  assert.deepEqual(problems([a, table]), []);
});

// File names (src/editor/files.mjs): a class's includes - its tests and its
// local classes - beside it, the metadata header the editor folds, and
// the file set renamed after the class it declares - the way out the Log
// offers when somebody pasted their own class over the open one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFileSet, dependentsOf, headerEnd, nameProblem, ownerFileOf, parseName, renamedFiles, sidecarFor, skeletonFor } from "../../src/editor/files.mjs";

test("the header is the leading block of two or more `\" @` lines", () => {
  assert.equal(headerEnd(['" @keywords a b', '" @summary c', '" @docs d', "CLASS x DEFINITION PUBLIC."]), 3);
  assert.equal(headerEnd(['  " @keywords a', '" @summary c', ""]), 2);
});

test("one line, a plain comment or a header further down is no header", () => {
  assert.equal(headerEnd(['" @keywords a', "CLASS x DEFINITION PUBLIC."]), 0);
  assert.equal(headerEnd(['" a comment', '" @summary c', '" @docs d']), 0);
  assert.equal(headerEnd(["CLASS x DEFINITION PUBLIC.", '" @keywords a', '" @docs d']), 0);
  assert.equal(headerEnd([]), 0);
});

const APP = { name: "z2ui5_cl_smp_app_494.clas.abap", source: "CLASS zcl_probe DEFINITION PUBLIC." };
const TESTS = { name: "z2ui5_cl_smp_app_494.clas.testclasses.abap", source: "CLASS ltcl DEFINITION FOR TESTING." };
const OTHER = { name: "zcl_other.clas.abap", source: "CLASS zcl_other DEFINITION PUBLIC." };

test("the file takes the declared name, its test include with it, the order stays", () => {
  const renamed = renamedFiles([APP, TESTS, OTHER], APP.name, "ZCL_PROBE");
  assert.equal(renamed.to, "zcl_probe.clas.abap");
  assert.deepEqual(renamed.files.map((f) => f.name), [
    "zcl_probe.clas.abap",
    "zcl_probe.clas.testclasses.abap",
    "zcl_other.clas.abap",
  ]);
  assert.equal(renamed.files[0].source, APP.source);
});

test("an interface stays an interface", () => {
  const intf = { name: "zif_old.intf.abap", source: "INTERFACE zif_new PUBLIC." };
  assert.equal(renamedFiles([APP, intf], intf.name, "ZIF_NEW").to, "zif_new.intf.abap");
});

test("no clean answer, no offer", () => {
  // Taken by another open file.
  assert.equal(renamedFiles([APP, OTHER], APP.name, "ZCL_OTHER"), undefined);
  // Not an abapGit name (a namespace).
  assert.equal(renamedFiles([APP], APP.name, "/ABC/CL_X"), undefined);
  // A test include is not renamed on its own, nor is a table.
  assert.equal(renamedFiles([APP, TESTS], TESTS.name, "ZCL_X"), undefined);
  assert.equal(renamedFiles([{ name: "zt.tabl.xml", source: "" }], "zt.tabl.xml", "ZX"), undefined);
  // Already right.
  assert.equal(renamedFiles([OTHER], OTHER.name, "ZCL_OTHER"), undefined);
});

test("a class's local classes and local types are includes of it, like its tests", () => {
  assert.deepEqual(parseName("zcl_app.clas.testclasses.abap"), { object: "ZCL_APP", kind: "clas", include: "testclasses" });
  assert.deepEqual(parseName("zcl_app.clas.locals_imp.abap"), { object: "ZCL_APP", kind: "clas", include: "locals_imp" });
  assert.deepEqual(parseName("zcl_app.clas.locals_def.abap"), { object: "ZCL_APP", kind: "clas", include: "locals_def" });
  // abapGit's other class includes are not taken, nor an interface's locals.
  assert.equal(parseName("zcl_app.clas.macros.abap"), undefined);
  assert.equal(parseName("zif_app.intf.locals_imp.abap"), undefined);

  assert.equal(ownerFileOf("zcl_app.clas.locals_imp.abap"), "zcl_app.clas.abap");
  assert.equal(ownerFileOf("zcl_app.clas.locals_def.abap"), "zcl_app.clas.abap");
  assert.deepEqual(dependentsOf("zcl_app.clas.abap"), [
    "zcl_app.clas.testclasses.abap",
    "zcl_app.clas.locals_imp.abap",
    "zcl_app.clas.locals_def.abap",
  ]);
  // No sidecar of their own: the class's XML is the object's.
  assert.equal(sidecarFor("zcl_app.clas.locals_imp.abap"), undefined);
  assert.equal(sidecarFor("zcl_app.clas.locals_def.abap"), undefined);

  assert.match(nameProblem("zcl_app.clas.locals_imp.abap", [], []), /holds the local classes of zcl_app.clas.abap, which is not open/);
  assert.match(nameProblem("zcl_app.clas.locals_def.abap", [], []), /holds the local types of zcl_app.clas.abap, which is not open/);
  assert.equal(nameProblem("zcl_app.clas.locals_imp.abap", [], ["zcl_app.clas.abap"]), undefined);
  assert.match(nameProblem("zcl_app.clas.locals.abap"), /\.clas\.locals_imp\.abap/);

  assert.match(skeletonFor("zcl_app.clas.locals_imp.abap"), /^CLASS lcl_helper DEFINITION\./);
  assert.match(skeletonFor("zcl_app.clas.locals_def.abap"), /^\*"\*/);

  const set = [
    { name: "zcl_app.clas.abap", source: "" },
    { name: "zcl_app.clas.locals_def.abap", source: "" },
    { name: "zcl_app.clas.locals_imp.abap", source: "" },
  ];
  assert.deepEqual(checkFileSet(set), set);
  assert.throws(() => checkFileSet([set[2], set[0]]), /has to be a class/);
});

test("the includes go with their class when it is renamed", () => {
  const app = { name: "zcl_old.clas.abap", source: "CLASS zcl_new DEFINITION PUBLIC." };
  const imp = { name: "zcl_old.clas.locals_imp.abap", source: "CLASS lcl DEFINITION." };
  const def = { name: "zcl_old.clas.locals_def.abap", source: "" };
  assert.deepEqual(renamedFiles([app, imp, def], app.name, "ZCL_NEW").files.map((f) => f.name), [
    "zcl_new.clas.abap",
    "zcl_new.clas.locals_imp.abap",
    "zcl_new.clas.locals_def.abap",
  ]);
});

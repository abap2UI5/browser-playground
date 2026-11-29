// The order and the prologue compile( ) defines the user's chunks with
// (src/editor/transpile-core.mjs), over a class with local classes: the
// transpiler makes one `.clas.locals.mjs` chunk of its locals_def and
// locals_imp, which the class requires by file name and which may require
// the class by name (a local class INHERITING FROM it). Defined the way the
// runtime defines them - each chunk in a scope of its own, in this order -
// the class runs and reaches its local classes, their class constructors run.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as abaplint from "@abaplint/core";
import { Transpiler } from "@abaplint/transpiler";
import { ABAP, MemoryConsole } from "@abaplint/runtime";
import { constructLocalsAfterThem, ordered, prologue } from "../../src/editor/transpile-core.mjs";
import { sidecarFor } from "../../src/editor/files.mjs";

const AsyncFunction = (async () => {}).constructor;

const FILES = {
  "zcl_app.clas.abap": `CLASS zcl_app DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS answer RETURNING VALUE(result) TYPE i.
    METHODS base RETURNING VALUE(result) TYPE i.
ENDCLASS.

CLASS zcl_app IMPLEMENTATION.
  METHOD answer.
    DATA(helper) = NEW lcl_helper( ).
    result = helper->twice( lif_consts=>c_half ) + helper->base( ).
  ENDMETHOD.
  METHOD base.
    result = 0.
  ENDMETHOD.
ENDCLASS.
`,
  "zcl_app.clas.locals_def.abap": `INTERFACE lif_consts.
  CONSTANTS c_half TYPE i VALUE 20.
ENDINTERFACE.
`,
  "zcl_app.clas.locals_imp.abap": `CLASS lcl_table DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-DATA offset TYPE i.
    CLASS-METHODS class_constructor.
ENDCLASS.

CLASS lcl_table IMPLEMENTATION.
  METHOD class_constructor.
    offset = lif_consts=>c_half / 10.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_helper DEFINITION INHERITING FROM zcl_app.
  PUBLIC SECTION.
    METHODS twice IMPORTING value TYPE i RETURNING VALUE(result) TYPE i.
    METHODS base REDEFINITION.
ENDCLASS.

CLASS lcl_helper IMPLEMENTATION.
  METHOD twice.
    result = value * 2 - lcl_table=>offset.
  ENDMETHOD.
  METHOD base.
    result = 4.
  ENDMETHOD.
ENDCLASS.
`,
  // A second class of the user's that extends the first: it must be defined
  // after the class itself, not merely after the class's local classes.
  "zcl_child.clas.abap": `CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_app CREATE PUBLIC.
ENDCLASS.

CLASS zcl_child IMPLEMENTATION.
ENDCLASS.
`,
};

async function transpile(names) {
  const reg = new abaplint.Registry();
  for (const name of names) {
    reg.addFile(new abaplint.MemoryFile(name, FILES[name]));
    const sidecar = sidecarFor(name);
    if (sidecar) reg.addFile(new abaplint.MemoryFile(sidecar.name, sidecar.source));
  }
  reg.parse();
  const out = await new Transpiler({
    ignoreSyntaxCheck: true,
    addFilenames: false,
    addCommonJS: false,
    unknownTypes: "runtimeError",
    keywords: ["return", "in", "class", "for", "delete", "var", "with"],
  }).run(reg);
  return out.objects.filter((o) => o.chunk);
}

test("a class with local classes is defined class first, its locals after, and runs", async () => {
  // The child first in the input, so the order is the function's doing.
  const objects = await transpile(["zcl_child.clas.abap", "zcl_app.clas.locals_imp.abap", "zcl_app.clas.locals_def.abap", "zcl_app.clas.abap"]);
  const locals = objects.find((o) => o.filename.includes(".clas.locals."));
  assert.ok(locals, "the transpiler made a chunk of the local classes");
  assert.ok(objects.find((o) => o.filename === "zcl_app.clas.mjs").requires.some((r) => !r.name), "the class requires its locals by file");

  const order = ordered(objects).map((o) => o.filename);
  assert.ok(order.indexOf("zcl_app.clas.mjs") < order.indexOf(locals.filename), order.join(", "));
  assert.ok(order.indexOf("zcl_app.clas.mjs") < order.indexOf("zcl_child.clas.mjs"), order.join(", "));

  // The locals' chunk binds the class it inherits from - its own object's name.
  assert.match(prologue(locals), /const zcl_app = abap\.Classes\["ZCL_APP"\];/);

  // The class's chunk runs the local class constructor - after the locals.
  assert.match(objects.find((o) => o.filename === "zcl_app.clas.mjs").chunk.getCode(), /'CLAS-ZCL_APP-LCL_TABLE'\]\.class_constructor\(\)/);
  const chunks = constructLocalsAfterThem(
    ordered(objects).map((o) => ({ object: o.object.name, name: o.filename, js: prologue(o) + o.chunk.getCode() })),
  );
  const cls = chunks.find((c) => c.name === "zcl_app.clas.mjs");
  assert.doesNotMatch(cls.js, /class_constructor\(\);/);
  const app = objects.find((o) => o.filename === "zcl_app.clas.mjs");
  assert.equal(cls.js.split("\n").length, (prologue(app) + app.chunk.getCode()).split("\n").length, "the line count stays");
  assert.match(chunks.find((c) => c.name === locals.filename).js, /'CLAS-ZCL_APP-LCL_TABLE'\]\.class_constructor\(\);\n$/);
  assert.equal(order.indexOf(locals.filename), order.indexOf("zcl_app.clas.mjs") + 1, "the locals right behind their class");

  const abap = new ABAP({ console: new MemoryConsole() });
  for (const c of chunks) await new AsyncFunction("abap", c.js)(abap);
  const instance = new abap.Classes["ZCL_APP"]();
  await instance.constructor_?.();
  assert.equal((await instance.answer()).get(), 42);
});

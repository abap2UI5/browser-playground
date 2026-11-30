import { test } from "node:test";
import { expect } from "./expect.mjs";
import { slimCorpus, slimSource } from "../../tools/slim-corpus.mjs";

// The corpus of the pages that show no editor (tools/slim-corpus.mjs): the
// same objects, their method bodies gone. What has to stay true is that only
// bodies go - every definition, every METHOD and ENDMETHOD line, and every
// file that is not a class's implementation as it was.

const CLASS = [
  "CLASS zcl_a DEFINITION PUBLIC.",
  "  PUBLIC SECTION.",
  "    METHODS one RETURNING VALUE(result) TYPE string.",
  "    METHODS two.",
  "ENDCLASS.",
  "",
  "CLASS zcl_a IMPLEMENTATION.",
  "",
  "  METHOD one.",
  "    \" METHOD two. - a comment that reads like a method",
  "    result = |METHOD { 1 }.|.",
  "  ENDMETHOD.",
  "",
  "  method two.",
  "    DATA(x) = 1.",
  "  endmethod.",
  "",
  "ENDCLASS.",
].join("\n");

test("a class keeps its definition and every method, and loses the bodies", () => {
  const slim = slimSource("zcl_a.clas.abap", CLASS);
  expect(slim).toContain("METHODS one RETURNING VALUE(result) TYPE string.");
  expect(slim).toContain("  METHOD one.\n  ENDMETHOD.");
  expect(slim).toContain("  method two.\n  endmethod.");
  expect(slim).not.toContain("result =");
  expect(slim).not.toContain("DATA(x)");
  expect(slim.endsWith("ENDCLASS.")).toBe(true);
});

test("local implementations are slimmed too, everything else is left alone", () => {
  const files = {
    "zcl_a.clas.abap": CLASS,
    "zcl_a.clas.locals_imp.abap": "CLASS lcl DEFINITION.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\n  METHOD m.\n    WRITE 1.\n  ENDMETHOD.\nENDCLASS.",
    "zcl_a.clas.locals_def.abap": "TYPES ty TYPE i.",
    "zif_a.intf.abap": "INTERFACE zif_a PUBLIC.\n  METHODS m.\nENDINTERFACE.",
    "zcl_a.clas.xml": "<abapGit/>",
    "ztab.tabl.xml": "<abapGit/>",
  };
  const slim = slimCorpus(files);
  expect(Object.keys(slim)).toEqual(Object.keys(files));
  expect(slim["zcl_a.clas.locals_imp.abap"]).not.toContain("WRITE 1.");
  expect(slim["zcl_a.clas.locals_imp.abap"]).toContain("CLASS lcl DEFINITION.");
  for (const same of ["zcl_a.clas.locals_def.abap", "zif_a.intf.abap", "zcl_a.clas.xml", "ztab.tabl.xml"]) {
    expect(slim[same]).toBe(files[same]);
  }
});

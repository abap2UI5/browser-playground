// A literal inside a string template's braces is one token, for both readers
// of ABAP that are not abaplint: the deep link's class finder and the view
// chain reader. Moved here from link.spec.js and view-edit.spec.js - neither
// needed a page.
import { test } from "node:test";
import { expect } from "./expect.mjs";

// The names a linked file is followed by are read with its comments taken out,
// and a literal inside a template's braces is a literal there too: the `|` in
// `|{ '|' }x|` was read as the template's end, the rest of the line as a
// template, and a class named in the comment after it was asked for.
test("a class named in a comment after a template with a quoted bar is not followed", async () => {
  const { instantiatedClasses } = await import("../../src/share/deep-link.mjs");
  for (const value of ["|{ '|' }x|", "|{ `|` }x|", "|{ '{' }x|"]) {
    expect(instantiatedClasses(`out = ${value}. " see zcl_other=>run\nNEW zcl_used( ).`), value).toEqual(["zcl_used"]);
  }
  expect(instantiatedClasses(`out = 'He said "go"'. x = NEW zcl_helper( ).`)).toEqual(["zcl_helper"]);
  expect(instantiatedClasses(`* zcl_header=>x\nx = zcl_util=>do( ). " zcl_note=>x`)).toEqual(["zcl_util"]);
});

// A literal inside a template's embedded expression is one token: the `|` in
// `|{ '|' }x|` does not end the template and the `{` in `|{ '{' }x|` opens no
// brace. Read as either, the rest of the method was swallowed into the
// template and a plain chain was refused as building no view at all.
test("a template with a quoted bar or brace inside its braces is read as one value", async () => {
  const { readViewChain } = await import("../../src/workbench/chain-read.mjs");
  for (const value of ["|{ '|' }x|", "|{ '{' }x|", "|{ `|` }{ '}' }x|"]) {
    const read = readViewChain(`CLASS x IMPLEMENTATION.
  METHOD z2ui5_if_app~main.
    DATA(view) = z2ui5_cl_ui5_view_builder=>factory( ).
    view->ele( \`Page\`
        )->a( n = \`title\` v = ${value}
        )->tag( \`Button\`
        )->a( n = \`text\` v = \`Go\` ).
    client->view_display( view->stringify( ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(read.ok, `${value}: ${read.why}`).toBe(true);
    expect(read.root.children[0].attrs[0].raw).toBe(value);
    expect(read.root.children[0].children.map((c) => c.name)).toEqual(["Button"]);
  }
});

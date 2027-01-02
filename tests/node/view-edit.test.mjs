// Save in the View tab without a browser: what sourceWithView( )
// (src/workbench/view-edit.mjs) writes back and what it refuses.
// tests/view-edit.spec.js drives the same through the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { installDom } from "./dom.mjs";
import { sourceWithView } from "../../src/workbench/view-edit.mjs";

installDom();

const SOURCE = `CLASS zcl_x IMPLEMENTATION.
  METHOD z2ui5_if_app~main.
    DATA(view) = z2ui5_cl_ui5_view_builder=>factory(
        )->ele( \`Page\`
            )->a( n = \`xmlns\` v = \`sap.m\`
            )->tag( \`Button\`
                )->a( n = \`text\`    v = \`Go\`
                )->a( n = \`press\`   v = client->_event( \`GO\` )
                )->a( n = \`enabled\` b = abap_true
            )->tag( \`Input\`
                )->a( n = \`value\` v = client->_bind( name ) ).
    client->view_display( view->stringify( ) ).
  ENDMETHOD.
ENDCLASS.
`;
// The view as the linter reconstructs it.
const BUTTON = '<Button text="Go" press=".eB()" enabled="true"/>';
const XML = `<Page xmlns="sap.m">${BUTTON}<Input value="{/NAME}"/></Page>`;

test("a new control may say a boolean another one says as b = abap_true", () => {
  const written = sourceWithView(SOURCE, XML, XML.replace("<Input", '<Button text="New" enabled="true"/><Input'));
  assert.equal(written.ok, true, written.why);
  assert.match(written.source, /n = `text`\s+v = `New`\n\s+\)->a\( n = `enabled`\s+v = `true`/);
  assert.match(written.source, /n = `enabled`\s+b = abap_true/);
  assert.match(written.source, /v = client->_event\( `GO` \)/);
  // One that says what an event renders as is still taken for a copy.
  const copied = sourceWithView(SOURCE, XML, XML.replace("<Input", '<Button text="New" press=".eB()"/><Input'));
  assert.equal(copied.ok, false);
  assert.match(copied.why, /moved or copied: its `press`/);
});

test("an XML comment is refused, not dropped with what is in it", () => {
  const out = sourceWithView(SOURCE, XML, XML.replace(BUTTON, `<!-- ${BUTTON} -->`));
  assert.equal(out.ok, false);
  assert.match(out.why, /`Page` has an XML comment inside it/);
});

// src/workbench/bind-options.mjs: what the View tab's Properties sheet offers to
// bind a property to, the ABAP it writes, and the arm a new event gets in
// main( ) - steps 3 and 4 of the visual builder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bindingAbap, clientOf, EVENT_NAME, eventAbap, publicAttributes, withEventArm } from "../../src/workbench/bind-options.mjs";

const APP = `CLASS zcl_app DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES z2ui5_if_app.
    " a comment naming DATA fake TYPE string.
    DATA name TYPE string.
    DATA: t_rows TYPE STANDARD TABLE OF zrow WITH EMPTY KEY,
          flag   TYPE abap_bool READ-ONLY,
          other  TYPE REF TO zcl_other.
    DATA total LIKE sy-tabix.
  PROTECTED SECTION.
    DATA client TYPE REF TO z2ui5_if_client.
  PRIVATE SECTION.
    DATA secret TYPE string.
ENDCLASS.

CLASS zcl_app IMPLEMENTATION.
  METHOD z2ui5_if_app~main.
    me->client = client.
    IF client->check_on_init( ).
      IF name IS INITIAL.
        name = \`x\`.
      ENDIF.
    ELSEIF client->check_on_event( \`SAVE\` ).
      flag = abap_true.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
`;

test("the public attributes, in order - chained DATA too, not a reference, not a comment, not the private ones", () => {
  assert.deepEqual(publicAttributes(APP), [
    { name: "name", type: "string", table: false },
    { name: "t_rows", type: "STANDARD TABLE OF zrow WITH EMPTY KEY", table: true },
    { name: "flag", type: "abap_bool", table: false },
    { name: "total", type: "sy-tabix", table: false },
  ]);
  assert.deepEqual(publicAttributes("no class here"), []);
});

// What the bind select offers ends up in the chain as client->_bind( x ).
test("no attribute is a component of a structure, a table by its own type's name, or a piece of a VALUE", () => {
  const app = `CLASS zcl_app DEFINITION DEFERRED.
CLASS zcl_app DEFINITION PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s_row,
             title TYPE string,
           END OF ty_s_row.
    TYPES ty_t_row TYPE STANDARD TABLE OF ty_s_row WITH EMPTY KEY.
    DATA t_list TYPE ty_t_row.
    DATA s_one TYPE ty_s_row.
    DATA: BEGIN OF screen,
            field TYPE string,
          END OF screen,
          after TYPE string.
    DATA icon TYPE string VALUE \`data:x,DATA. http://www.w3.org\`.
    DATA: first TYPE string VALUE 'a, b TYPE i', count TYPE i VALUE 5 READ-ONLY.
    DATA code(10) TYPE c.
    DATA theirs TYPE zcl_other=>ty_t_row.
    DATA one_of_theirs TYPE zcl_other=>ty_s_row.
ENDCLASS.`;
  assert.deepEqual(publicAttributes(app), [
    { name: "t_list", type: "ty_t_row", table: true },
    { name: "after", type: "string", table: false },
    { name: "icon", type: "string", table: false },
    { name: "first", type: "string", table: false },
    { name: "count", type: "i", table: false },
    { name: "code", type: "c", table: false },
    { name: "theirs", type: "zcl_other=>ty_t_row", table: true },
  ]);
});

test("the client as the chain calls it, and the binding and event ABAP written with it", () => {
  assert.equal(clientOf(APP), "client");
  assert.equal(clientOf("v = me->client->_bind( name )"), "me->client");
  assert.equal(clientOf("nothing bound yet"), "client");
  assert.equal(bindingAbap("client", "name"), "client->_bind( name )");
  assert.equal(bindingAbap("me->client", "name"), "me->client->_bind( name )");
  assert.equal(eventAbap("client", "SAY_HI"), "client->_event( `SAY_HI` )");
  assert.ok(EVENT_NAME.test("SAVE_ALL") && !EVENT_NAME.test("save all") && !EVENT_NAME.test("1A"));
});

test("a new event's arm goes before the dispatching IF's own ENDIF, past a nested one, at its indent", () => {
  const armed = withEventArm(APP, "client", "DELETE");
  assert.equal(armed.ok, true);
  assert.match(armed.source, /flag = abap_true\.\n {4}ELSEIF client->check_on_event\( `DELETE` \)\.\n\n {4}ENDIF\.\n {2}ENDMETHOD\./);
  // The nested IF's ENDIF is not the one.
  assert.match(armed.source, /name = `x`\.\n {6}ENDIF\.\n {4}ELSEIF client->check_on_event\( `SAVE` \)/);
  // An event handled already is left alone.
  assert.equal(withEventArm(APP, "client", "SAVE").source, APP);
  // CRLF stays CRLF.
  const crlf = withEventArm(APP.replaceAll("\n", "\r\n"), "client", "DELETE");
  assert.ok(crlf.ok && !/[^\r]\n/.test(crlf.source));
  // No dispatching IF: a sentence saying what to add.
  const none = withEventArm("CLASS zcl_x IMPLEMENTATION.\n  METHOD z2ui5_if_app~main.\n  ENDMETHOD.\nENDCLASS.\n", "client", "GO");
  assert.equal(none.ok, false);
  assert.match(none.why, /ELSEIF client->check_on_event\( `GO` \)/);
});

// The lifecycle most apps have - and App from table writes - hands every event
// to on_event( ): an arm behind that one is never reached.
test("a new event's arm goes in front of the arm that takes every event, and of an ELSE", () => {
  const main = (arms) => `CLASS zcl_x IMPLEMENTATION.\n  METHOD z2ui5_if_app~main.\n${arms}  ENDMETHOD.\n`;
  const onEvent = `  METHOD on_event.\n    CASE client->get_event( ).\n      WHEN \`SAVE\`\n        OR \`POST\`.\n        save( ).\n    ENDCASE.\n  ENDMETHOD.\nENDCLASS.\n`;
  const all = main(
    "    IF client->check_on_init( ).\n      view_display( ).\n    \" every event\n    ELSEIF client->check_on_event( ).\n      on_event( ).\n    ENDIF.\n",
  ) + onEvent;
  assert.match(
    withEventArm(all, "client", "DELETE").source,
    /view_display\( \)\.\n {4}ELSEIF client->check_on_event\( `DELETE` \)\.\n\n {4}" every event\n {4}ELSEIF client->check_on_event\( \)\.\n/,
  );
  // An event on_event( ) handles in its CASE gets no arm in front of it, which
  // would take it away from there.
  for (const event of ["SAVE", "POST"]) assert.equal(withEventArm(all, "client", event).source, all);
  const other = main("    IF client->check_on_init( ).\n      view_display( ).\n    ELSE.\n      on_event( ).\n    ENDIF.\n");
  assert.match(withEventArm(other, "client", "GO").source, /ELSEIF client->check_on_event\( `GO` \)\.\n\n {4}ELSE\.\n {6}on_event/);
  // The arm spelled the other ways ABAP has for it is the arm.
  for (const call of ["check_on_event( 'GO' )", "check_on_event( val = `GO` )"]) {
    const has = main(`    IF client->check_on_init( ).\n    ELSEIF client->${call}.\n    ENDIF.\n`);
    assert.equal(withEventArm(has, "client", "GO").source, has);
  }
  // No place in front of an IF that takes every event itself.
  assert.equal(withEventArm(main("    IF client->check_on_event( ).\n    ENDIF.\n"), "client", "GO").ok, false);
});

test("an attribute is offered for a property whose type it fits", async () => {
  const { bindsTo } = await import("../../src/workbench/bind-options.mjs");
  const [name, rows, flag, total] = publicAttributes(APP);
  // A table never binds to a property.
  assert.equal(bindsTo("string", rows), false);
  assert.equal(bindsTo(undefined, rows), false);
  // A boolean property: only the abap_bool.
  assert.equal(bindsTo("boolean", flag), true);
  assert.equal(bindsTo("boolean", name), false);
  // A number: only a numeric type (total is LIKE sy-tabix - not a built-in, so not offered).
  assert.equal(bindsTo("int", { name: "n", type: "i", table: false }), true);
  assert.equal(bindsTo("float", { name: "n", type: "p LENGTH 10 DECIMALS 2", table: false }), true);
  assert.equal(bindsTo("int", name), false);
  assert.equal(bindsTo("int", total), false);
  // Text-like and unknown types: any scalar.
  assert.equal(bindsTo("sap.ui.core.URI", name), true);
  assert.equal(bindsTo(undefined, flag), true);
});

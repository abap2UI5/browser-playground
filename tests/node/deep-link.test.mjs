// `?src=` deep links (src/share/deep-link.mjs): where a linked file may come
// from, and what is made of the URL a human pasted. The allow list is the
// security boundary of the feature - the playground fetches on behalf of
// whoever opened the link - so every refusal is checked before a request
// would have been made: `fetch` here fails the test if it is reached for a
// link that should have been refused.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  REPOSITORY_HOSTS,
  fetchLinkedFiles,
  followNavigation,
  forgetOrigins,
  humanUrl,
  instantiatedClasses,
  isOwnSource,
  originOf,
  rawFor,
  usedTables,
} from "../../src/share/deep-link.mjs";

const PAGE = "https://abap2ui5.github.io/browser-playground/";
globalThis.window = { location: { href: PAGE, origin: new URL(PAGE).origin } };

const CLASS = "CLASS zcl_x DEFINITION PUBLIC.\nENDCLASS.\n";
let requested;

beforeEach((t) => {
  requested = [];
  forgetOrigins();
  t.mock.method(globalThis, "fetch", async (href) => {
    requested.push(String(href));
    return new Response(CLASS, { status: 200 });
  });
});

const params = (...src) => new URLSearchParams(src.map((s) => ["src", s]));

test("raw GitHub, a gist's raw host and this site are followed", async () => {
  const raw = "https://raw.githubusercontent.com/abap2UI5/samples/main/src/zcl_a.clas.abap";
  const gist = "https://gist.githubusercontent.com/someone/abc123/raw/zcl_b.clas.abap";
  const local = "/browser-playground/examples/zcl_linked_example.clas.abap";
  const files = await fetchLinkedFiles(params(raw, gist, local));
  assert.deepEqual(
    files.map((f) => f.name),
    ["zcl_a.clas.abap", "zcl_b.clas.abap", "zcl_linked_example.clas.abap"],
  );
  assert.deepEqual(requested, [raw, gist, new URL(local, PAGE).href]);
  assert.equal(originOf("zcl_a.clas.abap"), raw);
});

test("a class's includes are followed beside it - its local classes too", async () => {
  const base = "https://raw.githubusercontent.com/o/r/main/src/";
  const names = ["zcl_a.clas.abap", "zcl_a.clas.locals_def.abap", "zcl_a.clas.locals_imp.abap", "zcl_a.clas.testclasses.abap"];
  const files = await fetchLinkedFiles(params(...names.map((n) => base + n)));
  assert.deepEqual(files.map((f) => f.name), names);
});

test("the GitHub page a human copies is read from the raw host", async () => {
  await fetchLinkedFiles(params("https://github.com/abap2UI5/samples/blob/main/src/zcl_a.clas.abap"));
  assert.deepEqual(requested, ["https://raw.githubusercontent.com/abap2UI5/samples/main/src/zcl_a.clas.abap"]);
});

test("anything else is refused before a request is made", async () => {
  const refused = [
    ["https://evil.example/zcl_a.clas.abap", /only opens ABAP from raw.githubusercontent.com or gist.githubusercontent.com/],
    ["http://raw.githubusercontent.com/o/r/main/zcl_a.clas.abap", /points at raw.githubusercontent.com/],
    ["https://raw.githubusercontent.com.evil.example/o/r/main/zcl_a.clas.abap", /only opens ABAP/],
    ["https://user:pw@raw.githubusercontent.com/o/r/main/zcl_a.clas.abap", /no user name or password/],
    ["javascript:alert(1)", /only opens ABAP/],
    ["https://raw.githubusercontent.com/o/r/main/readme.md", /not an ABAP object file/],
  ];
  for (const [link, why] of refused) {
    await assert.rejects(fetchLinkedFiles(params(link)), why, link);
  }
  // One bad link refuses the whole set - the good one was not fetched first.
  await assert.rejects(
    fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/zcl_a.clas.abap", "https://evil.example/zcl_b.clas.abap")),
    /only opens ABAP/,
  );
  // Two files of one name.
  await assert.rejects(
    fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/zcl_a.clas.abap", "https://raw.githubusercontent.com/p/q/main/ZCL_A.CLAS.ABAP")),
    /both called zcl_a.clas.abap/,
  );
  assert.deepEqual(requested, []);
});

test("the Pilot's narrower list takes no gist", async () => {
  assert.deepEqual(REPOSITORY_HOSTS, ["raw.githubusercontent.com"]);
  await assert.rejects(
    fetchLinkedFiles(params("https://gist.githubusercontent.com/someone/abc/raw/zcl_b.clas.abap"), { hosts: REPOSITORY_HOSTS }),
    /only opens ABAP from raw.githubusercontent.com,/,
  );
  assert.deepEqual(requested, []);
});

test("a host that answers with an error status is reported with it", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("nope", { status: 404 }));
  await assert.rejects(fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/zcl_a.clas.abap")), /answered 404/);
});

test("raw and human URLs translate both ways", () => {
  assert.equal(
    rawFor(new URL("https://github.com/o/r/raw/main/src/a.clas.abap")).href,
    "https://raw.githubusercontent.com/o/r/main/src/a.clas.abap",
  );
  const other = new URL("https://github.com/o/r");
  assert.equal(rawFor(other), other);
  assert.equal(humanUrl("https://raw.githubusercontent.com/o/r/main/src/a.clas.abap"), "https://github.com/o/r/blob/main/src/a.clas.abap");
  assert.equal(humanUrl("https://gist.githubusercontent.com/someone/abc/raw/a.clas.abap"), "https://gist.github.com/someone/abc");
  assert.equal(humanUrl("not a url"), "not a url");
});

test("the classes a source needs from beside it - not the framework's, not a comment's", () => {
  const source = [
    "* header: this app calls zcl_from_comment",
    "    client->nav_app_call( NEW zcl_detail( ) ). \" and zcl_trailing( )",
    "    DATA(x) = zcl_util=>do( ).",
    "    DATA r TYPE REF TO zcl_typed.",
    "    DATA d TYPE REF TO data.",
    "    CREATE OBJECT o TYPE zcl_created.",
    "    z2ui5_cl_ui5_view_builder=>factory( ). cl_abap_typedescr=>describe( ). NEW lcl_local( ).",
    "    DATA c TYPE REF TO z2ui5_if_client. DATA j TYPE REF TO z2ui5_if_ajson. z2ui5_cl_srt_typedescr=>x( ).",
  ].join("\n");
  assert.deepEqual(instantiatedClasses(source).sort(), ["zcl_created", "zcl_detail", "zcl_typed", "zcl_util"]);
});

test("a superclass, the interfaces and the exception classes are needed from beside it too", () => {
  const source = [
    "CLASS zcl_app DEFINITION PUBLIC INHERITING FROM zcl_base CREATE PUBLIC.",
    "  PUBLIC SECTION.",
    "    INTERFACES: z2ui5_if_app, zif_first,",
    "      zif_second.",
    "    INTERFACES if_serializable_object.",
    "    METHODS run IMPORTING i TYPE i RAISING zcx_one zcx_two.",
    "ENDCLASS.",
    "    TRY. RAISE EXCEPTION TYPE zcx_three EXPORTING a = 1. CATCH zcx_one cx_root INTO DATA(x). ENDTRY.",
  ].join("\n");
  assert.deepEqual(instantiatedClasses(source).sort(), ["zcl_base", "zcx_one", "zcx_three", "zcx_two", "zif_first", "zif_second"]);
});

// abap2UI5/abap2UI5#3075: the samples are z2ui5_ classes too, and a bare
// /^z2ui5_/ took 024's NEW z2ui5_cl_smp_app_025( ) for the framework's.
test("a sample's z2ui5_ sibling is followed - only abap2UI5's own objects are the framework", () => {
  const source = [
    "    client->nav_app_call( NEW z2ui5_cl_smp_app_025( ) ).",
    "    DATA a TYPE REF TO z2ui5_if_app. DATA t TYPE z2ui5_t_01. z2ui5_cl_ajson=>parse( x ).",
    "    DATA u TYPE REF TO z2ui5_cl_ui5f_x.",
  ].join("\n");
  assert.deepEqual(instantiatedClasses(source), ["z2ui5_cl_smp_app_025"]);
});

// z2ui5_cl_smp_app_104 starts its sub-apps with CREATE OBJECT ... TYPE (name)
// and has their names only as literals - opened without them, the first
// selection died with "The class ??? does not exist".
test("a literal that is a whole class name is followed - not a sentence that mentions one", () => {
  const source = [
    "    t_tab = VALUE #( ( info = `z2ui5_cl_smp_app_105` ) ( info = 'zcl_sub_two' ) ).",
    "    IF sub_app <> `Z2UI5_CL_SMP_APP_105`. ENDIF.",
    "    CREATE OBJECT app_sub TYPE (classname).",
    "    text = `calls zcl_in_a_sentence`. x = `zcl_name with more`. y = `z2ui5_cl_ui5_view_builder`.",
    "    \" `zcl_in_a_comment`",
  ].join("\n");
  assert.deepEqual(instantiatedClasses(source).sort(), ["z2ui5_cl_smp_app_105", "zcl_sub_two"]);
});

test("the tables of the reader's own a source reads or writes - not SAP's, not a class, not a comment's", () => {
  const source = [
    "* reads zfrom_comment",
    "    SELECT * FROM zorders INTO TABLE @DATA(orders).",
    "    SELECT a~id FROM zhead AS a INNER JOIN zitem AS b ON a~id = b~id INTO TABLE @DATA(x).",
    "    SELECT * FROM vbak INTO TABLE @DATA(y).",
    "    INSERT zlog FROM @entry. UPDATE zstock SET qty = 1. MODIFY zprice FROM TABLE @p. DELETE FROM zold WHERE id = 1.",
    "    INSERT INTO ynote VALUES @n.",
    "    DATA rows TYPE STANDARD TABLE OF zrow WITH EMPTY KEY. DATA one TYPE zone.",
    "    DATA o TYPE REF TO zcl_other. DATA s TYPE string.",
  ].join("\n");
  assert.deepEqual(usedTables(source).sort(), ["zhead", "zitem", "zlog", "zold", "zone", "zorders", "zprice", "zrow", "zstock", "ynote"].sort());
});

test("a table file is a link of its own, and a linked class brings its table and the rows from data/", async (t) => {
  // Linked by name: the definition and the rows, beside the class.
  const files = await fetchLinkedFiles(params(
    "https://raw.githubusercontent.com/o/r/main/src/zcl_app.clas.abap",
    "https://raw.githubusercontent.com/o/r/main/src/zorders.tabl.xml",
    "https://raw.githubusercontent.com/o/r/main/data/zorders.tabu.json",
  ));
  assert.deepEqual(files.map((f) => f.name), ["zcl_app.clas.abap", "zorders.tabl.xml", "zorders.tabu.json"]);

  // Followed: the class SELECTs from ztasks; its definition is next to it,
  // its rows under ../data/ where abapGit and the playground's export put them.
  forgetOrigins();
  const TABLE = "<?xml version=\"1.0\"?>\n<abapGit>\n <DD02V><TABNAME>ZTASKS</TABNAME></DD02V>\n</abapGit>\n";
  t.mock.method(globalThis, "fetch", async (href) => {
    const url = String(href);
    requested.push(url);
    if (url.endsWith("/src/zcl_app.clas.abap")) return new Response("CLASS zcl_app DEFINITION PUBLIC.\nENDCLASS.\nCLASS zcl_app IMPLEMENTATION.\n  METHOD x.\n    SELECT * FROM ztasks INTO TABLE @DATA(t).\n  ENDMETHOD.\nENDCLASS.\n");
    if (url.endsWith("/src/ztasks.tabl.xml")) return new Response(`\uFEFF${TABLE}`);
    if (url.endsWith("/data/ztasks.tabu.json")) return new Response("[ { \"id\": 1 } ]\n");
    return new Response("Not Found", { status: 404 });
  });
  const linked = await fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/src/zcl_app.clas.abap"));
  const followed = await followNavigation(linked);
  assert.deepEqual(followed.map((f) => f.name), ["ztasks.tabl.xml", "ztasks.tabu.json"]);
  assert.equal(originOf("ztasks.tabu.json"), "https://raw.githubusercontent.com/o/r/main/data/ztasks.tabu.json");
  // A table that is not there is not an error, and costs one request.
  forgetOrigins();
  requested = [];
  t.mock.method(globalThis, "fetch", async (href) => {
    requested.push(String(href));
    if (String(href).endsWith(".clas.abap")) return new Response("CLASS zcl_b DEFINITION PUBLIC.\nENDCLASS.\n* nothing\nSELECT * FROM zgone INTO TABLE @DATA(t).\n");
    return new Response("Not Found", { status: 404 });
  });
  const lone = await followNavigation(await fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/src/zcl_b.clas.abap")));
  assert.deepEqual(lone, []);
  assert.deepEqual(requested.filter((r) => r.includes("zgone")), ["https://raw.githubusercontent.com/o/r/main/src/zgone.tabl.xml"]);
});

test("a table and its rows count as one of the six - three tables still leave room for the class the app calls", async (t) => {
  const answers = (app, others) => t.mock.method(globalThis, "fetch", async (href) => {
    const name = String(href).split("/").pop();
    requested.push(name);
    if (name === "zcl_app.clas.abap") return new Response(app);
    if (others(name) && name.endsWith(".tabl.xml")) return new Response("<abapGit><DD02V></DD02V></abapGit>");
    if (others(name) && name.endsWith(".tabu.json")) return new Response("[]");
    if (others(name)) return new Response(CLASS);
    return new Response("Not Found", { status: 404 });
  });
  const follow = async () => (await followNavigation(await fetchLinkedFiles(params("https://raw.githubusercontent.com/o/r/main/src/zcl_app.clas.abap")))).map((f) => f.name);

  const reads = (n) => Array.from({ length: n }, (_, i) => `SELECT * FROM zt${i} INTO TABLE @DATA(t${i}).`).join("\n");
  answers(`CLASS zcl_app DEFINITION PUBLIC.\nENDCLASS.\n${reads(3)}\nNEW zcl_detail( ). z2ui5_if_smp_x=>a.`, () => true);
  const three = await follow();
  assert.ok(three.includes("zcl_detail.clas.abap"), three.join());
  assert.ok(three.includes("z2ui5_if_smp_x.intf.abap"), "an interface under a prefix is asked for as one");

  // Past six objects nothing more is asked for, rather than all but the last few.
  forgetOrigins();
  answers(`CLASS zcl_app DEFINITION PUBLIC.\nENDCLASS.\n${reads(6)}\n${Array.from({ length: 9 }, (_, i) => `NEW zcl_d${i}( ).`).join(" ")}`, () => true);
  const six = await follow();
  assert.deepEqual(six.filter((n) => n.endsWith(".clas.abap")), []);
  assert.equal(six.length, 12);
});

// Whose code a link names: the frame of abap2UI5's own keeps this origin,
// everybody else's gets one of its own (src/workbench/linked-code.mjs).
test("only this site and the main branch of abap2UI5's repositories are the project's own", () => {
  const own = [
    "https://raw.githubusercontent.com/abap2UI5/samples/main/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/refs/heads/main/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2ui5/samples-controls/main/src/zcl_a.clas.abap",
    "https://github.com/abap2UI5/samples/blob/main/src/zcl_a.clas.abap",
    "examples/zcl_linked_example.clas.abap",
    "/samples/zcl_a.clas.abap",
  ];
  const others = [
    "https://raw.githubusercontent.com/someone/samples/main/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5-fan/samples/main/src/zcl_a.clas.abap",
    // A fork's commit and a pull request's, both under the parent's name.
    "https://raw.githubusercontent.com/abap2UI5/samples/0123456789abcdef0123456789abcdef01234567/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/refs/pull/1/head/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/main/../0123456/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/main/%2e%2e/0123456/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/main%2F..%2F0123456/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com/abap2UI5/samples/main/..%2F0123456/src/zcl_a.clas.abap",
    "https://raw.githubusercontent.com:444/abap2UI5/samples/main/src/zcl_a.clas.abap",
    "http://raw.githubusercontent.com/abap2UI5/samples/main/src/zcl_a.clas.abap",
    "https://gist.githubusercontent.com/abap2UI5/samples/main/zcl_a.clas.abap",
    "blob:https://abap2ui5.github.io/0123",
    "data:text/plain,zcl_a.clas.abap",
    "https://",
  ];
  for (const url of own) assert.equal(isOwnSource(url), true, url);
  for (const url of others) assert.equal(isOwnSource(url), false, url);
});

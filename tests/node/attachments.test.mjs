import { test } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { expect } from "./expect.mjs";
import { zipStored } from "../../src/share/zip.mjs";
import { attachmentBlocks } from "../../src/ai/attachments.mjs";

// What a file added to a chat message becomes (src/ai/attachments.mjs). The
// fixtures a browser reads are in tests/pilot.spec.js; here, the files whose
// name says something else than their bytes.

/** @type {any} */ (globalThis).DOMParser ??= DOMParser;
/** @type {any} */ (globalThis).FileReader ??= class {
  readAsDataURL(file) {
    file.arrayBuffer().then((b) => {
      this.result = `data:;base64,${Buffer.from(b).toString("base64")}`;
      this.onload();
    });
  }
};

const file = (name, ...parts) => new File(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : p)), name);

test("an image goes under the type it is, not the one its name says", async () => {
  const webp = "RIFF\x10\0\0\0WEBPVP8 ";
  const { blocks, errors } = await attachmentBlocks([
    file("photo.jpg", webp),
    file("shot.png", "\xff\xd8\xff\xe0 jpeg"),
    file("real.png", "\x89PNG\r\n\x1a\n"),
    file("odd.png", "no image the browser knows"),
  ]);
  expect(errors).toEqual([]);
  expect(blocks.filter((b) => b.type === "image").map((b) => b.source.media_type)).toEqual(["image/webp", "image/jpeg", "image/png", "image/png"]);
});

test("a file the API would refuse the whole message for is left out and said", async () => {
  const { blocks, errors } = await attachmentBlocks([
    file("IMG_1.jpg", "\0\0\0\x18ftypheic"),
    file("scan.pdf", "<html>Please sign in</html>"),
    file("labelled.xlsx", "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "\0".repeat(600)),
    file("note.pdf", "%PDF-1.4\n"),
  ]);
  expect(blocks.map((b) => b.title)).toEqual(["note.pdf"]);
  expect(errors.length).toBe(3);
  expect(errors[0]).toContain("IMG_1.jpg could not be read: it is a HEIC image inside");
  expect(errors[1]).toContain("scan.pdf could not be read: it is not a PDF inside");
  expect(errors[2]).toContain("labelled.xlsx could not be read: it is protected by a password or a sensitivity label");
});

test("a row formatted to the last column brings its values, not 16,384 commas", async () => {
  const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const row = (n, a, b) => `<row r="${n}"><c r="A${n}"><v>${a}</v></c><c r="C${n}"><v>${b}</v></c><c r="XFD${n}" s="1"/></row>`;
  const zip = zipStored([
    ["xl/workbook.xml", `<workbook ${main} xmlns:r="${rel}"><sheets><sheet name="S" sheetId="1" r:id="r1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", '<Relationships xmlns="p"><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>'],
    ["xl/worksheets/sheet1.xml", `<worksheet ${main}><sheetData>${row(1, 1, 2)}${row(3, 5, 6)}<row r="4"><c r="XFD4" s="1"/></row></sheetData></worksheet>`],
  ].map(([name, data]) => ({ name, data })));
  const { blocks, errors } = await attachmentBlocks([file("wide.xlsx", zip)]);
  expect(errors).toEqual([]);
  expect(blocks[0].source.data.split("\n").slice(1)).toEqual(["1,,2", "", "5,,6"]);
});

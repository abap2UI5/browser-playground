import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { addNamedFile, control, getSource, MAIN_CLASS, MAIN_FILE, open, openFiles, setSource } from "./helpers.mjs";

// A class's local classes, in the includes abapGit keeps them in:
// <class>.clas.locals_imp.abap, with their local types in
// <class>.clas.locals_def.abap - the same kind of second file of a class as
// its test include (src/editor/files.mjs), compiled into one chunk of their
// own (ordered( ) and prologue( ) in src/editor/transpile-core.mjs).
const fixture = (name) =>
  readFileSync(new URL(`fixtures/${name}.abap`, import.meta.url), "utf8").replaceAll("%CLASS%", MAIN_CLASS);

const IMP = `${MAIN_CLASS}.clas.locals_imp.abap`;
const DEF = `${MAIN_CLASS}.clas.locals_def.abap`;

test("a class runs with its local classes and local types beside it", async ({ page }) => {
  await open(page);
  await addNamedFile(page, DEF);
  await addNamedFile(page, IMP);
  expect(await openFiles(page)).toEqual(expect.arrayContaining([MAIN_FILE, DEF, IMP]));
  await setSource(page, fixture("locals-def"), DEF);
  await setSource(page, fixture("locals-imp"), IMP);
  await setSource(page, fixture("locals-app"), MAIN_FILE);
  await page.locator("#run").click();
  await expect(page.locator("#status")).toHaveText("running", { timeout: 60000 });
  await expect(control(page, "txtLocal")).toHaveText("hello from a local class");
});

test("a locals include is added from the strip with a skeleton that runs, and needs its class", async ({ page }) => {
  await open(page);
  // The skeletons: an empty local class, and abapGit's comment for the types.
  await addNamedFile(page, IMP);
  await addNamedFile(page, DEF);
  expect(await getSource(page, IMP)).toContain("CLASS lcl_helper DEFINITION.");
  await page.locator("#run").click();
  await expect(page.locator("#status")).toHaveText("running", { timeout: 60000 });

  // Local classes for a class that is not open are refused, and say why.
  await page.locator(".file-add").click();
  await page.locator(".file-new").fill("zcl_elsewhere.clas.locals_imp.abap");
  await page.locator(".file-new").press("Enter");
  await expect(page.locator("#status")).toContainText("add the class first");
  expect(await openFiles(page)).not.toContain("zcl_elsewhere.clas.locals_imp.abap");
});

import { test, expect } from "@playwright/test";
import { getSource, MAIN_FILE, MAIN_MARK, open, pickSample, SAMPLES, setSource } from "./helpers.mjs";

// A sample other than the one the page opens on, to replace the draft with.
const OTHER = SAMPLES[1];

// Named drafts, in the samples browser - see src/workbench/drafts.mjs.

const MARKER = "kept as a named draft";

test("a draft saved under a name comes back another day, and can be deleted", async ({ page }) => {
  // Several playground boots in one test: three times the time budget.
  test.slow();
  await open(page);
  await setSource(page, (await getSource(page)).replace(MAIN_MARK, MARKER));

  // Named and saved from the samples browser.
  await page.locator("#examples").click();
  await expect(page.locator("#examples-body")).toContainText("Nothing saved yet");
  // Folded to one line until opened - and opened, kept open from then on.
  await page.locator(".examples-drafts > summary").click();
  await page.locator(".drafts-name").fill("my greeting");
  await page.locator(".drafts-save-button").click();
  const row = page.locator('.example-row[data-draft="my greeting"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText(MAIN_FILE);
  await page.keyboard.press("Escape");

  // Replaced by a sample, then brought back from the list - and it runs.
  //
  // Each step waits for the files it put in, not for the status: the sample
  // arrives a moment after the dialog closes, and until it does the status
  // still says "running" - about the app before it. Read then, the sample's
  // file was not open yet (getSource( ) answered undefined), in about every
  // other run.
  await pickSample(page, OTHER.id);
  await expect.poll(() => getSource(page, OTHER.files[0]), { timeout: 60000 }).toBeDefined();
  expect(await getSource(page, OTHER.files[0])).not.toContain(MARKER);
  await expect(page.locator("#status")).toHaveText(/running/, { timeout: 60000 });
  await page.locator("#examples").click();
  await row.click();
  await expect.poll(() => getSource(page), { timeout: 60000 }).toContain(MARKER);
  await expect(page.locator("#status")).toHaveText(/running/, { timeout: 60000 });
  await expect(page.frameLocator("#app").getByText(MARKER)).toBeVisible();

  // Another day: still there.
  await page.reload();
  await expect(page.locator("#status")).toHaveText("running", { timeout: 120000 });
  await page.locator("#examples").click();
  await expect(row).toBeVisible();

  // Saving under the same name replaces, not doubles.
  await page.locator(".drafts-name").fill("my greeting");
  await page.locator(".drafts-save-button").click();
  await expect(page.locator('.example-row[data-draft="my greeting"]')).toHaveCount(1);

  // A name is required, and says so.
  await page.locator(".drafts-name").fill("   ");
  await page.locator(".drafts-save-button").click();
  await expect(page.locator("#examples-body")).toContainText("Give the draft a name");

  // Deleted where it is listed - and one click back, if that was a mistake.
  await page.locator('[aria-label="Delete the draft my greeting"]').click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Put back my greeting" }).click();
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: "Put back my greeting" })).toHaveCount(0);
  await page.locator('[aria-label="Delete the draft my greeting"]').click();
  await expect(row).toHaveCount(0);
  await expect(page.locator("#examples-body")).toContainText("Nothing saved yet");
});

// One stored draft, and two tabs that each write their work to it: what the
// other tab had there is kept in the list, and the tab that is closed first
// has lost nothing.
test("work in two tabs does not write one over the other", async ({ page, context }) => {
  test.slow();
  const stored = () => page.evaluate(() => localStorage.getItem("abap2ui5-playground:files") ?? "");
  const other = await context.newPage();
  await open(page);
  await open(other);
  const source = await getSource(page);
  await setSource(page, source.replace(MAIN_MARK, "the first tab"));
  await expect.poll(stored).toContain("the first tab");
  await setSource(other, source.replace(MAIN_MARK, "the second tab"));
  await expect.poll(stored).toContain("the second tab");
  const drafts = () => page.evaluate(() => JSON.parse(localStorage.getItem("abap2ui5-playground:drafts") ?? "[]"));
  expect(JSON.stringify(await drafts())).toContain("the first tab");

  await setSource(page, source.replace(MAIN_MARK, "the first tab again"));
  await expect.poll(stored).toContain("the first tab again");
  expect((await drafts()).find((d) => d.name === "From another tab").files[0].source).toContain("the second tab");

  // And a reload is this tab's own work, not what the other one wrote last.
  await other.reload();
  await expect(other.locator("#status")).toHaveText("running", { timeout: 120000 });
  expect(await getSource(other)).toContain("the second tab");
});

// A browser that will not store the work says so, once: a reload would
// otherwise be the first anybody heard of it.
test("changes the browser refuses to store are said", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await setSource(page, (await getSource(page)).replace(MAIN_MARK, MARKER));
  await expect(page.locator("#status")).toContainText("a reload loses them");
});

// The list is drawn again when the index lands, and the save row with it. A
// name typed while the index was on its way was emptied, and the rest of it
// went nowhere - the field it was being typed into was gone.
test("a draft's name typed while the index is on its way is still there when it lands", async ({ page }) => {
  let land;
  const landed = new Promise((resolve) => (land = resolve));
  await page.route("**/samples/apps.json", async (route) => {
    await landed;
    await route.continue();
  });
  await open(page);
  await page.locator("#examples").click();
  await page.locator(".examples-drafts > summary").click();
  await page.locator(".drafts-name").click();
  await page.keyboard.type("my ");
  land();
  await expect(page.locator("#examples-count")).not.toHaveText("");
  await expect(page.locator("#examples-body")).toContainText("Drafts");
  await page.keyboard.type("greeting");
  await expect(page.locator(".drafts-name")).toHaveValue("my greeting");
  await expect(page.locator(".drafts-name")).toBeFocused();
});

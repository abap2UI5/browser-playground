import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { open, openShare, pressBar } from "./helpers.mjs";

// The page's own markup against axe-core's WCAG 2.x A/AA rules: the bar, the
// file strip, the panel, the dialogs and the phone's menu, light and dark.
// Monaco and the app frame are left out - neither is this repository's markup
// (Monaco is VS Code's editor; the frame is UI5 drawing the reader's app).
//
// Only "serious" and "critical" fail the test. What is left on purpose is
// listed in ALLOWED with the reason, so a new finding is red and a known one
// is a sentence somebody can argue with.
const ALLOWED = new Map([
  // None. Add as ["rule-id", "why it stays"], and its node to ALLOWED_NODES:
  // the allowance is for that node only, matched by its element (axe's
  // `html` of it) rather than by the selector axe picks, which changes when
  // the page around it does.
]);
const ALLOWED_NODES = {};
const allowedNode = (id, node) => (ALLOWED_NODES[id] ?? []).some((pattern) => pattern.test(node.html));

async function check(page, what) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude(".monaco-editor")
    .exclude("#app")
    .exclude("iframe")
    .exclude(".monaco-diff-editor")
    .analyze();
  const bad = result.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ALLOWED.has(v.id)
      ? { ...v, nodes: v.nodes.filter((n) => !allowedNode(v.id, n)) }
      : v)
    .filter((v) => v.nodes.length > 0);
  const said = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(said, `${what}:\n${said.join("\n")}`).toEqual([]);
}

for (const theme of ["light", "dark"]) {
  test(`the workbench passes axe in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await open(page);
    await check(page, "the page after boot");

    await page.locator("#examples").click();
    await expect(page.locator("#examples-dialog")).toBeVisible();
    await check(page, "the samples dialog");
    await page.keyboard.press("Escape");

    await openShare(page);
    await expect(page.locator("#share-dialog")).toBeVisible();
    await check(page, "the share dialog");
    await page.keyboard.press("Escape");

    await pressBar(page, "#about");
    await expect(page.locator("#about-dialog")).toBeVisible();
    await check(page, "the about dialog");
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the one row and its menu pass axe", async ({ page }) => {
    await open(page);
    await check(page, "the phone's page");
    await page.locator("#toolbar-more").click();
    await expect(page.locator("#toolbar-menu")).toBeVisible();
    await check(page, "the phone's menu");
  });
});

// The site's other documents. The workbench was the only page this spec
// opened, and each of these had a finding nobody had been told about: the AI
// Agent's app strip was a tablist owning buttons that are not tabs, the 404
// page's footer links read 4.35:1 on its grey and its search button's name
// left out the word on it, the embed page's code blocks scrolled without a
// way to them from the keyboard, and on a phone the two AI pages' brand link
// had no name once its text was hidden. App frames are left out as above -
// the AI Agent's are on an opaque origin, which axe cannot enter anyway.
const OTHER_PAGES = [
  {
    name: "the AI App Builder",
    path: "/ai/",
    // As openStudio( ) in ai.spec.js waits: the status, and the page in the
    // studio's clothes - checked between the two, its bar is still the
    // workbench's and axe reads colours nobody is shown.
    ready: async (page) => {
      await expect(page.locator("#status")).toHaveText("ready - describe the app you want", { timeout: 120000 });
      await expect(page.locator("body")).toHaveClass(/is-studio/);
    },
  },
  {
    name: "the AI Agent",
    path: "/pilot/",
    ready: async (page) => {
      // As openPilot( ) in pilot.spec.js waits.
      await expect(page.locator("#status")).toHaveText("running", { timeout: 120000 });
      await expect(page.locator("body")).toHaveClass(/is-pilot/);
      await expect(page.locator("#pilot-app-name")).not.toBeEmpty({ timeout: 30000 });
      await expect(page.locator(".pilot-tab")).toHaveCount(1, { timeout: 30000 });
    },
  },
  {
    name: "the 404 page",
    path: "/no-such-page/",
    ready: (page) => expect(page.locator(".search-button")).toBeVisible(),
  },
  {
    name: "the embed page",
    path: "/embed/",
    ready: (page) => expect(page.locator(".abap2ui5-demo-start").first()).toBeVisible(),
  },
];

for (const { name, path, ready } of OTHER_PAGES) {
  for (const theme of ["light", "dark"]) {
    test(`${name} passes axe in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(path);
      await ready(page);
      await check(page, name);
    });
  }

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test(`${name} passes axe`, async ({ page }) => {
      await page.goto(path);
      await ready(page);
      await check(page, `${name} on a phone`);
    });
  });
}

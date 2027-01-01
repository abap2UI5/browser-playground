import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { open, openShare, pressBar } from "./helpers.mjs";

// The page's own markup against axe-core's WCAG 2.0, 2.1 and 2.2 A/AA rules
// and its best practices: the bar, the file strip, the panel, the dialogs and
// the phone's menu, light and dark. Monaco and the app frame are left out -
// neither is this repository's markup (Monaco is VS Code's editor; the frame
// is UI5 drawing the reader's app).
//
// Every finding fails the test, whatever axe calls its impact: the pages were
// clean at all four when 2.2 and the best practices were added, and a
// "moderate" left to pass is one nobody is told about. What is left on
// purpose is listed in ALLOWED with the reason, so a new finding is red and a
// known one is a sentence somebody can argue with.
const ALLOWED = new Map([
  // None. Add as ["rule-id", "why it stays"], and its node to ALLOWED_NODES:
  // the allowance is for that node only, matched by its element (axe's
  // `html` of it) rather than by the selector axe picks, which changes when
  // the page around it does.
]);
const ALLOWED_NODES = {};
const allowedNode = (id, node) => (ALLOWED_NODES[id] ?? []).some((pattern) => pattern.test(node.html));

async function check(page, what, within) {
  // Whatever is still arriving has arrived. The studio's panes fade in over a
  // third of a second (`studio-in` in shell.css) and a dialog may too; axe
  // reads the colours of that instant, and a bar at 70% opacity is a contrast
  // finding that is gone by the time anybody looks - red one run in thirty.
  // The animations that never end (a caret, a spinner) are not waited for.
  await page.evaluate(() => Promise.all(
    document.getAnimations()
      .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
      .map((a) => a.finished.catch(() => {})),
  ));
  const builder = new AxeBuilder({ page });
  // `within`: the one thing that was opened, where it lies over the page -
  // what a menu half covers is a target too small for as long as it is open
  // (target-size), and was checked before it opened.
  if (within) builder.include(within);
  const result = await builder
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .exclude(".monaco-editor")
    .exclude("#app")
    .exclude("iframe")
    .exclude(".monaco-diff-editor")
    .analyze();
  const bad = result.violations
    .map((v) => ALLOWED.has(v.id)
      ? { ...v, nodes: v.nodes.filter((n) => !allowedNode(v.id, n)) }
      : v)
    .filter((v) => v.nodes.length > 0);
  // With what axe measured - "contrast of 3.9 (foreground #… background #…)"
  // - because a selector alone does not say which of two states was read.
  const measured = (n) => (n.any[0]?.message ?? n.all[0]?.message ?? n.none[0]?.message ?? "").replace(/\s+/g, " ");
  const said = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} - ${measured(n)}`).join("\n  ")}`);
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
    await check(page, "the phone's menu", "#toolbar-menu");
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
    // studio's clothes.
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

// FORCED COLOURS - Windows' contrast themes. Such a theme replaces every
// background with its canvas and every border with its text colour, so a
// state shown by a background is not shown: which stage is on screen, which
// panel tab is open, which app of several. shell.css and pilot.css give the
// selected control the theme's own "selected" pair; this holds that it still
// looks different from the one beside it. Not axe's to find - it reads the
// page's colours, and in this mode they are not the page's.
test.describe("in forced colours", () => {
  test.use({ forcedColors: "active" });

  // The selected control's background against its unselected neighbour's.
  const backgrounds = (page, selected, other) => page.evaluate(([a, b]) => {
    const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
    return [bg(a), bg(b)];
  }, [selected, other]);

  test("the open panel tab and the open file stand out", async ({ page }) => {
    await open(page);
    const [tab, neighbour] = await backgrounds(page, ".insight-tab.is-active", ".insight-tab:not(.is-active)");
    expect(tab).not.toBe(neighbour);
    const [file, strip] = await backgrounds(page, ".file-tab.is-active", "#files");
    expect(file).not.toBe(strip);
  });

  // The editor paints itself and such a theme leaves it alone, so it stayed
  // in the page's light or dark inside a page made black and white. It takes
  // Monaco's own contrast themes (monaco-editor.mjs) - which of the two by
  // the system's scheme - and the page's theme again when the system lets go.
  test("the editor takes a contrast theme, and gives it back", async ({ page }) => {
    await open(page);
    const editor = page.locator("#editor .monaco-editor").first();
    await expect(editor).toHaveClass(/\bhc-light\b/);
    await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
    await expect(editor).toHaveClass(/\bhc-black\b/);
    await page.emulateMedia({ forcedColors: "none", colorScheme: "dark" });
    await expect(editor).toHaveClass(/\bvs-dark\b/);
  });

  test("the stage on screen stands out in the AI App Builder", async ({ page }) => {
    await page.goto("/ai/");
    await OTHER_PAGES[0].ready(page);
    const [shown, neighbour] = await backgrounds(page, '.studio-stage[aria-selected="true"]', '.studio-stage[aria-selected="false"]:not(.only-narrow)');
    expect(shown).not.toBe(neighbour);
  });

  test("the app on screen stands out in the AI Agent", async ({ page }) => {
    await page.goto("/pilot/");
    await OTHER_PAGES[1].ready(page);
    const [shown, neighbour] = await backgrounds(page, '.pilot-tab[aria-pressed="true"]', ".pilot-tab-add");
    expect(shown).not.toBe(neighbour);
  });
});

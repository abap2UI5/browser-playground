import { test } from "node:test";
import { expect } from "./expect.mjs";
import { renderMarkdown, streamMarkdown } from "../../src/ai/markdown.mjs";

// The models' answers as nodes (src/ai/markdown.mjs), over as much of a DOM
// as the renderer uses - written out as HTML, so a test reads what it holds.
const escape = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
class Node {
  constructor(tag) {
    this.tagName = tag;
    this.nodes = [];
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n instanceof Node) n.parent = this;
      this.nodes.push(n);
    }
  }
  replaceChildren(...nodes) {
    this.nodes = [];
    this.append(...nodes);
  }
  remove() {
    this.parent.nodes = this.parent.nodes.filter((n) => n !== this);
  }
  set textContent(t) {
    this.nodes = [t];
  }
  get html() {
    return this.nodes.map((n) => (n instanceof Node ? `<${n.tagName}${n.href ? ` href=${n.href}` : ""}>${n.html}</${n.tagName}>` : escape(String(n)))).join("");
  }
}
/** @type {any} */ (globalThis).document = { createElement: (tag) => new Node(tag), createTextNode: (t) => t };

// Rendered whole and delta by delta, which has to come to the same.
function html(text) {
  const whole = new Node("div");
  renderMarkdown(whole, text);
  const streamed = new Node("div");
  const draw = streamMarkdown(streamed);
  for (const ch of text) draw(ch);
  expect(streamed.html).toBe(whole.html);
  return whole.html;
}

test("code and links inside bold, italic and a link's label are what they are", () => {
  expect(html("**`zcl_app`** runs")).toBe("<p><strong><code>zcl_app</code></strong> runs</p>");
  expect(html("**[the docs](https://a.b/c)**")).toBe("<p><strong><a href=https://a.b/c>the docs</a></strong></p>");
  expect(html("see [`sap.m.Table`](https://a.b/c)")).toBe("<p>see <a href=https://a.b/c><code>sap.m.Table</code></a></p>");
  expect(html("***both***")).toBe("<p><strong><em>both</em></strong></p>");
  expect(html("**a*b** and `**x**`")).toBe("<p><strong>a*b</strong> and <code>**x**</code></p>");
  expect(html("[ABAP](https://de.wikipedia.org/wiki/A_(B)) (see it)")).toBe("<p><a href=https://de.wikipedia.org/wiki/A_(B)>ABAP</a> (see it)</p>");
  // Still nothing but text and https links.
  expect(html("**<img src=x>** [x](javascript:alert(1))")).toBe("<p><strong>&lt;img src=x></strong> [x](javascript:alert(1))</p>");
});

test("a pipe inside a table cell does not tear the row apart", () => {
  const body = (row) => /<tbody>(.*)<\/tbody>/.exec(html(`| What | How |\n|---|---|\n${row}`))[1];
  expect(body("| Text | `|{ name }|` |")).toBe("<tr><td>Text</td><td><code>|{ name }|</code></td></tr>");
  expect(body("| a \\| b | c |")).toBe("<tr><td>a | b</td><td>c</td></tr>");
  // A lone backtick in each of two cells is no code span across them.
  expect(body("| a ` | b ` |")).toBe("<tr><td>a `</td><td>b `</td></tr>");
});

test("a rule is a rule, not a paragraph of dashes", () => {
  expect(html("One\n\n---\n\nTwo")).toBe("<p>One</p><hr></hr><p>Two</p>");
  expect(html("- a\n- b")).toBe("<ul><li>a</li><li>b</li></ul>");
});

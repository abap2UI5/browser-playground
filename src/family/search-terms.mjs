// @ts-check
// The one way a free-text search matches a row, for the two lists that offer
// one: the samples browser on the playground (src/workbench/examples.mjs) and the
// sample catalogue (abap2UI5/samples-site now). Every word has to be
// somewhere in the row's haystack, in any order: "table select" finds the
// selection-modes sample whichever way round it was typed, which one string
// compared whole would not.
//
// The two used to disagree. The browser matched every word; the catalogue -
// the page a search is LINKED from, the one whose answer is worth keeping -
// matched the query as one substring, so "table edit" and "sap.m wizard" found
// rows in the dialog and "Nothing matches that" on the page. One helper, both
// callers, so the same words give the same answer on both.
//
// The bar's search box is a different question ("where is X in this project",
// ranked, with typo relaxation - src/family/search-engine.mjs), and the two
// stay two matchers on purpose: a FILTER over the list in front of you has to
// answer "is this row in or out", every word as typed, with nothing set aside
// and nothing guessed, or a linked `?q=` would show rows that do not carry
// the words in it. What they share is what must not differ between them -
// how a letter is folded - and the fold below is the engine's, spelled the same
// way: search-engine.mjs is abap2UI5/docs' file byte for byte
// (tools/check-search-engine.mjs), which keeps its fold to itself, so this is
// the one line repeated here, and tests/node/search-terms.test.mjs holds the
// two to the same answer. The AI tools' rankEntries( ) in ai-common.mjs is a
// third reader of the same samples and can take the same two pieces: foldCase
// here, queryTerms( ) there.

/** Lower-cased without changing the length: "İ" (a Turkish keyboard's capital
 *  I) lower-cases to two code units and "İNPUT" matched nothing at all; the
 *  dotless "ı" is folded with it, so all four spellings find the same rows.
 *  Haystacks go through the same function as queries. The search engine's
 *  fold, so the bar's box and these filters agree. */
export const foldCase = (text) => String(text ?? "").replace(/\u0130/g, "I").toLowerCase().replace(/\u0131/g, "i");

/** The words of a query, lower-cased; an empty query is no words at all. */
export const termsOf = (query) => foldCase(String(query ?? "").trim()).split(/\s+/).filter(Boolean);

/** Whether every term is somewhere in the (already lower-cased) haystack. */
export const matchesTerms = (haystack, terms) => terms.every((t) => haystack.includes(t));

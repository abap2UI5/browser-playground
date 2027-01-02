// @ts-check
// Code a link carries, and what this page asks of the reader because of it.
//
// A share link (the fragment), ?src= and ?gist= put somebody else's ABAP into
// the editor, and Run starts it. It runs in two places, and they reach
// different things:
//
//   - the APP FRAME, where the app's frontend runs - a view's core:HTML with
//     a script in it, anything the app loads. For code a link brought the
//     frame is on an opaque origin and talks to the page only by message
//     (frame-link.mjs): it reads nothing of this page, its storage or its
//     fetch, nor of any other page of this origin it has a window of. On the
//     AI pages that holds for every app (page.mjs, frameIsolated); on the
//     playground, its embeds and ?view=app each Run decides it by whose code
//     it starts (loadFrame( ) in run.mjs, holdsLinkedCode( ) below), and the
//     reader's own code and the samples keep a frame on this origin, for the
//     cache (page.mjs has the figures);
//   - the RUNTIME WORKER, where the ABAP itself runs - transpiled to
//     JavaScript, `WRITE '@KERNEL …'` included - on every page. A worker has
//     no DOM and no localStorage, and nothing of the page's memory reaches it
//     (the page sends it roundtrips and classes, never a key). It is this
//     origin, but it gives up the origin's CacheStorage, IndexedDB and
//     nested workers before any of the reader's code runs
//     (src/runtime/lockdown.mjs), and the service worker hashes a cached
//     script against the build before it serves it (verifiedHit( ) in
//     sw.js) - so it cannot leave anything behind for a later visit either.
//     What it keeps is fetch: it can reach the network, as any page can.
//
// What the page holds that is worth taking is what the reader types into it,
// never anything stored:
//
//   - the API key of the AI Studio and the AI Pilot (chat.mjs, pilot.mjs) -
//     in memory for the visit, never stored;
//   - the GitHub token of the Share dialog's Gist section (share-dialog.mjs) -
//     the same rule, on the playground, whose frame is this origin;
//   - and, stored, the provider settings (llm-provider.mjs), which are not a
//     secret but say where the next key goes: a link's code could point the
//     base URL at its own server. llm-form.mjs says on the form where a key
//     will be sent whenever that is not the provider's own default, and the
//     stored value is only read back as an http(s) URL.
//
// Until the playground isolated a link's code too, that code ran on the origin
// the AI pages are on. Any window of /ai/ it held - the tab "Open in" opens,
// or one it opened itself - was then a document it could read, the key field
// included, and clearing that tab's `opener` only cuts the other direction.
// No header of ours can say otherwise (GitHub Pages sends none of our own);
// what closes it is that no stranger's script runs on this origin at all.
//
// The link that is not a stranger's keeps the frame on this origin: ?src= to
// this site or to the main branch of a repository of abap2UI5's (isOwnSource( )
// in deep-link.mjs), and an example the documentation embeds
// (framedByTheDocs( ) below) - a demo there would otherwise download UI5 again
// each time. Everything else a link brings is a stranger's, a share link of
// the reader's own included: nothing in it says who wrote it. It stays one
// edited, as the last session (LINKED_KEY in persistence.mjs) and as a named
// draft (drafts.mjs), until other files take its place.
//
// The AI pages ask before they open a link's code all the same
// (`#linked-dialog` in index.html, confirmLinkedCode( ) below): the app is
// what the model there reads and acts on, and one written to mislead Claude
// can steer what it does in that chat, so the reader should know whose app it
// is first. The AI Agent's page opens share links and ?src=; the AI App
// Builder's a share link the playground or the layout editor hands it (Export,
// Open in, hand-off.mjs) - no ?src=, no gist. On the playground a link opens
// and runs with no question, which is what links are for.
//
// And once such code has run, every app after it in this page is isolated too,
// until the page is loaded again (markLinkedCodeRan( ) below): the runtime
// worker goes on living from Run to Run, and ABAP with a `WRITE '@KERNEL …'` in
// it can rewrite how that worker answers - the next app's view, for one, with a
// script in it, for a frame that would be back on this origin.
//
// What this does not cover is code the reader takes over by hand - pasted
// into the editor, or a file they drop in. That is their own code here, as it
// is in any editor.
export function confirmLinkedCode(what, { cancel = "Open the sample instead" } = {}) {
  const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById("linked-dialog"));
  if (!dialog || typeof dialog.showModal !== "function") return Promise.resolve(false);
  /** @type {HTMLElement} */ (document.getElementById("linked-what")).textContent = what;
  const no = document.getElementById("linked-cancel");
  if (no) no.textContent = cancel;
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "open"), { once: true });
    dialog.returnValue = "";
    dialog.showModal();
  });
}

// Whether a stranger's code has run in this page - for the visit, whatever is
// in the editor now.
let linkedCodeHasRun = false;
export function markLinkedCodeRan() {
  linkedCodeHasRun = true;
}
export const linkedCodeRan = () => linkedCodeHasRun;

// Whether the page is an example of the documentation's: framed by a page under
// /docs/ on this origin, with no other origin anywhere above it. Every frame
// up the chain is asked, because a page may navigate the frames inside the
// ones it holds: a stranger's page with the documentation in a frame could put
// its own code into the demo there.
export function framedByTheDocs() {
  if (window.parent === window) return false;
  try {
    for (let w = window.parent; ; w = w.parent) {
      // Throws for a window of another origin, an opaque one included.
      if (w.location.origin !== window.location.origin) return false;
      if (w === w.parent) break;
    }
    return window.parent.location.pathname.startsWith("/docs/");
  } catch {
    return false;
  }
}

// Whether the files in the editor came by a stranger's link, edited or not -
// what decides the origin a Run of them gets, and what is kept beside the
// draft (persistence.mjs). Undone by opening something else over it
// (replaceWith( ) in file-sets.mjs).
let linkedCodeOpen = false;
export const holdLinkedCode = (yes) => {
  linkedCodeOpen = yes;
};
export const holdsLinkedCode = () => linkedCodeOpen;

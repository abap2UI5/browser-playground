// @ts-check
// The open files as a GitHub gist, and a gist as the open files.
//
// A share link carries the code in its fragment and a zip takes it to a
// system; a gist is the third way out - a URL with a history, that GitHub
// hosts, that a colleague opens on github.com and that this page opens
// again with ?gist=<id>. It is written with the reader's own token
// (POST https://api.github.com/gists, which answers a browser: GitHub's API
// allows CORS with a bearer token) and read without one - a public or
// secret gist's files are in GET /gists/<id> for anybody with the id.
//
// The token is the reader's, typed into the Share dialog and held in
// memory while the page is open - never stored, for the reason the AI
// chats never store a key (chat.mjs): a link's ABAP runs in this origin and
// can read what this origin stores. A fine-grained token with the gist
// scope and nothing else is all it needs.
//
// What goes into a gist is the ABAP: the .clas.abap, .intf.abap and
// .clas.testclasses.abap files as they are in the editor, the app first.
// GitHub lists a gist's files alphabetically and this page starts the class
// in the FIRST file, so the import does not trust the order it gets: the
// file whose class implements z2ui5_if_app goes first, else the first class.
export const GIST_API = "https://api.github.com/gists";

// The files a gist may bring into the editor - the same three kinds a
// ?src= link may name (deep-link.mjs), and a table's two files beside them
// (src/editor/tables.mjs): a gist is the whole file set, rows and all.
const ABAP_FILE = /\.(clas|intf)\.abap$|\.clas\.(testclasses|locals_imp|locals_def)\.abap$|\.tabl\.xml$|\.tabu\.json$/i;

/** The gist id in whatever the reader pasted: a bare id, a gist.github.com
 *  URL (with or without the user), an api.github.com/gists URL, or a
 *  gist.githubusercontent.com raw URL. Undefined when there is none. */
export function gistIdFrom(text) {
  const value = String(text ?? "").trim();
  if (value === "") return undefined;
  if (/^[0-9a-f]{6,64}$/i.test(value)) return value;
  let url;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (url.hostname === "gist.github.com") {
    const id = parts.length >= 2 ? parts[1] : parts[0];
    return /^[0-9a-f]{6,64}$/i.test(id ?? "") ? id : undefined;
  }
  if (url.hostname === "api.github.com" && parts[0] === "gists") return /^[0-9a-f]{6,64}$/i.test(parts[1] ?? "") ? parts[1] : undefined;
  if (url.hostname === "gist.githubusercontent.com") return /^[0-9a-f]{6,64}$/i.test(parts[1] ?? "") ? parts[1] : undefined;
  return undefined;
}

/** This page, opening that gist. */
export function playgroundUrlFor(id, base = globalThis.location?.href ?? "https://abap2ui5.github.io/browser-playground/") {
  const url = new URL(base);
  url.search = `?gist=${encodeURIComponent(id)}`;
  url.hash = "";
  return url.href;
}

/** @typedef {{ name: string, source: string }} GistFile */

/** The request body for POST /gists: the ABAP files by name, the
 *  description naming the app and the share link, secret unless asked.
 *  @param {GistFile[]} files
 *  @param {{ description?: string, shareUrl?: string, isPublic?: boolean }} [options] */
export function gistPayload(files, { description, shareUrl, isPublic = false } = {}) {
  const abap = files.filter((f) => ABAP_FILE.test(f.name));
  if (abap.length === 0) throw new Error("There is no ABAP file to put in a gist.");
  const out = {};
  for (const f of abap) {
    // GitHub refuses an empty file; a class with nothing in it is still a file here.
    out[f.name.toLowerCase()] = { content: f.source === "" ? "\n" : f.source };
  }
  const cls = abap[0].name.replace(/\.clas\.abap$/i, "").toUpperCase();
  const said = description?.trim() || `abap2UI5 playground - ${cls}`;
  return {
    description: shareUrl ? `${said} - ${shareUrl}` : said,
    public: Boolean(isPublic),
    files: out,
  };
}

/** The files of GET /gists/<id>'s answer, the app first; throws when there is
 *  no ABAP in it. A file still marked truncated (fetchGist( ) reads those it
 *  can whole) is refused rather than opened half. */
export function filesFromGist(gist) {
  const entries = Object.values(gist?.files ?? {}).filter((f) => f && ABAP_FILE.test(f.filename ?? ""));
  if (entries.length === 0) throw new Error("This gist carries no ABAP object file (.clas.abap, .intf.abap, .clas.testclasses.abap, .clas.locals_imp.abap, .clas.locals_def.abap).");
  const truncated = entries.find((f) => f.truncated);
  if (truncated) throw new Error(`${truncated.filename} in this gist is larger than the playground opens.`);
  const files = entries
    .filter((f) => typeof f.content === "string")
    .map((f) => ({ name: f.filename.toLowerCase(), source: f.content.replace(/^\uFEFF/, "") }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // The app first: the class implementing z2ui5_if_app, else the first class.
  const isClass = (f) => /\.clas\.abap$/.test(f.name);
  const app = files.find((f) => isClass(f) && /INTERFACES\s+z2ui5_if_app\b/i.test(f.source)) ?? files.find(isClass);
  if (!app) throw new Error("This gist has no class to start - the first file of a playground is the app.");
  return [app, ...files.filter((f) => f !== app)];
}

// When GitHub will answer again, where it says so and the browser may read it
// (both headers are in the API's Access-Control-Expose-Headers).
const retryAt = (response) => {
  const reset = Number(response.headers.get("x-ratelimit-reset")) * 1000;
  const wait = Number(response.headers.get("retry-after")) * 1000;
  const at = wait > 0 ? Date.now() + wait : reset;
  if (!(at > Date.now())) return "later";
  return `after ${new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

// Whether the refusal is GitHub's rate limit - 60 reads an hour for everybody
// behind one address without a token - rather than a permission.
const rateLimited = (response, detail) =>
  response.status === 429 ||
  (response.status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(detail)));

/** Whether what createGist( ) threw says the token is no good - the one case
 *  in which asking for another helps. */
export const tokenRefused = (e) => e?.tokenRefused === true;

const explain = async (response, verb) => {
  let detail = "";
  try {
    const json = await response.json();
    detail = json?.message ? `: ${json.message}` : "";
  } catch {
    // No body worth reading.
  }
  const badToken = (said) => Object.assign(new Error(`${said}${detail}`), { tokenRefused: true });
  if (rateLimited(response, detail)) {
    return new Error(`GitHub's rate limit is reached${verb === "read" ? " for this network" : ""} - try again ${retryAt(response)}.`);
  }
  if (response.status === 401 && verb === "create") return badToken("GitHub did not accept the token");
  // A classic token without the scope is answered 404, as if /gists were not there.
  if (verb === "create" && (response.status === 403 || response.status === 404)) {
    return badToken("GitHub refused to create the gist - the token may lack the gist permission");
  }
  if (response.status === 403) return new Error(`GitHub refused to read the gist${detail}`);
  if (response.status === 404) return new Error(`GitHub has no such gist${detail}`);
  if (response.status === 422) return new Error(`GitHub refused the gist's contents${detail}`);
  return new Error(`GitHub answered ${response.status}${detail}`);
};

const HEADERS = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };

// The API hands out a megabyte of a file and marks the rest truncated; the
// whole of it is at raw_url. Read from there, up to what a share link may
// unpack to (share.mjs) - and only from GitHub's own raw host.
const MAX_FILE = 8 * 1024 * 1024;

async function wholeFiles(gist, doFetch, signal) {
  const whole = async (f) => {
    if (!f?.truncated || !ABAP_FILE.test(f.filename ?? "") || f.size > MAX_FILE) return f;
    if (!String(f.raw_url).startsWith("https://gist.githubusercontent.com/")) return f;
    const response = await doFetch(f.raw_url, { signal });
    if (!response.ok) throw new Error(`${f.filename} in this gist could not be read whole: gist.githubusercontent.com answered ${response.status}.`);
    return { ...f, content: await response.text(), truncated: false };
  };
  return { ...gist, files: await Promise.all(Object.values(gist?.files ?? {}).map(whole)) };
}

/** Reads a gist: [{ name, source }], the app first. */
export async function fetchGist(id, { fetch: doFetch = globalThis.fetch, signal = AbortSignal.timeout(20000) } = {}) {
  if (!/^[0-9a-f]{6,64}$/i.test(id ?? "")) throw new Error(`${id} is not a gist id.`);
  const failed = (e) => {
    // The reader is told the sentence; the console and a debugger keep what
    // fetch actually threw, as the cause.
    if (e?.name === "TimeoutError") return new Error("GitHub did not answer within 20 seconds.", { cause: e });
    if (!(e instanceof TypeError)) return e;
    return new Error("GitHub could not be reached - check the connection, or whether a proxy or extension blocks it.", { cause: e });
  };
  const response = await doFetch(`${GIST_API}/${id}`, { headers: HEADERS, signal }).catch((e) => {
    throw failed(e);
  });
  if (!response.ok) throw await explain(response, "read");
  // The body too: it arrives under the same clock and the same connection.
  const gist = await response
    .json()
    .then((json) => wholeFiles(json, doFetch, signal))
    .catch((e) => {
      throw failed(e);
    });
  return filesFromGist(gist);
}

/** Writes a gist with the reader's token; answers { id, url, playgroundUrl }.
 *  @param {GistFile[]} files
 *  @param {{ token?: string, description?: string, shareUrl?: string, isPublic?: boolean, fetch?: typeof fetch, signal?: AbortSignal }} [options] */
export async function createGist(
  files,
  { token, description, shareUrl, isPublic = false, fetch: doFetch = globalThis.fetch, signal = AbortSignal.timeout(30000) } = {},
) {
  if (!token?.trim()) throw new Error("A GitHub token is needed to create a gist.");
  const body = gistPayload(files, { description, shareUrl, isPublic });
  let response;
  try {
    response = await doFetch(GIST_API, {
      method: "POST",
      headers: { ...HEADERS, authorization: `Bearer ${token.trim()}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    // Bounded like a read: without it the button stayed on "writing the gist…"
    // for good. A write may have arrived all the same, so that is said.
    if (e?.name === "TimeoutError") {
      throw new Error("GitHub did not answer within 30 seconds - look at gist.github.com whether the gist is there before trying again.", { cause: e });
    }
    throw new Error("api.github.com could not be reached - check the connection, or whether a proxy or extension blocks it.", { cause: e });
  }
  if (!response.ok) throw await explain(response, "create");
  const gist = await response.json();
  return { id: gist.id, url: gist.html_url, playgroundUrl: playgroundUrlFor(gist.id) };
}

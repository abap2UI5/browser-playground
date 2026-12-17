#!/usr/bin/env node
/*
 * build-artifact - the playground as a Claude artifact: `dist-artifact/` from
 * a built `dist/`, a folder a Claude artifact can publish and its viewer can
 * run, the editor and the app beside each other, edits and Run included.
 *
 * Why a build of its own (docs/design/build-pipeline.md has the rest): the
 * viewer differs from GitHub Pages in four ways, measured on 2026-12-16 with
 * the artifact emulator against a copy of the deployed site -
 *
 *   - FILE COUNT. An artifact version holds at most 511 files (255 per
 *     publish). dist/ is some 7,900, 6,900 of them UI5's resources. A session
 *     of every carried sample asks for 64 files in all: UI5 arrives as one
 *     preload bundle per library. So app/resources/ is cut to the bootstrap,
 *     and per library of UI5_LIBRARIES its library-preload.js (and -lazy),
 *     its texts in English and the base bundle, and its sap_horizon and
 *     sap_horizon_dark library.css; the core's fonts and CLDR for en. A
 *     module outside a preload is a 404 there - the price of the cut, and the
 *     reason this is not the site.
 *   - .properties. The viewer answers a .properties file with 415. The texts
 *     are copied as `.properties.txt`, and app/index.html gets a first script
 *     that points UI5's XMLHttpRequest and fetch of a .properties at the .txt
 *     copy. The frame keeps its CSP; the shim is inline and the policy's
 *     script hashes are written by the build, so its hash goes in with it.
 *   - The service worker is answered 403 there and its registration fails
 *     silently (main.mjs catches it); sw.js and app-hashes.json are left out.
 *   - Other hosts are blocked: nothing of a session needs one.
 *
 * Left out besides: the sample catalogue pages (samples/), the AI pages
 * (ai/, pilot/ - they need an API host), the embed kit, the 404, sitemap and
 * llms.txt. What stays is the workbench, with every carried sample.
 *
 *   node tools/build-artifact.mjs [--dist dist] [--out dist-artifact]
 *
 * It does not publish: an artifact is published by whoever owns it, from the
 * folder this writes (Claude's Artifact tool, `files` mapped from it).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { UI5_LIBRARIES } from '../src/shell/ui5-libraries.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MAX_FILES = 511;
export const THEMES = ['sap_horizon', 'sap_horizon_dark'];

/* Top-level entries of dist/ that are not the workbench. */
const LEFT_OUT = new Set(['samples', 'ai', 'pilot', 'embed', 'examples', '404.html', 'sitemap.xml', 'llms.txt', 'sw.js', 'app-hashes.json', 'og-image.png', 'icon-512.png']);

/** The app/resources files a session needs, relative to app/resources. Pure. */
export function ui5Files(libraries = UI5_LIBRARIES, themes = THEMES) {
  const out = ['sap-ui-core.js', 'sap-ui-version.json', 'sap/ui/core/cldr/en.json'];
  for (const lib of libraries) {
    if (lib.startsWith('themelib_')) continue; // a theme library carries only theme files, collected per library below
    const dir = lib.replace(/\./g, '/');
    out.push(`${dir}/library-preload.js`, `${dir}/library-preload-lazy.js`, `${dir}/messagebundle.properties`, `${dir}/messagebundle_en.properties`);
    for (const t of themes) out.push(`${dir}/themes/${t}/library.css`);
  }
  for (const t of themes) {
    for (const font of ['72-Regular.woff2', '72-Bold.woff2', '72-SemiboldDuplex.woff2', 'SAP-icons.woff2']) out.push(`sap/ui/core/themes/${t}/fonts/${font}`);
  }
  return out;
}

/* The first script of app/index.html: a .properties request goes to its .txt copy. */
export const PROPERTIES_SHIM = '(function(){var f=function(u){return typeof u==="string"?u.replace(/\\.properties(\\?|#|$)/,".properties.txt$1"):u};'
  + 'var o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=f(String(u));return o.apply(this,arguments)};'
  + 'var w=window.fetch;window.fetch=function(i,n){if(typeof i==="string")i=f(i);else if(i&&i.url&&/\\.properties/.test(i.url))i=new Request(f(i.url),i);return w.call(this,i,n)};})();';

/** app/index.html with the shim as its first script and its hash in the CSP, if the page has one. Pure. */
export function withShim(html) {
  const hash = `'sha256-${crypto.createHash('sha256').update(PROPERTIES_SHIM).digest('base64')}'`;
  // the first-load preloads name the texts too: a <link> is no fetch, so the shim does not see it
  let out = html.replace(/\.properties(?=["'?])/g, '.properties.txt');
  out = out.replace(/<head>/i, `<head>\n    <script>${PROPERTIES_SHIM}</script>`);
  if (!out.includes(PROPERTIES_SHIM)) throw new Error('app/index.html has no <head> - the shim has nowhere to go');
  out = out.replace(/(script-src[^;"]*)/i, (m) => `${m} ${hash}`);
  return out;
}

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

export function buildArtifact({ dist = path.join(ROOT, 'dist'), out = path.join(ROOT, 'dist-artifact'), libraries = UI5_LIBRARIES, themes = THEMES } = {}) {
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error(`${dist} holds no build - run npm run build first`);
  fs.rmSync(out, { recursive: true, force: true });
  const written = [];
  const missing = [];
  const put = (rel, to = rel) => {
    const from = path.join(dist, rel);
    if (!fs.existsSync(from)) {
      missing.push(rel);
      return;
    }
    copy(from, path.join(out, to));
    written.push(to);
  };
  // everything of the workbench but app/
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dist, rel), { withFileTypes: true })) {
      const next = rel ? `${rel}/${e.name}` : e.name;
      if (!rel && (LEFT_OUT.has(e.name) || e.name === 'app')) continue;
      if (e.isDirectory()) walk(next);
      else put(next);
    }
  };
  walk('');
  // app/: its own files, and the cut of UI5
  for (const e of fs.readdirSync(path.join(dist, 'app'), { withFileTypes: true })) {
    if (e.isFile() && e.name !== 'index.html') put(`app/${e.name}`);
  }
  for (const rel of ui5Files(libraries, themes)) {
    const optional = /-lazy\.js$|messagebundle(_en)?\.properties$/.test(rel);
    const from = `app/resources/${rel}`;
    if (optional && !fs.existsSync(path.join(dist, from))) continue;
    put(from, rel.endsWith('.properties') ? `${from}.txt` : from);
  }
  fs.mkdirSync(path.join(out, 'app'), { recursive: true });
  fs.writeFileSync(path.join(out, 'app', 'index.html'), withShim(fs.readFileSync(path.join(dist, 'app', 'index.html'), 'utf8')));
  written.push('app/index.html');
  if (missing.length) throw new Error(`dist/ lacks ${missing.slice(0, 5).join(', ')} - the build changed, and so must this cut`);
  if (written.length > MAX_FILES) throw new Error(`${written.length} files - an artifact holds at most ${MAX_FILES}`);
  const bytes = written.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
  return { out, files: written.length, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? path.resolve(process.argv[i + 1]) : undefined;
  };
  try {
    const r = buildArtifact({ dist: arg('--dist'), out: arg('--out') });
    console.log(`build-artifact: ${r.out} - ${r.files} files, ${(r.bytes / 1024 / 1024).toFixed(1)} MB`);
  } catch (e) {
    console.error(`build-artifact: ${e.message}`);
    process.exit(1);
  }
}

// A new version must never run on files a browser or Cloudflare kept from the old one (T-017, section 9): stamp.sh gives
// everything a page loads an address of its own version. And a page that cannot start has to say so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, appendFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const PAGES = ['index.html', 'gia-lap/index.html', 'bai-hoc/index.html', 'bai-hoc/chay-dan/index.html'];
const PARTS = ['js', 'css', 'vendor', 'assets', 'lessons'];
const read = (...p) => readFileSync(join(...p), 'utf8');
const stamp = (src, out) => execFileSync('sh', [join(root, 'stamp.sh'), src, out], { encoding: 'utf8' }).trim();
const scripts = (dir) => readdirSync(join(root, dir), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(dir, f));

const work = mkdtempSync(join(tmpdir(), 'bida-'));
test.after(() => rmSync(work, { recursive: true, force: true }));
const out = join(work, 'site');
const version = stamp(root, out);

test('the served pages load nothing from an address that two versions share', () => {
  assert.match(version, /^[0-9a-f]{12}$/);
  for (const page of PAGES) {
    const html = read(out, page);
    assert.ok(html.includes(`<meta name="version" content="${version}">`), page);
    const loads = [...html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    loads.push(...[...html.matchAll(/"three": "([^"]+)"/g)].map((m) => m[1]));
    assert.ok(loads.length >= 5, page);
    for (const url of loads) {
      assert.ok(url.startsWith(`/v/${version}/`), `${page}: ${url}`);
      assert.ok(existsSync(join(out, url)), `${page}: ${url} is served`);
    }
  }
  assert.equal(existsSync(join(out, 'js')), false, 'no scripts under the old, shared address');
});

test('the worker the computer thinks in belongs to the same version as the page, and so does all it loads', () => {
  const asked = read(root, 'js/rival/rival.js').match(/new Worker\(new URL\('([^']+)', import\.meta\.url\), \{ type: 'module' \}\)/)[1];
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    assert.ok(existsSync(join(out, 'v', version, path)), `${path} is served`);
    for (const [, spec] of read(root, path).matchAll(/^(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
      assert.match(spec, /^\.\.?\//, `${path}: a worker has no import map, so ${spec} would not be found`);
      visit(join(path, '..', spec));
    }
  };
  visit(join('js/rival', asked));
  assert.ok(seen.has('js/physics.js') && seen.has('js/rules.js'));
});

test('scripts and styles reach their files relative to themselves, so inside their own version', () => {
  for (const file of [...scripts('js'), 'css/style.css', 'css/site.css', 'css/tokens.css']) {
    assert.doesNotMatch(read(root, file), /['"`(]\/(?:js|css|vendor|assets|lessons)\//, file);
  }
});

test('any change to a script gets a new address, and no change gets none', () => {
  const src = join(work, 'next');
  for (const part of [...PARTS, 'gia-lap', 'bai-hoc', 'index.html']) cpSync(join(root, part), join(src, part), { recursive: true });
  assert.equal(stamp(src, join(work, 'same')), version);
  appendFileSync(join(src, 'js/aim.js'), '// changed\n');
  assert.notEqual(stamp(src, join(work, 'other')), version);
});

test('the container and the deploy job take along everything the site is made of', () => {
  const docker = read(root, 'Dockerfile');
  const job = read(root, '.github/workflows/deploy_vm.yml').match(/source: "([^"]+)"/)[1].split(',');
  for (const part of [...PARTS, 'gia-lap', 'bai-hoc', 'index.html', 'stamp.sh', 'nginx.conf']) {
    assert.match(docker, new RegExp(`COPY .*\\b${part.replace('.', '\\.')}\\b`), part);
    assert.ok(job.includes(part), `${part} is shipped`);
  }
});

test('versioned files are kept for good, missing ones are never remembered', () => {
  const conf = read(root, 'nginx.conf');
  assert.match(conf, /location \^~ \/v\/ \{[^}]*immutable[^}]*@gone/);
  assert.match(conf, /location @gone \{[^}]*no-store" always[^}]*404/);
});

const guard = (page) => read(root, page).match(/<script id="guard">([\s\S]*?)<\/script>/)?.[1];

test('every page carries the same watch over its own loading, and the places it writes to', () => {
  for (const page of PAGES) {
    assert.ok(guard(page), page);
    assert.equal(guard(page), guard(PAGES[0]), page);
    for (const id of ['boot', 'bootText', 'bootHelp']) assert.match(read(root, page), new RegExp(`id="${id}"`), `${page} ${id}`);
    assert.match(read(root, page), /<noscript>/, page);
  }
});

/** Runs the watch with a small stand-in for the browser. */
function watch({ version: mine = 'a', served = 'a', flag = null } = {}) {
  const node = () => ({ hidden: true, textContent: '', style: {}, classList: { set: new Set(), add(c) { this.set.add(c); } } });
  const el = { boot: node(), bootText: node(), bootHelp: node(), bootBar: node() };
  const on = {};
  const page = { el, reloads: 0, on, tick: null, store: { 'bida.reload': flag } };
  const loaded = { js: 0 };
  const document = {
    hidden: false, readyState: 'interactive',
    querySelector: () => ({ content: mine }), querySelectorAll: () => ({ length: 10 }), getElementById: (id) => el[id],
  };
  const location = { href: 'http://x/', origin: 'http://x', reload() { page.reloads++; } };
  const window = {};
  new Function('window', 'document', 'location', 'sessionStorage', 'fetch', 'performance', 'addEventListener', 'setInterval', 'clearInterval', guard(PAGES[0]))(
    window, document, location,
    { getItem: (k) => page.store[k], setItem: (k, v) => { page.store[k] = v; } },
    async () => ({ text: async () => `<meta name="version" content="${served}">` }),
    { getEntriesByType: () => Array.from({ length: loaded.js }, () => ({ name: 'x.js' })) },
    (type, f) => { on[type] = f; }, (f) => { page.tick = f; return 1; }, () => { page.tick = null; },
  );
  return Object.assign(page, { load: window.__load, loaded });
}
const later = () => new Promise((done) => { setTimeout(done, 5); });

test('a script that does not arrive ends the wait with a sentence and a way to try again', async () => {
  const p = watch();
  p.on.error({ target: { tagName: 'SCRIPT' } });
  await later();
  assert.match(p.el.bootText.textContent, /chưa tải được/);
  assert.equal(p.el.bootHelp.hidden, false);
  assert.ok(p.el.boot.classList.set.has('failed'));
  assert.equal(p.reloads, 0);
  assert.equal(p.load.done(), false, 'nothing half-loaded comes up behind it');
});

test('a page left over from the version before fetches the new one, once', async () => {
  const p = watch({ mine: 'a', served: 'b' });
  p.on.error({ target: { tagName: 'SCRIPT' } });
  await later();
  assert.equal(p.reloads, 1);
  const again = watch({ served: 'b', flag: 'a' });
  again.on.error({ target: { tagName: 'SCRIPT' } });
  await later();
  assert.equal(again.reloads, 0);
  assert.match(again.el.bootText.textContent, /chưa tải được/);
});

test('an extension that throws is none of our business; our own code that throws is', async () => {
  const p = watch();
  p.on.error({ filename: 'chrome-extension://abc/inject.js' });
  await later();
  assert.ok(!p.el.boot.classList.set.has('failed'));
  p.on.error({ filename: 'http://x/v/a/js/main.js' });
  await later();
  assert.ok(p.el.boot.classList.set.has('failed'));
});

test('the wait shows how far it is, and says so when it gets long', () => {
  const p = watch();
  p.loaded.js = 5;
  p.tick();
  assert.match(p.el.bootText.textContent, /50%/);
  assert.equal(p.el.bootBar.style.width, '50%');
  for (let i = 0; i < 70; i++) p.tick();
  assert.match(p.el.bootText.textContent, /chậm.*50%/);
  assert.equal(p.el.bootHelp.hidden, false);
  p.loaded.js = 10;
  p.tick();
  assert.match(p.el.bootText.textContent, /dựng bàn/i);
  for (let i = 0; i < 250; i++) p.tick();
  assert.match(p.el.bootText.textContent, /quá lâu/);
  assert.equal(p.load.done(), true, 'and it may still come up');
});

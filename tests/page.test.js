// The game page and the code that drives it are kept apart by hand: what one asks for the other must have.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('gia-lap/index.html');
const main = read('js/main.js');
const ids = new Set([...html.matchAll(/\bid="([^"$]+)"/g)].map((m) => m[1]));

test('every element the game asks for is on the page, once', () => {
  const asked = new Set([...main.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
  assert.deepEqual([...asked].filter((id) => !ids.has(id)), []);
  assert.equal([...html.matchAll(/\bid="/g)].length, ids.size, 'an id is used twice');
});

test('labels, icons and controls point at something', () => {
  for (const [, attr, id] of html.matchAll(/\b(for|aria-controls)="([\w-]+)"/g)) assert.ok(ids.has(id), `${attr}="${id}"`);
  for (const [, id] of html.matchAll(/<use href="#([\w-]+)"/g)) assert.ok(ids.has(id), `icon ${id}`);
});

/** Modules reached from js/main.js, as the browser asks for them. */
function modules() {
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    if (path.startsWith('vendor/three.')) return;
    for (const [, spec] of read(path).matchAll(/^(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
      visit(spec === 'three' ? 'vendor/three.module.min.js' : new URL(spec, `file:///${path}`).pathname.slice(1));
    }
  };
  visit('js/main.js');
  return seen;
}

test('the page asks for every module up front, and for no other', () => {
  const listed = [...html.matchAll(/<link rel="modulepreload" href="\/([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual([...listed].sort(), [...modules()].sort());
});

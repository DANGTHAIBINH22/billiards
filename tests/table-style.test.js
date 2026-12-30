import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { drawnText } from './fake-canvas.js';
import { POCKETS, R, TABLE, createBall } from '../js/physics.js';
import { CLOTHS, DEFAULT_CLOTH, DEFAULT_TABLE, TABLES } from '../js/table-style.js';
import { CHOICES, DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, normalizeSettings, saveSettings } from '../js/player/settings.js';
import { chooseBridge, posture } from '../js/hand/bridge.js';
import { cueElevation } from '../js/player/cue-pose.js';

const root = new URL('../', import.meta.url);
const three = new URL('vendor/three.module.min.js', root).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(s, c));`)}`);
const THREE = await import('three');
const { buildTable } = await import('../js/table.js');
const { ROOM, uniforms } = await import('../js/shading.js');

const { hx, hy } = TABLE;
const RAIL_H = 0.05;
const RAIL_W = 0.19;
const STYLES = Object.keys(TABLES);
const MODERN = STYLES.filter((n) => TABLES[n].shell === 'modern');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} instead of ${b}`);

const table = buildTable(new THREE.Scene());
/** All meshes of the table in the given style, positions ready to use. */
function dressed(style) {
  table.setStyle(style);
  table.updateMatrixWorld(true);
  const meshes = [];
  table.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
}
const named = (meshes, name) => meshes.filter((m) => m.name === name);
const boxOf = (meshes) => meshes.reduce((b, m) => b.expandByObject(m, true), new THREE.Box3());
function* pointsOf(mesh) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) yield new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
}

/** Vertices of triangles that have an area: the others (such as at the very tip of a cushion) never reach the screen. */
function drawnVertices(geo) {
  const p = geo.attributes.position;
  const count = geo.index ? geo.index.count : p.count;
  const at = (i) => (geo.index ? geo.index.getX(i) : i);
  const used = new Set();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < count; i += 3) {
    const tri = [at(i), at(i + 1), at(i + 2)];
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, tri[k]));
    if (b.sub(a).cross(c.sub(a)).length() > 1e-10) tri.forEach((v) => used.add(v));
  }
  return used;
}

// ---------- AC1: every part is there ----------
for (const style of STYLES) {
  test(`AC1 ${style}: six pockets, 18 sights, six cushions, four legs, three spots`, () => {
    const meshes = dressed(style);
    for (const [name, count] of [['pocket', 6], ['sight', 18], ['cushion', 6], ['leg', 4], ['spot', 3], ['bed', 1], ['casting', 6], ['rail', 6]]) {
      assert.equal(named(meshes, name).length, count, name);
    }
  });

  test(`AC1 ${style}: pockets, sights and spots are where the physics and the diamond system want them`, () => {
    const meshes = dressed(style);
    const holes = named(meshes, 'pocket').map((m) => [m.position.x, -m.position.z]);
    for (const p of POCKETS) assert.ok(holes.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 1e-6), `no pocket at ${p.x}, ${p.y}`);
    for (const m of named(meshes, 'sight')) {
      const long = Math.abs(Math.abs(m.position.z) - hy - 0.125) < 1e-9;
      const along = long ? m.position.x / (hx / 4) : m.position.z / (hy / 2);
      near(along, Math.round(along), 1e-9, 'sight off its diamond');
    }
    assert.deepEqual(named(meshes, 'spot').map((m) => m.position.x).sort((a, b) => a - b), [-hx / 2, 0, hx / 2]);
  });

  test(`AC1 ${style}: no broken geometry`, () => {
    for (const m of dressed(style)) {
      for (const key of ['position', 'normal', 'uv']) {
        const a = m.geometry.attributes[key];
        assert.ok(a && a.array.every(Number.isFinite), `${m.name}: ${key}`);
      }
      const n = m.geometry.attributes.normal;
      for (const i of drawnVertices(m.geometry)) near(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)), 1, 0.01, `${m.name}: normal ${i} of ${n.count}`);
    }
  });
}

// ---------- AC2: size ----------
for (const style of MODERN) {
  test(`AC2 ${style}: 2.92 by 1.65 m outside, standing on the floor`, () => {
    const box = boxOf(dressed(style));
    near(box.max.x - box.min.x, 2.92, 0.01, 'length');
    near(box.max.z - box.min.z, 1.65, 0.01, 'width');
    near(box.min.y, ROOM.floorY, 0.001, 'floor');
    for (const foot of named(dressed(style), 'foot')) near(boxOf([foot]).min.y, ROOM.floorY, 0.001, 'every foot reaches the floor');
  });
}

for (const style of STYLES) {
  test(`AC2 ${style}: nothing on the rails stands higher than a hand can lie`, () => {
    const meshes = dressed(style);
    assert.ok(boxOf(meshes).max.y <= RAIL_H + 0.003, 'pocket collar');
    assert.ok(boxOf(meshes.filter((m) => !['pocket', 'collar end'].includes(m.name))).max.y <= RAIL_H + 0.001);
  });
}

// ---------- AC3: legs ----------
for (const style of MODERN) {
  test(`AC3 ${style}: legs mirror each other, lean outwards and stay under the table`, () => {
    const meshes = dressed(style);
    const legs = named(meshes, 'leg').map((m) => boxOf([m]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const twin = legs.find((b) => {
        const c = b.getCenter(new THREE.Vector3());
        return Math.sign(c.x) === sx && Math.sign(c.z) === sz;
      });
      assert.ok(twin, `no leg at ${sx}, ${sz}`);
      const first = legs[0];
      near(Math.max(Math.abs(twin.min.x), Math.abs(twin.max.x)), Math.max(Math.abs(first.min.x), Math.abs(first.max.x)), 1e-6, 'x');
      near(Math.max(Math.abs(twin.min.z), Math.abs(twin.max.z)), Math.max(Math.abs(first.min.z), Math.abs(first.max.z)), 1e-6, 'z');
    }
    for (const m of [...named(meshes, 'leg'), ...named(meshes, 'foot')]) {
      const top = { x: 0, z: 0, y: -Infinity };
      const low = { x: 0, z: 0, y: Infinity };
      for (const p of pointsOf(m)) {
        assert.ok(Math.abs(p.x) < hx + RAIL_W && Math.abs(p.z) < hy + RAIL_W, 'sticks out from under the table');
        for (const [end, better] of [[top, p.y > top.y + 1e-6], [low, p.y < low.y - 1e-6]]) {
          if (better) Object.assign(end, { x: 0, z: 0, y: p.y });
          if (Math.abs(p.y - end.y) < 1e-6) { end.x = Math.max(end.x, Math.abs(p.x)); end.z = Math.max(end.z, Math.abs(p.z)); }
        }
      }
      if (m.name === 'leg') assert.ok(low.x > top.x + 0.05 && low.z > top.z + 0.03, 'does not lean outwards');
    }
  });

  test(`AC3 ${style}: each foot carries on where its leg ends`, () => {
    const meshes = dressed(style);
    for (const foot of named(meshes, 'foot')) {
      const c = boxOf([foot]).getCenter(new THREE.Vector3());
      const leg = named(meshes, 'leg').find((m) => { const d = boxOf([m]).getCenter(new THREE.Vector3()); return d.x * c.x > 0 && d.z * c.z > 0; });
      const gap = boxOf([leg]).min.y - boxOf([foot]).max.y;
      assert.ok(gap > 0.003 && gap < 0.012, `gap ${gap}`);
    }
  });
}

// ---------- AC4: metal edge ----------
for (const style of MODERN) {
  test(`AC4 ${style}: the metal edge runs all the way round`, () => {
    const edges = named(dressed(style), 'edge');
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 360; i++) { // look at the table from outside, at the height of the edge
      const a = (i / 360) * 2 * Math.PI + 0.003;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      ray.set(dir.clone().multiplyScalar(4).setY(0.03), dir.clone().negate());
      assert.ok(ray.intersectObjects(edges).length, `gap at ${i} degrees`);
    }
  });

  test(`AC4 ${style}: rail tops leave no gap from the cushion to the outer edge`, () => {
    const tops = dressed(style).filter((m) => ['rail', 'casting', 'edge', 'pocket'].includes(m.name));
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    let holes = 0;
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 0.754877666) % 1 - 0.5) * 2 * (hx + RAIL_W);
      const y = ((i * 0.569840296) % 1 - 0.5) * 2 * (hy + RAIL_W);
      const u = Math.max(Math.abs(x) - hx, Math.abs(y) - hy);
      if (u < 0.056 || u > RAIL_W - 0.004) continue;
      if (Math.abs(x) > hx + 0.13 && Math.abs(y) > hy + 0.13) continue; // round corner
      if (POCKETS.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 0.008)) continue;
      ray.set(new THREE.Vector3(x, 1, -y), down);
      const hit = ray.intersectObjects(tops)[0];
      if (!hit || Math.abs(hit.point.y - RAIL_H) > 0.004) holes++;
    }
    assert.ok(holes <= 3, `${holes} points fall through`); // hairline joints are meant to be there
  });
}

for (const style of STYLES) {
  test(`AC4 ${style}: castings and rails keep clear of the pocket mouths`, () => {
    for (const m of dressed(style).filter((o) => ['rail', 'casting', 'edge'].includes(o.name))) {
      for (const p of pointsOf(m)) for (const q of POCKETS) {
        const r = q.r;
        assert.ok(Math.hypot(p.x - q.x, -p.z - q.y) > r - 0.0005, `${m.name} reaches into a pocket`);
      }
    }
  });

  // ---------- AC5: pockets are open ----------
  test(`AC5 ${style}: looking down a pocket shows its own bucket, not the cabinet`, () => {
    const meshes = dressed(style);
    const ray = new THREE.Raycaster();
    for (const p of POCKETS) for (let i = 0; i < 24; i++) {
      const r = (p.r - 0.01) * Math.sqrt((i + 0.5) / 24);
      const a = i * 2.4;
      ray.set(new THREE.Vector3(p.x + r * Math.cos(a), 1, -(p.y + r * Math.sin(a))), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(meshes, false)[0];
      assert.ok(hit && hit.point.y < -0.06, `pocket ${p.x}, ${p.y} is covered at ${hit?.point.y} by ${hit?.object.name}`);
      assert.ok(hit.object.material.vertexColors, `${hit.object.name} shows through`);
    }
  });
}

// ---------- AC6: no brand ----------
test('AC6 nothing is written on any table', () => {
  for (const style of STYLES) dressed(style);
  assert.deepEqual(drawnText, []);
});

test('AC6 no maker is named in the code or the page', () => {
  const files = ['gia-lap/index.html', 'index.html', 'css/style.css'];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, root), { withFileTypes: true })) if (e.isDirectory()) walk(`${dir}${e.name}/`); else if (/\.(js|json|html)$/.test(e.name)) files.push(dir + e.name); };
  for (const dir of ['js/', 'lessons/', 'tools/']) walk(dir);
  for (const f of files) assert.ok(!/rasson|acurr?a|brunswick|diamond billiard|predator|simonis/i.test(readFileSync(new URL(f, root), 'utf8')), f);
});

// ---------- AC7: settings ----------
const store = (value) => { const m = new Map(value === undefined ? [] : [[SETTINGS_KEY, value]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('AC7 every table and cloth can be chosen and is remembered', () => {
  for (const t of STYLES) for (const cloth of Object.keys(CLOTHS)) {
    const s = store();
    assert.ok(saveSettings({ ...DEFAULT_SETTINGS, table: t, cloth }, s));
    const back = loadSettings(s);
    assert.deepEqual([back.table, back.cloth], [t, cloth]);
  }
});

test('AC7 wrong values fall back, without touching the other choices', () => {
  for (const bad of ['pink', '', null, 3, {}, ['blue'], 'constructor', '__proto__']) {
    const s = normalizeSettings({ table: bad, cloth: bad, bridge: 'closed', fov: 50 });
    assert.deepEqual([s.table, s.cloth, s.bridge, s.fov], [DEFAULT_TABLE, DEFAULT_CLOTH, 'closed', 50]);
  }
});

test('AC7 settings saved before there were tables to choose keep everything else', () => {
  const old = { v: 1, assist: 'real', bridge: 'closed', glove: false, hand: 'left', skin: 'dark', fov: 45, sensitivity: 1.5, volume: 0.3, muted: true, quality: 'low' };
  assert.deepEqual(loadSettings(store(JSON.stringify(old))), { ...DEFAULT_SETTINGS, ...old, table: DEFAULT_TABLE, cloth: DEFAULT_CLOTH });
});

test('AC7 the page offers exactly the tables and cloths that exist', () => {
  const page = readFileSync(new URL('gia-lap/index.html', root), 'utf8');
  for (const [name, all] of [['table', STYLES], ['cloth', Object.keys(CLOTHS)]]) {
    const select = page.match(new RegExp(`<select name="${name}">([\\s\\S]*?)</select>`))[1];
    assert.deepEqual([...select.matchAll(/value="([^"]+)"/g)].map((m) => m[1]).sort(), [...all].sort());
    assert.deepEqual([...CHOICES[name]].sort(), [...all].sort());
  }
});

// ---------- AC8: changing ----------
test('AC8 all nine combinations: the cloth and what the balls mirror change together', () => {
  for (const style of STYLES) for (const [name, { bed }] of Object.entries(CLOTHS)) {
    const meshes = dressed(style);
    table.setCloth(name);
    const want = new THREE.Color(bed);
    for (const m of [...named(meshes, 'bed'), ...named(meshes, 'cushion')]) assert.ok(m.material.color.equals(want), `${style} ${name}: ${m.name}`);
    const seen = uniforms.uClothAlbedo.value;
    near(seen.x / want.r, 0.86, 1e-6, 'red in the balls');
    near(seen.y / want.g, 0.86, 1e-6, 'green in the balls');
    near(seen.z / want.b, 0.86, 1e-6, 'blue in the balls');
  }
});

test('AC8 changing back and forth builds nothing twice', () => {
  const seen = new Set();
  for (const s of STYLES) for (const m of dressed(s)) seen.add(m.geometry.uuid).add(m.material.uuid);
  const before = seen.size;
  for (let i = 0; i < 20; i++) for (const m of dressed(STYLES[i % STYLES.length])) seen.add(m.geometry.uuid).add(m.material.uuid);
  assert.equal(seen.size, before);
  assert.equal(table.children.filter((c) => STYLES.includes(c.name)).length, 1, 'only one style is on show');
});

test('AC8 the cloths tell apart, and white, yellow and every ball stand out on them', () => {
  const lum = (c) => { const k = new THREE.Color(c); return 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b; };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const { bed } of Object.values(CLOTHS)) {
    assert.ok(contrast('#ffffff', bed) > 4.5, `white line on ${bed}: ${contrast('#ffffff', bed)}`);
    assert.ok(contrast('#f0c95c', bed) > 3, `yellow line on ${bed}: ${contrast('#f0c95c', bed)}`);
  }
});

// ---------- AC11: the hand ----------
const headers = Object.fromEntries(['open', 'closed', 'rail', 'raised'].map((k) => {
  const b = readFileSync(new URL(`assets/hand/${k}.bin`, root));
  return [k, JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)))];
}));

for (const style of STYLES) {
  test(`AC11 ${style}: a palm on the rail has rail under it`, () => {
    const tops = dressed(style).filter((m) => ['rail', 'casting', 'edge', 'cushion', 'pocket'].includes(m.name));
    const ray = new THREE.Raycaster();
    let checked = 0;
    const spots = [];
    for (let i = -8; i <= 8; i++) for (const out of [0.03, 0.06, 0.12]) spots.push([(i / 8) * (hx - 0.06), -(hy - out), Math.PI / 2], [hx - out, (i / 8) * (hy - 0.06), Math.PI]);
    for (const [x, y, angle] of spots) for (const turn of [-0.6, 0, 0.6]) for (const preferred of ['open', 'closed']) {
      const balls = [createBall(0, x, y)];
      const a = angle + turn;
      const p = chooseBridge(balls, a, headers, { preferred, elev: cueElevation(balls[0], a, { balls }) });
      if (!p?.surface || p.kind === 'raised') continue;
      const [lx, ly] = posture(headers[p.kind], p).at([0.03, 0.02, 0]);
      const v = p.mirror ? -ly : ly;
      const wx = p.x + lx * Math.cos(a) - v * Math.sin(a);
      const wy = p.y + lx * Math.sin(a) + v * Math.cos(a);
      const u = Math.max(Math.abs(wx) - hx, Math.abs(wy) - hy);
      if (u > RAIL_W - 0.004 || POCKETS.some((q) => Math.hypot(q.x - wx, q.y - wy) < 0.09)) continue; // the heel may just reach over the edge
      ray.set(new THREE.Vector3(wx, 1, -wy), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(tops)[0];
      assert.ok(hit && hit.point.y > 0.035 && hit.point.y < RAIL_H + 0.003, `palm at ${wx.toFixed(3)}, ${wy.toFixed(3)} rests on ${hit?.point.y}`);
      checked++;
    }
    assert.ok(checked > 60, `only ${checked} hands on the rail`);
  });
}

test('AC11 a ball frozen to any cushion touches cloth, not wood', () => {
  for (const style of STYLES) for (const m of dressed(style).filter((o) => ['rail', 'casting', 'edge'].includes(o.name))) {
    for (const p of pointsOf(m)) assert.ok(Math.max(Math.abs(p.x) - hx, Math.abs(p.z) - hy) > 0.05, `${m.name} in front of the cushion, ball radius ${R}`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { R, TABLE, POCKETS, createBall } from '../js/physics.js';
import { FINGER_NAMES, FINGERS, solvePose, poseAt, bonesOf, shaftRadius, add, apply, SLEEVE, sleeveSize } from '../js/hand/rig.js';
import { chooseBridge, glide, restHeight, jumpRadius, modelOf, posture, reach, shaftHeight, RAIL_TOP } from '../js/hand/bridge.js';
import { cueElevation, naturalTip, raiseStep, shiftTip, railDistance, railHeight } from '../js/player/cue-pose.js';

const DEG = Math.PI / 180;
const KINDS = ['open', 'closed', 'rail', 'raised'];
const TYPES = { Uint16Array, Int8Array, Uint8Array };

// Read a baked file the way the game does (js/hand/hand.js needs Three.js, so its parser cannot be imported here).
function load(kind) {
  const b = readFileSync(new URL(`../assets/hand/${kind}.bin`, import.meta.url));
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const len = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const arrays = Object.fromEntries(Object.entries(header.arrays).map(([k, a]) => [k, new TYPES[a.type](buf, 4 + len + a.offset, a.length)]));
  return { header, arrays };
}
const hands = Object.fromEntries(KINDS.map((k) => [k, load(k)]));
const headers = Object.fromEntries(KINDS.map((k) => [k, hands[k].header]));
const tables = Object.fromEntries(KINDS.map((k) => [k, hands[k].header.table]));

/** Vertices as the graphics card will place them: linear blend skinning from the baked pose to `pose`. */
const skinned = (hand, pose) => skinnedTo(hand, solvePose(pose));
function skinnedTo({ header, arrays }, skeleton) {
  const rest = bonesOf(solvePose(poseAt(header.table, header.bindH, header.bindElev)));
  const now = bonesOf(skeleton);
  const out = [];
  for (let v = 0; v < header.vertices; v++) {
    const p = [0, 1, 2].map((i) => header.min[i] + (arrays.pos[v * 3 + i] / 65535) * header.size[i]);
    const q = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = arrays.weight[v * 4 + k] / 255;
      if (!w) continue;
      const a = rest[arrays.joint[v * 4 + k]];
      const b = now[arrays.joint[v * 4 + k]];
      const d = [p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]];
      const l = [0, 1, 2].map((c) => a.m[c] * d[0] + a.m[c + 3] * d[1] + a.m[c + 6] * d[2]);
      for (let r = 0; r < 3; r++) q[r] += w * (b.p[r] + b.m[r * 3] * l[0] + b.m[r * 3 + 1] * l[1] + b.m[r * 3 + 2] * l[2]);
    }
    out.push(q);
  }
  return out;
}

/** Smallest distance from the drawn skin to the shaft (negative: the shaft is inside the hand). */
function gapToShaft(points, H, elev, tipDist, radius = shaftRadius) {
  let best = Infinity;
  const dir = [-Math.cos(elev), 0, Math.sin(elev)];
  for (const p of points) {
    const s = p[0] * dir[0] + (p[2] - H) * dir[2]; // along the shaft from the groove towards the butt
    const d = Math.hypot(p[0] - dir[0] * s, p[1], p[2] - H - dir[2] * s);
    if (tipDist + s > 0) best = Math.min(best, d - radius(tipDist + s));
  }
  return best;
}

test('baked files are complete: indices in range, weights sum to one, tables cover every slope', () => {
  for (const kind of KINDS) {
    const { header, arrays } = hands[kind];
    assert.equal(arrays.idx.length, header.indices);
    assert.ok(arrays.idx.every((i) => i < header.vertices), kind);
    for (let v = 0; v < header.vertices; v++) {
      const w = arrays.weight.subarray(v * 4, v * 4 + 4);
      assert.equal(w[0] + w[1] + w[2] + w[3], 255, `${kind} vertex ${v}`);
    }
    for (const row of header.table) for (let i = 1; i < row.rows.length; i++) assert.ok(row.rows[i].H > row.rows[i - 1].H);
  }
});

test('the drawn hand carries the shaft without swallowing it, at every height and slope it is used for', () => {
  for (const kind of KINDS) {
    const { table, tipDist } = hands[kind].header;
    for (const elev of kind === 'raised' ? [6, 12, 20, 30] : kind === 'closed' ? [2, 5, 9] : [2, 4, 7, 12]) {
      const span = reach(table, elev * DEG);
      for (const k of [0, 0.3, 0.62, 1]) {
        const H = span.min + (span.max - span.min) * k;
        const gap = gapToShaft(skinned(hands[kind], poseAt(table, H, elev * DEG)), H, elev * DEG, tipDist);
        assert.ok(gap > -0.001 && gap < 0.003, `${kind} at ${(H * 1000).toFixed(0)} mm, ${elev} deg: gap ${(gap * 1000).toFixed(2)} mm`);
      }
    }
  }
});

test('fingertips that carry weight rest on the surface', () => {
  // the raised hand's table also holds heights no hand reaches; the random tables below check the poses really used
  for (const kind of ['open', 'closed', 'rail']) {
    for (const { elev, rows } of tables[kind]) {
      for (const { H, pose, gap } of rows) {
        if (gap < -0.0006) continue; // never chosen, see reach()
        const s = solvePose(poseAt(tables[kind], H, elev));
        for (const n of FINGER_NAMES) {
          if (!pose.fingers[n].rest) continue;
          const low = s.fingers[n].pts[3][2] - FINGERS[n].r[3];
          assert.ok(Math.abs(low) < 0.002, `${kind} ${n} tip ${(low * 1000).toFixed(1)} mm off the surface`);
        }
      }
    }
  }
});

let seed = 20261224;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function randomTable(n) {
  const balls = [];
  while (balls.length <= n) {
    const b = createBall(balls.length, (rnd() * 2 - 1) * (TABLE.hx - R), (rnd() * 2 - 1) * (TABLE.hy - R));
    if (balls.every((o) => Math.hypot(o.x - b.x, o.y - b.y) > 2 * R)) balls.push(b);
  }
  return balls;
}
const pick = (balls, angle, o = {}) => chooseBridge(balls, angle, headers, { elev: cueElevation(balls[0], angle, { tipA: o.tipA, tipB: o.tipB, balls }), ...o });

/** How deep the drawn hand is in a ball or a cushion, in metres (0: touching nothing it should not). */
function sunk(p, balls) {
  const hand = hands[modelOf(p.kind)];
  const s = posture(hand.header, p);
  let deepest = 0;
  for (const [x, y, z] of skinnedTo(hand, s)) {
    const v = p.mirror ? -y : y;
    const wx = p.x + x * Math.cos(p.angle) - v * Math.sin(p.angle);
    const wy = p.y + x * Math.sin(p.angle) + v * Math.cos(p.angle);
    const wz = p.surface + z;
    for (const b of balls) deepest = Math.max(deepest, R - Math.hypot(b.x - wx, b.y - wy, R - wz));
    if (p.surface && z < 0) continue; // pressed into the wood it lies on, out of sight
    deepest = Math.max(deepest, -railDistance(Math.max(Math.abs(wx) - TABLE.hx, Math.abs(wy) - TABLE.hy), wz));
  }
  // the sleeve is drawn by its own mesh, from the same measurements
  for (let d = 0; d < 0.3; d += 0.02) {
    const { wide, thick } = sleeveSize(d);
    for (let i = 0; i < 24; i++) {
      const [x, y, z] = add(s.wrist, apply(s.arm, [-SLEEVE.start - d, Math.cos(i * 15 * DEG) * wide, Math.sin(i * 15 * DEG) * thick]));
      const v = p.mirror ? -y : y;
      const wx = p.x + x * Math.cos(p.angle) - v * Math.sin(p.angle);
      const wy = p.y + x * Math.sin(p.angle) + v * Math.cos(p.angle);
      for (const b of balls) deepest = Math.max(deepest, R - Math.hypot(b.x - wx, b.y - wy, R - p.surface - z));
    }
  }
  return deepest;
}

test('a ball a hand\'s breadth behind the cue ball is reached over with a raised bridge', () => {
  for (const back of [0.10, 0.12, 0.14, 0.16, 0.18]) {
    const balls = [createBall(0, -0.3, 0), createBall(1, -0.3 - back, 0)];
    const p = pick(balls, 0);
    assert.ok(p, `no hand with a ball ${back * 100} cm behind`);
    assert.ok(sunk(p, balls) < 0.004);
  }
});

test('beside a corner pocket a flat hand lies on the table, not over the floor', () => {
  for (let deg = 180; deg <= 270; deg += 5) for (const preferred of ['open', 'closed']) {
    const p = pick([createBall(0, 1.19, 0.555)], deg * DEG, { preferred });
    if (!p || p.kind === 'raised') continue;
    const [x, y] = posture(headers[modelOf(p.kind)], p).at([0.03, 0.02, 0]);
    const v = p.mirror ? -y : y;
    const wx = p.x + x * Math.cos(p.angle) - v * Math.sin(p.angle);
    const wy = p.y + x * Math.sin(p.angle) + v * Math.cos(p.angle);
    assert.ok(Math.max(wx - TABLE.hx, wy - TABLE.hy) < 0.201, `${deg} degrees: ${p.kind} palm over the floor`);
  }
});

test('on random tables the drawn hand is in no cushion, ball or pocket, and nearly always finds a place', () => {
  let none = 0;
  const seen = new Set();
  const N = 400;
  for (let i = 0; i < N; i++) {
    const balls = randomTable(i % 3 === 0 ? 0 : 9);
    const angle = rnd() * 2 * Math.PI;
    const tipB = (rnd() - 0.5) * 0.8;
    const tipA = i % 4 ? 0 : (rnd() - 0.5) * 0.8;
    const p = pick(balls, angle, { tipA, tipB, preferred: i % 2 ? 'open' : 'closed' });
    if (!p) { none++; continue; }
    seen.add(p.kind);
    const deep = sunk(p, balls);
    assert.ok(deep < 0.004, `shot ${i}: ${p.kind} hand ${(deep * 1000).toFixed(1)} mm inside something`);
    const s = posture(hands[modelOf(p.kind)].header, p);
    if (p.kind === 'free') continue; // rests on nothing
    const over = []; // fingertips above a pocket
    for (const n of FINGER_NAMES) {
      const tip = s.fingers[n].pts[3];
      const v = p.mirror ? -tip[1] : tip[1];
      const x = p.x + tip[0] * Math.cos(angle) - v * Math.sin(angle);
      const y = p.y + tip[0] * Math.sin(angle) + v * Math.cos(angle);
      if (tip[2] < 0.012 && POCKETS.some((q) => Math.hypot(q.x - x, q.y - y) < q.r - 1e-9)) over.push(n);
      if (!tables[p.kind][0].rows[0].pose.fingers[n].rest) continue;
      // resting fingers touch the cloth, the wood or the slope of the cushion
      const under = p.surface ? railHeight(Math.max(Math.abs(x) - TABLE.hx, Math.abs(y) - TABLE.hy)) : 0;
      const air = p.surface + tip[2] - FINGERS[n].r[3] - under;
      assert.ok(Math.abs(air) < 0.0035, `shot ${i}: ${p.kind} ${n} tip ${(air * 1000).toFixed(1)} mm off what it rests on`);
    }
    // cramped behind a pocket one finger may reach out over the hole, never from the cloth
    assert.ok(over.length <= (p.surface ? 1 : 0), `shot ${i}: ${over} over a pocket`);
    // the shaft really passes at the height the hand was posed for
    assert.ok(Math.abs(shaftHeight(p.distance, p.elev, tipB) - p.surface - p.height) < 1e-9);
  }
  assert.ok(none / N < 0.03, `${none} of ${N} shots found no bridge`);
  assert.ok(['open', 'closed', 'rail', 'raised'].every((k) => seen.has(k)), `only used ${[...seen]}`);
});

test('the hand follows the cue: side spin, the thicker shaft of the follow-through, the jump cue', () => {
  const cue = [createBall(0, 0, 0)];
  for (const preferred of ['open', 'closed']) for (const tipA of [-0.45, 0, 0.45]) {
    const p = pick(cue, 0, { preferred, tipA });
    assert.ok(Math.abs(p.y + tipA * R) < 1e-9, 'the hand moves over with the cue');
    for (const offset of [0, -0.14]) {
      const points = skinnedTo(hands[modelOf(p.kind)], posture(hands[modelOf(p.kind)].header, p, offset));
      const gap = gapToShaft(points, p.height, p.elev, p.distance - offset);
      assert.ok(gap > -0.001, `${p.kind}, side ${tipA}, offset ${offset}: ${(gap * 1000).toFixed(2)} mm`);
    }
  }
  const jump = pick(cue, 0, { preferred: 'closed', jump: true, elev: 35 * DEG });
  assert.ok(['open', 'raised'].includes(jump.kind), 'no loop round the thick jump cue');
});

test('choosing and drawing a bridge leaves the baked poses as they are', () => {
  const before = JSON.stringify(headers);
  for (let i = 0; i < 300; i++) {
    const p = pick(randomTable(i % 6), rnd() * 2 * Math.PI, { tipB: (rnd() - 0.5) * 0.8, preferred: i % 2 ? 'open' : 'closed' });
    if (p) for (const offset of [0, 0.2, -0.1]) posture(headers[modelOf(p.kind)], p, offset);
  }
  assert.ok(JSON.stringify(headers) === before, 'a pose table was changed');
  // the reported case: the elbow used to turn a little further on every frame
  const p = pick([createBall(0, 1.0122, -0.097)], 3.2558, { preferred: 'closed' });
  const first = JSON.stringify(posture(headers[modelOf(p.kind)], p));
  for (let i = 0; i < 40; i++) assert.equal(JSON.stringify(posture(headers[modelOf(p.kind)], p)), first);
});

test('after a cramped shot the hand goes back to its ordinary length', () => {
  const free = pick([createBall(0, 0, 0)], 0);
  const balls = [createBall(0, -0.2181, -0.0754), createBall(1, -0.2321, 0.1153)];
  const cramped = pick(balls, 272.6 * DEG, { previous: free });
  assert.ok(cramped);
  const after = pick([createBall(0, 0, 0)], 0, { previous: cramped });
  assert.equal(after.kind, free.kind);
  assert.ok(after.distance >= 0.17, `still ${after.distance} m`);
});

test('asking for the other bridge changes the hand at once', () => {
  let same = 0;
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const balls = randomTable(4);
    const angle = rnd() * 2 * Math.PI;
    const elev = cueElevation(balls[0], angle, { balls });
    const open = chooseBridge(balls, angle, headers, { preferred: 'open', elev });
    const closed = chooseBridge(balls, angle, headers, { preferred: 'closed', elev, previous: open });
    const fresh = chooseBridge(balls, angle, headers, { preferred: 'closed', elev });
    if (open?.kind !== 'open' || !closed) continue;
    n++;
    if (closed.kind !== fresh.kind) same++;
  }
  assert.ok(n > 50);
  assert.equal(same, 0);
});

test('mid-table the player gets the bridge they asked for, about 20 cm behind the ball', () => {
  for (const preferred of ['open', 'closed']) {
    const p = pick([createBall(0, 0, 0), createBall(1, 0.5, 0)], 0, { preferred });
    assert.equal(p.kind, preferred);
    assert.ok(p.distance >= 0.15 && p.distance <= 0.25);
    assert.equal(p.mirror, false);
  }
  assert.equal(pick([createBall(0, 0, 0)], 0, { lefty: true }).mirror, true);
});

test('close to the cushion behind it the hand moves up onto the rail', () => {
  const p = pick([createBall(0, -TABLE.hx + 0.08, 0.1)], 0);
  assert.equal(p.surface, RAIL_TOP);
});

test('a ball under the hand makes the player choose another place for it', () => {
  const free = pick([createBall(0, 0, 0)], 0);
  const s = solvePose(poseAt(tables[free.kind], free.height, free.elev));
  const tip = s.fingers.middle.pts[3];
  const p = pick([createBall(0, 0, 0), createBall(1, free.x + tip[0], free.y + tip[1])], 0);
  assert.ok(p && (p.kind !== free.kind || Math.abs(p.distance - free.distance) > 0.005 || p.mirror));
});

test('small aim changes keep the same bridge', () => {
  const balls = [createBall(0, -0.95, 0.2), createBall(1, 0.3, 0)];
  let prev = pick(balls, 0);
  let changes = 0;
  for (let i = 0; i <= 200; i++) {
    const next = chooseBridge(balls, (i / 200) * 6 * DEG, headers, { elev: cueElevation(balls[0], (i / 200) * 6 * DEG, { balls }), previous: prev });
    if (next.kind !== prev.kind || next.surface !== prev.surface) changes++;
    prev = next;
  }
  assert.ok(changes <= 1, `${changes} changes over six degrees`);
});

// ---------- T-011: a cue raised for a masse ----------
const alone = (x = 0, y = 0) => [Object.assign(createBall(0, x, y), { active: true })];

test('T-011.AC5: from 45 to 85 degrees there is always a hand on the cue, touching it but not cutting it', () => {
  for (let deg = 45; deg <= 85; deg += 5) for (const [tipA, tipB] of [[0, 0], [0.4, -0.25], [-0.45, 0.1]]) for (const lefty of [false, true]) {
    const elev = deg * DEG;
    const place = chooseBridge(alone(), 0.6, headers, { elev, tipA, tipB, lefty });
    assert.ok(place, `${deg} deg: no hand`);
    assert.ok(Math.abs(place.elev - elev) < 8 * DEG);
    if (place.kind !== 'free') continue;
    for (const offset of [0.012, Math.min(0.25, place.distance - 0.02), -0.1]) {
      const points = skinnedTo(hands.closed, posture(headers.closed, place, offset));
      const gap = gapToShaft(points, place.height, place.elev, place.distance - offset);
      assert.ok(gap > -0.0012 && gap < 0.004, `${deg} deg, cue drawn ${offset} m: gap ${(gap * 1000).toFixed(2)} mm`);
      assert.ok(Math.min(...points.map((p) => p[2])) > 0.08, 'well above balls and rails');
    }
  }
});

test('T-011.AC5: the hand in the air holds the cue where it is, for any tip contact', () => {
  for (const deg of [50, 70, 85]) for (const [a, b] of [[0, 0], [0.4, -0.3], [-0.3, 0.4]]) {
    const e = deg * DEG;
    const angle = 1.1;
    const place = chooseBridge(alone(0.2, -0.1), angle, headers, { elev: e, tipA: a, tipB: b });
    if (place.kind !== 'free') continue;
    const [ca, sa, ce, se] = [Math.cos(angle), Math.sin(angle), Math.cos(e), Math.sin(e)];
    const from = [0.2 + R * (a * sa + b * se * ca), -0.1 + R * (-a * ca + b * se * sa), R + R * b * ce]; // a point of the cue's axis
    const d = [place.x - from[0], place.y - from[1], place.height - from[2]];
    const along = -d[0] * ca * ce - d[1] * sa * ce + d[2] * se;
    assert.ok(Math.abs(Math.hypot(...d) - along) < 1e-9 && Math.abs(along - place.distance - R) < 0.002, `${deg} deg: ${along}`);
  }
});

test('T-012.R6: a raised cue keeps the bridge hand the player asked for, clear of rails and balls, wherever the ball lies', () => {
  const spots = [[0, 0], [0.3, TABLE.hy - R], [0.3, R - TABLE.hy], [0.3, TABLE.hy - 0.06], [TABLE.hx - 0.04, TABLE.hy - 0.04], [0.1 - TABLE.hx, 0.1]];
  for (const [x, y] of spots) for (const lefty of [false, true]) for (let deg = 30; deg <= 80; deg += 5) for (const angle of [0, Math.PI / 2, 2.6]) {
    const balls = [createBall(0, x, y)];
    // the hand it had at a flatter cue must not be the reason to keep the wrong one
    const previous = chooseBridge(balls, angle, headers, { elev: 20 * DEG, lefty });
    const p = chooseBridge(balls, angle, headers, { elev: deg * DEG, lefty, previous });
    const at = `${deg} deg from ${x.toFixed(2)}, ${y.toFixed(2)} at ${angle.toFixed(1)}`;
    assert.ok(p && p.mirror === lefty, `${at}: ${p ? 'other hand' : 'no hand'}`);
    assert.ok(sunk(p, balls) < 0.004, `${at}: ${p.kind} hand ${(sunk(p, balls) * 1000).toFixed(1)} mm inside something`);
  }
});

test('T-012.R6: the jump cue has a hand at every slope it can be given, not cut by its thicker shaft', () => {
  for (let deg = 25; deg <= 60; deg++) for (const lefty of [false, true]) {
    const place = chooseBridge(alone(), 0.6, headers, { elev: deg * DEG, jump: true, lefty });
    assert.ok(place, `${deg} deg: no hand`);
    if (place.kind !== 'free') continue;
    const gap = gapToShaft(skinnedTo(hands.closed, posture(headers.closed, place)), place.height, place.elev, place.distance, jumpRadius);
    assert.ok(gap > -0.002 && gap < 0.004, `${deg} deg: gap ${(gap * 1000).toFixed(2)} mm`);
  }
});

test('T-012.R6: the hand in the air goes round the balls behind the cue ball', () => {
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    const balls = [createBall(0, (rnd() - 0.5) * 2, rnd() - 0.5)];
    const angle = rnd() * 7;
    for (let n = 1; n < 6; n++) { // crowded where the hand wants to be
      const a = angle + Math.PI + (rnd() - 0.5) * 2;
      const d = 0.08 + rnd() * 0.25;
      const [x, y] = [balls[0].x + Math.cos(a) * d, balls[0].y + Math.sin(a) * d];
      if (Math.abs(x) < TABLE.hx - R && Math.abs(y) < TABLE.hy - R && balls.every((b) => Math.hypot(b.x - x, b.y - y) > 2 * R)) balls.push(createBall(n, x, y));
    }
    const elev = Math.max(cueElevation(balls[0], angle, { balls }), (28 + rnd() * 12) * DEG);
    const p = chooseBridge(balls, angle, headers, { elev });
    if (p.kind !== 'free') continue;
    seen++;
    assert.ok(sunk(p, balls) < 0.004, `layout ${i}: ${(sunk(p, balls) * 1000).toFixed(1)} mm inside a ball`);
  }
  assert.ok(seen > 100, `${seen}`);
});

test('T-012.R6: lifting the cue off the cloth bridge does not throw the hand up the shaft', () => {
  const balls = alone();
  let last = chooseBridge(balls, 0, headers, { elev: 30 * DEG });
  for (let deg = 31; deg <= 80; deg++) {
    const p = chooseBridge(balls, 0, headers, { elev: deg * DEG, previous: last });
    assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < 0.09, `${deg} deg: ${last.kind} to ${p.kind}, ${Math.hypot(p.x - last.x, p.y - last.y).toFixed(3)} m`);
    last = p;
  }
});

// ---------- T-013: raising and lowering bridge and cue ----------
const LEAST = 3;
/** Presses of E or Q as main.js and body.js play them: slope asked for, slope and bridge it gives. */
function presser(balls, angle, { preferred = 'open', tip = null } = {}) {
  let asked = 0;
  let place = null;
  const lie = () => {
    const raise = asked * DEG;
    const tipB = tip ?? naturalTip(balls[0], angle, { balls, raise });
    const elev = cueElevation(balls[0], angle, { tipB, balls, minimum: raise || undefined });
    place = chooseBridge(balls, angle, headers, { preferred, tipB, elev, previous: place });
    return { tipB, place, lies: (place?.elev ?? elev) / DEG, asked };
  };
  const flattest = cueElevation(balls[0], angle, { tipB: tip ?? naturalTip(balls[0], angle, { balls }), balls }) / DEG;
  const press = (sign) => { asked = raiseStep(asked, lie().lies, sign, LEAST, flattest); return lie(); };
  return { lie, press };
}
const SPOTS = {
  'mid-table': [createBall(0, -0.3, 0)],
  '5 cm off the rail': [createBall(0, -TABLE.hx + 0.05, 0)],
  'frozen to the rail': [createBall(0, -TABLE.hx + R, 0)],
  'ball 12 cm behind': [createBall(0, -0.3, 0), createBall(2, -0.42, 0)],
};

test('T-013.AC1: every press of E raises the cue by about 2 degrees, wherever the ball lies, and there is a hand for it', () => {
  for (const [name, balls] of Object.entries(SPOTS)) for (const preferred of ['open', 'closed']) {
    const p = presser(balls, 0, { preferred });
    let last = p.lie();
    for (let n = 0; n < 16; n++) {
      const now = p.press(1);
      const up = now.lies - last.lies;
      assert.ok(up > 1 && up < 4.5, `${name}, ${preferred}: ${last.lies.toFixed(1)} to ${now.lies.toFixed(1)}`);
      assert.ok(now.place, `${name}, ${preferred}: no hand at ${now.lies}`);
      assert.ok(now.tipB <= last.tipB + 1e-9, 'a steeper cue never meets the ball higher');
      last = now;
    }
  }
});

test('T-013.AC2: Q lowers it the same way, without presses that do nothing, down to where it lay before', () => {
  for (const [name, balls] of Object.entries(SPOTS)) for (const tip of [null, 0]) {
    const p = presser(balls, 0, { tip });
    const flat = p.lie().lies;
    for (let n = 0; n < 8; n++) p.press(1);
    let idle = 0;
    let now = p.lie();
    for (let n = 0; now.asked > 0; n++) {
      const next = p.press(-1);
      if (now.lies - next.lies < 0.5) idle++;
      assert.ok(now.lies - next.lies < 5, `${name}: ${now.lies.toFixed(1)} to ${next.lies.toFixed(1)}`);
      assert.ok(n < 20, 'it comes to an end');
      now = next;
    }
    assert.ok(idle <= 2, `${name}: ${idle} idle presses`);
    assert.ok(Math.abs(now.lies - flat) < 1, `${name}: back at ${now.lies.toFixed(1)}, was ${flat.toFixed(1)}`);
  }
});

test('T-013.AC3: the bridge is higher for follow and lower for draw, with the cue as level', () => {
  const at = (tipB) => chooseBridge(SPOTS['mid-table'], 0, headers, { tipB, elev: cueElevation(SPOTS['mid-table'][0], 0, { tipB }) });
  const [draw, centre, follow] = [at(-0.3), at(0), at(0.4)];
  assert.ok(draw.height < centre.height - 0.004 && centre.height < follow.height - 0.008);
  for (const p of [draw, centre, follow]) assert.ok(p.elev < 4 * DEG);
});

test('T-013.AC4: on the way from one height to the next the hand stays on the shot line and the shaft stays in the hand', () => {
  const [cue] = SPOTS['mid-table'];
  const make = (raise, angle, tipB = 0) => chooseBridge([cue], angle, headers, { tipB, elev: cueElevation(cue, angle, { tipB, minimum: raise * DEG }) });
  for (const [a, b] of [[make(3, 0), make(8, 0)], [make(16, 0), make(30, 0.1)], [make(3, 0.2, -0.3), make(3, 0, 0.4)]]) {
    assert.equal(a.kind, b.kind);
    for (const k of [0.1, 0.4, 0.7, 0.95]) {
      const p = glide(a, b, k, cue);
      const off = -(p.x - cue.x) * Math.sin(b.angle) + (p.y - cue.y) * Math.cos(b.angle);
      assert.ok(Math.abs(off) < 1e-9, `${off} m beside the line`);
      const { header } = hands[p.kind];
      const gap = gapToShaft(skinnedTo(hands[p.kind], posture(header, p)), p.height, p.elev, p.distance);
      assert.ok(gap > -0.0035 && gap < 0.006, `${p.kind} at ${k}: ${(gap * 1000).toFixed(1)} mm`);
    }
    assert.ok(Math.abs(glide(a, b, 1, cue).x - b.x) < 1e-12);
  }
  const other = make(45, 0);
  assert.equal(glide(make(3, 0), other, 0.5, cue), other, 'another bridge is made afresh');
});

test('T-013.AC5: with a ball just behind the cue ball there is a hand at every slope, clear of that ball and the cloth', () => {
  for (const behind of [0.08, 0.1, 0.12, 0.16, 0.2]) for (const aside of [0, 0.03]) for (let raise = 0; raise <= 45; raise += 1.5) {
    const balls = [createBall(0, -0.3, 0), createBall(2, -0.3 - behind, aside)];
    const elev = cueElevation(balls[0], 0, { balls, minimum: raise ? raise * DEG : undefined });
    const p = chooseBridge(balls, 0, headers, { elev });
    const what = `ball ${behind} m behind, ${aside} aside, cue at ${(elev / DEG).toFixed(0)}`;
    assert.ok(p, `no hand: ${what}`);
    if (p.kind !== 'free' || p.elev >= 28 * DEG) continue;
    const skin = skinnedTo(hands[modelOf(p.kind)], posture(headers[modelOf(p.kind)], p));
    assert.ok(Math.min(...skin.map((q) => q[2])) > 0, `in the cloth: ${what}`);
  }
});

// ---------- T-013: bridge height, the cue staying parallel ----------
test('T-013.AC6: a millimetre more bridge is a millimetre more cue, at the tip, in the hand and at the butt', () => {
  const [cue] = SPOTS['mid-table'];
  for (const preferred of ['open', 'closed']) for (const raise of [0, 6, 12, 20]) {
    const at = (tipB, minimum, previous) => {
      const elev = cueElevation(cue, 0, { tipB, minimum });
      return chooseBridge([cue], 0, headers, { preferred, tipB, elev, previous });
    };
    const start = at(0, raise ? raise * DEG : undefined, null);
    let { b } = shiftTip(0, 0);
    let last = start;
    for (let mm = 1; mm <= 14; mm++) {
      b = shiftTip(b, 1).b;
      const p = at(b, start.elev, last);
      assert.ok(Math.abs(p.elev - start.elev) < 0.1 * DEG, `${preferred}, cue at ${raise}: ${(p.elev / DEG).toFixed(2)} after ${mm} mm, was ${(start.elev / DEG).toFixed(2)}`);
      const up = (d) => (shaftHeight(d, p.elev, b) - shaftHeight(d, start.elev, 0)) * 1000 * Math.cos(p.elev);
      for (const d of [0, 0.2, 1.4]) assert.ok(Math.abs(up(d) - mm) < 0.1 + d * 2.5, `${up(d)} mm at ${d} m, wanted ${mm}`);
      last = p;
    }
    assert.ok(restHeight(last) > restHeight(start) + 0.012 - Math.abs(last.distance - start.distance), 'the hand has come up with it');
  }
});

test('T-013.AC7: going down the cue stays level until the back of the hand is in the way, and then tips up only a little', () => {
  const [cue] = SPOTS['mid-table'];
  const at = (tipB, minimum) => chooseBridge([cue], 0, headers, { tipB, elev: cueElevation(cue, 0, { tipB, minimum }) });
  const start = at(0);
  let before = start.elev;
  for (let mm = 1; mm <= 12; mm++) {
    const p = at(shiftTip(0, -mm).b, start.elev);
    assert.ok(p.elev >= before - 0.35 * DEG && p.elev - start.elev < 2 * DEG, `${(p.elev / DEG).toFixed(2)} at ${mm} mm down`);
    before = p.elev;
  }
});

test('T-013.AC8: the bridge stops where the tip would slip, less far with side spin', () => {
  assert.equal(shiftTip(0.5, 1).end, 1);
  assert.equal(shiftTip(-0.5, -1).end, -1);
  assert.equal(shiftTip(0.45, 1).end, 0);
  const withSide = shiftTip(0, 40, 0.4);
  assert.ok(Math.abs(withSide.b - 0.3) < 1e-9 && withSide.end === 1);
  let b = 0;
  for (let i = 0; i < 5; i++) b = shiftTip(b, 1).b;
  for (let i = 0; i < 5; i++) b = shiftTip(b, -1).b;
  assert.equal(b, 0, 'as many presses down as up lead back to the centre');
});

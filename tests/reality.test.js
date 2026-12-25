// The table against measurements of real ones. Every figure has its source in docs/research/2026-12-25_co-dau-co-va-ban.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, POCKETS, R, TABLE, createBall, isMoving, setClothSpeed, stepWorld, strike } from '../js/physics.js';
import { BREAK_BOX_Y, buildRack } from '../js/racks.js';
import { cueSpec } from '../js/gear.js';
import { shotSpeed } from '../js/scenario.js';

const DEG = Math.PI / 180;
const DIAMOND = TABLE.hx / 4;
const run = (balls, until, dt = 1 / 480, max = 30) => {
  const ev = [];
  for (let t = 0; t < max && isMoving(balls) && !until?.(ev); t += dt) stepWorld(balls, dt, ev, t);
  return ev;
};
const rolling = (x, y, v, dir = 0) => Object.assign(createBall(1, x, y), { vx: v * Math.cos(dir), vy: v * Math.sin(dir), wy: (v * Math.cos(dir)) / R, wx: (-v * Math.sin(dir)) / R });
const between = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(3)}, wanted ${lo}-${hi}`);

/** Time from the foot rail back to the head rail of the best lag there is. */
function lagTime() {
  let [lo, hi, time] = [1, 4, 0];
  for (let k = 0; k < 24; k++) {
    const v = (lo + hi) / 2;
    const b = createBall(0, -TABLE.hx / 2, 0.2);
    strike(b, 0, v, 0, 0, 0);
    const ev = [];
    let t = 0;
    for (; isMoving([b]) && ev.length < 2; t += 1 / 480) stepWorld([b], 1 / 480, ev, t);
    if (ev.length > 1) hi = v; else { lo = v; time = t - ev[0].t; }
  }
  return time;
}

test('AC1 a lag comes back in 7 s on competition cloth, sooner on slow cloth, later on fast', () => {
  try {
    for (const [cloth, lo, hi] of [['slow', 5.6, 6.4], ['medium', 6.7, 7.3], ['fast', 7.4, 8.2]]) {
      setClothSpeed(cloth);
      between(lagTime(), lo, hi, cloth);
    }
  } finally { setClothSpeed('medium'); }
});

test('AC2 a ball rolling square into the cushion comes back with 0.82 of its speed', () => {
  for (const v of [0.5, 1, 2, 3, 3.5]) {
    const b = rolling(1.2, 0.3, v);
    const ev = run([b], (e) => e.length, 1 / 9600);
    between(-b.vx / ev[0].speed, 0.8, 0.84, `${v} m/s`);
  }
});

test('AC3 a third, two thirds and all of the side spin come off the rail about 1, 2 and 3 diamonds away', () => {
  for (const [a, lo, hi] of [[1 / 6, 0.6, 1.2], [1 / 3, 1.4, 2.2], [0.5, 2.2, 3.2]]) {
    const b = createBall(0, -0.2, -0.6);
    strike(b, Math.PI / 2, 2, -a, 0, 0);
    Object.assign(b, { vy: Math.hypot(b.vx, b.vy), vx: 0 }); // the rule is about a ball that meets the rail square
    const ev = run([b], (e) => e.length > 1, 1 / 960);
    between(Math.abs(ev[1].x + 0.2) / DIAMOND, lo, hi, `${a.toFixed(2)} R`);
  }
});

test('AC4 a rolling cue ball is turned 27, 34 and 27 degrees by a quarter, half and three quarter ball hit', () => {
  for (const [thick, want] of [[0.25, 27], [0.5, 34], [0.75, 27]]) {
    const side = 2 * R * (1 - thick);
    const cue = { ...rolling(-0.3, -side, 1.5), id: 0 };
    const ob = createBall(2, 0, 0);
    let dir = null;
    for (let t = 0; t < 3; t += 1 / 960) {
      stepWorld([cue, ob], 1 / 960, [], t);
      if (ob.vx && Math.hypot(cue.vx - R * cue.wy, cue.vy + R * cue.wx) < 1e-4) { dir = Math.atan2(cue.vy, cue.vx); break; }
    }
    between(Math.abs(dir) / DEG, want - 2, want + 2, `${thick} ball`);
  }
});

/** Width (mm) of the lane, at `off` degrees from the pocket's own line, down which a rolling ball drops. */
function lane(off, v) {
  const a = (45 - off) * DEG;
  let n = 0;
  for (let s = -80; s <= 80; s++) {
    const x = TABLE.hx - 0.5 * Math.cos(a) - (Math.sin(a) * s) / 1000;
    const y = TABLE.hy - 0.5 * Math.sin(a) + (Math.cos(a) * s) / 1000;
    if (x > TABLE.hx - R || y > TABLE.hy - R) continue;
    const ev = run([rolling(x, y, v, a)], (e) => e.some((q) => q.type === 'pocket'), 1 / 480, 1.5);
    n += ev.some((q) => q.type === 'pocket' && q.pocket === 3);
  }
  return n;
}

test('AC5 near the rail a corner pocket takes a slow ball far more readily than a hard one, straight in both alike', () => {
  const [soft, hard] = [lane(40, 0.7), lane(40, 5)];
  assert.ok(soft >= 1.7 * hard, `5 deg off the rail: ${soft} mm slow, ${hard} mm hard`);
  const [s, h] = [lane(0, 0.7), lane(0, 5)];
  assert.ok(Math.abs(s - h) <= 0.15 * s, `straight in: ${s} mm slow, ${h} mm hard`);
});

test('AC6 a ball can rattle out of a pocket, and one that hangs or bounces is never left behind a cushion', () => {
  let rattled = 0;
  for (const p of POCKETS) for (let k = -30; k <= 30; k++) {
    const from = { x: p.x * 0.4 + (p.x ? 0 : 0.3), y: p.y * 0.1 };
    const dir = Math.atan2(p.y - from.y, p.x - from.x) + k * 0.2 * DEG;
    const b = rolling(from.x, from.y, 4, dir);
    const ev = run([b], null, 1 / 480, 25);
    const near = ev.filter((e) => e.type === 'cushion' && Math.hypot(e.x - p.x, e.y - p.y) < 0.12).length;
    if (near >= 2 && !ev.some((e) => e.type === 'pocket' && e.pocket === POCKETS.indexOf(p))) rattled++;
    if (!b.active) continue;
    const bed = Math.abs(b.x) <= TABLE.hx - R + 1e-3 && Math.abs(b.y) <= TABLE.hy - R + 1e-3;
    assert.ok(bed || POCKETS.some((q) => Math.hypot(b.x - q.x, b.y - q.y) < 0.13), `rests at ${b.x}, ${b.y}`);
  }
  assert.ok(rattled > 0);
});

test('AC7 a hard break pots about as many balls as in counted matches', () => {
  for (const [kind, y, lo, hi] of [['15', -0.3, 0.7, 2], ['9low', -0.5, 0.7, 1.7], ['9high', -(BREAK_BOX_Y - R), 0.9, 1.7], ['10', -0.1, 0.7, 2]]) {
    const N = 40;
    let potted = 0;
    for (let i = 0; i < N; i++) {
      const rack = buildRack(kind, i + 1).map((s) => createBall(s.id, s.x, s.y));
      const head = rack.reduce((p, q) => (q.x < p.x ? q : p));
      const cue = createBall(0, -TABLE.hx / 2, y + ((i % 7) - 3) * 0.004);
      const d = Math.hypot(head.x - cue.x, head.y - cue.y);
      // From the break box players aim to cut the 1-ball about half full, and miss that by up to 0.4 degrees; the
      // other racks are hit nearly full.
      const thick = kind === '9high' ? 0.35 + 0.075 * (i % 5) : 0.93 + 0.016 * (i % 5);
      strike(cue, Math.atan2(head.y - cue.y, head.x - cue.x) - Math.asin((2 * R * (1 - thick)) / d), 10, 0, -0.05 + 0.02 * (i % 4), 0, false, 0.014);
      potted += run([cue, ...rack]).filter((e) => e.type === 'pocket' && e.id !== 0).length;
    }
    between(potted / N, lo, hi, `${kind}: balls per break`);
  }
});

test('the reference table is the medium cloth', () => {
  const before = { ...PARAMS };
  setClothSpeed('medium');
  assert.deepEqual({ ...PARAMS }, before);
});

/** Flight of a jump shot at the centre of the ball: height of its top, where it lands, how far out it is one ball high (m). */
function flight(elev, power) {
  const b = createBall(0, -1, 0);
  strike(b, 0, shotSpeed(power, true, false, elev * DEG), 0, 0, elev * DEG, true, cueSpec('jump').endMass);
  const out = { top: 0, land: null, over: null };
  for (let t = 0; t < 1.5 && out.land === null; t += 1 / 2000) {
    stepWorld([b], 1 / 2000, [], t);
    out.top = Math.max(out.top, b.z);
    if (out.over === null && b.z >= 2 * R) out.over = b.x + 1;
    if (t > 0.02 && b.z === 0) out.land = b.x + 1;
  }
  return out;
}

test('jump shots: 45 degrees at the centre clears a full ball a ball and a half away; speed and elevation act as described', () => {
  // Billiards Digest, October 2023; the ball and a half is a rule of thumb.
  const usual = flight(45, 75);
  assert.ok(usual.top > 2 * R && usual.over < 2 * R * 2.5, `one ball high after ${usual.over} m`);
  const harder = flight(45, 85);
  assert.ok(harder.top > usual.top && harder.land > usual.land, 'more speed: higher and longer');
  const steeper = flight(60, 75);
  assert.ok(steeper.top > usual.top && steeper.over < usual.over && steeper.land < usual.land, 'more elevation: up quicker, down sooner');
});

test('side spin off the rail: what is missing from 1, 2 and 3 diamonds is what the cloth takes on the way there', () => {
  const kept = PARAMS.spinDecay;
  try {
    PARAMS.spinDecay = 0;
    for (const [a, want] of [[1 / 6, 1], [1 / 3, 2], [0.5, 3]]) {
      const b = createBall(0, -0.2, -0.6);
      strike(b, Math.PI / 2, 1.5, -a, 0, 0);
      Object.assign(b, { vy: Math.hypot(b.vx, b.vy), vx: 0 });
      const ev = run([b], (e) => e.length > 1, 1 / 960);
      between(Math.abs(ev[1].x + 0.2) / DIAMOND, want - 0.15, want + 0.15, `${a.toFixed(2)} R`);
    }
  } finally { PARAMS.spinDecay = kept; }
});

/** How far cue ball and object ball run after a cut, in % of what the cue ball would have run on. No cushion is met. */
function shares(cut, v, roll) {
  const cue = createBall(0, -0.6, 0);
  Object.assign(cue, { vx: v, wy: roll ? v / R : 0 });
  const balls = [cue, createBall(1, -0.599 + 2 * R * Math.cos(cut * DEG), 2 * R * Math.sin(cut * DEG))];
  const free = { ...cue, id: 0 };
  const run1 = (list) => {
    const way = list.map(() => 0);
    for (let t = 0; t < 40 && isMoving(list); t += 1 / 960) {
      const from = list.map((b) => [b.x, b.y]);
      stepWorld(list, 1 / 960, [], t);
      list.forEach((b, i) => { way[i] += Math.hypot(b.x - from[i][0], b.y - from[i][1]); });
    }
    return way;
  };
  const [whole] = run1([free]);
  return run1(balls).map((w) => (100 * w) / whole);
}

test('distances after a hit: 6 to 8 to 1 for a full rolling hit, equal just past half ball, equal at 45 degrees with stun', () => {
  // Billiards Digest, March 2009, with the allowance made there for balls that are not perfect
  const [follow, object] = shares(0, 0.5, true);
  between(object / follow, 6, 8, 'full hit, rolling');
  const gap = (cut, roll) => { const [c, o] = shares(cut, 0.5, roll); return c - o; };
  assert.ok(gap(30, true) < 0 && gap(36, true) > 0, 'rolling: equal between 30 and 36 degrees');
  assert.ok(gap(40, false) < 0 && gap(50, false) > 0, 'stun: equal between 40 and 50 degrees');
  assert.ok(shares(0, 0.5, false)[0] < 2, 'a full stun hit stops the cue ball');
});

test('a rolling ball covers the table lengths of TP B.6', () => {
  // 1.5, 3 and 7 mph; the lag speed of 3.465 mph is two lengths. Faster than that the source guesses at the rail.
  for (const [mph, lengths] of [[1.5, 0.9], [3, 1.68], [3.465, 2], [7, 3]]) {
    const b = rolling(-TABLE.hx + R, 0.2, mph * 0.44704);
    let way = 0;
    for (let t = 0; t < 60 && isMoving([b]); t += 1 / 960) { const x = b.x; stepWorld([b], 1 / 960, [], t); way += Math.abs(b.x - x); }
    between(way / 2.54, lengths * 0.93, lengths * 1.07, `${mph} mph`);
  }
});

// Diamond systems, the figures players aim kicks with: Alciatore, Billiards Digest, June 2010, November 2010 to January
// 2011 and January 2024. The diamonds sit on the rail, behind the nose, and the cue points through them.
const DIAMOND_BACK = 0.0937; // m, WPA: 3 11/16 in from the nose to the sights
const RAIL = TABLE.hy + DIAMOND_BACK;

/** A ball rolling along the line from A through B, off the near rail: the points where it leaves each cushion on its way. */
function kick([ax, ay], [bx, by], v, side = 0) {
  const dir = Math.atan2(by - ay, bx - ax);
  // First point of the line well clear of the rails behind the shooter.
  const start = Math.max((-TABLE.hy + 0.2 - ay) / Math.sin(dir), ax < -TABLE.hx ? (-TABLE.hx + 0.2 - ax) / Math.cos(dir) : 0);
  const b = rolling(ax + start * Math.cos(dir), ay + start * Math.sin(dir), v, dir);
  b.wz = (side * v * 2.5) / R;
  const path = [[b.x, b.y]];
  const legs = [];
  const ev = [];
  for (let t = 0; t < 20 && isMoving([b]) && legs.length < 4; t += 1 / 960) {
    stepWorld([b], 1 / 960, ev, t);
    path.push([b.x, b.y]);
    if (ev.filter((e) => e.type === 'cushion').length > legs.length) legs.push(path.length - 1);
  }
  return { path, legs };
}

/** Where the last 4 cm before bounce `leg` point, carried on to the line at that y. */
function crossing({ path, legs }, leg, y) {
  const end = (legs[leg] ?? path.length - 1) - 1;
  let k = end;
  while (k > legs[leg - 1] && Math.hypot(path[k][0] - path[end][0], path[k][1] - path[end][1]) < 0.04) k--;
  const [[x0, y0], [x1, y1]] = [path[k], path[end]];
  return x1 + ((y - y1) * (x1 - x0)) / (y1 - y0);
}

test('T-012.AC17 one rail, rolling, no side: every 2-to-1 line leads to the corner', () => {
  for (const v of [1, 1.5, 2]) for (const n of [2, 3, 4, 5]) {
    const k = kick([-TABLE.hx + n * DIAMOND, -RAIL], [-TABLE.hx + (n * DIAMOND) / 2, RAIL], v);
    between((-TABLE.hx - crossing(k, 1, -TABLE.hy)) / DIAMOND, -0.1, 0.1, `${n} to ${n / 2} at ${v} m/s, diamonds long`);
  }
});

test('T-012.AC17 one rail: a harder kick comes up shorter', () => {
  const long = [1, 2, 3, 4].map((v) => -crossing(kick([-TABLE.hx + 4 * DIAMOND, -RAIL], [-TABLE.hx + 2 * DIAMOND, RAIL], v), 1, -TABLE.hy));
  for (let i = 1; i < long.length; i++) assert.ok(long[i] < long[i - 1], `${long.map((x) => x.toFixed(2))}`);
});

/** The number on the third rail (counted from the far end) for cue line D and first rail F, with running side. */
const third = (d, f, v, side) => {
  const from = d <= 5 ? [-TABLE.hx + (5 - d) * 2 * DIAMOND, -RAIL] : [-TABLE.hx - DIAMOND_BACK, -TABLE.hy + (d - 5) * DIAMOND];
  return (TABLE.hx - crossing(kick(from, [TABLE.hx - f * DIAMOND, RAIL], v, side), 2, -RAIL)) / DIAMOND;
};

test('T-012.AC18 three rails with running side: the corner-5 system, third rail = cue line - first rail', () => {
  for (const [d, f] of [[5, 3], [5, 2], [4.5, 1.5], [4, 1], [6, 3]]) between(third(d, f, 2.5, 0.4) - (d - f), -0.35, 0.35, `${d} - ${f}`);
});

test('T-012.AC18 speed hardly moves the third-rail target of the corner-5 track', () => {
  const at = [1.5, 2.5, 3.5].map((v) => third(5, 2, v, 0.4));
  assert.ok(Math.max(...at) - Math.min(...at) < 0.25, `${at.map((x) => x.toFixed(2))}`);
});

/** Two rails off the end rail: from diamond `from` through the number `n` of the end rail (far corner 1, +1 every half diamond). */
const plus = (from, n, v, side) =>
  (TABLE.hx - crossing(kick([TABLE.hx - from * DIAMOND, -RAIL], [TABLE.hx + DIAMOND_BACK, TABLE.hy - ((n - 1) * DIAMOND) / 2], v, -side), 2, -RAIL)) / DIAMOND;

test('T-012.AC19 two rails with running side: the plus system, up the table by the number on the end rail', () => {
  // Billiards Digest, August 2010. The source tunes speed and side to the table with the first of these lines.
  for (const [from, n] of [[3, 5], [4, 3], [2, 5], [3, 3], [2, 3], [1, 3]]) between(plus(from, n, 2, 0.35) - (from + n), -0.5, 0.5, `${from} + ${n}`);
});

test('T-012.AC19 plus system: speed takes the cue ball further, more side brings it back', () => {
  assert.ok(plus(3, 5, 3, 0.3) > plus(3, 5, 1.5, 0.3), 'speed');
  assert.ok(plus(3, 5, 2, 0.4) < plus(3, 5, 2, 0.2), 'side');
});

test('T-012.AC19 a bank comes back shorter the harder it is hit', () => {
  const back = [1.5, 2.5, 4, 6].map((v) => {
    const b = rolling(0, 0, v, 65 * DEG);
    if (v > 2) b.wx = b.wy = 0; // hit hard, it is still sliding at the rail
    const ev = [];
    let hit = null;
    for (let t = 0; t < 6 && b.y > -0.4; t += 1 / 960) {
      stepWorld([b], 1 / 960, ev, t);
      if (ev.length) { hit ??= [b.x, b.y]; if (ev.length > 1) break; }
    }
    return (b.x - hit[0]) / (hit[1] - b.y);
  });
  for (let i = 1; i < back.length; i++) assert.ok(back[i] < back[i - 1], `${back.map((x) => x.toFixed(2))}`);
});

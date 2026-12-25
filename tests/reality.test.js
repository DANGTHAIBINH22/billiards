// The table against measurements of real ones. Every figure has its source in docs/research/2026-12-25_co-dau-co-va-ban.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, POCKETS, R, TABLE, createBall, isMoving, rollVelocity, setClothSpeed, simulate, stepWorld, strike } from '../js/physics.js';
import { predict } from '../js/aim.js';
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
  const start = Math.max((-TABLE.hy + 0.2 - ay) / Math.sin(dir), Math.abs(ax) > TABLE.hx ? (Math.sign(ax) * (TABLE.hx - 0.2) - ax) / Math.cos(dir) : 0);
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

test('T-012.AC26 one rail at a wide angle: long from 6 diamonds on, about 2/3 of a diamond on the 9 line', () => {
  // Billiards Digest, June 2010: from close to 9, a third of a diamond of aim takes it back; January 2024: 6 to 3 is long.
  const long = (n, v) => (-TABLE.hx - crossing(kick([-TABLE.hx + n * DIAMOND, -RAIL], [-TABLE.hx + (n * DIAMOND) / 2, RAIL], v), 1, -TABLE.hy)) / DIAMOND;
  for (const v of [1, 1.5]) {
    between(long(9, v), 0.5, 0.8, `9 to 4.5 at ${v} m/s`);
    between(long(6, v), 0.05, 0.3, `6 to 3 at ${v} m/s`);
    assert.ok(long(6, v) > long(5, v) && long(8, v) > long(6, v), `further round, longer, at ${v} m/s`);
  }
});

test('T-012.AC26 a rolling ball leaves the rail, once it has curved, at the angles measured by Alciatore and Jewett', () => {
  // TP B.11: slow rolling ball, no side, angles to the rail. The last column is what is left to explain.
  for (const [into, out, off] of [[10, 3.5, 1.5], [20, 8.4, 1.5], [30, 16.9, 1.5], [40, 25.2, 4], [50, 35.7, 5.5], [60, 48.7, 4.5], [70, 64.1, 1.5], [80, 75.5, 2]]) {
    const b = rolling(-0.9, TABLE.hy - R - 0.002, 1, into * DEG);
    run([b], (e) => e.length, 1 / 4800);
    const { vx, vy } = rollVelocity(b);
    between(Math.atan2(-vy, vx) / DEG, out - off, out + off, `${into} degrees in`);
  }
});

test('T-012.AC26 running side sends a one-rail kick longer at every angle, a hair of it too', () => {
  for (const n of [3, 5, 6, 8.9]) {
    const at = [0, -0.1, -0.2, -0.3].map((side) => -crossing(kick([-TABLE.hx + n * DIAMOND, -RAIL], [-TABLE.hx + (n * DIAMOND) / 2, RAIL], 1.5, side), 1, -TABLE.hy));
    for (let i = 1; i < at.length; i++) assert.ok(at[i] > at[i - 1], `line ${n}: ${at.map((x) => x.toFixed(3))}`);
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

test('T-012.AC19 plus system: on the long line 3 + 5 speed takes the cue ball further, more side brings it back', () => {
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

// ---------- Throw: Alciatore, Billiards Digest, September to December 2006, and drdavepoolinfo.com/faq/throw ----------
const MPH = 0.44704;
/** Degrees friction turns the object ball towards the way the cue ball was going. `side` in R of tip offset, `roll` 1 = rolling. */
function thrown(cut, v, { side = 0, roll = 0, behind = null } = {}) {
  const [cos, sin] = [Math.cos(cut * DEG), Math.sin(cut * DEG)];
  // behind: a ball frozen between the two, struck full, so that the frozen pair is the cut
  const cue = createBall(0, -2 * R * (behind ? 1 : cos) - 0.002, behind ? 0 : -2 * R * sin);
  Object.assign(cue, { vx: v, wy: (roll * v) / R, wz: (2.5 * v * side) / R });
  const last = behind ? createBall(2, (2 * R + 1e-6) * cos, (2 * R + 1e-6) * sin) : createBall(1, 0, 0);
  const balls = behind ? [cue, createBall(1, 0, 0), last] : [cue, last];
  const until = 0.02 + 0.004 / v;
  for (let t = 0; t < until; t += 1 / 7680) stepWorld(balls, 1 / 7680, [], t);
  return cut - Math.atan2(last.vy, last.vx) / DEG;
}

test('T-012.AC22 throw of a cut: 1.5 degrees at 10 whatever the speed, nearly 6 at 35 played softly, less when hit hard', () => {
  for (const v of [1, 3, 7]) between(thrown(10, v * MPH), 1.35, 1.6, `10 degrees at ${v} mph`);
  between(thrown(35, MPH), 5.3, 6.1, '35 degrees, soft');
  assert.ok(thrown(45, 7 * MPH) < thrown(45, 3 * MPH) && thrown(45, 3 * MPH) < thrown(45, MPH));
});

test('T-012.AC22 throw against cut angle follows both published curves, stun and rolling, out to the thin cuts', () => {
  const v = 1.1; // the source only says "medium": this is the one speed that fits all eleven points best
  for (const [cut, want] of [[15, 2.35], [26, 4.35], [30, 4.1], [45, 3.35], [60, 2.95], [75, 2.72]]) between(thrown(cut, v) - want, -0.7, 0.7, `stun at ${cut}`);
  for (const [cut, want] of [[15, 0.42], [30, 0.9], [45, 1.4], [60, 1.97], [75, 2.47]]) between(thrown(cut, v, { roll: 1 }) - want, -0.4, 0.4, `rolling at ${cut}`);
});

test('T-012.AC22 follow and draw throw a half-ball hit a quarter as much as stun, both alike', () => {
  const [stun, follow, draw] = [0, 1, -1].map((roll) => thrown(30, 3 * MPH, { roll }));
  between(follow, 0.7, 1.1, 'follow'); // 0.9 in the source, 4.1 with stun
  assert.ok(Math.abs(follow - draw) < 0.1 && follow < 0.3 * stun, `${follow} ${draw} ${stun}`);
});

test('T-012.AC22 side spin on a full hit: more of it throws more only up to about half, and sooner for a hard shot', () => {
  between(Math.abs(thrown(0, 3 * MPH, { side: 0.175 })), 3.4, 4.1, '35 %'); // 3.8
  between(Math.abs(thrown(0, 3 * MPH, { side: 0.075, roll: 0.5 })), 1, 1.5, '15 % with half follow'); // 1.2
  between(Math.abs(thrown(0, 3 * MPH, { side: 0.375, roll: 1 })), 0.8, 1.3, '75 % with full follow'); // about 1
  const most = (v) => [...Array(51).keys()].map((i) => [Math.abs(thrown(0, v * MPH, { side: i / 100 })), i * 2]).sort((p, q) => q[0] - p[0])[0][1];
  between(most(1), 45, 60, 'soft'); // 50 %
  between(most(7), 24, 38, 'hard'); // 25 %
});

test('T-012.AC22 the 40 percent rule: that much outside spin takes the throw of a half-ball hit away, 70 percent at 60 degrees', () => {
  for (const [cut, side] of [[30, 0.2], [60, 0.35]]) between(Math.abs(thrown(cut, 2, { side })), 0, 0.6, `${cut} degrees`);
});

test('T-012.AC22 frozen balls are thrown about as much as a stun shot of the same cut', () => {
  between(thrown(30, 2 * MPH, { behind: true }), 4.7, 5.6, 'frozen pair'); // 5.16 measured
  between(thrown(30, 2 * MPH), 4.5, 5.4, 'stun'); // 4.95 measured
});

// ---------- Where the cue ball goes with draw, and with side: Billiards Digest, March 2006, October 2007, March 2008 ----------
/** Degrees the cue ball has turned once it rolls, after a cut hit `b` R above centre from `dist` m away. */
function turned(cut, v, b, dist) {
  const cue = createBall(0, -2 * R * Math.cos(cut * DEG) - dist, -2 * R * Math.sin(cut * DEG));
  return predict([cue, createBall(1, 0, 0)], { angle: 0, speed: v, a: 0, b, elev: 2 * DEG }, 3).info.cueTurn;
}

test('T-012.AC24 the draw that turns a half-ball hit square turns the others by 180 less three times the cut', () => {
  for (const [v, dist] of [[2, 0.3], [3, 0.5], [3.5, 0.8]]) {
    let [low, high] = [-0.5, 0];
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      if (turned(30, v, mid, dist) > 90) low = mid; else high = mid;
    }
    for (const cut of [10, 15, 20, 25, 35]) between(turned(cut, v, low, dist) - (180 - 3 * cut), -11, 11, `${cut} degrees at ${v} m/s from ${dist} m`);
  }
});

test('T-012.AC24 side spin: a draw shot holds the squirt line longer, then swerves further than a follow shot', () => {
  const off = (v, b, dist) => {
    const cue = createBall(0, -1.2, 0);
    strike(cue, 0, v, 0.35, b, 5 * DEG);
    const at = simulate([cue], { tMax: 5 }).paths[0].find((p) => p[0] >= dist - 1.2);
    return Math.atan2(at[1], at[0] + 1.2) / DEG; // + = to the left of the aim, where right side squirts it
  };
  const [follow, draw] = [0.3, -0.3];
  assert.ok(off(5, draw, 0.4) > off(5, follow, 0.4) + 0.2, 'short and hard'); // 2.4 and 1.9 measured
  assert.ok(off(5, follow, 0.4) > 1, 'squirt still rules');
  assert.ok(off(1.3, draw, 2) < 0 && off(1.3, follow, 2) > 0.4, 'long and soft: only the draw shot crosses the aim');
});

// ---------- Spin handed to the object ball: Billiards Digest, March 2007, and TP A.27 ----------
test('T-012.AC25 a full hit hands over at most 5/14 of the side spin, and the object ball gets most of it near half english, softly', () => {
  const handed = (v, side) => {
    const [cue, obj] = [createBall(0, -2 * R - 0.002, 0), createBall(1, 0, 0)];
    Object.assign(cue, { vx: v, wz: (2.5 * v * side) / R });
    for (let t = 0; t < 0.02 + 0.004 / v; t += 1 / 7680) stepWorld([cue, obj], 1 / 7680, [], t);
    return { share: -obj.wz / ((2.5 * v * side) / R), spin: (-obj.wz * R) / v };
  };
  for (const v of [1, 2, 4]) between(handed(v, 0.125).share, 0.33, 5 / 14, `a quarter of the spin at ${v} m/s`); // 35.7 %
  for (const v of [1, 2, 4]) for (const side of [0.05, 0.25, 0.5]) assert.ok(handed(v, side).share <= 5 / 14 + 1e-3, `${side} at ${v} m/s`);
  const most = [...Array(26).keys()].map((i) => i / 50).sort((p, q) => handed(1, q).spin - handed(1, p).spin)[0];
  between(most * 200, 40, 60, 'percent of english that hands over most');
  assert.ok(handed(1, 0.25).spin > 2 * handed(4, 0.25).spin, 'less when hit hard');
});

test('T-012.AC25 a straight bank hit full with left side comes back to the right', () => {
  const back = (side) => {
    const [cue, obj] = [createBall(0, -0.6, -0.15 - 2 * R), createBall(1, -0.6, -0.1)];
    Object.assign(cue, { vy: 2, wz: (5 * side) / R });
    const ev = [];
    const bounces = () => ev.filter((e) => e.type === 'cushion' && e.id === 1);
    for (let t = 0; t < 12 && bounces().length < 2; t += 1 / 960) {
      stepWorld([cue, obj], 1 / 960, ev, t);
      if (obj.vy !== 0) cue.active = false; // out of the way
    }
    return (bounces()[1].x + 0.6) / DIAMOND;
  };
  between(back(0), -0.02, 0.02, 'no side');
  assert.ok(back(-0.2) > 0.3, `${back(-0.2)} diamonds to the right`); // the source gives the way it goes, no number
});

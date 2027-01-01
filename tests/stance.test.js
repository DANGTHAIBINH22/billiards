import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEEK_EYE, DEFAULT_CROUCH, eyeFor, blendStance, carriesCue, crouchLimit, headAt, nearLimit, REACH, STEP, WALK_IN, STANCE_FOV } from '../js/player/stance.js';
import { cueElevation, naturalTip, railDistance } from '../js/player/cue-pose.js';
import { chooseBridge, modelOf, posture } from '../js/hand/bridge.js';
import { armRods, sleeveRods, rodDist, palmRods } from '../js/hand/rig.js';
import { headers } from './hand-headers.js';
import { cutShot } from '../js/aim.js';
import { R, TABLE } from '../js/physics.js';

const DEG = 180 / Math.PI;
const SCREENS = { desktop: 1440 / 900, phone: 375 / 812, square: 1 };

/** Screen position of a point, -1..1 on both axes when in frame (a plain perspective camera, z up). */
function project(eye, p, aspect) {
  const unit = (v) => v.map((c) => c / Math.hypot(...v));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = unit(eye.look.map((c, i) => c - eye.pos[i]));
  const r = unit(cross(f, [0, 0, 1]));
  const u = cross(r, f);
  const d = p.map((c, i) => c - eye.pos[i]);
  const t = Math.tan(eye.fov / DEG / 2);
  return { x: dot(d, r) / dot(d, f) / t / aspect, y: dot(d, u) / dot(d, f) / t, depth: dot(d, f) };
}

const inFrame = (eye, p, aspect, msg) => {
  const q = project(eye, p, aspect);
  assert.ok(q.depth > 0 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1, `${msg}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`);
};

const onLine = (c, angle, s, z) => [c.x + Math.cos(angle) * s, c.y + Math.sin(angle) * s, z];

test('AC1: down on the "cut 30" shot the eye is where a player has it and sees cue ball, object ball and hand', () => {
  const target = { x: 0.55, y: -0.05 };
  const shot = cutShot(target, { x: TABLE.hx, y: TABLE.hy }, 30, 0.6);
  const elev = cueElevation(shot.cue, shot.angle);
  for (const [name, aspect] of Object.entries(SCREENS)) {
    const eye = eyeFor('down', shot.cue, shot.angle, { aspect, elev });
    const back = Math.hypot(eye.pos[0] - shot.cue.x, eye.pos[1] - shot.cue.y);
    assert.ok(eye.pos[2] >= 0.18 && eye.pos[2] <= 0.26, `height ${eye.pos[2]}`);
    assert.ok(back >= 0.58 && back <= 0.78, `back ${back}`);
    inFrame(eye, [shot.cue.x, shot.cue.y, R], aspect, `${name} cue ball`);
    inFrame(eye, [target.x, target.y, R], aspect, `${name} object ball`);
    for (const s of [0.15, 0.25]) for (const z of [0, 0.06]) inFrame(eye, onLine(shot.cue, shot.angle, -s, z), aspect, `${name} hand`);
  }
});

test('down: directly over the cue, near and far balls framed for any fov, lead and direction', () => {
  const c = { x: 0.2, y: -0.1 };
  for (let d = 0; d < 360; d += 30) {
    const angle = d / DEG;
    for (const aspect of Object.values(SCREENS)) for (const fov of [undefined, 30, 45, 60]) for (const lead of [undefined, 0, 0.5, 3]) {
      const eye = eyeFor('down', c, angle, { aspect, fov, lead });
      const side = -(eye.pos[0] - c.x) * Math.sin(angle) + (eye.pos[1] - c.y) * Math.cos(angle);
      assert.ok(Math.abs(side) < 1e-12);
      for (const s of [-0.25, -0.15, 0, 0.3, 1.6]) inFrame(eye, onLine(c, angle, s, s < 0 ? 0 : R), aspect, `${d}° fov ${fov} lead ${lead} at ${s}`);
    }
  }
});

test('the eye clears the rail and the cue from everywhere', () => {
  for (const x of [-1, -0.9, 0, 0.9, 1]) for (const y of [-1, -0.8, 0, 0.8, 1]) for (let d = 0; d < 360; d += 5) {
    const c = { x: x * (TABLE.hx - R), y: y * (TABLE.hy - R) };
    const elev = cueElevation(c, d / DEG);
    for (const stance of ['down', 'standing']) {
      const { pos } = eyeFor(stance, c, d / DEG, { elev });
      assert.ok(pos[2] > 0.05 + 0.1);
      const back = Math.hypot(pos[0] - c.x, pos[1] - c.y);
      if (stance === 'down' && elev * DEG < 45) assert.ok(pos[2] > R + back * Math.tan(elev) + 0.055, `inside the cue at ${elev * DEG}°`);
    }
  }
});

test('standing: higher, further back, whole length of the table ahead', () => {
  const c = { x: -0.6, y: 0 };
  const eye = eyeFor('standing', c, 0, { aspect: SCREENS.desktop });
  assert.ok(Math.abs(eye.pos[2] - 0.65) < 1e-9);
  assert.ok(c.x - eye.pos[0] > REACH.usual);
  assert.ok(Math.abs(eyeFor('standing', c, 0, { away: STEP.upright }).pos[2] - 0.77) < 1e-9, 'stepping back the player straightens up');
  inFrame(eye, [c.x, 0, R], SCREENS.desktop, 'cue ball');
  inFrame(eye, [TABLE.hx, 0, 0.05], SCREENS.desktop, 'far rail');
});

test('field of view: 38 and 50 in landscape, from the width in portrait, capped', () => {
  assert.deepEqual(STANCE_FOV, { down: 38, standing: 50 });
  const c = { x: 0, y: 0 };
  assert.equal(eyeFor('down', c, 0, { aspect: 1.6 }).fov, 38);
  assert.equal(eyeFor('standing', c, 0, { aspect: 1.6 }).fov, 50);
  const phone = eyeFor('down', c, 0, { aspect: SCREENS.phone }).fov;
  const horizontal = 2 * Math.atan(Math.tan(phone / DEG / 2) * SCREENS.phone) * DEG;
  assert.ok(Math.abs(horizontal - 35) < 0.01, `${horizontal}`);
  assert.equal(eyeFor('down', c, 0, { aspect: 0.3 }).fov, 75);
  for (const aspect of [0, NaN]) assert.ok(Number.isFinite(eyeFor('down', c, 0, { aspect }).fov));
});

test('pitch looks up and down without moving the eye', () => {
  const c = { x: 0, y: 0 };
  const [flat, up] = [0, 0.1].map((pitch) => eyeFor('down', c, 0, { pitch }));
  assert.deepEqual(flat.pos, up.pos);
  assert.ok(up.look[2] > flat.look[2]);
});

test('the walk-in starts and ends exactly on the two stances and never backs up', () => {
  assert.equal(WALK_IN, 0.7);
  const c = { x: 0, y: 0 };
  const a = eyeFor('standing', c, 0.7);
  const b = eyeFor('down', c, 0.7);
  for (const [k, want] of [[-1, a], [0, a], [1, b], [2, b]]) {
    const got = blendStance(a, b, k);
    for (const key of ['pos', 'look']) got[key].forEach((v, i) => assert.ok(Math.abs(v - want[key][i]) < 1e-12));
    assert.ok(Math.abs(got.fov - want.fov) < 1e-12);
  }
  let z = a.pos[2];
  for (let k = 0.05; k <= 1; k += 0.05) {
    const p = blendStance(a, b, k);
    assert.ok(p.pos[2] <= z);
    z = p.pos[2];
  }
  assert.ok(a.pos[2] - blendStance(a, b, 0.02).pos[2] < 0.001, 'eased start');
});

/** Distance from a point to the axis of a cue that lies at slope `e` behind a ball at the origin, aimed along x. */
function fromCue([x, y, z], e) {
  const d = [-Math.cos(e), 0, Math.sin(e)];
  const s = Math.max(0, x * d[0] + (z - R) * d[2]);
  return Math.hypot(x - s * d[0], y, z - R - s * d[2]);
}

test('the eye stays clear of the cue at any slope, down or standing, with either hand', () => {
  for (const stance of ['down', 'standing']) for (const mirror of [false, true]) {
    for (let deg = 0; deg <= 85; deg += 1) {
      const { pos } = eyeFor(stance, { x: 0, y: 0 }, 0, { elev: (deg * Math.PI) / 180, mirror });
      // chin on a level cue, further off a steep one
      const least = stance === 'standing' || deg >= 20 ? 0.1 : 0.0595;
      assert.ok(fromCue(pos, (deg * Math.PI) / 180) > least * (deg > 50 ? 1 : Math.cos((deg * Math.PI) / 180)), `${stance}, cue at ${deg} deg: ${fromCue(pos, (deg * Math.PI) / 180)}`);
      assert.ok(pos[2] <= 1.001);
    }
  }
});

test('T-011.AC5: over a steep cue the player stands beside it and sees the ball past cue and hand', () => {
  for (const mirror of [false, true]) for (const stance of ['down', 'standing']) for (let deg = 45; deg <= 85; deg += 5) {
    const elev = (deg * Math.PI) / 180;
    const { pos, look, fov } = eyeFor(stance, { x: 0, y: 0 }, 0, { elev, mirror });
    assert.ok(pos[2] > 0.75, `${deg} deg: upright`);
    if (deg >= 60) assert.ok(mirror ? pos[1] < -0.2 : pos[1] > 0.2, 'a right-hander stands to the left of the shot, a left-hander to the right');
    const to = [-pos[0], -pos[1], R - pos[2]];
    const line = look.map((v, i) => v - pos[i]);
    const off = Math.acos(to.reduce((t, v, i) => t + v * line[i], 0) / Math.hypot(...to) / Math.hypot(...line));
    assert.ok(off * DEG < fov / 2, `${stance}, ${deg} deg: ball ${(off * DEG).toFixed(0)} deg off the line of sight`);
    if (deg < 60) continue;
    const place = chooseBridge([ballAt(0, 0, 0)], 0, headers, { elev, lefty: mirror });
    const s = posture(headers[modelOf(place.kind)], place);
    const world = ([x, y, z]) => [place.x + x, (place.mirror ? -y : y) + place.y, z];
    const rods = [...armRods(s), ...sleeveRods(s), ...palmRods(s).rods].map(([a, b, ra, rb]) => [world(a), world(b), ra, rb]);
    for (let k = 0; k <= 1; k += 0.02) {
      const p = [pos[0] * (1 - k), pos[1] * (1 - k), pos[2] + (R - pos[2]) * k];
      for (const rod of rods) assert.ok(rodDist(p, ...rod) > 0, `${stance}, ${deg} deg: the hand hides the ball`);
    }
  }
});

// ---------- T-010: how low the player gets ----------
const lookDown = (eye, c) => Math.atan2(eye.pos[2] - R, Math.hypot(eye.pos[0] - c.x, eye.pos[1] - c.y)) * DEG;
/** The cue as the app lays it for this table: tip contact and slope, with the hand under it. */
function address(balls, angle, { tipB = naturalTip(balls[0], angle, { balls }), preferred = 'open' } = {}) {
  const elev = cueElevation(balls[0], angle, { tipB, balls });
  const place = chooseBridge(balls, angle, headers, { preferred, tipB, elev });
  return { tipB, elev, place, slope: place?.elev ?? elev };
}
const ballAt = (id, x, y) => ({ id, x, y, z: 0, active: true });
const fromRail = (gap) => [ballAt(0, -TABLE.hx + R + gap, 0.1)];

test('T-010.AC1: with room to bend, the eye gets nearly level with the cue and sees the object ball over the cue ball', () => {
  const balls = [ballAt(0, 0, 0)];
  const { slope } = address(balls, 0);
  const eye = eyeFor('down', balls[0], 0, { elev: slope, crouch: 0 });
  assert.ok(lookDown(eye, balls[0]) <= 8, `${lookDown(eye, balls[0])} deg`);
  // Straight behind the cue ball is the worst case. Line over its top, against the object ball's own upper and lower edge.
  const edge = (x, sign) => Math.atan2(R - eye.pos[2], x - eye.pos[0]) + sign * Math.asin(R / Math.hypot(x - eye.pos[0], R - eye.pos[2]));
  for (const [x, share] of [[0.5, 0.65], [0.7, 0.95], [1, 1], [2, 1]]) {
    const seen = (edge(x, 1) - Math.max(edge(0, 1), edge(x, -1))) / (edge(x, 1) - edge(x, -1));
    assert.ok(seen >= share - 1e-9, `${x} m away ${(100 * seen).toFixed(0)}% of the ball shows`);
    for (const aspect of Object.values(SCREENS)) inFrame(eyeFor('down', balls[0], 0, { elev: slope, crouch: 0, aspect }), [x, 0, R], aspect, `${x} m`);
  }
});

test('T-010.AC2: the harder the bridge, the higher the head, and always clear of the cue', () => {
  let last = 0;
  for (const gap of [0.6, 0.4, 0.25, 0.15, 0]) {
    const balls = fromRail(gap);
    const { slope } = address(balls, 0);
    const deg = lookDown(eyeFor('down', balls[0], 0, { elev: slope, crouch: 0 }), balls[0]);
    assert.ok(deg >= last - 1e-9, `${gap} m from the rail: ${deg} after ${last}`);
    assert.ok(deg >= slope * DEG + 4, `${gap}: looks down ${deg} along a cue at ${slope * DEG}`);
    last = deg;
  }
  const behind = (gap) => { const balls = [ballAt(0, 0, 0), ballAt(1, -gap, 0)]; const p = address(balls, 0); return { ...p, deg: lookDown(eyeFor('down', balls[0], 0, { elev: p.slope, crouch: 0 }), balls[0]) }; };
  const [close, far] = [behind(0.065), behind(0.12)];
  assert.equal(close.place.kind, 'raised');
  assert.ok(close.deg > far.deg && close.deg < 34, `${close.deg}, ${far.deg}`);
});

test('T-010.AC18: next to a rail the ball is hit high enough for the cue to stay flat, as on video', () => {
  for (const [gap, want] of [[0, 0.5], [0.01, 0.43], [0.02, 0.35], [0.04, 0.21], [0.08, 0]]) {
    const balls = fromRail(gap);
    const p = address(balls, 0);
    assert.ok(Math.abs(p.tipB - want) < 0.02, `${gap * 100} cm: contact ${p.tipB}`);
    assert.ok(p.elev * DEG <= 12.51, `${gap * 100} cm: cue ${p.elev * DEG}`);
    assert.ok(p.place && p.slope * DEG < 13.6, `${gap * 100} cm: with the hand ${p.slope * DEG}`);
    const deg = lookDown(eyeFor('down', balls[0], 0, { elev: p.slope, crouch: 0 }), balls[0]);
    assert.ok(deg > 17 && deg < 21.5, `${gap * 100} cm: looks down ${deg}`);
  }
  assert.equal(naturalTip({ x: 0, y: 0 }, 0), 0, 'the centre when nothing is in the way');
  // and no jump on the way in
  let last = null;
  for (let gap = 0.12; gap >= 0; gap -= 0.002) {
    const tip = naturalTip(fromRail(gap)[0], 0);
    if (last !== null) assert.ok(tip >= last - 1e-3 && tip - last < 0.04, `${gap}: ${last} -> ${tip}`);
    last = tip;
  }
});

test('T-010.AC19: asking for the centre of a frozen ball is allowed, and takes a steep cue', () => {
  const { slope, tipB } = address(fromRail(0), 0, { tipB: 0 });
  assert.equal(tipB, 0);
  assert.ok(slope * DEG > 33 && slope * DEG < 40, `${slope * DEG}`);
});

test('T-010.AC3, T-014.AC2: 2,000 random shots at every crouch and distance: the eye is clear of cue, rails, balls and arm', () => {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let n = 0; n < 2000; n++) {
    const spot = () => [(rnd() * 2 - 1) * (TABLE.hx - R), (rnd() * 2 - 1) * (TABLE.hy - R)];
    const balls = [ballAt(0, ...spot())];
    while (balls.length < 6) { const [x, y] = spot(); if (balls.every((b) => Math.hypot(b.x - x, b.y - y) > 2 * R)) balls.push(ballAt(balls.length, x, y)); }
    const angle = rnd() * 2 * Math.PI;
    const { slope, place } = address(balls, angle, { preferred: n % 2 ? 'open' : 'closed' });
    const arm = place && (() => {
      const s = posture(headers[modelOf(place.kind)], place);
      const cos = Math.cos(place.angle);
      const sin = Math.sin(place.angle);
      const world = ([x, y, z]) => { const v = place.mirror ? -y : y; return [place.x + x * cos - v * sin, place.y + x * sin + v * cos, z + place.surface]; };
      return [...armRods(s), ...sleeveRods(s), ...palmRods(s).rods].map(([a, b, ra, rb]) => [world(a), world(b), ra, rb]);
    })();
    for (const crouch of [0, 0.25, 0.6, 1]) for (const reach of [REACH.near, 0.53, REACH.usual, 1, REACH.far]) {
      const { pos } = eyeFor('down', balls[0], angle, { elev: slope, crouch, reach, mirror: place?.mirror });
      const back = Math.hypot(pos[0] - balls[0].x, pos[1] - balls[0].y);
      const what = `shot ${n}, crouch ${crouch}, reach ${reach}`;
      assert.ok((pos[2] - R - back * Math.tan(slope)) * Math.cos(slope) > 0.04, `${what}: in the cue`);
      const beyond = Math.max(Math.abs(pos[0]) - TABLE.hx, Math.abs(pos[1]) - TABLE.hy);
      assert.ok(railDistance(beyond, pos[2]) > 0.05, `${what}: in the rail`);
      for (const b of balls) assert.ok(Math.hypot(pos[0] - b.x, pos[1] - b.y, pos[2] - R) > R + 0.03, `${what}: in ball ${b.id}`);
      for (const [a, b, ra, rb] of arm || []) assert.ok(rodDist(pos, a, b, ra, rb) > 0.02, `${what}: in the arm, ${rodDist(pos, a, b, ra, rb)}`);
    }
  }
});

test('T-010.AC4: a steep cue only blocks the level the player chose', () => {
  const free = address([ballAt(0, 0, 0)], 0).slope;
  const frozen = address(fromRail(0), 0).slope;
  assert.ok(crouchLimit(free) < 0.06);
  assert.ok(crouchLimit(frozen) > 0.3);
  const height = (elev, crouch) => eyeFor('down', { x: 0, y: 0 }, 0, { elev, crouch }).pos[2];
  assert.equal(height(frozen, 0.1), height(frozen, 0));
  assert.ok(height(frozen, 1) > height(frozen, 0));
  assert.ok(height(free, 0.1) < height(frozen, 0.1));
  for (const crouch of [-1, 0, 1, 2]) assert.ok(Number.isFinite(height(free, crouch)));
});

// ---------- T-012: stepping in and back while standing ----------
test('T-012.R7: standing, the player steps in and back on the shot line and keeps both balls in sight', () => {
  const c = { x: 0.1, y: -0.2 };
  for (const aspect of Object.values(SCREENS)) for (let d = 0; d < 360; d += 45) for (let away = STEP.near; away <= STEP.far + 1e-9; away += 0.1) {
    const angle = d / DEG;
    const eye = eyeFor('standing', c, angle, { aspect, away });
    const rel = [eye.pos[0] - c.x, eye.pos[1] - c.y];
    assert.ok(Math.abs(-(rel[0] * Math.cos(angle) + rel[1] * Math.sin(angle)) - away) < 1e-9, 'this far behind the ball');
    assert.ok(Math.abs(-rel[0] * Math.sin(angle) + rel[1] * Math.cos(angle)) < 1e-9, 'on the line');
    for (const s of [0, 0.3, 1, away < 1 ? 1.5 : 2]) inFrame(eye, onLine(c, angle, s, R), aspect, `${away.toFixed(1)} m back, ball ${s} m on`);
  }
  assert.deepEqual(eyeFor('standing', c, 1), eyeFor('standing', c, 1, { away: STEP.usual }));
});

test('T-012.R7: the further back, the flatter the look along the line, which is what tells the hit', () => {
  const look = (away) => lookDown(eyeFor('standing', { x: 0, y: 0 }, 0, { away }), { x: 0, y: 0 });
  assert.ok(look(STEP.near) > 55 && look(STEP.usual) < 40 && look(STEP.upright) < 33 && look(STEP.far) < 17);
});

test('T-012.R7: no stepping in on a steep cue; far enough back the cue is carried and no longer matters', () => {
  const c = { x: 0, y: 0 };
  for (const mirror of [false, true]) for (const deg of [35, 45, 60, 85]) {
    const elev = deg / DEG;
    const at = (away) => eyeFor('standing', c, 0, { elev, mirror, away });
    assert.equal(nearLimit(elev), STEP.upright);
    assert.deepEqual(at(STEP.near).pos, at(STEP.upright).pos);
    at(2).pos.forEach((v, i) => assert.ok(Math.abs(v - eyeFor('standing', c, 0, { away: 2 }).pos[i]) < 1e-9));
    // while the cue is still there the eye stays out of it, and the way back has no jumps
    let last = at(STEP.upright).pos;
    for (let away = STEP.upright; away <= STEP.far; away += 0.01) {
      const { pos } = at(away);
      if (!carriesCue(away)) assert.ok(fromCue(pos, elev) > 0.1, `${deg} deg, ${away.toFixed(2)} m: in the cue`);
      assert.ok(Math.hypot(...pos.map((v, i) => v - last[i])) < 0.06, `${deg} deg, ${away.toFixed(2)} m: jump`);
      last = pos;
    }
  }
  for (const deg of [0, 10, 20, 29]) for (let away = STEP.near; !carriesCue(away); away += 0.05) {
    assert.ok(fromCue(eyeFor('standing', c, 0, { elev: deg / DEG, away }).pos, deg / DEG) > 0.1, `${deg} deg, ${away.toFixed(2)} m`);
  }
});

// ---------- T-014: closer and further back while down on the cue ----------
test('T-014.AC1: down on the cue, the head goes closer and further back on the shot line, keeps its height and the balls in sight', () => {
  const c = { x: 0.1, y: -0.2 };
  for (const aspect of Object.values(SCREENS)) for (let d = 0; d < 360; d += 45) for (const crouch of [0, 0.25, 1]) for (let reach = REACH.near; reach <= REACH.far + 1e-9; reach += 0.08) {
    const angle = d / DEG;
    const eye = eyeFor('down', c, angle, { aspect, crouch, reach });
    const rel = [eye.pos[0] - c.x, eye.pos[1] - c.y];
    assert.ok(Math.abs(-(rel[0] * Math.cos(angle) + rel[1] * Math.sin(angle)) - reach) < 1e-9, 'this far behind the ball');
    assert.ok(Math.abs(-rel[0] * Math.sin(angle) + rel[1] * Math.cos(angle)) < 1e-9, 'on the line');
    assert.equal(eye.pos[2], eyeFor('down', c, angle, { aspect, crouch }).pos[2], 'as high as before');
    for (const s of [0, 0.3, 0.6]) inFrame(eye, onLine(c, angle, s, R), aspect, `crouch ${crouch}, ${reach.toFixed(2)} m back, ball ${s} m on`);
  }
  assert.deepEqual(eyeFor('down', c, 1), eyeFor('down', c, 1, { reach: REACH.usual }));
});

test('T-014.AC3: going back over a sloping cue the head rises with it, without a jump', () => {
  for (const deg of [2, 6, 12, 20, 28, 35, 42]) for (const crouch of [0, 0.25, 1]) {
    let last = null;
    for (let reach = REACH.near; reach <= REACH.far; reach += 0.01) {
      const eye = eyeFor('down', { x: 0, y: 0 }, 0, { elev: deg / DEG, crouch, reach });
      assert.ok(fromCue(eye.pos, deg / DEG) > 0.055, `${deg} deg, ${reach.toFixed(2)} m: in the cue`);
      if (last) assert.ok(Math.hypot(...eye.pos.map((v, i) => v - last[i])) < 0.02, `${deg} deg, ${reach.toFixed(2)} m: jump`);
      last = eye.pos;
    }
  }
  assert.ok(headAt(12 / DEG, 0, REACH.far).z > headAt(12 / DEG, 0, REACH.near).z + 0.15);
  assert.ok(crouchLimit(12 / DEG, REACH.far) > crouchLimit(12 / DEG, REACH.near));
});

// ---------- T-019: the standard position of the eye ----------
// Real players down on a shot (docs/tasks/T-019): m from the cue ball to the eye, m from the cue's axis up to it where known.
const PLAYERS = [{ back: 0.68, over: 0.16 }, { back: 0.71 }, { back: 0.73, over: 0.1 }, { back: 0.75, over: 0.1 }];

/** Share of the object ball's width that the cue ball covers in the picture, for a cut of `cut` rad with `gap` m between ball centres. */
function overlapSeen({ pos }, cue, cut, gap) {
  const edges = (p) => {
    const far = Math.hypot(p.x - pos[0], p.y - pos[1]);
    const mid = Math.atan2(p.y - pos[1], p.x - pos[0]);
    return [mid - Math.asin(R / far), mid + Math.asin(R / far)];
  };
  const side = 2 * R * Math.sin(cut);
  const [lo, hi] = edges({ x: cue.x + Math.sqrt(gap * gap - side * side), y: cue.y + side });
  return (edges(cue)[1] - lo) / (hi - lo);
}
const CUE = { x: 0, y: 0 };
const eyeBack = (back) => ({ pos: [-back, 0, 0.2] });

test('T-019: the eye is where real players have it, over the middle of the cue', () => {
  const elev = 2 / DEG;
  const { pos } = eyeFor('down', CUE, 0, { elev });
  const mean = PLAYERS.reduce((sum, p) => sum + p.back, 0) / PLAYERS.length;
  assert.ok(Math.abs(-pos[0] - mean) < 0.01, `${-pos[0]} m back, players ${mean}`);
  assert.ok(Math.abs(pos[1]) < 1e-12);
  const over = pos[2] - (R - pos[0] * Math.tan(elev));
  assert.ok(over >= 0.1 && over <= 0.16, `${over} m over the cue`);
  assert.equal(headAt(elev).z, headAt(elev, DEFAULT_CROUCH, REACH.usual).z);
});

test('T-019: every aiming view shows the overlap a player sees at a table', () => {
  const views = { down: eyeFor('down', CUE, 0, { elev: 2 / DEG }), cheek: eyeBack(CHEEK_EYE.dist) };
  for (const [name, eye] of Object.entries(views)) for (const cut of [10, 20, 30, 45, 60]) for (const gap of [0.3, 0.6, 1, 1.5]) {
    const seen = overlapSeen(eye, CUE, cut / DEG, gap);
    const real = PLAYERS.map((p) => overlapSeen(eyeBack(p.back), CUE, cut / DEG, gap));
    assert.ok(seen <= Math.max(...real) && seen >= Math.min(...real), `${name}, ${cut} deg at ${gap} m: ${seen.toFixed(3)}, players ${real.map((x) => x.toFixed(3))}`);
  }
  // Where the eye was before: outside what any of them sees, thicker when down and thinner in the aiming view.
  assert.ok(overlapSeen(eyeBack(0.66), CUE, 30 / DEG, 1) > overlapSeen(eyeBack(0.68), CUE, 30 / DEG, 1));
  assert.ok(overlapSeen(eyeBack(0.85), CUE, 30 / DEG, 1) < overlapSeen(eyeBack(0.75), CUE, 30 / DEG, 1));
});

test('T-019: by default the eye is over the middle of the cue, standing as well as down', () => {
  for (const aspect of [390 / 664, 844 / 340]) { // and a ball at the other end of the table is in sight
    const q = project(eyeFor('standing', CUE, 0, { aspect }), [2, 0, R], aspect);
    assert.ok(q.y < 0.75, `${q.y}`);
  }
  const [LENGTH, GAP, elev] = [1.45, 0.012, 2 / DEG]; // the cue as drawn, and the tip's distance from the ball at address
  const share = (stance) => (-eyeFor(stance, CUE, 0, { elev }).pos[0] - R - GAP) / (LENGTH * Math.cos(elev));
  for (const stance of ['standing', 'down']) assert.ok(Math.abs(share(stance) - 0.5) < 0.04, `${stance}: ${share(stance)}`);
  assert.ok(Math.abs(share('standing') - 0.5) < 0.005);
});

test('T-019: stepping in and back while standing is smooth, and the cue ball stays above the play bar', () => {
  for (const aspect of [390 / 664, 844 / 340, 1490 / 804]) {
    let last = null;
    for (let away = STEP.near; away <= STEP.far; away += 0.01) {
      const eye = eyeFor('standing', CUE, 0, { elev: 2 / DEG, aspect, away });
      const ball = project(eye, [0, 0, R], aspect);
      if (away >= STEP.usual) assert.ok(ball.y > -0.4, `${away.toFixed(2)} m back: ${ball.y.toFixed(2)}`);
      if (last) assert.ok(Math.abs(ball.y - last.y) < 0.03 && Math.hypot(...eye.pos.map((v, i) => v - last.pos[i])) < 0.02, `jump at ${away.toFixed(2)}`);
      last = { y: ball.y, pos: eye.pos };
    }
  }
});

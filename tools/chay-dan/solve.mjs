// Works out the model shot of every safety exercise with the game's own engine and writes drills/*.json.
//   node tools/chay-dan/solve.mjs [id ...]        only these; without ids: all
//   SHOW=1 prints what was found without writing
// A layout (layouts.mjs) says where the balls lie, about, and which kind of shot the exercise is about (`want`). Shots
// are tried by the thousand; the one that still works best with a good player's errors on top becomes the model.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { R, TABLE, createBall, cloneBalls, strike, stepWorld, isMoving } from '../../js/physics.js';
import { ballSpeed, cueSpec, DEFAULT_GEAR } from '../../js/gear.js';
import { cueElevation } from '../../js/player/cue-pose.js';
import { judgeSafety, readLeave, targetsOf, touchingCue, watchShot, gapToRail } from '../../js/safety.js';
import { groupOf } from '../../js/rules.js';
import { LEVELS } from '../../js/rival/levels.js';
import { slopes } from '../../tests/hand-headers.js';

export const DIAMOND = TABLE.hx / 4;
const D = 2 * R;
const DEG = 180 / Math.PI;
const DT = 1 / 480;
const { mass, e, endMass } = cueSpec();

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const bell = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Diamonds from the middle of the table to metres; anything past the rail is frozen to it. */
export const place = ([x, y]) => ({ x: Number(clamp(x * DIAMOND, -(TABLE.hx - R), TABLE.hx - R).toFixed(5)), y: Number(clamp(y * DIAMOND, -(TABLE.hy - R), TABLE.hy - R).toFixed(5)) });
const setUp = (at) => Object.entries(at).map(([id, p]) => createBall(Number(id), p.x, p.y)).sort((a, b) => a.id - b.id);
const crowded = (balls) => balls.some((p, i) => balls.some((q, j) => j > i && Math.hypot(p.x - q.x, p.y - q.y) < D - 1e-5));

export const speedOf = (power, a, b) => ballSpeed(power, 'play', DEFAULT_GEAR, Math.hypot(a, b));
export const legalOf = (spec, balls) => targetsOf(spec.kind, spec.suit, balls);

/** Play it out. @param slope of the cue, or null for the flattest the table allows */
export function play(spec, start, shot, slope = null) {
  const balls = cloneBalls(start);
  const legal = legalOf(spec, start);
  const touching = touchingCue(balls);
  const watch = watchShot(balls);
  const events = [];
  const elev = slope ?? cueElevation(balls[0], shot.angle, { tipA: shot.a, tipB: shot.b, balls });
  strike(balls[0], shot.angle, shot.speed, shot.a, shot.b, elev, false, endMass, { mass, e });
  for (let t = 0; t < 30 && isMoving(balls); t += DT) {
    const seen = events.length;
    stepWorld(balls, DT, events, t);
    if (events.length > seen) watch.step(balls, events.slice(seen)); else watch.step(balls, []);
  }
  const verdict = judgeSafety({ kind: spec.kind, group: spec.suit }, events, balls, { legal, touching });
  return { ...verdict, events, balls, start, shot: { ...shot, elev } };
}

/** What kind of shot it was: the words the layouts use in `want`. */
export function traits({ events, balls, start, shot, leave }) {
  const met = events.filter((q) => q.type === 'ball' && (q.a === 0 || q.b === 0));
  const id = met[0] && (met[0].a === 0 ? met[0].b : met[0].a);
  const t0 = met[0]?.t ?? Infinity;
  const rails = (who, from, to) => events.filter((q) => q.type === 'cushion' && q.id === who && !q.held && q.t >= from && q.t <= to);
  const sides = (list) => list.map((q) => (TABLE.hy - Math.abs(q.y) < TABLE.hx - Math.abs(q.x) ? (q.y > 0 ? 'T' : 'B') : q.x > 0 ? 'R' : 'L')).join('');
  const at = (list, who) => list.find((b) => b.id === who);
  const far = (who) => Math.hypot(at(balls, who).x - at(start, who).x, at(balls, who).y - at(start, who).y);
  const c = at(balls, 0);
  const others = balls.filter((b) => b.active && b.id !== 0);
  const near = others.reduce((p, b) => { const d = Math.hypot(b.x - c.x, b.y - c.y) - D; return d < p.d ? { d, id: b.id } : p; }, { d: 9, id: null });
  let th = null;
  if (met[0]) {
    const m = met[0];
    const [cx, cy, ox, oy] = m.a === 0 ? [m.ax, m.ay, m.bx, m.by] : [m.bx, m.by, m.ax, m.ay];
    const prev = rails(0, 0, t0).at(-1) ?? start[0];
    const l = Math.hypot(ox - cx, oy - cy);
    const v = Math.hypot(cx - prev.x, cy - prev.y) || 1;
    th = 1 - Math.abs(((ox - cx) * (cy - prev.y) - (oy - cy) * (cx - prev.x)) / (l * v));
  }
  // Side spin that speeds the cue ball along the first cushion it meets after the hit is running side: run = 1, against it -1
  const wall = rails(0, t0, 99)[0];
  let run = 0;
  if (wall && shot.a) {
    const from = met[0].a === 0 ? [met[0].ax, met[0].ay] : [met[0].bx, met[0].by];
    const n = { T: [0, 1], B: [0, -1], R: [1, 0], L: [-1, 0] }[sides([wall])];
    run = Math.sign(shot.a * ((wall.x - from[0]) * n[1] - (wall.y - from[1]) * n[0]));
  }
  const t = leave?.targets ?? [];
  return {
    run,
    id, th, rb: rails(0, 0, t0 - 1e-9).length, before: sides(rails(0, 0, t0 - 1e-9)),
    rc: rails(0, t0, 99).length, after: sides(rails(0, t0, 99)),
    ro: id ? rails(id, t0, 99).length : 0, obj: id ? sides(rails(id, t0, 99)) : '',
    hits: [...new Set(met.map((m) => (m.a === 0 ? m.b : m.a)))], moved: others.filter((b) => far(b.id) > 0.003).map((b) => b.id),
    cd: Math.hypot(c.x - (met[0] ? (met[0].a === 0 ? met[0].ax : met[0].bx) : c.x), c.y - (met[0] ? (met[0].a === 0 ? met[0].ay : met[0].by) : c.y)),
    od: id && at(balls, id).active ? far(id) : null, near: near.d, by: near.id, rail: gapToRail(c), c, balls: Object.fromEntries(balls.map((b) => [b.id, b])),
    dist: t.length ? Math.min(...t.map((q) => q.d)) : 0, seen: t.length ? Math.max(...t.map((q) => q.seen)) : 1, speed: shot.speed, a: shot.a, b: shot.b,
  };
}

const NOISE = Object.fromEntries(['casual', 'good'].map((k) => { const l = LEVELS[k]; return [k, { angle: Math.hypot(l.aim, l.stroke), tip: l.tip / R, speed: l.speed }]; }));
/** Share of tries that come out as `dui` and as hard or better, with that player's errors. */
export function odds(spec, start, shot, level, n, seed = 1) {
  const rand = rng(seed);
  const s = NOISE[level];
  let dui = 0;
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const r = play(spec, start, { angle: shot.angle + bell(rand) * s.angle, speed: shot.speed * clamp(1 + bell(rand) * s.speed, 0.6, 1.4), a: clamp(shot.a + bell(rand) * s.tip, -0.5, 0.5), b: clamp(shot.b + bell(rand) * s.tip, -0.5, 0.5) });
    if (r.level === 'dui') dui++;
    if (r.pass) ok++;
  }
  return { dui: dui / n, ok: ok / n };
}

const SPEEDS = [0.6, 0.8, 1.05, 1.35, 1.7, 2.1, 2.6, 3.2, 4];
function* shots(spec, start, dense) {
  const cue = start[0];
  const speeds = SPEEDS.filter((v) => v >= (spec.speeds?.[0] ?? 0.6) && v <= (spec.speeds?.[1] ?? 4.6));
  const bs = spec.b ?? [-0.3, 0, 0.25];
  const as = spec.a ?? [0];
  if (spec.kick) {
    const [from, to] = spec.kick;
    const n = dense ? 260 : 110;
    for (let i = 0; i <= n; i++) for (const speed of speeds) for (const b of bs) for (const a of as) yield { angle: (from + ((to - from) * i) / n) / DEG, speed, a, b };
    return;
  }
  const ids = spec.first ? [spec.first] : legalOf(spec, start);
  const step = dense ? 0.03 : 0.1;
  for (const id of ids) {
    const t = start.find((q) => q.id === id);
    const d = Math.hypot(t.x - cue.x, t.y - cue.y);
    const mid = Math.atan2(t.y - cue.y, t.x - cue.x);
    for (let k = -0.98; k <= 0.981; k += step) for (const speed of speeds) for (const b of bs) for (const a of as) yield { angle: mid + Math.asin((k * D) / Math.max(d, D)), speed, a, b };
  }
}

const EASY = 0.45; // chance of a pot above which a player goes for it
const RANK = { dui: 2, kho: 1 };
function find(spec, start, { dense, keep, n }) {
  const good = [];
  const top = spec.aim === 'kho' ? 1 : 2;
  for (const shot of shots(spec, start, dense)) {
    const r = play(spec, start, shot);
    if ((RANK[r.level] ?? 0) < top || !(spec.want?.(traits(r)) ?? true)) continue;
    good.push(shot);
  }
  // Prefer shots with neighbours that work too
  const like = (p, q) => Math.abs(p.angle - q.angle) < 0.02 && Math.abs(Math.log(p.speed / q.speed)) < 0.25 && Math.abs(p.a - q.a) < 0.35 && Math.abs(p.b - q.b) < 0.3;
  const scored = good.map((s) => ({ s, k: good.reduce((m, q) => m + (like(s, q) ? 1 : 0), 0) })).sort((p, q) => q.k - p.k).slice(0, keep);
  return scored.map(({ s }) => ({ shot: s, ...worthOf(spec, start, s, n) })).sort((p, q) => q.score - p.score);
}
function worthOf(spec, start, shot, n, seed) {
  const o = odds(spec, start, shot, 'good', n, seed);
  return { ...o, score: spec.aim === 'kho' ? o.ok : o.dui + 0.3 * o.ok };
}

function polish(spec, start, best, rand) {
  let cur = best;
  for (let i = 0; i < 60; i++) {
    const w = i < 30 ? 1 : 0.4;
    const s = cur.shot;
    const shot = { angle: s.angle + bell(rand) * 0.006 * w, speed: s.speed * (1 + bell(rand) * 0.08 * w), a: spec.a ? clamp(s.a + bell(rand) * 0.06 * w, -0.45, 0.45) : 0, b: clamp(s.b + bell(rand) * 0.08 * w, spec.b ? Math.min(...spec.b) - 0.05 : -0.45, spec.b ? Math.max(...spec.b) + 0.05 : 0.4) };
    if (Math.hypot(shot.a, shot.b) > 0.46 || shot.speed > 5) continue;
    const r = play(spec, start, shot);
    if ((RANK[r.level] ?? 0) < (spec.aim === 'kho' ? 1 : 2) || !(spec.want?.(traits(r)) ?? true)) continue;
    const next = { shot, ...worthOf(spec, start, shot, 40, 7) };
    if (next.score > cur.score + 0.01) cur = next;
  }
  return cur;
}

/** In the file's terms: degrees, whole power, three decimals. */
function fileShot({ angle, speed, a, b }) {
  const round = (v, k) => Number(v.toFixed(k));
  const s = { angle: round(Math.atan2(Math.sin(angle), Math.cos(angle)) * DEG, 2), power: 1, a: round(a, 2), b: round(b, 2) };
  let gap = Infinity;
  for (let p = 1; p <= 100; p++) { const g = Math.abs(speedOf(p, s.a, s.b) - speed); if (g < gap) { gap = g; s.power = p; } }
  return s;
}
export const engineShot = (s) => ({ angle: s.angle / DEG, speed: speedOf(s.power, s.a, s.b), a: s.a, b: s.b });
/** The model has to hold for either bridge and hand, and a little to either side. @returns the worst level and what broke */
export function proof(spec, start, s, need = 'dui') {
  const ok = (r) => (RANK[r.level] ?? 0) >= RANK[need];
  const bad = [];
  for (const slope of slopes(start, s.angle / DEG, s)) {
    if (!ok(play(spec, start, engineShot(s), slope))) bad.push(`slope ${(slope * DEG).toFixed(1)}`);
    for (const [key, step] of [['angle', 0.05], ['power', 1], ['a', 0.02], ['b', 0.02]]) for (const sign of [-1, 1]) {
      if (!ok(play(spec, start, engineShot({ ...s, [key]: s[key] + sign * step }), slope))) bad.push(`${key}${sign > 0 ? '+' : '-'}`);
    }
  }
  return bad;
}

/** Blockers put where they are needed: across the line from where the cue ball ends to where the ball ends. */
function* walls(spec, r, rand) {
  const { ids, by = 'cue', gap = [0.09, 0.3], step = 1.25 } = spec.hide;
  if (by === 'way') { // in the way of the cue ball, which is to stop against it
    const c0 = r.start[0];
    const m = r.events.find((q) => q.type === 'ball');
    const c1 = r.balls[0];
    const [hx, hy] = m.a === 0 ? [m.ax, m.ay] : [m.bx, m.by];
    const l = Math.hypot(c1.x - hx, c1.y - hy);
    if (!c0 || l < 0.15) return;
    for (let i = 0; i < 7; i++) {
      const g = l * (0.45 + 0.5 * rand()) + D;
      const w = (rand() - 0.5) * 0.02;
      yield { [ids[0]]: place([(hx + ((c1.x - hx) * g) / l - ((c1.y - hy) * w) / l) / DIAMOND, (hy + ((c1.y - hy) * g) / l + ((c1.x - hx) * w) / l) / DIAMOND]) };
    }
    return;
  }
  const c = r.balls[0];
  const o = r.balls.find((b) => b.id === (spec.hide.from ?? legalOf(spec, r.balls)[0]));
  if (!o?.active || !c.active) return;
  const d = Math.hypot(o.x - c.x, o.y - c.y);
  const [ux, uy] = by === 'cue' ? [(o.x - c.x) / d, (o.y - c.y) / d] : [(c.x - o.x) / d, (c.y - o.y) / d];
  const base = by === 'cue' ? c : o;
  for (let i = 0; i < 7; i++) {
    const g = gap[0] + rand() * (gap[1] - gap[0]);
    if (g > d - D) continue;
    const slip = (rand() - 0.5) * 0.04;
    const lean = (rand() - 0.5) * 0.9;
    yield Object.fromEntries(ids.map((id, k) => {
      const w = (k - (ids.length - 1) / 2) * step * D + slip;
      const p = { x: base.x + ux * g - uy * w + ux * w * lean, y: base.y + uy * g + ux * w + uy * w * lean };
      return [id, place([p.x / DIAMOND, p.y / DIAMOND])];
    }));
  }
}

/** Shots of the right kind first, then the balls that make a safety of them. */
function design(spec, balls, rand) {
  const right = [];
  for (const shot of shots(spec, balls, spec.dense)) {
    const r = play(spec, balls, shot);
    if (r.level === 'loi' || !((spec.pre ?? spec.want)?.(traits(r)) ?? true)) continue;
    right.push({ shot, r });
  }
  let best = null;
  const tries = [];
  for (let i = 0; i < 30 && right.length; i++) {
    const { shot, r } = right[Math.floor(rand() * right.length)];
    for (const wall of walls(spec, r, rand)) {
      const start = setUp({ ...Object.fromEntries(balls.map((b) => [b.id, b])), ...wall });
      if (crowded(start)) continue;
      const q = play(spec, start, shot);
      if (q.level !== 'dui' || !(spec.want?.(traits(q)) ?? true)) continue;
      tries.push({ start, shot, ...worthOf(spec, start, shot, 10) });
    }
  }
  for (const t of tries.sort((p, q) => q.score - p.score).slice(0, 5)) {
    const w = { ...t, ...worthOf(spec, t.start, t.shot, 40, 5) };
    if (!best || w.score > best.score) best = w;
  }
  return best && { ...best, right: right.length };
}

export function solve(spec, log = () => {}) {
  const rand = rng(hash(spec.id));
  let best = null;
  const rounds = spec.rounds ?? (spec.hide ? 5 : 8);
  let misses = 0;
  for (let i = 0, tried = 0; tried < rounds; i++, tried++) {
    const w = i === 0 ? 0 : (spec.loose ?? 0.25) * (1 + misses / 100);
    const at = Object.fromEntries(Object.entries(spec.balls).map(([id, [x, y]]) => {
      const stay = (v, lim) => (Math.abs(v) >= lim ? v : clamp(v + (rand() * 2 - 1) * w, -lim + 0.02, lim - 0.02)); // what lies on a rail stays there
      return [id, place([stay(x, 3.9), stay(y, 1.9)])];
    }));
    if (spec.stuck) { // two balls that touch keep touching
      const [p, q] = spec.stuck;
      const turn = Math.atan2(spec.balls[q][1] - spec.balls[p][1], spec.balls[q][0] - spec.balls[p][0]) + (rand() - 0.5) * w * 2;
      at[q] = { x: Number((at[p].x + (D + 1e-5) * Math.cos(turn)).toFixed(5)), y: Number((at[p].y + (D + 1e-5) * Math.sin(turn)).toFixed(5)) };
    }
    if (spec.cover) { // a ball close in front of the cue ball hides what has to be hit
      const o = at[Object.keys(at).map(Number).filter((id) => id !== 0 && id !== spec.cover).sort((p, q) => p - q)[0]];
      const l = Math.hypot(o.x - at[0].x, o.y - at[0].y);
      const g = 0.085 + rand() * 0.07;
      at[spec.cover] = { x: Number((at[0].x + ((o.x - at[0].x) * g) / l).toFixed(5)), y: Number((at[0].y + ((o.y - at[0].y) * g) / l).toFixed(5)) };
    }
    const start = setUp(at);
    if (crowded(start)) { tried--; if (++misses > 200) break; continue; }
    // Whoever has a good pot should play it, not a safety; and a way out of a hook needs a hook
    const own = readLeave(start, legalOf(spec, start));
    if (spec.hooked ? own.level !== 'dui' : !spec.easy && own.chance > EASY) { tried--; if (++misses > 200) break; continue; }
    const found = spec.hide ? design(spec, start, rand) : { start, ...find(spec, start, { dense: spec.dense, keep: 5, n: 16 })[0] };
    log(`  layout ${i}: ${found?.score?.toFixed(2)} ${found?.right ?? ''}`);
    if (found?.score && (!best || found.score > best.score)) best = found;
    if (best && best.score > (spec.aim === 'kho' ? 0.95 : 1.05)) break;
  }
  if (!best) return null;
  const { start } = best;
  const need = spec.aim === 'kho' ? 'kho' : 'dui';
  for (const f of [polish(spec, start, best, rand), polish(spec, start, best, rand), best]) {
    const s = fileShot(f.shot);
    const bad = proof(spec, start, s, need);
    if (bad.length) { log(`  not solid: ${bad.join(' ')}`); continue; }
    const r = play(spec, start, engineShot(s));
    if (!(spec.want?.(traits(r)) ?? true)) continue;
    return { start, shot: s, result: r, good: odds(spec, start, engineShot(s), 'good', 120, 3), casual: odds(spec, start, engineShot(s), 'casual', 120, 4) };
  }
  return null;
}

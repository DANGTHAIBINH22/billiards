// Bakes the bridge hands into assets/hand/<kind>.bin. Run `node tools/bake-hand.mjs` after changing the skeleton, the
// recipes or the skin field. Meshing takes seconds, far too long for a phone, hence files instead of doing it at load.
//
// File: u32 header length, JSON header (padded to 4 bytes), then the arrays the header lists, each 4-byte aligned.
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { FINGER_NAMES, solvePose, bonesOf, poseAt, shaftRadius, sub, apply } from '../js/hand/rig.js';
import { skinField, fitPose, segDist } from './hand-field.mjs';
import { RECIPES } from './hand-poses.mjs';
import { surfaceNets, simplify } from './mesh.mjs';

const OUT = new URL('../assets/hand/', import.meta.url);
const TRIANGLES = 15000;
const CELL = 0.0017;

const toLocal = (m, d) => [m[0] * d[0] + m[3] * d[1] + m[6] * d[2], m[1] * d[0] + m[4] * d[1] + m[7] * d[2], m[2] * d[0] + m[5] * d[1] + m[8] * d[2]];

const MARGIN = 0.05; // m of space around the skeleton: the forearm is 4 cm thick on either side
const EDGE = 0.02; // m either side of the glove's hem that its signed distance covers

const NAIL = 0.006; // m, the same for the outline of a nail

/** What each vertex is made of: r = redness of the skin, g and b = signed distance to a nail's outline and to a three-finger glove's hem. */
function tint(s, p, n) {
  const digits = [...FINGER_NAMES.map((k) => [k, s.fingers[k]]), ['thumb', s.thumb]];
  let red = 0; let nail = -NAIL; let gloved = 1; let bare = 1;
  for (const [name, f] of digits) {
    const d2 = (q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    for (let j = 0; j < 4; j++) red = Math.max(red, Math.exp(-d2(f.pts[j]) / 1.7e-4) * [0.55, 0.8, 0.8, 0.9][j]);
    const L = Math.hypot(...sub(f.pts[3], f.pts[2])); const r = f.r[3];
    const [x, y, z] = toLocal(f.mats[2], sub(p, f.pts[2]));
    // a rectangle with well rounded corners, seen from above, on the back of the finger only
    const from = L * 0.56; const to = L + r * 0.62; const wide = r * 0.72; const round = wide * 0.62;
    const u = Math.abs(x - (from + to) / 2) - (to - from) / 2 + round; const v = Math.abs(y) - wide + round;
    const inside = round - Math.hypot(Math.max(u, 0), Math.max(v, 0)) - Math.min(Math.max(u, v), 0);
    nail = Math.max(nail, Math.min(inside, z - r * 0.25));
    for (let j = 0; j < 3; j++) { const q = segDist(p, f.pts[j], f.pts[j + 1], 0, 0); if (name === 'ring' || name === 'pinky') bare = Math.min(bare, q); else gloved = Math.min(gloved, q); }
  }
  const h = toLocal(s.base, sub(p, s.wrist));
  // a distance rather than a mask: it interpolates into a clean line however large the triangles are
  // the bare fingers begin past the knuckles, halfway between them and the gloved ones
  const hem = Math.min(h[0] + 0.021, Math.max(0.0865 - h[0], (bare - gloved) / 2));
  return [red, Math.max(0, Math.min(1, 0.5 + nail / (2 * NAIL))), Math.max(0, Math.min(1, 0.5 + hem / (2 * EDGE)))];
}

const CREASE = 0.012; // m either side of a finger joint
/**
 * Where on the hand each vertex lies, for details finer than the mesh: r = signed distance along the finger to its nearest
 * joint, g = place between palm side (0) and back (1) of the finger, b = distance from the wrist along the hand.
 */
function placeOf(s, p) {
  let near = 1; let joint = 1; let back = 0.5;
  for (const f of [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb]) for (let j = 0; j < 3; j++) {
    const d = segDist(p, f.pts[j], f.pts[j + 1], 0, 0);
    if (d >= near) continue;
    near = d;
    const [x, , z] = toLocal(f.mats[j], sub(p, f.pts[j]));
    const L = Math.hypot(...sub(f.pts[j + 1], f.pts[j]));
    // from the start of this bone or to its end, whichever is closer; the knuckle and the tip have no creases
    const a = j > 0 ? x : 1; const b = j < 2 ? x - L : 1;
    joint = Math.abs(a) < Math.abs(b) ? a : b;
    back = 0.5 + z / (2 * f.r[j]);
  }
  const h = toLocal(s.base, sub(p, s.wrist));
  return [0.5 + joint / (2 * CREASE), back, (h[0] + 0.04) / 0.16].map((v) => Math.max(0, Math.min(1, v)));
}

function weights(bones, segs, p) {
  // inverse-distance weights over the nearest bones; the palm holds everything the fingers do not
  const d = segs.map(([a, b, r]) => Math.max(segDist(p, a, b, r, r), -r * 0.6) + r);
  const w = d.map((v, i) => ({ i, w: 1 / Math.max(v - (i === 1 ? 0.004 : 0), 0.002) ** 5 })).sort((a, b) => b.w - a.w).slice(0, 4);
  const sum = w.reduce((t, q) => t + q.w, 0);
  return w.map((q) => [q.i, q.w / sum]);
}

function boneSegments(s) {
  const segs = [];
  segs.push([sub(s.wrist, apply(s.arm, [0.12, 0, 0])), sub(s.wrist, apply(s.arm, [0.012, 0, 0])), 0.018]);
  segs.push([s.at([0.012, 0, 0]), s.at([0.070, 0.004, 0]), 0.022]);
  for (const f of [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb]) for (let i = 0; i < 3; i++) segs.push([f.pts[i], f.pts[i + 1], f.r[i + 1]]);
  return segs;
}

/** Gap between the shaft and the mesh as drawn: bending the baked skin can push it a little into the shaft. */
function drawnGap(verts, rest, pose, H, elev, tipDist) {
  const now = bonesOf(solvePose(pose));
  const dir = [-Math.cos(elev), 0, Math.sin(elev)];
  let best = Infinity;
  for (const { p, w } of verts) {
    const q = [0, 0, 0];
    for (const [i, k] of w) {
      const l = toLocal(rest[i].m, sub(p, rest[i].p));
      const m = apply(now[i].m, l);
      for (let a = 0; a < 3; a++) q[a] += k * (now[i].p[a] + m[a]);
    }
    const s = q[0] * dir[0] + (q[2] - H) * dir[2];
    best = Math.min(best, Math.hypot(q[0] - dir[0] * s, q[1], q[2] - H - dir[2] * s) - shaftRadius(tipDist + s));
  }
  return best;
}

export function bake(kind) {
  const recipe = RECIPES[kind];
  // one row of poses per cue slope: a steeper shaft drops faster in front of the groove and needs a different hand
  const flat = recipe.flat && { ...recipe, low: recipe.flat, high: recipe.low };
  const table = recipe.elevs.map((elev) => ({ elev, rows: recipe.heights.map((H) => fitPose(H < recipe.flatBelow ? flat : recipe, H, elev)) }));
  const bindH = recipe.heights[recipe.bind];
  const bindElev = recipe.elevs[recipe.bindElev];
  const s = solvePose(poseAt(table, bindH, bindElev));
  const f = skinField(s);
  const all = [...FINGER_NAMES.flatMap((n) => s.fingers[n].pts), ...s.thumb.pts, s.wrist, sub(s.wrist, apply(s.arm, [0.12, 0, 0]))];
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i])) - MARGIN);
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i])) + MARGIN);
  lo[2] = Math.max(lo[2], -0.004);
  const digits = [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb];
  const detail = (p) => { let m = 1; for (const q of digits) for (let j = 0; j < 3; j++) m = Math.min(m, segDist(p, q.pts[j], q.pts[j + 1], 0, 0)); return p[2] < 0.002 ? 0.2 : m < 0.014 ? 3 : 1; };
  const m = simplify(surfaceNets(f, lo, hi, CELL), TRIANGLES, detail);
  const n = m.pos.length / 3;
  const ext = [0, 1, 2].map((i) => hi[i] - lo[i]);
  const pos = new Uint16Array(n * 3); const nor = new Int8Array(n * 4); const col = new Uint8Array(n * 4); const spot = new Uint8Array(n * 4); const joint = new Uint8Array(n * 4); const weight = new Uint8Array(n * 4);
  const bones = bonesOf(s); const segs = boneSegments(s); const e = 0.0005;
  for (let v = 0; v < n; v++) {
    const p = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
    const g = [0, 1, 2].map((a) => { const u = [...p]; const w = [...p]; u[a] += e; w[a] -= e; return f(u) - f(w); });
    const l = Math.hypot(...g) || 1;
    for (let i = 0; i < 3; i++) { pos[v * 3 + i] = Math.max(0, Math.min(65535, Math.round(((p[i] - lo[i]) / ext[i]) * 65535))); nor[v * 4 + i] = Math.round((g[i] / l) * 127); }
    tint(s, p, g).forEach((c, i) => { col[v * 4 + i] = Math.round(c * 255); });
    col[v * 4 + 3] = 255;
    placeOf(s, p).forEach((c, i) => { spot[v * 4 + i] = Math.round(c * 255); });
    let left = 255;
    const w = weights(bones, segs, p);
    w.forEach(([i, k], q) => { const b = q === 3 ? left : Math.min(left, Math.round(k * 255)); joint[v * 4 + q] = i; weight[v * 4 + q] = b; left -= b; });
    weight[v * 4] += Math.max(0, 255 - (weight[v * 4] + weight[v * 4 + 1] + weight[v * 4 + 2] + weight[v * 4 + 3]));
  }
  // An open groove that ends up inside the shaft once bent is lowered until it does not.
  const verts = Array.from({ length: n }, (_, v) => { const p = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]]; return { p, w: weights(bones, segs, p) }; });
  if (!recipe.loop) for (const t of table) t.rows = t.rows.map((row) => {
    let best = row;
    for (let i = 0, down = 0; i < 4 && best.gap > 0; i++) {
      const g = drawnGap(verts, bones, best.pose, row.H, t.elev, recipe.tipDist);
      if (g > 0) break;
      down += 0.0003 - g;
      best = { ...fitPose(row.H < recipe.flatBelow ? flat : recipe, row.H - down, t.elev), H: row.H };
    }
    return best;
  });
  const round = (o) => JSON.parse(JSON.stringify(o, (k, x) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x)));
  const arrays = { pos, nor, col, spot, joint, weight, idx: new Uint16Array(m.idx) };
  const header = { kind, vertices: n, indices: m.idx.length, min: lo, size: ext, bindH, bindElev, tipDist: recipe.tipDist, table: round(table), arrays: {} };
  let off = 0; const chunks = [];
  for (const [k, a] of Object.entries(arrays)) {
    header.arrays[k] = { type: a.constructor.name, offset: off, length: a.length };
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    chunks.push(b, pad); off += b.length + pad.length;
  }
  let json = Buffer.from(JSON.stringify(header)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const len = Buffer.alloc(4); len.writeUInt32LE(json.length);
  return { file: Buffer.concat([len, json, ...chunks]), vertices: n, triangles: m.idx.length / 3, table };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const kind of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(RECIPES)) {
    const r = bake(kind);
    writeFileSync(new URL(`${kind}.bin`, OUT), r.file);
    const gz = gzipSync(r.file).length; total += gz;
    console.log(`${kind}: ${r.vertices} vertices, ${r.triangles} triangles, ${(r.file.length / 1024).toFixed(0)} KB (${(gz / 1024).toFixed(0)} KB gzip), worst gaps ${r.table.map((t) => `${(t.elev * 57.3).toFixed(0)}deg ${Math.min(...t.rows.map((q) => q.gap * 1000)).toFixed(2)}..${Math.max(...t.rows.map((q) => q.gap * 1000)).toFixed(2)}`).join(', ')} mm`);
  }
  console.log(`total ${(total / 1024).toFixed(0)} KB gzip`);
}

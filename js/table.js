// The 9ft table: cloth, cushions and pocket holes are one and the same for every look; rails, cabinet and legs come in
// the styles of table-style.js.
// Plan-view shapes are written in engine coordinates (x, y); rotateX(-90°) maps them to Three (x, z=-y).
import * as THREE from 'three';
import { TABLE, PARAMS, KNUCKLE_R, CORNER_K, SIDE_K, CORNER_FACING, SIDE_FACING, CORNER_HOLE, SIDE_HOLE } from './physics.js';
import { TIERS } from './quality.js';
import { createMarks } from './table-marks.js';
import { clothEdit, feedOccluders, flankEdit, receiveLamp, ROOM, setAnalyticShadows, setClothColor } from './shading.js';
import { buildModernShell } from './table-modern.js';
import { CLOTHS, DEFAULT_CLOTH, DEFAULT_TABLE, TABLES } from './table-style.js';

const { hx, hy } = TABLE;
const RAIL_H = 0.05;
const RAIL_W = 0.19; // from the nose line outwards
const CUSHION_W = 0.052; // nose line to the wooden rail
const SIDE_CAST = 0.1; // half-length of the side-pocket casting
const CORNER_CAST = 0.14; // how far the corner casting runs along each rail

// ---------- Cushion shape (pure) ----------
const NOSE_R = 0.004; // the rubber nose is rounded, not sharp
const KNUCKLE_ROUND = 0.008; // same for its corner at a pocket, in plan
const NOSE_H = PARAMS.cushionHeight;
const UNDERCUT = (24 * Math.PI) / 180; // the face falls back towards the rail below the nose
const TOP_RISE = Math.atan((RAIL_H - NOSE_H - NOSE_R) / (CUSHION_W - NOSE_R));

/** Height of the cushion's upper surface at distance u behind the nose line. */
export function cushionTopAt(u) {
  const uT = NOSE_R * (1 - Math.sin(TOP_RISE));
  if (u <= uT) return NOSE_H + Math.sqrt(Math.max(0, NOSE_R ** 2 - (NOSE_R - u) ** 2));
  return NOSE_H + NOSE_R * Math.cos(TOP_RISE) + (u - uT) * Math.tan(TOP_RISE);
}

/** Height of the cushion's underside at distance u behind the nose line (0 where it stands on the cloth). */
export function cushionUnderAt(u) {
  const uB = NOSE_R * (1 - Math.cos(UNDERCUT));
  if (u <= uB) return NOSE_H - Math.sqrt(Math.max(0, NOSE_R ** 2 - (NOSE_R - u) ** 2));
  return Math.max(0, NOSE_H - NOSE_R * Math.sin(UNDERCUT) - (u - uB) / Math.tan(UNDERCUT));
}

/**
 * Where the cushion ends towards a pocket at depth u, measured along the rail from the pocket's reference point
 * (table corner, or centre line for a side pocket). It follows the rounded knuckle, then the facing, then the hole.
 */
export function cushionEndAt(u, corner) {
  const { off, r } = corner ? CORNER_HOLE : SIDE_HOLE;
  const turn = Math.PI - (corner ? CORNER_FACING : SIDE_FACING);
  // The physics knuckle is a disc around the jaw point, so its surface stands this much further into the mouth.
  const k = corner ? CORNER_K - KNUCKLE_R * Math.SQRT2 : SIDE_K - KNUCKLE_R;
  const flat = KNUCKLE_ROUND * (1 - Math.cos(turn));
  const facing = u < flat
    ? k + KNUCKLE_ROUND * Math.tan(turn / 2) - Math.sqrt(KNUCKLE_ROUND ** 2 - (KNUCKLE_ROUND - u) ** 2)
    : k - u / Math.tan(turn);
  const inHole = r * r - (u - off) ** 2;
  return inHole > 0 ? Math.max(facing, Math.sqrt(inHole) - (corner ? off : 0)) : facing;
}

// ---------- Textures ----------
const THREAD = 0.00045; // m between threads of the worsted cloth
const THREADS = 64; // per texture tile
const TILE = THREAD * THREADS;

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tiled(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Plain weave: colour (dark between threads) and relief. Far away both average out through the mip levels. */
function weaveTextures() {
  const S = 512;
  const px = S / THREADS;
  const rnd = seeded(7);
  const warp = Array.from({ length: THREADS }, () => rnd() - 0.5);
  const weft = Array.from({ length: THREADS }, () => rnd() - 0.5);
  const height = new Float32Array(S * S);
  const shade = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = Math.floor(x / px);
      const j = Math.floor(y / px);
      const fx = Math.cos(Math.PI * ((x + 0.5) / px - i - 0.5));
      const fy = Math.cos(Math.PI * ((y + 0.5) / px - j - 0.5));
      const over = (i + j) % 2 === 0;
      const h = over ? fx * (0.55 + 0.45 * fy) : fy * (0.55 + 0.45 * fx);
      height[y * S + x] = h + (rnd() - 0.5) * 0.35;
      shade[y * S + x] = 0.72 + 0.28 * h + (over ? warp[i] : weft[j]) * 0.02 + (rnd() - 0.5) * 0.2;
    }
  }
  const colour = canvasOf(S, S);
  const relief = canvasOf(S, S);
  const cg = colour.getContext('2d');
  const rg = relief.getContext('2d');
  const ci = cg.createImageData(S, S);
  const ri = rg.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const v = Math.min(255, 262 * shade[y * S + x]);
      ci.data[k] = ci.data[k + 1] = ci.data[k + 2] = v;
      const dx = height[y * S + ((x + 1) % S)] - height[y * S + ((x + S - 1) % S)];
      const dy = height[((y + 1) % S) * S + x] - height[((y + S - 1) % S) * S + x];
      const n = 1 / Math.hypot(dx, dy, 1.6);
      ri.data[k] = 127.5 - 127.5 * dx * n;
      ri.data[k + 1] = 127.5 + 127.5 * dy * n;
      ri.data[k + 2] = 127.5 + 127.5 * 1.6 * n;
      ci.data[k + 3] = ri.data[k + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  rg.putImageData(ri, 0, 0);
  return { colour: tiled(colour, true), relief: tiled(relief, false) };
}

/** Soft seamless noise around mid grey: value noise, four octaves. */
function fuzzTexture() {
  const S = 256;
  const rnd = seeded(11);
  const sum = new Float32Array(S * S);
  for (const [cells, weight] of [[8, 0.3], [21, 0.28], [64, 0.24], [128, 0.18]]) {
    const grid = Array.from({ length: cells * cells }, rnd);
    const at = (i, j) => grid[(j % cells) * cells + (i % cells)];
    const ease = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const [gx, gy] = [(x / S) * cells, (y / S) * cells];
        const [i, j] = [Math.floor(gx), Math.floor(gy)];
        const [u, v] = [ease(gx - i), ease(gy - j)];
        sum[y * S + x] += weight * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
      }
    }
  }
  const c = canvasOf(S, S);
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  sum.forEach((v, k) => { img.data.fill(255 * v, 4 * k, 4 * k + 3); img.data[4 * k + 3] = 255; });
  g.putImageData(img, 0, 0);
  return tiled(c, false);
}

/** One picture for the whole bed. Red: wear (0.5 = none). Green: chalk. */
function wearTexture() {
  const W = 2048;
  const H = 1024;
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  const rnd = seeded(21);
  const at = (x, y) => [(x / (2 * hx + 0.12) + 0.5) * W, (y / (2 * hy + 0.12) + 0.5) * H];
  g.fillStyle = 'rgb(128,0,0)';
  g.fillRect(0, 0, W, H);
  const blot = (x, y, r, rgb, alpha) => {
    const [px, py] = at(x, y);
    const grd = g.createRadialGradient(px, py, 0, px, py, r);
    grd.addColorStop(0, `rgba(${rgb},${alpha})`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd;
    g.fillRect(px - r, py - r, 2 * r, 2 * r);
  };
  for (let i = 0; i < 90; i++) blot((rnd() - 0.5) * 2.5, (rnd() - 0.5) * 1.25, 60 + rnd() * 190, rnd() < 0.5 ? '146,0,0' : '108,0,0', 0.16);
  // The break path and the rack area are rubbed lighter.
  for (let i = 0; i < 14; i++) blot(-hx / 2 + (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.2, 40 + rnd() * 70, '165,0,0', 0.09);
  for (let i = 0; i < 20; i++) blot(hx / 2 + 0.1 + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, 30 + rnd() * 70, '160,0,0', 0.09);
  g.lineCap = 'round';
  // Faint tracks where balls have run.
  for (let i = 0; i < 26; i++) {
    const [x0, y0] = at((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.2);
    const [x1, y1] = at((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.2);
    g.strokeStyle = `rgba(${rnd() < 0.6 ? '158,0,0' : '100,0,0'},${0.05 + rnd() * 0.07})`;
    g.lineWidth = 3 + rnd() * 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // Chalk: specks where cue balls are struck, and soft smudges, thicker behind the head string.
  for (let i = 0; i < 170; i++) {
    const head = rnd() < 0.5;
    const x = head ? -hx / 2 + (rnd() + rnd() - 1) * 0.55 : (rnd() - 0.5) * 2.45;
    const y = head ? (rnd() + rnd() - 1) * 0.5 : (rnd() - 0.5) * 1.2;
    const [px, py] = at(x, y);
    g.fillStyle = `rgba(128,255,0,${0.02 + rnd() * rnd() * 0.16})`;
    g.beginPath();
    g.ellipse(px, py, 0.6 + rnd() * 1.5, 0.6 + rnd() * 1.1, rnd() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 34; i++) blot((rnd() - 0.6) * 2.1, (rnd() - 0.5) * 1.15, 5 + rnd() * 12, '128,255,0', 0.015 + rnd() * 0.025);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; // looked up by world x, z
  t.anisotropy = 8;
  return t;
}

/** Stained veneer, grain along u; 1 tile = 0.9 m x 0.22 m. */
function veneerTexture({ ground, dark, light, strength }) {
  const W = 1024;
  const H = 256;
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  const rnd = seeded(5);
  g.fillStyle = ground;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * H;
    const sway = (rnd() - 0.5) * 14;
    g.strokeStyle = `rgba(${rnd() < 0.62 ? dark : light},${(0.06 + rnd() * 0.2) * strength})`;
    g.lineWidth = 0.5 + rnd() * 2.2;
    for (const wrap of [-H, 0, H]) {
      g.beginPath();
      g.moveTo(0, y + wrap);
      g.bezierCurveTo(W * 0.3, y + wrap + sway, W * 0.7, y + wrap - sway, W, y + wrap);
      g.stroke();
    }
  }
  const t = tiled(c, true);
  t.repeat.set(1 / 0.9, 1 / 0.22);
  return t;
}

// ---------- Geometry ----------
/** A straight cushion in local axes: s along the rail, u away from the table, h up. */
function cushionGeometry(lo, hi) {
  // Around the section: up the undercut face, over the nose, back along the top.
  const under = [0.0157, 0.011, 0.006, 0.0025, 0.0011, 0.0004, 0.0001];
  const over = [0, 0.0001, 0.0004, 0.0011, 0.0022, 0.0034, 0.008, 0.015, 0.022, 0.03, 0.038, 0.045, CUSHION_W + 0.002];
  const section = [...under.map((u) => [u, cushionUnderAt(u)]), ...over.map((u) => [u, cushionTopAt(u)])];
  const pos = [];
  const uv = [];
  const idx = [];
  let arc = 0;
  section.forEach(([u, h], j) => {
    if (j) arc += Math.hypot(u - section[j - 1][0], h - section[j - 1][1]);
    for (const s of [lo(u), hi(u)]) {
      pos.push(s, h, u);
      uv.push(s / TILE, arc / TILE);
    }
    if (j) idx.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j - 1, 2 * j + 1, 2 * j);
  });
  // The cut faces towards the pockets.
  const depths = [...new Set([...under, ...over])].sort((a, b) => a - b);
  for (const [end, flip] of [[lo, false], [hi, true]]) {
    const base = pos.length / 3;
    depths.forEach((u, j) => {
      for (const h of [cushionUnderAt(u), cushionTopAt(u)]) {
        pos.push(end(u), h, u);
        uv.push(u / TILE, h / TILE);
      }
      if (!j) return;
      const k = base + 2 * j;
      idx.push(...(flip ? [k - 2, k, k - 1, k - 1, k, k + 1] : [k - 2, k - 1, k, k - 1, k + 1, k]));
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function extrudePlan(shape, depth, bevel = 0.003) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 40,
  });
  geo.translate(0, 0, bevel);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** The bed: cloth reaching under the cushions, with the six pockets bitten out of its edge. */
function bedShape(lip) {
  const X = hx + 0.05;
  const Y = hy + 0.05;
  const rc = CORNER_HOLE.r + lip;
  const rs = SIDE_HOLE.r + lip;
  const cx = hx + CORNER_HOLE.off;
  const cy = hy + CORNER_HOLE.off;
  const sy = hy + SIDE_HOLE.off;
  const a = Math.asin((X - cx) / rc); // where the corner circle crosses the edge of the bed
  const b = Math.asin((sy - Y) / rs); // and the side one
  const s = new THREE.Shape();
  s.moveTo(-rs * Math.cos(b), -Y);
  s.absarc(0, -sy, rs, Math.PI - b, b, true);
  s.absarc(cx, -cy, rc, Math.PI + a, Math.PI / 2 - a, true);
  s.absarc(cx, cy, rc, 1.5 * Math.PI + a, Math.PI - a, true);
  s.lineTo(rs * Math.cos(b), Y);
  s.absarc(0, sy, rs, -b, b - Math.PI, true);
  s.absarc(-cx, cy, rc, a, -Math.PI / 2 - a, true);
  s.absarc(-cx, -cy, rc, Math.PI / 2 + a, -a, true);
  s.closePath();
  return s;
}

/** Plan of a casting. `edge`: how far out it reaches from the nose line; `round`: radius of the table's corner there. */
function cornerCasting(edge = RAIL_W, round = 0.05) {
  const { off, r } = CORNER_HOLE;
  const w = CUSHION_W;
  const d = Math.sqrt(r * r - (w - off) ** 2);
  const a = Math.atan2(w - off, -d); // on the long-rail side, seen from the hole's centre
  const s = new THREE.Shape();
  s.moveTo(-CORNER_CAST, w);
  s.lineTo(-CORNER_CAST, edge);
  s.lineTo(edge - round, edge);
  s.absarc(edge - round, edge - round, round, Math.PI / 2, 0, true);
  s.lineTo(edge, -CORNER_CAST);
  s.lineTo(w, -CORNER_CAST);
  s.lineTo(w, off - d);
  s.absarc(off, off, r, Math.PI / 2 - a, a, false);
  s.closePath();
  return s;
}

function sideCasting(edge = RAIL_W) {
  const { off, r } = SIDE_HOLE;
  const w = CUSHION_W;
  const a = Math.asin((w - off) / r);
  const s = new THREE.Shape();
  s.moveTo(-SIDE_CAST, w);
  s.lineTo(-SIDE_CAST, edge);
  s.lineTo(SIDE_CAST, edge);
  s.lineTo(SIDE_CAST, w);
  s.absarc(0, off, r, a, Math.PI - a, false);
  s.closePath();
  return s;
}

function lathe(points, from = 0, sweep = 2 * Math.PI, n = 56) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n, from, sweep);
  g.normalizeNormals(); // Three leaves the last ring's at the length of the segment
  return g;
}

/** The cloth pulled over the edge of the slate and down into one hole. */
function addLip(add, cloth, { r }, x, z) {
  const lip = lathe([[r - 0.0005, -0.026], [r, -0.0065], [r + 0.0012, -0.0032], [r + 0.0032, -0.0011], [r + 0.0066, 0.00005]]);
  const { position, uv } = lip.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + position.getX(i)) / TILE, (z + position.getZ(i) + position.getY(i)) / TILE);
  add(new THREE.Mesh(lip, cloth), x, 0, z).name = 'lip';
}

/** Collar and bucket of one pocket, centred on the hole. `open` is the direction (Three x, z) back to the table. */
function addPocket(add, mats, hole, x, z, open) {
  const { r } = hole;
  const back = Math.atan2(-open[0], -open[1]); // lathe angle: x = r sin, z = r cos
  // Half of the arc that is casting: up to where the cushion's cloth begins.
  const wall = Math.asin((CUSHION_W - hole.off) / r);
  const reach = (hole === CORNER_HOLE ? 0.75 * Math.PI : Math.PI / 2) - wall + 0.02;
  // Leather collar around the back: rolled over the casting, then straight down.
  const section = [
    [r - 0.006, -0.04], [r - 0.006, RAIL_H - 0.007], [r - 0.0052, RAIL_H - 0.002], [r - 0.003, RAIL_H + 0.0012],
    [r + 0.0005, RAIL_H + 0.0024], [r + 0.004, RAIL_H + 0.0016], [r + 0.006, RAIL_H - 0.001],
  ];
  add(new THREE.Mesh(lathe(section, back - reach, 2 * reach), mats.leather), x, 0, z).name = 'pocket';
  const cut = new THREE.ShapeGeometry(new THREE.Shape([...section, [r + 0.001, RAIL_H - 0.003], [r + 0.001, -0.04]].map(([a, b]) => new THREE.Vector2(a, b))));
  for (const side of [-1, 1]) {
    const end = add(new THREE.Mesh(cut, mats.leather), x, 0, z);
    end.rotation.y = back + side * reach - Math.PI / 2;
    end.name = 'collar end';
  }
  // The drop: leather bucket fading to black, because the lamp cannot reach its floor.
  const cup = lathe([[r + 0.004, -0.012], [r + 0.002, -0.04], [r - 0.004, -0.075], [r * 0.86, -0.12], [r * 0.6, -0.142], [0.0001, -0.15]]);
  const depth = cup.attributes.position;
  const tone = new Float32Array(depth.count * 3);
  for (let i = 0; i < depth.count; i++) tone.fill(Math.max(0.03, 1 + depth.getY(i) / 0.1) ** 2, 3 * i, 3 * i + 3);
  cup.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  add(new THREE.Mesh(cup, mats.cup), x, 0, z).name = 'bucket';
}

const HOLES = [-1, 1].flatMap((sz) => [
  ...[-1, 1].map((sx) => ({ hole: CORNER_HOLE, x: sx * (hx + CORNER_HOLE.off), z: sz * (hy + CORNER_HOLE.off), open: [-sx, -sz] })),
  { hole: SIDE_HOLE, x: 0, z: sz * (hy + SIDE_HOLE.off), open: [0, -sz] },
]);

const lit = (o, key = 'plain') => receiveLamp(new THREE.MeshStandardMaterial(o), { key });
const satin = (o) => receiveLamp(new THREE.MeshPhysicalMaterial({ specularIntensity: 0.3, ...o }), { key: 'satin' });

/** Puts meshes into a group. They receive the shadow of cue and hand; the table's own shade is in the shaders. */
const adder = (group) => (m, x = 0, y = 0, z = 0) => {
  m.position.set(x, y, z);
  m.receiveShadow = true;
  group.add(m);
  return m;
};

/** Place a mesh on one side of the table: `x` along it, `dist` outwards, `turn` from the far long side. */
function turned(add, mesh, turn, x, y, dist) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const m = add(mesh, x * c - dist * s, y, -x * s - dist * c);
  m.rotation.y = turn;
  return m;
}

function addCastings(add, material, edge, round) {
  const cornerGeo = extrudePlan(cornerCasting(edge, round), RAIL_H);
  const sideGeo = extrudePlan(sideCasting(edge), RAIL_H);
  const put = (geo, x, z, turn) => {
    const m = add(new THREE.Mesh(geo, material), x, 0, z);
    m.rotation.y = turn;
    m.name = 'casting';
  };
  [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => put(cornerGeo, sx * hx, -sy * hy, (q * Math.PI) / 2));
  for (const sy of [-1, 1]) put(sideGeo, 0, -sy * hy, sy > 0 ? 0 : Math.PI);
}

function addSights(add, material, r) {
  const dia = new THREE.CylinderGeometry(r, r, 0.001, 28);
  const sight = (x, z) => { add(new THREE.Mesh(dia, material), x, RAIL_H + 0.0001, z).name = 'sight'; };
  for (const sz of [-1, 1]) for (const k of [-3, -2, -1, 1, 2, 3]) sight((k * hx) / 4, sz * (hy + 0.125));
  for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) sight(sx * (hx + 0.125), (k * hy) / 2);
}

/** Lacquered wood with dark castings, a red inlay, pearl sights and round legs. */
function buildClassicShell(add, veneer) {
  const wood = satin({ map: veneer, roughness: 0.3 });
  // The environment map is taken above the cloth: below the rails its green underside would be wrong.
  const body = new THREE.MeshStandardMaterial({ map: veneer, roughness: 0.5, envMapIntensity: 0.12 });
  const inlay = lit({ color: '#6e1016', roughness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#8f8a82', metalness: 0.6, roughness: 0.4, envMapIntensity: 0.3 });
  addCastings(add, satin({ color: '#2e2c2d', roughness: 0.4 }));

  // Wooden rails between the castings with a thin inlay.
  const longLen = hx - CORNER_CAST - SIDE_CAST;
  const longMid = (hx - CORNER_CAST + SIDE_CAST) / 2;
  const shortLen = 2 * (hy - CORNER_CAST);
  const railGeo = (len) => {
    const s = new THREE.Shape();
    s.moveTo(-len / 2, CUSHION_W);
    s.lineTo(-len / 2, RAIL_W);
    s.lineTo(len / 2, RAIL_W);
    s.lineTo(len / 2, CUSHION_W);
    s.closePath();
    return extrudePlan(s, RAIL_H, 0.0035);
  };
  const longRail = railGeo(longLen - 0.0006); // hairline joint
  const shortRail = railGeo(shortLen - 0.0006);
  const longLine = new THREE.BoxGeometry(longLen - 0.001, 0.0006, 0.003);
  const shortLine = new THREE.BoxGeometry(shortLen - 0.001, 0.0006, 0.003);
  // Each side is built as the far long rail (outwards = -z) and turned into place.
  for (const [turn, dist, rail, line, mids] of [
    [0, hy, longRail, longLine, [-longMid, longMid]],
    [Math.PI, hy, longRail, longLine, [-longMid, longMid]],
    [Math.PI / 2, hx, shortRail, shortLine, [0]],
    [-Math.PI / 2, hx, shortRail, shortLine, [0]],
  ]) {
    for (const x of mids) {
      turned(add, new THREE.Mesh(rail, wood), turn, x, 0, dist).name = 'rail';
      turned(add, new THREE.Mesh(line, inlay), turn, x, RAIL_H + 0.0001, dist + 0.082);
    }
  }
  addSights(add, lit({ color: '#e9e2cf', roughness: 0.25 }), 0.0058);
  addBody(add, body, chrome, inlay);
  return {
    leather: lit({ color: '#4a3020', roughness: 0.55, side: THREE.DoubleSide }),
    cup: new THREE.MeshStandardMaterial({ color: '#6b4630', roughness: 0.95, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.5 }),
  };
}

function buildModern(add, veneer) {
  const metal = (key, edit) => receiveLamp(new THREE.MeshPhysicalMaterial({ color: '#8d8f93', metalness: 0.75, roughness: 0.46, envMapIntensity: 0.8 }), { key, edit });
  const below = (o) => {
    const m = new THREE.MeshStandardMaterial(o);
    m.onBeforeCompile = flankEdit;
    m.customProgramCacheKey = () => 'flank-plain';
    return m;
  };
  buildModernShell(add, {
    hx, hy, railH: RAIL_H, railW: RAIL_W, cushionW: CUSHION_W, cornerCast: CORNER_CAST, sideCast: SIDE_CAST, castings: addCastings, extrudePlan,
  }, {
    wood: satin({ map: veneer, roughness: 0.45 }),
    body: below({ map: veneer, color: new THREE.Color().setScalar(1.9), roughness: 0.5, envMapIntensity: 1.3 }), // brighter than life, or the black one has no shape in the dark
    metal: metal('satin'),
    edge: metal('flank', flankEdit),
    trim: below({ color: '#d3d5d8', metalness: 0.35, roughness: 0.35, envMapIntensity: 1.6 }),
    seam: below({ color: '#060606', roughness: 0.9, envMapIntensity: 0.12 }),
  }, ROOM.floorY);
  addSights(add, receiveLamp(new THREE.MeshPhysicalMaterial({ color: '#d4d6d8', metalness: 0.6, roughness: 0.25 }), { key: 'satin' }), 0.0062);
  return {
    leather: lit({ color: '#161617', roughness: 0.6, side: THREE.DoubleSide }),
    cup: new THREE.MeshStandardMaterial({ color: '#2b2b2d', roughness: 0.95, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.5 }),
  };
}

/** Everything that differs between styles, in a group of its own. */
function buildShell(name) {
  const { shell, grain } = TABLES[name];
  const group = new THREE.Group();
  group.name = name;
  const add = adder(group);
  const mats = (shell === 'modern' ? buildModern : buildClassicShell)(add, veneerTexture(grain));
  for (const { hole, x, z, open } of HOLES) addPocket(add, mats, hole, x, z, open);
  return group;
}

export function buildTable(scene) {
  const root = new THREE.Group();
  const add = adder(root);
  const weave = weaveTextures();
  const fuzz = { map: fuzzTexture(), tile: TILE };
  const feltMaterial = (key, macro) => {
    const felt = receiveLamp(new THREE.MeshStandardMaterial({ roughness: 1, map: weave.colour }), { key, edit: clothEdit(macro, fuzz) });
    felt.defines.LAMP_MATTE = '';
    return felt;
  };
  const bed = feltMaterial('bed', wearTexture());
  const cushion = feltMaterial('cushion', null);
  cushion.side = THREE.DoubleSide;

  // Bed cloth, uv in weave tiles so that it matches the cushions.
  const bedGeo = new THREE.ShapeGeometry(bedShape(0.0066), 40);
  const uv = bedGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
  bedGeo.rotateX(-Math.PI / 2);
  add(new THREE.Mesh(bedGeo, bed)).name = 'bed';
  for (const { hole, x, z } of HOLES) addLip(add, cushion, hole, x, z);

  // Cushion geometry has u along +z: mirror it so that u points outwards; a second mirror makes the other half.
  const longCushion = cushionGeometry((u) => cushionEndAt(u, false), (u) => hx - cushionEndAt(u, true));
  const shortCushion = cushionGeometry((u) => -hy + cushionEndAt(u, true), (u) => hy - cushionEndAt(u, true));
  for (const [turn, dist, geo, mirrors] of [
    [0, hy, longCushion, [1, -1]], [Math.PI, hy, longCushion, [1, -1]], [Math.PI / 2, hx, shortCushion, [1]], [-Math.PI / 2, hx, shortCushion, [1]],
  ]) for (const mirror of mirrors) {
    const m = turned(add, new THREE.Mesh(geo, cushion), turn, 0, 0, dist);
    m.scale.set(mirror, 1, -1);
    m.name = 'cushion';
  }

  // Head, centre and foot spots: thin stickers.
  const spot = lit({ color: '#0a1712', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const x of [-hx / 2, 0, hx / 2]) {
    const s = add(new THREE.Mesh(new THREE.CircleGeometry(0.0055, 24), spot), x, 0.0004, 0);
    s.rotation.x = -Math.PI / 2;
    s.name = 'spot';
  }

  const marks = createMarks(lit({ color: '#dfe9ea', roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  marks.setRack(null);
  root.add(marks);

  scene.add(root);

  // A style is built the first time it is asked for and kept, so changing back and forth costs no memory.
  const shells = new Map();
  let shell = null;
  function setStyle(name) {
    if (!shells.has(name)) shells.set(name, buildShell(name));
    if (shell) root.remove(shell);
    shell = shells.get(name);
    root.add(shell);
  }
  function setCloth(name) {
    const { bed: color } = CLOTHS[name];
    bed.color.set(color);
    cushion.color.set(color);
    setClothColor(color); // what the balls mirror
  }
  setStyle(DEFAULT_TABLE);
  setCloth(DEFAULT_CLOTH);

  const setQuality = (tier) => {
    const t = TIERS[tier];
    setAnalyticShadows(t.analyticShadow);
    for (const m of [bed, cushion]) {
      m.normalMap = t.clothDetail > 1 ? weave.relief : null;
      m.normalScale.set(0.55, 0.55);
      if (t.clothDetail > 0) m.defines.CLOTH_FUZZ = '';
      else delete m.defines.CLOTH_FUZZ;
      m.needsUpdate = true;
    }
  };
  setQuality('high');

  return Object.assign(root, {
    /** Per frame, after the balls have moved: soft shadows of balls and cues (see feedOccluders). */
    update: feedOccluders,
    setQuality,
    setStyle,
    setCloth,
    /** Lines on the cloth: those of a rack ('15', '9low', ...), only the plain ones (null), or none at all. */
    setMarks(rack, visible) { marks.visible = visible; marks.setRack(rack); },
  });
}

/** Apron, floor of the cabinet, legs. The apron is a frame: a solid box would show through the pockets. */
function addBody(add, wood, chrome, inlay) {
  const ox = hx + RAIL_W - 0.012;
  const oz = hy + RAIL_W - 0.012;
  const board = (len, h, y, out, turn, mat, thick = 0.03) => {
    const g = new THREE.BoxGeometry(len, h, thick);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * h);
    const m = add(new THREE.Mesh(g, mat), Math.sin(turn) * (out - thick / 2), y, Math.cos(turn) * (out - thick / 2));
    m.rotation.y = turn;
  };
  for (const q of [0, 1, 2, 3]) {
    const long = q % 2 === 0;
    board(2 * (long ? ox : oz - 0.03), 0.17, -0.085, long ? oz : ox, (q * Math.PI) / 2, wood);
    board(2 * (long ? ox : oz) - 0.03, 0.008, -0.135, (long ? oz : ox) + 0.001, (q * Math.PI) / 2, inlay, 0.004);
    board(2 * ((long ? ox : oz) - 0.1), 0.09, -0.215, (long ? oz : ox) - 0.09, (q * Math.PI) / 2, wood);
  }
  const floor = add(new THREE.Mesh(new THREE.BoxGeometry(2 * ox - 0.05, 0.012, 2 * oz - 0.05), wood), 0, -0.168, 0);
  floor.castShadow = true; // keeps the lamp off the legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.54, 32), wood), sx * (hx - 0.1), -0.49, sz * (hy - 0.05)).name = 'leg';
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.04, 32), chrome), sx * (hx - 0.1), -0.78, sz * (hy - 0.05));
    }
  }
}

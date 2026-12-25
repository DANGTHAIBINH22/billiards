// The modern tournament table around the shared bed, cushions and pocket holes: flat rails with a rounded metal edge,
// metal pocket castings, a tapered apron with round corners, a recessed beam, and four slanted legs on metal feet.
// Lengths in metres. "Inset" is measured inwards from the table's outer edge, y up from the cloth.
import * as THREE from 'three';

const EDGE = 0.02; // width of the metal edge on top of the rail
const CORNER_ROUND = 0.05; // the hand's search for a place (hand/bridge.js) counts on this one
const APRON = { top: 0.012, bottom: -0.17, insetTop: 0.012, insetBottom: 0.03, post: 0.11 };
const BEAM = { bottom: -0.325, trim: 0.015, insetLong: 0.21, insetShort: 0.46 };
const LEG = { // extents of the leg, [from, to] inset from the short edge (x) and from the long edge (z)
  top: { y: -0.165, x: [0.41, 0.7], z: [0.18, 0.37] },
  bottom: { y: -0.735, x: [0.315, 0.525], z: [0.12, 0.275] },
};
const FOOT_GAP = 0.007;

const mix = (a, b, t) => a + (b - a) * t;

/** Collects quads whose normals are known and turns every triangle to face along them. */
function meshBuilder() {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  return {
    vertex(p, n, t) {
      pos.push(...p);
      nor.push(...n);
      uv.push(...t);
      return pos.length / 3 - 1;
    },
    tri(a, b, c) {
      const at = (i) => new THREE.Vector3().fromArray(pos, 3 * i);
      const face = at(b).sub(at(a)).cross(at(c).sub(at(a)));
      if (face.lengthSq() < 1e-18) return;
      if (face.dot(new THREE.Vector3().fromArray(nor, 3 * a)) >= 0) idx.push(a, b, c);
      else idx.push(a, c, b);
    },
    quad(a, b, c, d) {
      this.tri(a, b, c);
      this.tri(b, d, c);
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    },
  };
}

/** Points of the outer edge around one corner, with `arm` metres of the straight sides on either side of it. */
function cornerPath(X, Z, sx, sz, arm) {
  const out = [{ x: sx * X, z: sz * (Z - arm), nx: sx, nz: 0 }];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    out.push({ x: sx * (X - CORNER_ROUND + CORNER_ROUND * c), z: sz * (Z - CORNER_ROUND + CORNER_ROUND * s), nx: sx * c, nz: sz * s });
  }
  out.push({ x: sx * (X - arm), z: sz * Z, nx: 0, nz: sz });
  return out;
}
const longPath = (Z, sz, from, to) => [from, to].map((x) => ({ x, z: sz * Z, nx: 0, nz: sz }));
const shortPath = (X, sx, from, to) => [from, to].map((z) => ({ x: sx * X, z, nx: sx, nz: 0 }));

/**
 * Pull a cross-section along the outer edge. `faces` are lists of [inset, y] running from the inside of the top, over
 * the outside, to the bottom; each list is smooth in itself and creased where it meets the next.
 */
function sweep(path, faces) {
  const b = meshBuilder();
  const run = [0];
  for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  for (const face of faces) {
    let v = 0;
    let last = null;
    face.forEach(([d, y], j) => {
      const [d0, y0] = face[Math.max(0, j - 1)];
      const [d1, y1] = face[Math.min(face.length - 1, j + 1)];
      const l = Math.hypot(d1 - d0, y1 - y0);
      const out = (y0 - y1) / l;
      const up = (d0 - d1) / l;
      if (j) v += Math.hypot(d - face[j - 1][0], y - face[j - 1][1]);
      const row = path.map((p, i) => b.vertex([p.x - p.nx * d, y, p.z - p.nz * d], [p.nx * out, up, p.nz * out], [run[i], v]));
      if (last) for (let i = 1; i < row.length; i++) b.quad(last[i - 1], last[i], row[i - 1], row[i]);
      last = row;
    });
  }
  return b.done();
}

/** A slanted post between two level rectangles { y, x: [a, b], z: [a, b] }, its long edges slightly rounded. */
function post(top, bottom, round = 0.007) {
  const ring = ({ x, z }) => {
    const pts = [];
    [[1, 1, 0], [0, 1, 1], [0, 0, 2], [1, 0, 3]].forEach(([i, k, q]) => {
      const cx = x[i] + (i ? -round : round);
      const cz = z[k] + (k ? -round : round);
      for (let s = 0; s <= 4; s++) {
        const a = (q + s / 4) * (Math.PI / 2);
        pts.push([cx + round * Math.cos(a), cz + round * Math.sin(a), Math.cos(a), Math.sin(a)]);
      }
    });
    pts.push(pts[0]);
    return pts;
  };
  const b = meshBuilder();
  const [hi, lo] = [ring(top), ring(bottom)];
  const h = top.y - bottom.y;
  let around = 0;
  const rows = [[], []];
  hi.forEach(([x, z, nx, nz], i) => {
    if (i) around += Math.hypot(x - hi[i - 1][0], z - hi[i - 1][1]);
    // the face leans, so its normal does too
    const lean = -((x - lo[i][0]) * nx + (z - lo[i][1]) * nz) / h;
    const n = new THREE.Vector3(nx, lean, nz).normalize().toArray();
    rows[0].push(b.vertex([x, top.y, z], n, [0, around])); // grain runs down the leg
    rows[1].push(b.vertex([lo[i][0], bottom.y, lo[i][1]], n, [h, around]));
    if (i) b.quad(rows[0][i - 1], rows[0][i], rows[1][i - 1], rows[1][i]);
  });
  for (const [pts, y, up] of [[hi, top.y, 1], [lo, bottom.y, -1]]) {
    const cap = pts.map(([x, z]) => b.vertex([x, y, z], [0, up, 0], [x, z]));
    for (let i = 2; i < cap.length - 1; i++) b.tri(cap[0], cap[i - 1], cap[i]);
  }
  return b.done();
}

/** The same rectangle seen from the table's centre: insets become positions on side (sx, sz). */
const placed = ({ y, x, z }, X, Z, sx, sz) => ({
  y,
  x: x.map((d) => sx * (X - d)).sort((a, b) => a - b),
  z: z.map((d) => sz * (Z - d)).sort((a, b) => a - b),
});
const shrink = ({ y, x, z }, d) => ({ y, x: [x[0] + d, x[1] - d], z: [z[0] + d, z[1] - d] });

/** Continue the slant of the leg down to height y. */
function legAt(y) {
  const t = (LEG.top.y - y) / (LEG.top.y - LEG.bottom.y);
  const at = (k) => LEG.top[k].map((v, i) => mix(v, LEG.bottom[k][i], t));
  return { y, x: at('x'), z: at('z') };
}

/**
 * @param add (mesh, x, y, z) puts a mesh on the table
 * @param shape what the shared part of the table already fixes: { hx, hy, railH, railW, cushionW, cornerCast, sideCast,
 *   castings(edge, round), extrudePlan }
 * @param mats { wood, body, metal, edge, trim, seam }
 */
export function buildModernShell(add, shape, mats, floorY) {
  const { hx, hy, railH, railW, cushionW, cornerCast, sideCast } = shape;
  const X = hx + railW;
  const Z = hy + railW;
  const put = (geo, mat, name) => {
    const m = add(new THREE.Mesh(geo, mat));
    m.name = name;
    return m;
  };

  // Rails: flat wood up to the metal edge, metal castings round the pockets.
  shape.castings(add, mats.metal, railW - EDGE, CORNER_ROUND - EDGE);
  const plank = (from, to) => {
    const s = new THREE.Shape();
    s.moveTo(from + 0.0003, cushionW); // hairline joint
    s.lineTo(from + 0.0003, railW - EDGE);
    s.lineTo(to - 0.0003, railW - EDGE);
    s.lineTo(to - 0.0003, cushionW);
    s.closePath();
    return shape.extrudePlan(s, railH, 0.0012);
  };
  const long = [plank(sideCast, hx - cornerCast), plank(-(hx - cornerCast), -sideCast)];
  const short = plank(-(hy - cornerCast), hy - cornerCast);
  for (const turn of [0, Math.PI]) {
    for (const half of long) {
      const m = put(half, mats.wood, 'rail');
      m.rotation.y = turn;
      m.position.z = turn ? hy : -hy;
    }
    const m = put(short, mats.wood, 'rail');
    m.rotation.y = turn + Math.PI / 2;
    m.position.x = turn ? hx : -hx;
  }

  // The metal edge: a rounded nose all the way round, a hair thicker where it belongs to a casting.
  const nose = (proud) => {
    // a casting and its nose are one piece: the nose covers the casting's own rounded rim
    const face = proud ? [[EDGE + 0.004, railH + 0.0001], [0.009 - proud, railH + 0.0001]] : [[EDGE, railH], [0.009, railH]];
    for (let i = 1; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      face.push([0.009 * (1 - Math.sin(a)) - proud, railH - 0.009 * (1 - Math.cos(a))]);
    }
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      face.push([0.007 * (1 - Math.cos(a)) - proud, 0.019 - 0.007 * Math.sin(a)]);
    }
    face.push([EDGE, 0.012]);
    return [face];
  };
  const arm = railW + cornerCast;
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [sx, sz] of corners) put(sweep(cornerPath(X, Z, sx, sz, arm), nose(0.0012)), mats.edge, 'edge');
  for (const s of [-1, 1]) {
    put(sweep(longPath(Z, s, -sideCast, sideCast), nose(0.0012)), mats.edge, 'edge');
    for (const e of [-1, 1]) put(sweep(longPath(Z, s, e * sideCast, e * (X - arm)), nose(0)), mats.edge, 'edge');
    put(sweep(shortPath(X, s, -(Z - arm), Z - arm), nose(0)), mats.edge, 'edge');
  }

  // Apron: slightly tapered boards between four round corner posts, with a dark joint showing behind the gaps.
  const { top, bottom, insetTop, insetBottom, post: postArm } = APRON;
  const board = (back) => [[[insetTop + back, top], [insetBottom + back, bottom + back]], [[insetBottom + back, bottom + back], [0.062, bottom + back]]];
  const gap = 0.0006;
  for (const [sx, sz] of corners) {
    put(sweep(cornerPath(X, Z, sx, sz, postArm - gap), board(0)), mats.body, 'apron');
    put(sweep(cornerPath(X, Z, sx, sz, postArm + 0.01), board(0.003)), mats.seam, 'seam');
  }
  for (const s of [-1, 1]) {
    put(sweep(longPath(Z, s, -(X - postArm - gap), X - postArm - gap), board(0)), mats.body, 'apron');
    put(sweep(shortPath(X, s, -(Z - postArm - gap), Z - postArm - gap), board(0)), mats.body, 'apron');
  }
  const base = put(new THREE.BoxGeometry(2 * (X - 0.045), 0.01, 2 * (Z - 0.045)), mats.seam, 'floor');
  base.position.y = bottom + 0.008;
  base.castShadow = true; // keeps the lamp off the legs

  // The beam under it, ending inside the legs, with a metal strip along its lower edge.
  const strip = BEAM.bottom - BEAM.trim;
  for (const s of [-1, 1]) {
    const longEnd = X - 0.5;
    const shortEnd = Z - 0.27;
    for (const [path, inset] of [[longPath(Z, s, -longEnd, longEnd), BEAM.insetLong], [shortPath(X, s, -shortEnd, shortEnd), BEAM.insetShort]]) {
      put(sweep(path, [[[inset, bottom + 0.004], [inset, BEAM.bottom]]]), mats.body, 'beam');
      put(sweep(path, [[[inset + 0.01, BEAM.bottom], [inset - 0.002, BEAM.bottom]], [[inset - 0.002, BEAM.bottom], [inset - 0.002, strip]], [[inset - 0.002, strip], [inset + 0.03, strip]]]), mats.trim, 'trim');
    }
  }

  // Legs on metal feet; the foot carries on the slant of the leg.
  for (const [sx, sz] of corners) {
    const at = (level, d = 0) => shrink(placed(level, X, Z, sx, sz), d);
    put(post(at(LEG.top), at(LEG.bottom)), mats.body, 'leg');
    put(post(at(legAt(LEG.bottom.y + 0.002), 0.008), at(legAt(LEG.bottom.y - FOOT_GAP - 0.002), 0.008)), mats.trim, 'neck');
    put(post(at(legAt(LEG.bottom.y - FOOT_GAP), -0.001), at(legAt(floorY), 0.002), 0.004), mats.trim, 'foot');
  }
}

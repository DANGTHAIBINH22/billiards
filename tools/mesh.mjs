// Meshing for the baked hand: surface nets over a distance field, then quadric edge collapse. No dependencies.

/** Surface nets. Triangles face outwards (towards positive distance). */
export function surfaceNets(f, min, max, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 1);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const S = 4; // a block far from the surface keeps the sign of one sample
  for (let k = 0; k < n[2]; k += S) for (let j = 0; j < n[1]; j += S) for (let i = 0; i < n[0]; i += S) {
    const c = f([min[0] + (i + S / 2) * h, min[1] + (j + S / 2) * h, min[2] + (k + S / 2) * h]);
    const far = Math.abs(c) > S * h * 1.2;
    for (let kk = k; kk < Math.min(k + S, n[2]); kk++) for (let jj = j; jj < Math.min(j + S, n[1]); jj++) for (let ii = i; ii < Math.min(i + S, n[0]); ii++) {
      val[id(ii, jj, kk)] = far ? c : f([min[0] + ii * h, min[1] + jj * h, min[2] + kk * h]);
    }
  }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const vi = new Int32Array(val.length).fill(-1);
  const pos = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = [];
    let m = 0;
    for (let q = 0; q < 8; q++) { const v = val[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; c.push(v); if (v < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    const s = [0, 0, 0];
    let cnt = 0;
    for (const [a, b] of E) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      for (let x = 0; x < 3; x++) s[x] += ((a >> x) & 1) + t * (((b >> x) & 1) - ((a >> x) & 1));
      cnt++;
    }
    vi[id(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + s[0] / cnt) * h, min[1] + (j + s[1] / cnt) * h, min[2] + (k + s[2] / cnt) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== val[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
    if (s !== val[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s);
    if (s !== val[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
  }
  return { pos, idx };
}

/** Collapse edges by quadric error until `target` triangles remain. `importance(p)` > 1 keeps detail near p. */
export function simplify({ pos, idx }, target, importance = () => 1) {
  const nv = pos.length / 3;
  const P = Float64Array.from(pos);
  const Q = new Float64Array(nv * 10);
  const tris = [];
  const vt = Array.from({ length: nv }, () => new Set());
  const normal = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3]; const uy = P[b * 3 + 1] - P[a * 3 + 1]; const uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3]; const vy = P[c * 3 + 1] - P[a * 3 + 1]; const vz = P[c * 3 + 2] - P[a * 3 + 2];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const N = normal(...tri);
    const l = Math.hypot(...N);
    if (l < 1e-16) continue;
    const [a, b, c] = N.map((v) => v / l);
    const d = -(a * P[tri[0] * 3] + b * P[tri[0] * 3 + 1] + c * P[tri[0] * 3 + 2]);
    const w = l * importance([P[tri[0] * 3], P[tri[0] * 3 + 1], P[tri[0] * 3 + 2]]);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (const v of tri) for (let i = 0; i < 10; i++) Q[v * 10 + i] += q[i] * w;
    for (const v of tri) vt[v].add(tris.length);
    tris.push(tri);
  }
  const err = (o1, o2, x, y, z) => {
    const q = (i) => Q[o1 * 10 + i] + Q[o2 * 10 + i];
    return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
  };
  const alive = new Uint8Array(nv).fill(1);
  const stamp = new Uint32Array(nv);
  const heap = [];
  const push = (e) => { let i = heap.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) { heap[0] = last; let i = 0; for (;;) { let s = i; const l = 2 * i + 1; if (l < heap.length && heap[l].c < heap[s].c) s = l; if (l + 1 < heap.length && heap[l + 1].c < heap[s].c) s = l + 1; if (s === i) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; } }
    return top;
  };
  const edge = (a, b) => {
    const m = [0, 1, 2].map((i) => (P[a * 3 + i] + P[b * 3 + i]) / 2);
    const opts = [m, [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]]];
    let best = null;
    for (const p of opts) { const c = err(a, b, ...p); if (!best || c < best.c) best = { c, p }; }
    const len2 = (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    push({ c: Math.max(best.c, 0) + len2 * 1e-9, p: best.p, a, b, sa: stamp[a], sb: stamp[b] });
  };
  const seen = new Set();
  for (const t of tris) for (let i = 0; i < 3; i++) { const a = Math.min(t[i], t[(i + 1) % 3]); const b = Math.max(t[i], t[(i + 1) % 3]); const key = a * nv + b; if (!seen.has(key)) { seen.add(key); edge(a, b); } }
  let count = tris.length;
  while (count > target && heap.length) {
    const e = pop();
    if (!alive[e.a] || !alive[e.b] || stamp[e.a] !== e.sa || stamp[e.b] !== e.sb) continue;
    // reject collapses that flip a neighbouring triangle or pinch the surface
    const ring = (v) => { const s = new Set(); for (const t of vt[v]) for (const u of tris[t]) if (u !== v) s.add(u); return s; };
    const ra = ring(e.a); const rb = ring(e.b);
    let shared = 0; for (const u of ra) if (rb.has(u)) shared++;
    if (shared !== 2) continue;
    let bad = false;
    for (const v of [e.a, e.b]) {
      for (const t of vt[v]) {
        const tri = tris[t];
        if (tri.includes(e.a) && tri.includes(e.b)) continue;
        const n0 = normal(...tri);
        const old = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
        P[v * 3] = e.p[0]; P[v * 3 + 1] = e.p[1]; P[v * 3 + 2] = e.p[2];
        const n1 = normal(...tri);
        P[v * 3] = old[0]; P[v * 3 + 1] = old[1]; P[v * 3 + 2] = old[2];
        const d = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
        if (d < 0.35 * Math.hypot(...n0) * Math.hypot(...n1)) { bad = true; break; }
      }
      if (bad) break;
    }
    if (bad) continue;
    for (let i = 0; i < 3; i++) P[e.a * 3 + i] = e.p[i];
    for (let i = 0; i < 10; i++) Q[e.a * 10 + i] += Q[e.b * 10 + i];
    for (const t of [...vt[e.b]]) {
      const tri = tris[t];
      if (tri.includes(e.a)) { for (const u of tri) vt[u].delete(t); tris[t] = null; count--; } else { tri[tri.indexOf(e.b)] = e.a; vt[e.a].add(t); }
    }
    alive[e.b] = 0; vt[e.b].clear(); stamp[e.a]++;
    for (const u of ring(e.a)) edge(Math.min(e.a, u), Math.max(e.a, u));
  }
  const map = new Int32Array(nv).fill(-1);
  const outPos = []; const outIdx = [];
  for (const t of tris) if (t) for (const v of t) { if (map[v] < 0) { map[v] = outPos.length / 3; outPos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } outIdx.push(map[v]); }
  return { pos: outPos, idx: outIdx };
}

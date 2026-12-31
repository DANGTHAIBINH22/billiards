// The situations: where the balls lie, about, in diamonds from the middle of the table (x -4 to 4 along it, y -2 to 2
// across, 4 or 2 = frozen to the rail), and what kind of shot each is about. solve.mjs moves the balls a little
// (`loose`), looks for shots of that kind and puts the balls of `hide` where they block. Texts: texts.mjs.
//   kind 8, 9, 10; suit: the shooter's group in 8-ball; aim 'dui' (default) or 'kho' where nothing can hide the ball
//   want(f): see traits() in solve.mjs. rc/ro: rails of cue/object ball after contact, rb: rails before it, th: 1 = full
const X = (p) => p.x / 0.3175;
const Y = (p) => p.y / 0.3175;
const near = (p, x, y, r) => Math.hypot(X(p) - x, Y(p) - y) < r;
const only = (f, id) => f.hits.length === 1 && f.hits[0] === id;
const alone = (f) => f.hits.length === 1 && f.moved.length === 1; // nothing but the two balls moves
const atPocket = (p, r) => [[-4, -2], [4, -2], [-4, 2], [4, 2], [0, 2], [0, -2]].some(([x, y]) => near(p, x, y, r));
const safe = (p) => !atPocket(p, 1); // no ball left hanging at a pocket

export const LAYOUTS = [
  // ---------- Đứng, lùi, tiến ----------
  { id: 'dung-nap', cat: 'dung', kind: 9, balls: { 0: [-1.5, 0.4], 1: [0.3, 0.2] }, hide: { ids: [5] }, want: (f) => f.cd < 0.13 && f.ro >= 1 && alone(f) && f.th > 0.7 && safe(f.balls[1]) },
  { id: 'lan-ap-bi', cat: 'dung', kind: 9, balls: { 0: [-1, 0.9], 1: [0.3, 1.4] }, hide: { ids: [9], gap: [0.0575, 0.068] }, b: [0, 0.2], speeds: [0.5, 1.4], want: (f) => f.rc === 0 && f.cd < 0.5 && alone(f) && safe(f.balls[1]) },
  { id: 'keo-ve-nap', cat: 'dung', kind: 9, balls: { 0: [-1.0, 0.3], 1: [0.0, 0.5] }, hide: { ids: [7] }, b: [-0.45, -0.38, -0.3], want: (f) => f.rc === 0 && f.cd > 0.3 && f.th > 0.8 && alone(f) && safe(f.balls[1]) },
  { id: 'day-theo-nap', cat: 'dung', kind: 9, balls: { 0: [-1.5, -0.6], 1: [-0.3, -0.35] }, hide: { ids: [6] }, b: [0.15, 0.3, 0.4], want: (f) => f.rc === 0 && f.cd > 0.3 && f.th > 0.55 && alone(f) && safe(f.balls[1]) },
  { id: 'truot-ngang-nap', cat: 'dung', kind: 9, balls: { 0: [-1.2, -0.2], 1: [0, 0.3] }, hide: { ids: [8] }, b: [-0.35, -0.2, -0.1], want: (f) => f.rc === 0 && f.th > 0.2 && f.th < 0.7 && f.cd > 0.25 && f.cd < 0.8 && alone(f) && safe(f.balls[1]) },
  { id: 'keo-ve-bang', cat: 'dung', kind: 9, balls: { 0: [-1.4, 0.5], 1: [-0.6, 0.6] }, hide: { ids: [5, 7] }, b: [-0.45, -0.38, -0.3], want: (f) => f.rc === 1 && f.after === 'L' && alone(f) && safe(f.balls[1]) },

  // ---------- Gẩy mỏng ----------
  { id: 'mong-mot-bang', cat: 'mong', kind: 9, balls: { 0: [0.8, -0.3], 1: [2.9, -0.5] }, hide: { ids: [5] }, want: (f) => f.after === 'R' && f.th < 0.45 && alone(f) && X(f.c) > 0 },
  { id: 'mong-het-ban', cat: 'mong', kind: 9, balls: { 0: [-0.6, 0.9], 1: [2.6, 0.6] }, hide: { ids: [6, 8] }, want: (f) => f.after[0] === 'R' && f.rc <= 2 && f.th < 0.5 && X(f.c) < -1.2 && alone(f) },
  { id: 'mong-hai-bang', cat: 'mong', kind: 9, balls: { 0: [0.6, 1.2], 1: [2.7, 1.0] }, hide: { ids: [7] }, want: (f) => f.rc === 2 && f.th < 0.5 && alone(f) },
  { id: 'mong-ba-bang', cat: 'mong', kind: 9, balls: { 0: [0.5, -1.0], 1: [2.8, -1.2] }, hide: { ids: [8, 9] }, want: (f) => f.rc === 3 && f.th < 0.55 && alone(f) && X(f.c) < 0 },
  { id: 'mong-tai-cho', cat: 'mong', kind: 9, balls: { 0: [-0.2, 1.1], 1: [0.4, 1.4] }, hide: { ids: [6], gap: [0.06, 0.12] }, speeds: [0.5, 1.6], want: (f) => f.th < 0.45 && f.cd < 0.5 && f.rc === 0 && alone(f) && f.cd > 0.08 },
  { id: 'mong-bi-bang-dai', cat: 'mong', kind: 9, balls: { 0: [-1, 0.5], 1: [1, 2] }, hide: { ids: [5, 8] }, want: (f) => f.th < 0.5 && f.after[0] === 'T' && f.rc <= 2 && Y(f.c) < -0.4 && alone(f) },
  { id: 'mong-cat-ngang', cat: 'mong', kind: 9, balls: { 0: [-2.4, -1.0], 1: [-1.4, 0.9] }, hide: { ids: [6] }, want: (f) => 'TB'.includes(f.after[0]) && f.rc <= 2 && f.th < 0.5 && f.cd > 0.3 && f.cd < 1.2 && alone(f) && !/[LR]/.test(f.after) },

  // ---------- Đưa bi đích đi nấp ----------
  { id: 'giau-mot-bang', cat: 'giau', kind: 9, balls: { 0: [-1.4, -0.4], 1: [0.0, -1.0] }, hide: { ids: [6, 8, 9], by: 'obj', gap: [0.12, 0.35] }, want: (f) => f.ro === 1 && f.od > 0.35 && f.cd < 0.3 && alone(f) && safe(f.balls[1]) },
  { id: 'giau-hai-bang', cat: 'giau', kind: 9, balls: { 0: [-1.4, -0.7], 5: [0.2, -0.8] }, hide: { ids: [6, 7, 8], by: 'obj', gap: [0.12, 0.35] }, want: (f) => f.ro === 2 && f.cd < 0.2 && alone(f) && safe(f.balls[5]) },
  { id: 'giau-cuoi-ban', cat: 'giau', kind: 9, balls: { 0: [-2.6, 0.2], 1: [-1.4, 0.3] }, hide: { ids: [7, 8] }, want: (f) => f.obj[0] === 'R' && f.od > 1.2 && f.cd < 0.2 && alone(f) && safe(f.balls[1]) },
  { id: 'nhich-ra-sau', cat: 'giau', kind: 9, balls: { 0: [0.2, 0.2], 1: [1.5, 1.4] }, hide: { ids: [9], by: 'obj', gap: [0.065, 0.13] }, speeds: [0.5, 1.8], want: (f) => f.od < 0.5 && f.th > 0.3 && alone(f) && f.cd < 0.4 },
  { id: 'giau-vao-cum', cat: 'giau', kind: 9, balls: { 0: [-1.8, 0.8], 1: [-0.4, 0.4] }, hide: { ids: [6, 7, 8], by: 'obj', gap: [0.058, 0.072], step: 1.02 }, want: (f) => f.od > 0.5 && f.ro >= 1 && only(f, 1) && f.cd < 0.5 && f.moved.length <= 3 && safe(f.balls[1]) },
  { id: 'giau-goc-tu-nhien', cat: 'giau', kind: 10, balls: { 0: [-2.6, -0.8], 1: [-1.4, -0.2] }, hide: { ids: [7, 9] }, b: [0, 0.15, 0.3], want: (f) => f.od > 1.2 && f.obj[0] === 'R' && f.th > 0.35 && f.th < 0.8 && alone(f) && f.cd > 0.3 && f.rc <= 1 && safe(f.balls[1]) },
  { id: 'giu-cai-phe-trong', cat: 'giau', kind: 9, balls: { 0: [-1.5, 0.2], 1: [0.2, 0.7] }, hide: { ids: [6, 8] }, a: [-0.38, 0.38], b: [-0.2, 0, 0.15], want: (f) => f.run < 0 && f.rc === 1 && f.od > 0.6 && f.cd < 0.8 && alone(f) && safe(f.balls[1]) },
  { id: 'doc-bang-dai', cat: 'giau', kind: 9, balls: { 0: [-1.8, 1.0], 1: [-0.6, 2] }, hide: { ids: [6, 9], by: 'obj' }, want: (f) => Y(f.balls[1]) > 1.5 && X(f.balls[1]) > 0.8 && alone(f) && safe(f.balls[1]) },

  // ---------- Kéo xa ----------
  { id: 'nua-bi-hai-ben', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [-1.5, -0.1], 9: [0.2, 0.1] }, want: (f) => Math.abs(Y(f.c)) > 1.5 && Math.abs(Y(f.balls[9])) > 1.4 && Y(f.c) * Y(f.balls[9]) < 0 && f.th > 0.3 && f.th < 0.75 && f.rc <= 1 && f.ro <= 1 },
  { id: 'hai-dau-bang-ngan', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [-1.0, 0.1], 9: [0.2, 0.0] }, b: [-0.45, -0.38, -0.3], want: (f) => X(f.c) < -2.8 && X(f.balls[9]) > 2.6 && f.rc <= 1 && safe(f.balls[9]) },
  { id: 'ghim-giua-bang-ngan', cat: 'giau', kind: 9, balls: { 0: [0.2, -0.3], 1: [2.2, 0.0] }, hide: { ids: [5, 8] }, want: (f) => X(f.balls[1]) > 3.6 && Math.abs(Y(f.balls[1])) < 1 && alone(f) },
  { id: 'doi-cho-hai-dau', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [-3, 0.5], 9: [2.0, 0.2] }, want: (f) => X(f.c) > 2.8 && X(f.balls[9]) < -1.2 && safe(f.balls[9]) },
  { id: 'bi-cuoi-sat-bang-dai', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [-0.3, -0.6], 9: [1.2, 2] }, want: (f) => Y(f.c) < -1.2 && Y(f.balls[9]) > 1.4 && f.rc >= 1 && f.dist > 0.95 && safe(f.balls[9]) },
  { id: 'bi-cuoi-truoc-lo', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [1.8, 0.0], 9: [3.4, 1.4] }, want: (f) => f.dist > 1.5 && !atPocket(f.balls[9], 1.2) },
  { id: 'bi-cuoi-bang-ngan', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [0.5, 0.3], 9: [4, 0.5] }, want: (f) => X(f.c) < -2.3 && X(f.balls[9]) > 2.8 && safe(f.balls[9]) },
  { id: 'cai-sat-bang-xa', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [-0.8, 0.7], 1: [1.0, 0.6], 6: [-2.4, -1.2] }, want: (f) => f.rail < 0.008 && f.dist > 1.1 && f.rc >= 1 && only(f, 1) && safe(f.balls[1]) },
  { id: 'doi-nguoc-lay-xa', cat: 'xa', kind: 9, aim: 'kho', balls: { 0: [1.6, 0.5], 1: [2.6, 0.6], 8: [3.2, 0.9] }, rounds: 12, want: (f) => f.hits.length >= 2 && f.dist > 1.5 },

  // ---------- Băng và áp phê ----------
  { id: 'hai-bang-vao-hang', cat: 'phe', kind: 9, balls: { 0: [-0.6, -0.8], 1: [1.8, -1.1] }, hide: { ids: [6, 7, 8], step: 1.5 }, want: (f) => f.rc === 2 && alone(f) && f.th > 0.3 },
  { id: 'phe-nguoc-ghim-bang', cat: 'phe', kind: 9, balls: { 0: [-1.0, 0.6], 1: [0.4, -0.2] }, hide: { ids: [9] }, a: [-0.4, 0.4], b: [-0.15, 0, 0.15], want: (f) => f.run < 0 && f.rc === 1 && f.cd < 0.9 && f.cd > 0.2 && alone(f) && 'TB'.includes(f.after) && f.rail < 0.12 && safe(f.balls[1]) },
  { id: 'bang-dai-ve-dau-ban', cat: 'phe', kind: 9, balls: { 0: [0.8, -0.4], 1: [2.4, -0.3] }, hide: { ids: [6, 8] }, want: (f) => f.obj[0] === 'R' && X(f.balls[1]) < -0.5 && f.cd < 0.45 && alone(f) && safe(f.balls[1]) },
  { id: 'bang-ngang-doi-ben', cat: 'phe', kind: 9, balls: { 0: [-1.0, -0.4], 1: [0.4, 1.2] }, hide: { ids: [7, 9] }, want: (f) => f.obj[0] === 'T' && f.ro <= 2 && Y(f.balls[1]) < -0.4 && alone(f) && f.cd < 0.5 && safe(f.balls[1]) },
  { id: 'truot-hai-bang', cat: 'phe', kind: 9, balls: { 0: [1.2, 0.2], 1: [2.6, 1.0] }, hide: { ids: [5, 6] }, b: [-0.4, -0.25], want: (f) => f.rc === 2 && f.b < -0.15 && f.th > 0.25 && alone(f) },

  // ---------- Bi sát băng, bi dính ----------
  { id: 'cai-sat-bang-dai', cat: 'sat', kind: 9, balls: { 0: [-1.2, -2], 1: [0.6, -0.8] }, hide: { ids: [7] }, b: [0.25, 0.4], want: (f) => alone(f) && safe(f.balls[1]) },
  { id: 'cung-sat-mot-bang', cat: 'sat', kind: 9, balls: { 0: [-1.5, 2], 1: [0.6, 2] }, hide: { ids: [6, 7] }, b: [0.25, 0.4], want: (f) => alone(f) && safe(f.balls[1]) },
  { id: 'bi-dich-bang-ngan', cat: 'sat', kind: 9, balls: { 0: [1.6, -0.7], 1: [4, 0.2] }, hide: { ids: [6, 8] }, want: (f) => alone(f) && f.after[0] === 'R' && safe(f.balls[1]) },
  { id: 'dung-vao-bi-hai', cat: 'sat', kind: 9, balls: { 0: [-1.2, 0.3], 1: [0.0, 0.7] }, hide: { ids: [8], by: 'way' }, pre: (f) => f.rc === 0 && f.cd > 0.2, want: (f) => f.hits.length === 2 && f.hits[1] === 8 && f.near < 0.1 && f.by === 8 && safe(f.balls[1]) },
  { id: 'doi-bi-hai-roi-nap', cat: 'sat', kind: 9, balls: { 0: [-1.5, -0.5], 1: [0.1, -0.2], 6: [1.0, -0.9] }, hide: { ids: [8, 9] }, want: (f) => f.hits.length === 2 && f.hits[1] === 6 && f.cd > 0.5 && f.moved.length === 2 && safe(f.balls[1]) },
  { id: 'pha-cum-roi-nap', cat: 'sat', kind: 9, balls: { 0: [-1.0, 0.8], 1: [0.6, 0.6], 7: [1.6, -0.6], 8: [1.79, -0.6], 9: [1.69, -0.43] }, rounds: 14, want: (f) => f.moved.length >= 4 - 1 && f.hits.length >= 2 },
  { id: 'cong-dung-lai', cat: 'sat', kind: 9, balls: { 0: [-1.4, 0.0], 1: [0.0, 0.2], 6: [0.5, 0.3] }, hide: { ids: [9] }, want: (f) => f.moved.includes(6) && only(f, 1) && f.cd < 0.3 },

  { id: 'cai-dinh-bi-khac', cat: 'sat', kind: 9, balls: { 0: [-1.0, 0.0], 5: [-1.182, 0.0], 1: [0.4, 0.5] }, stuck: [0, 5], hide: { ids: [7] }, b: [0.25, 0.4], want: (f) => alone(f) && safe(f.balls[1]) },
  { id: 'bi-dich-dinh-bi', cat: 'sat', kind: 9, balls: { 0: [-1.2, -0.3], 1: [0.4, 0.4], 6: [0.56, 0.488] }, stuck: [1, 6], hide: { ids: [8] }, want: (f) => only(f, 1) && f.moved.includes(6) && safe(f.balls[1]) },

  // ---------- Đánh băng trước ----------
  { id: 'bang-truoc-dinh', cat: 'bang', kind: 9, balls: { 0: [-1.2, 0.6], 1: [0.8, -1.6] }, hide: { ids: [5, 6] }, kick: [-75, -15], want: (f) => f.rb === 1 && f.th > 0.6 && f.cd < 0.3 && alone(f) && safe(f.balls[1]) },
  { id: 'bang-truoc-mong', cat: 'bang', kind: 9, balls: { 0: [0.2, 0.4], 1: [1.8, -1.6] }, hide: { ids: [6, 7] }, kick: [-80, -20], want: (f) => f.rb === 1 && f.th < 0.6 && f.cd > 0.35 && alone(f) && safe(f.balls[1]) },
  { id: 'bang-truoc-ra-xa', cat: 'bang', kind: 9, aim: 'kho', balls: { 0: [1.8, -0.4], 9: [3.6, 0.5] }, kick: [-40, 40], want: (f) => f.rb === 1 && f.dist > 1.7 && safe(f.balls[9]) },
  { id: 'go-dui-mot-bang', cat: 'bang', kind: 9, aim: 'kho', hooked: true, cover: 7, balls: { 0: [-1.6, 0.2], 1: [1.2, 0.0], 7: [-1.2, 0.2], 8: [2.4, 1.0] }, kick: [20, 85], want: (f) => f.rb === 1 && only(f, 1) },
  { id: 'go-dui-hai-bang', cat: 'bang', kind: 9, aim: 'kho', hooked: true, cover: 7, dense: true, speeds: [1.6, 4], b: [0, 0.25], balls: { 0: [-1.0, 0.2], 1: [2.2, 1.0], 7: [-0.8, 0.3], 8: [-2.4, 0.9] }, kick: [-70, -8], rounds: 6, want: (f) => f.rb === 2 && only(f, 1) },
  { id: 'go-dui-lam-dui-lai', cat: 'bang', kind: 9, hooked: true, cover: 6, dense: true, speeds: [1.3, 3.3], b: [0, 0.25], balls: { 0: [-1.4, -0.4], 1: [0.8, -1.0], 6: [-1.0, -0.5] }, hide: { ids: [8, 9] }, kick: [-85, -10], rounds: 6, want: (f) => f.rb === 1 && f.hits.length === 1 && f.moved.length === 1 && safe(f.balls[1]) },
  { id: 'bang-bi-bang', cat: 'bang', kind: 9, balls: { 0: [-1.2, 0.8], 1: [0.6, 1.68] }, hide: { ids: [6, 7] }, kick: [15, 60], want: (f) => f.before === 'T' && f.after[0] === 'T' && alone(f) && safe(f.balls[1]) },

  { id: 'bang-truoc-keo', cat: 'bang', kind: 9, balls: { 0: [-0.8, 0.2], 1: [0.6, -1.3] }, hide: { ids: [5, 7] }, kick: [-80, -20], b: [-0.45, -0.35], want: (f) => f.rb === 1 && f.th > 0.5 && f.cd > 0.2 && f.b < -0.25 && alone(f) && safe(f.balls[1]) },
  { id: 'hai-bang-truoc-tach', cat: 'bang', kind: 9, aim: 'kho', balls: { 0: [0.8, 0.8], 9: [2.6, 1.4] }, kick: [-70, 20], want: (f) => f.rb === 2 && f.dist > 1.3 && safe(f.balls[9]) },

  // ---------- 8 bi ----------
  { id: 'nap-sau-bi-minh', cat: 'tam', kind: 8, suit: 'solid', balls: { 0: [-1.4, 0.3], 2: [0.0, 0.8], 11: [2.4, 0.4], 14: [2.8, -0.6], 8: [-2.4, -1.0] }, hide: { ids: [5, 6], from: 11 }, first: 2, want: (f) => f.id === 2 && alone(f) },
  { id: 'nap-sau-bi-8', cat: 'tam', kind: 8, suit: 'solid', balls: { 0: [-0.6, -0.7], 3: [0.8, -1.1], 6: [-2.0, 1.2], 12: [2.9, 1.0] }, hide: { ids: [8], from: 12 }, first: 3, want: (f) => f.id === 3 && alone(f) },
  { id: 'chan-mieng-lo', cat: 'tam', kind: 8, suit: 'solid', aim: 'kho', balls: { 0: [0.8, -0.2], 4: [2.6, 0.6], 13: [3.3, 1.2], 8: [-1.6, 0.8], 1: [-2.6, -1.0] }, first: 4, want: (f) => near(f.balls[4], 4, 2, 0.8) && f.balls[4].active && f.moved.length <= 2 },
  { id: 'an-roi-nap', cat: 'tam', kind: 8, easy: true, dense: true, suit: 'solid', balls: { 0: [1.4, 0.2], 2: [3.0, 1.2], 6: [-1.8, 0.6], 10: [0.2, -1.2] }, hide: { ids: [8, 5], from: 10 }, first: 2, want: (f) => !f.balls[2].active && only(f, 2) && f.moved.length === 0 },
  { id: 'doi-thu-con-bi-8', cat: 'tam', kind: 8, suit: 'solid', balls: { 0: [-1.0, 0.2], 3: [0.8, 0.8], 7: [-2.4, -1.2], 8: [3.0, -0.6] }, hide: { ids: [5], from: 8 }, first: 3, want: (f) => alone(f) && f.rc >= 1 },
  { id: 'nap-sau-cum', cat: 'tam', kind: 8, suit: 'stripe', balls: { 0: [-1.6, -0.6], 9: [0.2, -1.0], 2: [2.6, 1.1], 6: [3.0, 0.2] }, hide: { ids: [12, 8, 13], step: 1.02, from: 6, gap: [0.1, 0.25] }, first: 9, want: (f) => alone(f) },
  { id: 'khoa-bi-doi-thu', cat: 'tam', kind: 8, suit: 'solid', aim: 'kho', balls: { 0: [-1.2, 0.6], 1: [0.4, 0.4], 11: [1.8, 0.5], 8: [-2.6, -0.9], 4: [-3.0, 0.8] }, first: 1, rounds: 12, want: (f) => f.moved.includes(11) && Math.hypot(f.balls[1].x - f.balls[11].x, f.balls[1].y - f.balls[11].y) < 0.12 },
  { id: 'gai-hang', cat: 'tam', kind: 8, suit: 'solid', balls: { 0: [-0.8, 0.0], 3: [0.8, 1.0], 8: [-2.2, 0.8], 10: [-1.4, -1.4] }, hide: { ids: [6, 5], from: 10 }, first: 3, want: (f) => f.balls[3].active && atPocket(f.balls[3], 0.65) && alone(f) },

  { id: 'con-bi-8-chua-an', cat: 'tam', kind: 8, suit: 'solid', aim: 'kho', balls: { 0: [-1.0, -0.4], 8: [0.6, 0.6], 11: [1.6, -2], 14: [4, 0.4] }, first: 8, want: (f) => only(f, 8) && f.moved.length === 1 && safe(f.balls[8]) },

  // ---------- Cuối ván ----------
  { id: 'hai-bi-cuoi', cat: 'cuoi', kind: 9, balls: { 0: [-1.0, -0.5], 8: [0.8, -0.8] }, hide: { ids: [9] }, want: (f) => alone(f) && f.rc === 1 && safe(f.balls[8]) },
  { id: 'ba-bi-cuoi-10', cat: 'cuoi', kind: 10, balls: { 0: [0.4, 0.9], 8: [2.2, 0.6] }, hide: { ids: [9, 10], step: 1.6 }, want: (f) => alone(f) && f.rc >= 1 && f.ro >= 1 && safe(f.balls[8]) },
  { id: 'bi-dich-sat-lo', cat: 'cuoi', kind: 9, balls: { 0: [1.0, -1.0], 7: [3.5, -1.5] }, hide: { ids: [8, 9] }, want: (f) => alone(f) && !atPocket(f.balls[7], 0.8) },
  { id: 'don-bi-ve-vach', cat: 'cuoi', kind: 9, balls: { 0: [2.6, -0.2], 7: [1.6, 0.8] }, hide: { ids: [8, 9] }, want: (f) => alone(f) && X(f.balls[7]) < -0.6 && safe(f.balls[7]) },
];

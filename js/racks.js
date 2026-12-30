// Rack layouts around the foot spot. Ball ordering follows common tournament practice:
// apex ball (1) on the spot, key ball (8 / 9 / 10) in the middle of the pack.
import { R, TABLE } from './physics.js';

export const FOOT_SPOT = { x: TABLE.hx / 2, y: 0 };
export const HEAD_STRING_X = -TABLE.hx / 2; // the kitchen is everything behind this line

const DIAMOND = 0.125; // m from the cushion nose to the diamonds (table.js)
/**
 * Half width of the break box. Lines from the first and third diamond of the head rail to the foot spot cut the head
 * string at its two front corners; from there the sides run straight back to the head cushion. That is how it is marked
 * for 9-ball events (World Nineball Tour); the WPA rules name no size.
 */
export const BREAK_BOX_Y = ((TABLE.hy / 2) * (FOOT_SPOT.x - HEAD_STRING_X)) / (FOOT_SPOT.x + TABLE.hx + DIAMOND);

const LINE = 0.001; // m: a ball whose centre is over the head string is not behind it (WPA 2.13, 3.10)
/** Where the cue ball waits for a break: the head spot, just behind the line. */
export const BREAK_SPOT = { x: HEAD_STRING_X - LINE, y: 0 };

/** Where the cue ball may be put down: the limits for its centre. 'box' = break box, 'kitchen', or the whole table. */
export function zoneLimits(zone) {
  const behind = zone === 'box' || zone === 'kitchen';
  return { xmin: -TABLE.hx + R, xmax: behind ? HEAD_STRING_X - LINE : TABLE.hx - R, ymax: zone === 'box' ? BREAK_BOX_Y : TABLE.hy - R };
}

export function inZone(zone, x, y, slack = 1e-6) {
  const { xmin, xmax, ymax } = zoneLimits(zone);
  return x >= xmin - slack && x <= xmax + slack && Math.abs(y) <= ymax + slack;
}

/**
 * The high 9-ball rack is broken from the box, every other rack from anywhere behind the head string. The box belongs to
 * the World Nineball Tour; the WPA lets every break start anywhere behind the line (5.3), so a match may leave it out.
 */
export const breakZone = (rack) => (rack === '9high' ? 'box' : 'kitchen');

/**
 * The free spot in the zone closest to (x, y): a ball dragged past the edge slides along it, one dragged over another
 * ball goes round. `balls`: the others on the table. Null when there is no room near there.
 */
export function nearestFree(zone, x, y, balls) {
  const { xmin, xmax, ymax } = zoneLimits(zone);
  const clear = (p) => balls.every((b) => Math.hypot(b.x - p.x, b.y - p.y) >= 2 * R - 1e-9);
  const inside = (px, py) => ({ x: Math.max(xmin, Math.min(xmax, px)), y: Math.max(-ymax, Math.min(ymax, py)) });
  const want = inside(x, y);
  if (clear(want)) return want;
  // Otherwise it touches one ball, or one ball and the edge or another ball: look round each in fine steps.
  let best = null;
  for (const b of balls) {
    if (Math.hypot(b.x - want.x, b.y - want.y) > 8 * R) continue;
    for (let i = 0; i < 180; i++) {
      const t = (i * Math.PI) / 90;
      const p = { x: b.x + 2 * R * Math.cos(t), y: b.y + 2 * R * Math.sin(t) };
      const d = Math.hypot(p.x - want.x, p.y - want.y);
      if (best && d >= best.d) continue;
      if (inside(p.x, p.y).x === p.x && inside(p.x, p.y).y === p.y && clear(p)) best = { ...p, d };
    }
  }
  return best && { x: best.x, y: best.y };
}

const GAP = 2 * R; // frozen rack: every ball touches its neighbours
const ROW = (GAP * Math.sqrt(3)) / 2;

export const RACK_KINDS = {
  '15': '15 bi (trơn/sọc)',
  '9low': '9 bi xếp thấp',
  '9high': '9 bi xếp cao',
  '10': '10 bi',
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Slots of a pack: rows[i] balls in row i, rows spaced by ROW towards the foot rail. */
function slots(rows, originX) {
  const out = [];
  rows.forEach((n, r) => {
    for (let c = 0; c < n; c++) out.push({ x: originX + r * ROW, y: (c - (n - 1) / 2) * GAP, row: r, col: c, n });
  });
  return out;
}

/**
 * @param kind '15' | '9low' | '9high' | '10'
 * 9high: centre ball (9) on the foot spot (WPA 5.2). 9low: apex ball on the foot spot, as it was before.
 * Only the balls the rules name have a place of their own, the others are random (WPA 4.2, 6.2, Regulations 15).
 * @returns [{id, x, y}] without the cue ball
 */
export function buildRack(kind, seed = Date.now()) {
  const rand = rng(seed);
  let sl;
  const ids = new Array();

  if (kind === '15') {
    sl = slots([1, 2, 3, 4, 5], FOOT_SPOT.x);
    const solid = 1 + Math.floor(rand() * 7); // 1..7
    const stripe = 9 + Math.floor(rand() * 7); // 9..15
    const corners = rand() < 0.5 ? [solid, stripe] : [stripe, solid];
    const rest = shuffle(
      [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].filter((i) => i !== solid && i !== stripe),
      rand
    );
    sl.forEach((s) => {
      if (s.row === 2 && s.col === 1) ids.push(8);
      else if (s.row === 4 && s.col === 0) ids.push(corners[0]);
      else if (s.row === 4 && s.col === 4) ids.push(corners[1]);
      else ids.push(rest.pop());
    });
  } else if (kind === '9low' || kind === '9high') {
    const originX = kind === '9low' ? FOOT_SPOT.x : FOOT_SPOT.x - 2 * ROW;
    sl = slots([1, 2, 3, 2, 1], originX);
    const rest = shuffle([2, 3, 4, 5, 6, 7, 8], rand);
    sl.forEach((s) => {
      if (s.row === 0) ids.push(1);
      else if (s.row === 2 && s.col === 1) ids.push(9);
      else ids.push(rest.pop());
    });
  } else if (kind === '10') {
    sl = slots([1, 2, 3, 4], FOOT_SPOT.x);
    const rest = shuffle([2, 3, 4, 5, 6, 7, 8, 9], rand);
    sl.forEach((s) => {
      if (s.row === 0) ids.push(1);
      else if (s.row === 2 && s.col === 1) ids.push(10);
      else ids.push(rest.pop());
    });
  } else {
    throw new Error(`unknown rack ${kind}`);
  }
  return sl.map((s, i) => ({ id: ids[i], x: s.x, y: s.y }));
}

export const HEAD_SPOT = { x: -TABLE.hx / 2, y: 0 };

const APART = 0.001; // m: a spotted ball may touch object balls, but not the cue ball
/**
 * Where a ball is spotted (WPA 1.5): on the long string, on the foot spot or as close behind it as can be, touching the
 * ball that is in the way. With no room down to the foot rail, as close in front of the spot as can be.
 */
export function spotPosition(occupied) {
  const reach = (b) => 2 * R + (b.id === 0 ? APART : 0);
  const free = (x) => Math.abs(x) <= TABLE.hx - R && occupied.every((b) => Math.hypot(b.x - x, b.y) >= reach(b) - 1e-9);
  const spots = [FOOT_SPOT.x, ...occupied.filter((b) => Math.abs(b.y) < reach(b)).flatMap((b) => {
    const along = Math.sqrt(reach(b) ** 2 - b.y ** 2);
    return [b.x - along, b.x + along];
  })].filter(free);
  const behind = spots.filter((x) => x >= FOOT_SPOT.x);
  return { x: behind.length ? Math.min(...behind) : spots.length ? Math.max(...spots) : FOOT_SPOT.x, y: 0 };
}

/**
 * With the cue ball in hand behind the head string and every ball that may be hit behind it too, the shooter may have
 * the one nearest the line spotted (WPA 1.6). @returns that ball's id, or null. A ball on the line can be played.
 */
export function spotOnRequest(balls, legal) {
  const on = balls.filter((b) => b.active && legal.includes(b.id));
  if (!on.length || on.some((b) => b.x >= HEAD_STRING_X)) return null;
  return on.reduce((near, b) => (b.x > near.x ? b : near)).id;
}

/** Which rack these balls stand in, or null. */
export function rackKindOf(balls) {
  const on = balls.filter((b) => b.active !== false && b.id !== 0);
  return Object.keys(RACK_KINDS).find((kind) => {
    const slots = buildRack(kind, 1);
    const one = (list) => list.find((b) => b.id === 1);
    return slots.length === on.length && (kind === '15' || Math.abs((one(on)?.x ?? 9) - one(slots).x) < 0.002) // elsewhere the 1 leads
      && slots.every((s) => on.some((b) => Math.hypot(b.x - s.x, b.y - s.y) < 0.002));
  }) ?? null;
}

const FRAME = 0.01; // m from the balls to the line: about the thickness of a rack (no document gives a number)
/** The line round a rack: the balls' outline, moved out by the rack's thickness. Closed; { x, y } on the table. */
export function rackOutline(kind) {
  const slots = buildRack(kind, 1);
  const left = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const sorted = [...slots].sort((p, q) => p.x - q.x || p.y - q.y);
  const half = (list) => list.reduce((hull, p) => {
    while (hull.length > 1 && left(hull.at(-2), hull.at(-1), p) <= 1e-9) hull.pop();
    return [...hull, p];
  }, []);
  const hull = [...half(sorted).slice(0, -1), ...half([...sorted].reverse()).slice(0, -1)]; // corners, counterclockwise
  const facing = (p, q) => Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2; // outwards from the side p to q
  return hull.flatMap((c, i) => {
    const from = facing(hull.at(i - 1), c);
    const turn = (facing(c, hull[(i + 1) % hull.length]) - from + 4 * Math.PI) % (2 * Math.PI);
    return Array.from({ length: 9 }, (_, k) => {
      const t = from + (turn * k) / 8;
      return { x: c.x + (R + FRAME) * Math.cos(t), y: c.y + (R + FRAME) * Math.sin(t) };
    });
  });
}

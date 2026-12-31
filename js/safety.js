// Safety play ("chạy đạn"): what a shot leaves the other player. Geometry and event log only, so the page, the tool that
// works out the model shots and the tests all judge the same way.
import { R, TABLE, KNUCKLES, KNUCKLE_R } from './physics.js';
import { groupOf, readShot, touchingCue, watchShot } from './rules.js';
import { cueElevation } from './player/cue-pose.js';
import { clearWay, lanes, lineUp, onBed } from './rival/see.js';
import { LEVELS } from './rival/levels.js';

const D = 2 * R;
const DEG = Math.PI / 180;
const SQUIRT = 0.097; // as in rival/think.js: rad the cue ball turns away for a tip one radius off to the side
const { aim, stroke, tip } = LEVELS.good;
/** How true the player hits who is thought to come to the table next: the computer's "Khá". */
const SIGMA = Math.hypot(aim, stroke, (tip / R) * SQUIRT);
const FLAT = 5 * DEG; // a cue may lie this steep without the shot getting harder
const STEEP = 10 * DEG; // and from there every 10 degrees more double the error (assumed)

/** A pot the next player makes less often than this is a hard one. */
export const HARD = 0.25;

/** The balls the next player may hit first. `group` is that player's own, in 8-ball. */
export function targetsOf(kind, group, balls) {
  const ids = balls.filter((b) => b.active && b.id !== 0).map((b) => b.id).sort((a, b) => a - b);
  if (kind !== 8) return ids.slice(0, 1);
  const own = ids.filter((id) => groupOf(id) === group);
  return own.length ? own : ids.filter((id) => id === 8);
}
export const otherGroup = (group) => (group === 'solid' ? 'stripe' : 'solid');

/** From inside a pocket's jaws the ends of the cushions are in the way as well. */
function pastJaws(p, q) {
  if (onBed(p, 1e-4)) return true;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const l2 = dx * dx + dy * dy || 1e-12;
  return KNUCKLES.every((k) => {
    const s = Math.max(0, Math.min(1, ((k.x - p.x) * dx + (k.y - p.y) * dy) / l2));
    return Math.hypot(k.x - p.x - s * dx, k.y - p.y - s * dy) >= R + KNUCKLE_R - 1e-4;
  });
}

const SAMPLES = 60;
/** Share (0-1) of the ball's width that the cue ball can be sent into on a straight line. 0 = "đui". */
export function seenShare(balls, cue, ball) {
  const d = Math.hypot(ball.x - cue.x, ball.y - cue.y);
  const [ux, uy] = [(ball.x - cue.x) / d, (ball.y - cue.y) / d];
  let free = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const k = 0.995 * ((2 * i) / SAMPLES - 1);
    const back = D * Math.sqrt(1 - k * k);
    const p = { x: ball.x - ux * back - uy * k * D, y: ball.y - uy * back + ux * k * D };
    if (onBed(p, 0.004) && pastJaws(cue, p) && clearWay(balls, cue, p, [0, ball.id])) free++;
  }
  return free / (SAMPLES + 1);
}

/** The best straight pot at `ball`: { chance, cut, pocket, d }, chance 0 when there is none. */
function bestPot(balls, cue, ball) {
  let best = { chance: 0, cut: null, pocket: null };
  for (const lane of lanes(balls, ball)) {
    const flat = lineUp(balls, cue, ball, lane, SIGMA);
    if (!flat || flat.chance <= best.chance || !pastJaws(cue, lane.ghost)) continue;
    const lies = cueElevation(cue, flat.angle, { balls });
    const wild = 2 ** (Math.max(0, lies - FLAT) / STEEP);
    const seen = wild > 1 ? lineUp(balls, cue, ball, lane, SIGMA * wild) : flat;
    if (seen.chance > best.chance) best = { chance: seen.chance, cut: seen.cut, pocket: lane.pocket };
  }
  return best;
}

export const gapToRail = (b) => Math.max(0, Math.min(TABLE.hx - R - Math.abs(b.x), TABLE.hy - R - Math.abs(b.y)));

/**
 * What the next player finds: { level: 'dui' | 'kho' | 'de', chance, best, targets: [{ id, seen, chance, cut, d }] }.
 * `best` is the target that is easiest to pot, or else the one seen most of.
 */
export function readLeave(balls, legal) {
  const cue = balls.find((b) => b.id === 0);
  const targets = legal.map((id) => {
    const ball = balls.find((b) => b.id === id);
    const seen = seenShare(balls, cue, ball);
    return { id, seen, d: Math.hypot(ball.x - cue.x, ball.y - cue.y), ...(seen > 0 ? bestPot(balls, cue, ball) : { chance: 0, cut: null, pocket: null }) };
  });
  const best = targets.reduce((p, q) => (q.chance > p.chance || (q.chance === p.chance && q.seen > p.seen) ? q : p), targets[0]);
  const chance = best?.chance ?? 0;
  return { level: targets.every((t) => t.seen === 0) ? 'dui' : chance < HARD ? 'kho' : 'de', chance, best, targets, rail: gapToRail(cue) };
}

const pct = (v) => `${Math.max(1, Math.round(100 * v))}%`;
const names = (ids) => ids.join(', ');

/** Why the leave is as hard or as easy as it is, in the player's words. */
export function describeLeave({ level, best, targets, rail }) {
  const who = targets.length === 1 ? `bi ${targets[0].id}` : 'bi nào của mình';
  if (level === 'dui') return targets.length === 1 ? `Đui: bi cái không có đường thẳng tới ${who}` : `Đui: bi cái không có đường thẳng tới bi ${names(targets.map((t) => t.id))}`;
  const why = [];
  if (best.seen < 0.85) why.push(`chỉ thấy ${pct(best.seen)} bi ${best.id}`);
  if (best.d > 1.2) why.push(`cách bi ${best.id} ${best.d.toFixed(1).replace('.', ',')} m`);
  if (rail < 0.012) why.push('bi cái sát băng');
  if (level === 'kho' && best.chance > 0 && best.cut > 50 * DEG) why.push(`phải cắt ${Math.round(best.cut / DEG)}°`);
  const tail = why.length ? ` (${why.join(', ')})` : '';
  if (level === 'kho') return best.chance > 0.005 ? `Khó: đối thủ cỡ khá ăn được khoảng ${pct(best.chance)}${tail}` : `Khó: đối thủ không có đường ăn bi nào${tail}`;
  return `Còn dễ: đối thủ cỡ khá ăn bi ${best.id} được khoảng ${pct(best.chance)}`;
}

/**
 * Judge a safety that has been played.
 * @param game { kind: 8 | 9 | 10, group } of the player who shot; `legal`: what they had to hit first
 * @param events engine events  @param balls at rest  @param touching, past as for readShot
 * @returns { level: 'dui' | 'kho' | 'de' | 'loi', pass, checks: [{ key, ok, text }], leave }
 */
export function judgeSafety(game, events, balls, { legal, touching = [] }) {
  const report = readShot(events, { legal, touching });
  const checks = [];
  const add = (key, ok, text) => checks.push({ key, ok, text });
  const hit = report.firstContact;
  const want = game.kind === 8 && legal.length > 1 ? `bi của mình (${names(legal)})` : `bi ${legal[0]}`;
  const flew = report.off.length > 0;
  let foul = true;
  if (hit === null) add('legal', false, 'Lỗi: bi cái không chạm bi nào');
  else if (!legal.includes(hit)) add('legal', false, `Lỗi: phải chạm ${want} trước, đã chạm bi ${hit}`);
  else if (report.scratch) add('legal', false, 'Lỗi: bi cái rơi lỗ');
  else if (flew) add('legal', false, 'Lỗi: có bi bay khỏi bàn');
  else if (report.doubleHit) add('legal', false, 'Lỗi: đầu cơ chạm bi cái hai lần');
  else if (!report.railAfterContact && !report.pocketed.length) add('legal', false, 'Lỗi: sau khi chạm bi, không bi nào tới băng');
  else {
    foul = false;
    add('legal', true, `Hợp lệ: chạm bi ${hit}, ${report.railAfterContact ? 'có bi tới băng' : 'có bi vào lỗ'}`);
  }
  if (foul) return { level: 'loi', pass: false, checks: [...checks, { key: 'hand', ok: false, text: 'Đối thủ được cầm bi, đặt ở đâu cũng được' }], leave: null };

  // In 8-ball a safety is called, and the turn passes whatever drops. In rotation the shooter stays at the table.
  const down = report.pocketed.map((p) => p.id);
  if (down.length && (game.kind !== 8 || down.includes(8))) {
    add('stay', false, game.kind === 8 ? 'Bi 8 vào lỗ: thua ván' : `Bi ${names(down)} vào lỗ: vẫn là lượt bạn, chưa phải chạy đạn`);
    return { level: 'loi', pass: false, checks, leave: null };
  }
  const leave = readLeave(balls, targetsOf(game.kind, game.group && otherGroup(game.group), balls));
  add('leave', leave.level !== 'de', describeLeave(leave));
  return { level: leave.level, pass: leave.level !== 'de', checks, leave };
}

export { touchingCue, watchShot };

/**
 * The straight ways from the cue ball to both edges and the middle of a ball: [{ to: {x, y}, free }]. One that is blocked
 * ends at the ball in its way.
 */
export function sightLines(balls, id) {
  const cue = balls.find((b) => b.id === 0);
  const ball = balls.find((b) => b.id === id);
  const d = Math.hypot(ball.x - cue.x, ball.y - cue.y);
  const [ux, uy] = [(ball.x - cue.x) / d, (ball.y - cue.y) / d];
  return [-0.97, 0, 0.97].map((k) => {
    const back = D * Math.sqrt(1 - k * k);
    const p = { x: ball.x - ux * back - uy * k * D, y: ball.y - uy * back + ux * k * D };
    const [dx, dy] = [p.x - cue.x, p.y - cue.y];
    const l = Math.hypot(dx, dy) || 1e-9;
    let stop = 1;
    for (const b of balls) {
      if (!b.active || b.id === 0 || b.id === id) continue;
      const along = ((b.x - cue.x) * dx + (b.y - cue.y) * dy) / l;
      const off = Math.abs(((b.x - cue.x) * dy - (b.y - cue.y) * dx) / l);
      if (off < D && along > 0 && along < l + R) stop = Math.min(stop, Math.max(0, along - Math.sqrt(Math.max(0, D * D - off * off)) * 0.5) / l);
    }
    if (stop === 1 && !pastJaws(cue, p)) stop = 0.35;
    return { to: { x: cue.x + dx * stop, y: cue.y + dy * stop }, free: stop === 1 };
  });
}

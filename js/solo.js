// Games for one player, scored so that progress can be seen: a race against the ghost, and the Q-Skills test.
// Pure logic with the same face as a match in rules.js (legalFirst, needsCall, endShot...), plus
//   rows()      what the two halves of the scoreboard show: [{ name, line, pots }]
//   save(), restore(memory)   as in rules.js, for a shot that is played again
//   rackOver    { title, text } once the rack is finished; nextRack() then goes on, unless `winner` is set
import { createGame, memoryOf, KINDS } from './rules.js';
import { browserStorage } from './site/progress.js';


/**
 * The ghost never misses. The player breaks and takes ball in hand, whatever the break did; from there any miss or
 * foul gives the ghost the rack.
 * @param threeBall a 9 that drops on a break short of three balls is spotted instead of winning, as in a match
 */
export function createGhost({ kind, race = 5, zone = 'kitchen', threeBall = false }) {
  const score = [0, 0];
  const g = { solo: 'ghost', race, score, winner: null, rackOver: null };
  let rack;

  const deal = () => {
    rack = createGame({ kind, players: ['Bạn', 'Bóng ma'], zone, threeBall });
    g.rackOver = null;
  };
  deal();
  // Everything about the rack in play is the rack's own business; only what ends it is not.
  for (const key of ['kind', 'maxBall', 'players', 'current', 'isBreak', 'ballInHand', 'zone', 'message']) Object.defineProperty(g, key, { enumerable: true, get: () => rack[key] });
  g.legalFirst = () => rack.legalFirst();
  g.needsCall = () => rack.needsCall();
  g.mayPlaySafe = () => rack.mayPlaySafe();
  g.mustCall = () => rack.mustCall();
  g.canPushOut = () => false;
  g.rows = () => [
    { name: 'Bạn', line: `${score[0]} / ${race}`, pots: rack.players[0].pocketed },
    { name: 'Bóng ma', line: `${score[1]} / ${race}`, pots: [] },
  ];

  function endRack(mine, why) {
    score[mine ? 0 : 1]++;
    if (score[mine ? 0 : 1] >= race) g.winner = mine ? 0 : 1;
    const text = `Tỉ số ${score[0]}–${score[1]}, chạm ${race}. ${why}`;
    g.rackOver = { title: g.winner === null ? (mine ? 'Bạn thắng ván này' : 'Bóng ma thắng ván này') : mine ? 'Bạn thắng bóng ma!' : 'Bóng ma thắng', text };
    rack.message = g.rackOver.title;
  }

  g.endShot = (report) => {
    if (g.winner !== null || g.rackOver) return null;
    const wasBreak = rack.isBreak;
    const res = rack.endShot({ ...report, pushOut: false });
    const respot = res.respot ?? [];
    if (rack.winner === 0) endRack(true, KINDS[kind] === '8-ball' ? 'Bạn dọn hết bàn.' : `Bi ${kind} đã vào lỗ.`);
    else if (wasBreak) {
      Object.assign(rack, { current: 0, isBreak: false, ballInHand: true, zone: 'table', mayPushOut: false, pendingRerack: false, pendingHandBack: false });
      rack.players[0].fouls = 0;
      rack.message = 'Cầm bi, đặt ở đâu cũng được. Trượt hoặc lỗi là mất ván.';
    } else if (rack.current !== 0 || rack.winner === 1 || res.foul.length) endRack(false, res.foul.length ? `Lỗi: ${res.foul.join(', ')}.` : 'Bạn đánh trượt.');
    return { foul: res.foul, respot, zone: 'table', message: rack.message };
  };

  g.nextRack = deal;
  g.save = () => ({ score: [...score], winner: g.winner, rackOver: g.rackOver, rack: rack.save() });
  g.restore = (memory) => {
    score.splice(0, 2, ...memory.score);
    Object.assign(g, { winner: memory.winner, rackOver: memory.rackOver });
    rack.restore(memory.rack);
  };
  return g;
}

export const INNINGS = 10;
const ROTATION = 5; // the last five balls go in order and count double
/** Upper end of each band of the Q-Skills rating, for ten innings. */
export const BANDS = [[30, 'Giải trí'], [60, 'Trung bình'], [90, 'Khá'], [120, 'Cận chuyên nghiệp'], [160, 'Bán chuyên'], [180, 'Chuyên nghiệp'], [200, 'Chuyên nghiệp hàng đầu']];
export const bandOf = (points) => BANDS.find(([top]) => points <= top)[1];

/**
 * Q-Skills, Allen Hopkins' test: ten innings with fifteen balls, 200 points at most. After an open break any ball may
 * be called, for one point; the last five go in rotation for two. A miss ends the inning.
 * @param best highest total so far, or null
 * `retaken` is set by the caller once a shot has been played again: the total then says nothing and is not kept.
 */
export function createQSkills({ best = null } = {}) {
  const g = {
    solo: 'qskills', kind: 'q', maxBall: 15, current: 0, winner: null, rackOver: null, retaken: false,
    players: [{ name: 'Bạn', group: null, pocketed: [], fouls: 0 }],
    inning: 1, points: 0, total: 0, onTable: new Set(), fresh: false,
  };
  const deal = () => {
    g.onTable.clear();
    for (let i = 1; i <= 15; i++) g.onTable.add(i);
    g.players[0].pocketed = [];
    Object.assign(g, { isBreak: true, ballInHand: false, zone: 'kitchen', fresh: false, rackOver: null });
    g.message = `Lượt ${g.inning}/${INNINGS}: phá bi từ chấm đầu bàn.`;
  };
  deal();

  const lowest = () => Math.min(...g.onTable);
  const inRotation = () => g.onTable.size <= ROTATION;
  g.legalFirst = () => (inRotation() ? [lowest()] : [...g.onTable].sort((a, b) => a - b));
  /** The one ball that has to be called, when there is no choice. */
  g.mustCall = () => (inRotation() ? lowest() : null);
  g.needsCall = () => !g.isBreak;
  g.callsAll = true; // the test has every shot called, obvious or not
  g.canPushOut = () => false;
  /** After the break the cue ball may be moved behind the head string, for a point. */
  g.canMoveCue = () => g.fresh && !g.ballInHand;
  g.moveCue = () => {
    if (!g.canMoveCue()) return;
    g.points--;
    Object.assign(g, { ballInHand: true, zone: 'kitchen', message: 'Trừ 1 điểm: đặt bi cái sau vạch đầu bàn.' });
  };
  g.rows = () => [
    { name: `Lượt ${g.inning}/${INNINGS}`, line: `${g.points} điểm`, pots: g.players[0].pocketed },
    { name: 'Tổng', line: `${g.total + g.points} điểm`, pots: [] },
  ];

  const pot = (ids, worth) => {
    for (const id of ids) g.onTable.delete(id);
    g.players[0].pocketed.push(...ids);
    g.points += worth * ids.length;
  };

  function endInning(why) {
    g.total += g.points;
    const last = g.inning === INNINGS;
    const record = last && !g.retaken && (best === null || g.total > best);
    g.rackOver = {
      title: last ? `${g.total} điểm: ${bandOf(g.total)}` : `Lượt ${g.inning}: ${g.points} điểm`,
      text: last ? `${why} ${g.retaken ? 'Có đánh lại nên không lưu điểm.' : record ? 'Điểm cao nhất của bạn.' : `Cao nhất: ${best}.`}` : `${why} Tổng ${g.total} điểm.`,
    };
    if (last) g.winner = 0;
    else g.inning++;
    g.points = 0;
    g.message = g.rackOver.title;
  }

  function endBreak(report, ids) {
    if (report.firstContact === null) {
      g.points--;
      deal();
      g.message = 'Không chạm khung bi: trừ 1 điểm, phá lại.';
      return { foul: ['Không chạm khung bi'], respot: [], rerack: true, message: g.message };
    }
    const flew = report.off.includes(0);
    g.isBreak = false;
    g.fresh = true;
    if (report.scratch || flew || report.doubleHit) {
      pot(ids, 0);
      g.points -= flew ? 2 : 1;
      Object.assign(g, { ballInHand: true, zone: 'kitchen', message: `${report.scratch || flew ? 'Mất bi cái' : 'Chạm bi cái hai lần'} khi phá: trừ ${flew ? 2 : 1} điểm, đặt bi cái sau vạch đầu bàn.` });
    } else {
      pot(ids, 1);
      g.message = `${ids.length ? `Ăn ${ids.length} bi khi phá. ` : ''}Gọi bi và lỗ rồi đánh.`;
    }
    return { foul: [], respot: [], zone: 'kitchen', message: g.message };
  }

  g.endShot = (report) => {
    if (g.winner !== null || g.rackOver) return null;
    const ids = report.pocketed.map((p) => p.id);
    let res;
    if (g.isBreak) res = endBreak(report, ids);
    else {
      const { call } = report;
      const called = call && report.pocketed.some((p) => p.id === call.ball && p.pocket === call.pocket) && (g.mustCall() ?? call.ball) === call.ball;
      const clean = !report.scratch && !report.off.length && !report.doubleHit && g.legalFirst().includes(report.firstContact);
      g.fresh = false;
      g.ballInHand = false;
      if (called && clean) {
        pot(ids, inRotation() ? 2 : 1);
        g.message = inRotation() && g.onTable.size ? `Vòng cuối: gọi bi ${lowest()}, 2 điểm.` : 'Vào! Đánh tiếp.';
      } else endInning(!clean ? 'Lỗi.' : ids.length ? 'Không đúng bi hoặc lỗ đã gọi.' : 'Trượt.');
      res = { foul: [], respot: [], message: g.message };
    }
    for (const id of report.off) if (id !== 0) { g.onTable.add(id); res.respot.push(id); }
    if (!g.rackOver && !res.rerack && g.onTable.size === 0) endInning('Dọn sạch bàn.');
    res.message = g.message;
    return res;
  };

  g.nextRack = deal;
  g.save = () => memoryOf(g);
  g.restore = (memory) => { Object.assign(g, structuredClone(memory)); };
  return g;
}

const BEST_KEY = 'billiards.qskills';
/** Totals of finished tests, oldest first. A browser without storage simply remembers nothing. */
export function loadScores(storage = browserStorage()) {
  try {
    const list = JSON.parse(storage.getItem(BEST_KEY));
    return Array.isArray(list) ? list.filter((n) => Number.isFinite(n) && n <= 200) : [];
  } catch { return []; }
}
export function saveScore(total, storage = browserStorage()) {
  try { storage.setItem(BEST_KEY, JSON.stringify([...loadScores(storage), total].slice(-50))); } catch { /* private window */ }
}

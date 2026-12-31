// WPA-style rules for 8-ball, 9-ball and 10-ball. Pure logic: the caller measures what
// happened during the shot (see `report` and readShot) and the game decides fouls / turn / winner.
// Numbers in brackets are paragraphs of the WPA Rules of Play and Playing Regulations, effective 2026-10-21.
//
// report = {
//   firstContact: id|null,           first object ball touched by the cue ball
//   pocketed: [{id, pocket}],        object balls that dropped (cue ball excluded)
//   scratch: bool,                   cue ball pocketed
//   off: [id],                       balls (incl. cue = 0) that left the table
//   railAfterContact: bool,          any ball hit a cushion after first contact
//   railCount: number,               distinct object balls that touched a cushion (for the break)
//   past: number,                    distinct object balls potted or gone past the head string (for the break)
//   doubleHit: bool,                 see struckTwice
//   call: {ball, pocket}|null,       what was called before the shot; ball null: the one that is hit first
//   plain: {ball, pocket}|null,      the ball sent straight into a pocket: such a shot needs no call, see call.js
//   safe: bool,                      8-ball: a safety was called, the turn passes whatever drops
//   pushOut: bool,
// }
import { R, TABLE } from './physics.js';
import { HEAD_STRING_X } from './racks.js';
import { plainPot } from './call.js';

export const KINDS = { 8: '8-ball', 9: '9-ball', 10: '10-ball' };
const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
const STRIPES = [9, 10, 11, 12, 13, 14, 15];

const ZONE_TEXT = { box: 'trong break box', kitchen: 'sau vạch đầu bàn', table: 'ở đâu cũng được' };

export const groupOf = (id) => (id >= 1 && id <= 7 ? 'solid' : id >= 9 && id <= 15 ? 'stripe' : null);

const DOUBLE_HIT = 'Đầu cơ chạm bi cái hai lần';
const NO_CONTACT = 'Không chạm bi nào';
const FROZEN = 0.0001; // m: closer than this a referee calls two balls touching

/** Balls the cue ball is frozen to. */
export const touchingCue = (balls) => {
  const cue = balls.find((b) => b.id === 0);
  return !cue?.active ? [] : balls.filter((b) => b.active && b !== cue && Math.hypot(b.x - cue.x, b.y - cue.y) < 2 * R + FROZEN).map((b) => b.id);
};

/**
 * Was the shot a double hit (WPA 3.7)? Playing into a ball that touched the cue ball to begin with is allowed, though
 * the tip then pushes both: it only counts once the cue ball has met something else.
 */
export function struckTwice(events, touching = []) {
  const tip = events.findLastIndex((e) => e.type === 'tip');
  return events.slice(0, tip + 1).some((e) => (e.type === 'cushion' && e.id === 0)
    || (e.type === 'ball' && (e.a === 0 || e.b === 0) && !touching.includes(e.a === 0 ? e.b : e.a)));
}

/** The straight rails a ball is touching, as 'x' or 'y' with the side. */
const railsAt = (b) => [['x', TABLE.hx], ['y', TABLE.hy]].filter(([k, nose]) => nose - R - Math.abs(b[k]) < FROZEN).map(([k]) => `${k}${Math.sign(b[k])}`);
/** Object balls frozen to a rail: whoever plays them has to know, see watchShot. */
export const frozenToRail = (balls) => balls.filter((b) => b.active && b.id !== 0 && railsAt(b).length).map((b) => b.id);
const CLEAR = 0.001; // m from its rail at which a frozen ball has left it

/**
 * Follows a shot from the balls at rest. A ball that starts out touching a rail is not driven to that rail until it has
 * left it and comes back (WPA 2.7): such cushion events are marked `held`. `past` collects the object balls that have
 * been beyond the head string.
 */
export function watchShot(balls) {
  const held = new Map(balls.filter((b) => b.active && railsAt(b).length).map((b) => [b.id, new Set(railsAt(b))]));
  const past = new Set();
  return {
    past,
    /** After every step of the engine: `fresh` are the events of that step. */
    step(now, fresh) {
      for (const e of fresh) {
        const rails = e.type === 'cushion' && held.get(e.id);
        if (rails && railsAt(e).some((r) => rails.has(r))) e.held = true;
      }
      for (const [id, rails] of held) {
        const b = now.find((q) => q.id === id);
        for (const r of rails) if (TABLE[`h${r[0]}`] - R - Number(r.slice(1)) * b[r[0]] > CLEAR) rails.delete(r);
      }
      for (const b of now) if (b.active && b.id !== 0 && b.x < HEAD_STRING_X) past.add(b.id);
    },
  };
}

const SPLIT = 0.001; // s: of two balls hit within this time nobody can tell which came first (no document gives a number)
/**
 * The report on a shot that is over.
 * @param legal ids that may be hit first: on a split hit the legal ball counts as the first (WPA 3.2)
 * @param touching balls the cue ball was frozen to
 * @param past see watchShot
 */
export function readShot(events, { legal = null, touching = [], past = new Set(), call = null, pushOut = false, safe = false } = {}) {
  const hits = events.filter((e) => e.type === 'ball' && (e.a === 0 || e.b === 0));
  const met = (e) => (e.a === 0 ? e.b : e.a);
  const first = hits.find((e) => e.t - hits[0].t <= SPLIT && legal?.includes(met(e))) ?? hits[0];
  const tFirst = hits[0]?.t ?? Infinity;
  const rails = events.filter((e) => e.type === 'cushion' && !e.held);
  const pocketed = events.filter((e) => e.type === 'pocket' && e.id !== 0).map((e) => ({ id: e.id, pocket: e.pocket }));
  // Where the ball lay when it was hit, unless the cue ball had been over the head string and back before that
  const metAt = first && (first.a === 0 ? first.bx : first.ax);
  const crossed = events.some((e) => e.type === 'cushion' && e.id === 0 && e.t < tFirst && e.x > HEAD_STRING_X);
  return {
    behindLine: !!first && metAt < HEAD_STRING_X && !crossed,
    firstContact: first ? met(first) : null,
    pocketed,
    scratch: events.some((e) => e.type === 'pocket' && e.id === 0),
    off: events.filter((e) => e.type === 'off').map((e) => e.id),
    railAfterContact: rails.some((e) => e.t >= tFirst),
    railCount: new Set(rails.filter((e) => e.id !== 0).map((e) => e.id)).size,
    past: new Set([...past, ...pocketed.map((p) => p.id)]).size,
    call,
    plain: plainPot(events, first && met(first)),
    safe,
    pushOut,
    doubleHit: struckTwice(events, touching),
  };
}

/** The one ball 9- and 10-ball ask for: the lowest on the table (5.7, 6.9). Null in other games and between racks. */
export const rotationBall = (g) => (g && (g.kind === 9 || g.kind === 10) && g.winner === null && !g.rackOver ? g.legalFirst()[0] : null);

/** Copy of everything a game remembers; its functions stay behind. */
export const memoryOf = (g) => structuredClone(Object.fromEntries(Object.entries(g).filter(([, v]) => typeof v !== 'function')));

/**
 * @param zone where the breaker puts the cue ball: 'kitchen' (behind the head string) or 'box' (break box, 9 on the spot)
 * @param threeBall WPA Playing Regulations 16: a break must also send three object balls into pockets or past the head
 *   string, or the opponent may hand the table back
 * @param race racks that win the match; the players take turns to break (1.3)
 * @param opener who breaks the first rack: settled by a lag in a real match (1.2)
 *
 * Between two racks `rackOver` = { title, text } until nextRack().
 */
export function createGame({ kind, players = ['Người chơi 1', 'Người chơi 2'], zone = 'kitchen', threeBall = false, race = 1, opener = 0 }) {
  const maxBall = kind === 8 ? 15 : kind === 9 ? 9 : 10;
  const onTable = new Set(Array.from({ length: maxBall }, (_, i) => i + 1));
  const g = {
    kind,
    maxBall,
    players: players.map((name) => ({ name, group: null, pocketed: [], fouls: 0 })),
    race,
    score: [0, 0],
    rack: 1,
    rackOver: null,
    opener, // whose turn it is to break this rack, whoever breaks it in the end
    current: opener,
    breaker: opener,
    isBreak: true,
    ballInHand: true,
    zone, // where it may be placed: 'box', 'kitchen' or 'table'
    mayPushOut: false,
    onTable,
    winner: null,
    ending: null, // { title, text } of the rack that ended last
    dry: 0, // shots in a row in this rack without a ball down: a stalemate shows in it (1.13)
    pendingRerack: false,
    pendingHandBack: false, // the break broke the three-ball rule and the opponent has not chosen yet
    pendingPushout: null, // {pusher}
    message: '',
  };

  /** A fresh rack for `who` to break. Fouls in a row are counted within one rack (3.13). */
  function deal(who, message) {
    Object.assign(g, {
      current: who, breaker: who, isBreak: true, ballInHand: true, zone, mayPushOut: false, rackOver: null, dry: 0,
      pendingRerack: false, pendingHandBack: false, pendingPushout: null, message,
    });
    g.onTable.clear();
    for (let i = 1; i <= g.maxBall; i++) g.onTable.add(i);
    g.players.forEach((p) => Object.assign(p, { pocketed: [], group: null, fouls: 0 }));
  }
  const place = `đặt bi cái ${ZONE_TEXT[zone]}`;
  deal(opener, race > 1 ? `Ván 1: ${g.players[opener].name} phá bi, ${place}.` : `Phá bi: ${place}.`);

  const other = (i) => 1 - i;
  const remaining = () => [...g.onTable].sort((a, b) => a - b);
  const groupBalls = (grp) => (grp === 'solid' ? SOLIDS : STRIPES);
  const groupCleared = (p) => p.group && groupBalls(p.group).every((id) => !g.onTable.has(id));

  /** The next rack of the match: the other player breaks. */
  g.nextRack = () => {
    g.opener = other(g.opener);
    g.rack++;
    deal(g.opener, `Ván ${g.rack}: ${g.players[g.opener].name} phá bi, ${place}.`);
  };

  /** Nobody can go on without giving the rack away: it does not count, and the same player breaks again (1.13, 5.9). */
  g.stalemate = () => deal(g.opener, `Ván hòa vì bế tắc. ${g.players[g.opener].name} phá lại, ${place}.`);

  /** Ball ids the current player may legally touch first. */
  g.legalFirst = () => {
    if (kind !== 8) return [Math.min(...g.onTable)];
    const p = g.players[g.current];
    if (!p.group) {
      // With one group all down on an open table the shooter may claim it and play the 8 (WPA 4.4)
      const claim = [SOLIDS, STRIPES].some((grp) => grp.every((id) => !g.onTable.has(id)));
      return remaining().filter((id) => id !== 8 || claim);
    }
    if (groupCleared(p)) return [8];
    return groupBalls(p.group).filter((id) => g.onTable.has(id));
  };

  /** Calls count here: a ball that does not go straight into its pocket has to be called (1.7, 4.6, 6.5). */
  g.needsCall = () => !g.isBreak && kind !== 9;

  /** The only ball that may be called, or null when the player has a choice. */
  g.mustCall = () => { const legal = g.legalFirst(); return kind === 8 && legal.length === 1 && legal[0] === 8 ? 8 : null; };

  /** In 8-ball a safety may be called: the turn passes whatever drops (WPA 1.7, 4.6). An 8 that drops loses. 10-ball has none (6.5). */
  g.mayPlaySafe = () => kind === 8 && g.needsCall();

  /** The shot after a break without a foul, whoever plays it (WPA 5.4, 6.4), unless the three-ball rule takes it away. */
  g.canPushOut = () => kind !== 8 && g.mayPushOut && !g.pendingRerack && !g.pendingHandBack;

  function finish(res) {
    Object.assign(g, { current: res.next, ballInHand: res.ballInHand, zone: res.zone ?? 'table' });
    g.isBreak = false;
    if (res.winner !== null && res.winner !== undefined) endRack(res);
    // The referee has to tell a player on two fouls, or the next one would not cost the rack (3.13)
    else if (kind !== 8 && g.players[res.next].fouls === 2) res.message += ` ${g.players[res.next].name} đang có 2 lỗi liên tiếp, thêm lỗi nữa là thua ván.`;
    g.message = res.message;
    return res;
  }

  function endRack({ winner, why = '' }) {
    const { name } = g.players[winner];
    g.score[winner]++;
    if (g.score[winner] >= race) g.winner = winner;
    const score = race > 1 ? `Tỉ số ${g.score[0]}–${g.score[1]}, chạm ${race}.` : '';
    const next = g.winner === null ? `Ván tới ${g.players[other(g.opener)].name} phá.` : '';
    g.ending = { title: g.winner === null ? `${name} thắng ván ${g.rack}` : `${name} thắng!`, text: [why, score, next].filter(Boolean).join(' ') };
    if (g.winner === null) g.rackOver = g.ending;
  }

  /** A ball off the table is out of the rack; only the ball the game is about is ever spotted (WPA 4.7, 5.6, 6.8). */
  function dropLost(off, respot) {
    for (const id of off) {
      if (id === kind) { if (!respot.includes(id)) respot.push(id); } else g.onTable.delete(id);
    }
  }

  function endBreak(report) {
    const me = g.current;
    const foul = [];
    // The break is a shot like any other: no contact is a foul, and in 9- and 10-ball so is another ball than the 1 (3.3, 5.7, 6.9)
    if (report.firstContact === null) foul.push(NO_CONTACT);
    else if (kind !== 8 && report.firstContact !== 1) foul.push('Phải chạm bi 1 trước');
    if (report.doubleHit) foul.push(DOUBLE_HIT);
    if (report.scratch) foul.push('Bi cái xuống lỗ khi phá bi');
    if (report.off.length) foul.push('Bi nhảy khỏi bàn');
    const pocketed = report.pocketed.map((p) => p.id);
    const legal = pocketed.length > 0 || report.railCount >= 4;
    // In 8-ball the opponent has a choice after a dry break; in 9- and 10-ball it is a foul (WPA 5.3, 6.3).
    if (!legal && !foul.length && kind !== 8) foul.push('không có bi vào lỗ và chưa đủ 4 bi chạm băng');
    const short = threeBall && kind === 9 && !foul.length && report.past < 3;
    const respot = [];
    let winner = null;

    for (const id of pocketed) g.onTable.delete(id);

    if (kind === 8 && pocketed.includes(8)) { g.onTable.add(8); respot.push(8); }
    if (kind === 10 && pocketed.includes(10)) { g.onTable.add(10); respot.push(10); }
    if (kind === 9 && pocketed.includes(9) && !foul.length && !short) winner = me;
    if (kind === 9 && pocketed.includes(9) && (foul.length || short)) { g.onTable.add(9); respot.push(9); }
    dropLost(report.off, respot);

    const kept = pocketed.filter((id) => !respot.includes(id));
    g.players[me].pocketed.push(...kept);
    g.breaker = me;
    g.mayPushOut = !foul.length && legal && !short;

    if (foul.length) {
      g.players[me].fouls++;
      const where = kind === 8 ? 'kitchen' : 'table';
      const eight = kind === 8 && pocketed.includes(8);
      const dry = kind === 8 && !legal; // an illegal break as well: the opponent may have the balls racked again (WPA 4.3 d)
      g.pendingRerack = eight || dry;
      return finish({
        rerackOffer: dry,
        foul, fouler: me, next: other(me), ballInHand: true, zone: where, respot, winner,
        eightOffer: eight, // spot it and shoot, or break again (WPA 4.3 f)
        placeOffer: kind === 8 && !eight && !report.scratch && !report.off.includes(0), // shoot from here, or take the cue ball in hand (WPA 4.3 g, h)
        message: `Lỗi phá bi: ${foul.join(', ')}. ${g.players[other(me)].name} cầm bi, đặt ${ZONE_TEXT[where]}.`,
      });
    }
    if (!legal) {
      g.pendingRerack = true;
      return finish({
        foul: [], next: other(me), ballInHand: false, rerackOffer: true, respot,
        message: `Phá bi không hợp lệ (cần ≥4 bi chạm băng hoặc có bi xuống lỗ).`,
      });
    }
    if (short) {
      g.pendingHandBack = true;
      return finish({
        foul: [], next: other(me), ballInHand: false, handBackOffer: true, respot, winner,
        message: `Luật ba bi: mới có ${report.past}/3 bi vào lỗ hoặc qua vạch đầu bàn. ${g.players[other(me)].name} chọn đánh tiếp hoặc trả lượt.`,
      });
    }
    // Legal break: keep shooting if something dropped.
    const keep = pocketed.length > 0;
    const eight = kind === 8 && pocketed.includes(8);
    g.pendingRerack = eight;
    return finish({
      foul: [], next: keep ? me : other(me), ballInHand: false, respot, winner, why: winner === null ? '' : 'Bi 9 vào lỗ ngay cú phá.',
      eightOffer: eight, // the breaker may break again instead (WPA 4.3 e)
      message: keep ? `${g.players[me].name} tiếp tục đánh.` : `Đến lượt ${g.players[other(me)].name}.`,
    });
  }

  g.endShot = (report) => {
    if (g.winner !== null || g.rackOver) return null;
    g.dry = report.pocketed.length ? 0 : g.dry + 1;
    if (g.isBreak) return endBreak(report);

    const me = g.current;
    const opp = other(me);
    const P = g.players[me];
    const foul = [];
    const pocketed = report.pocketed;
    const pocketedIds = pocketed.map((p) => p.id);
    const targets = g.legalFirst();
    // An obvious shot calls itself; whatever was called goes before that
    const call = report.safe && kind === 8 ? null : report.call ? { ...report.call, ball: report.call.ball ?? report.firstContact } : report.plain ?? null;
    const unsaid = !report.call && !call && !report.safe; // whatever drops now should have been called
    const eightWasTarget = kind === 8 && targets.includes(8) && (targets.length === 1 || report.firstContact === 8);

    if (report.scratch) foul.push('Bi cái xuống lỗ');
    if (report.off.length) foul.push('Bi nhảy khỏi bàn');
    if (report.doubleHit) foul.push(DOUBLE_HIT);
    if (report.firstContact === null) foul.push(NO_CONTACT);
    else if (!targets.includes(report.firstContact)) {
      foul.push(kind === 8 ? `Chạm sai bi trước (bi ${report.firstContact})` : `Phải chạm bi ${targets[0]} trước`);
    }
    if (g.ballInHand && g.zone === 'kitchen' && report.behindLine) foul.push('Bi cái phải qua vạch đầu bàn trước khi chạm bi nằm sau vạch');
    if (!report.railAfterContact && pocketedIds.length === 0 && report.firstContact !== null) {
      foul.push('Không có bi nào chạm băng sau va chạm');
    }

    if (report.pushOut && g.canPushOut()) {
      // Push-out: only scratch, off and a double hit are fouls; the opponent may take the shot or hand it back.
      const pf = foul.filter((f) => f.startsWith('Bi cái') || f.startsWith('Bi nhảy') || f === DOUBLE_HIT);
      for (const id of pocketedIds) g.onTable.delete(id);
      const respot = [];
      if (pocketedIds.includes(kind)) { g.onTable.add(kind); respot.push(kind); }
      dropLost(report.off, respot);
      g.mayPushOut = false;
      if (pf.length) {
        P.fouls++;
        return finish({ foul: pf, fouler: me, next: opp, ballInHand: true, respot, message: `Lỗi push-out: ${pf.join(', ')}.` });
      }
      P.fouls = 0;
      g.pendingPushout = { pusher: me };
      return finish({ foul: [], next: opp, ballInHand: false, pushOutDone: true, respot, message: `${g.players[opp].name}: chơi từ thế này hoặc trả lượt.` });
    }
    g.mayPushOut = false;

    let valid = []; // pocketed balls that count
    const respot = [];
    let winner = null;
    let why = '';

    if (kind === 8) {
      const nonCue = pocketed;
      const made = !!call && call.ball !== 8 && pocketed.some((p) => p.id === call.ball && p.pocket === call.pocket);
      if (eightWasTarget && pocketedIds.includes(8)) {
        const okCall = call && call.ball === 8 && nonCue.find((p) => p.id === 8).pocket === call.pocket;
        if (!foul.length && okCall) winner = me;
        else {
          winner = opp;
          why = foul.length ? `Bi 8 vào lỗ cùng lúc phạm lỗi: ${foul.join(', ')}.` : report.safe ? 'Bi 8 vào lỗ khi xin chạy đạn.' : unsaid ? 'Bi 8 vào không phải cú thẳng mà chưa chỉ lỗ.' : 'Bi 8 vào không đúng lỗ đã chỉ.';
        }
      } else if (pocketedIds.includes(8)) {
        winner = opp;
        why = 'Bi 8 vào lỗ quá sớm.';
      }
      if (winner === null) {
        valid = nonCue.filter((p) => p.id !== 8).map((p) => p.id);
        // The called ball decides the group; whatever drops along with it does not matter (WPA 4.4)
        if (!P.group && !foul.length && made) {
          P.group = groupOf(call.ball);
          g.players[opp].group = P.group === 'solid' ? 'stripe' : 'solid';
        }
      }
      for (const id of pocketedIds) g.onTable.delete(id);
      for (const id of pocketedIds) {
        const grp = groupOf(id);
        const owner = g.players.findIndex((pl) => pl.group === grp);
        (owner >= 0 ? g.players[owner] : P).pocketed.push(id);
      }
      for (const id of report.off) if (id !== 0) g.onTable.delete(id);
      if (report.off.includes(8)) { winner = opp; why = 'Bi 8 nhảy khỏi bàn.'; }
      const keep = !foul.length && made && groupOf(call.ball) === P.group && winner === null;
      const mine = pocketedIds.some((id) => id !== 8 && (!P.group || groupOf(id) === P.group));
      return conclude({ foul, keep, winner, respot, why, note: keep || !mine || made ? '' : report.safe ? 'Xin chạy đạn nên nhường lượt. ' : missed(unsaid) });
    }

    if (kind === 9) {
      for (const id of pocketedIds) g.onTable.delete(id);
      if (pocketedIds.includes(9)) {
        if (!foul.length) winner = me;
        else { g.onTable.add(9); respot.push(9); }
      }
      dropLost(report.off, respot);
      valid = pocketedIds.filter((id) => !respot.includes(id));
      P.pocketed.push(...valid);
      return conclude({ foul, keep: !foul.length && (valid.length > 0 || winner !== null), winner, respot });
    }

    // 10-ball: ball and pocket are called, unless obvious. What drops stays down, all but the 10, which wins as the last ball only.
    const made = !foul.length && !!call && pocketed.some((p) => p.id === call.ball && p.pocket === call.pocket);
    for (const id of pocketedIds) g.onTable.delete(id);
    dropLost(report.off, respot);
    if (pocketedIds.includes(10)) {
      if (made && call.ball === 10 && targets[0] === 10) winner = me; // it was the only ball left before the shot
      else { g.onTable.add(10); respot.push(10); }
    }
    P.pocketed.push(...pocketedIds.filter((id) => !respot.includes(id)));
    const res = conclude({ foul, keep: made, winner, respot });
    if (winner === null && !foul.length && !made && pocketedIds.length) {
      // Pocketed, but not as called: the other player chooses who shoots (WPA 6.6)
      g.pendingPushout = { pusher: me };
      res.wrongPocket = true;
      res.why = missed(unsaid);
      g.message = res.message = `${res.why}${g.players[opp].name}: đánh từ thế này hoặc trả lượt.`;
    }
    return res;
  };

  /** Why a ball that dropped does not count. */
  const missed = (unsaid) => (unsaid ? 'Bi vào không phải cú thẳng mà chưa chỉ lỗ. ' : 'Bi vào không đúng như đã chỉ. ');

  function conclude({ foul, keep, winner, respot, why = '', note = '' }) {
    const me = g.current;
    const opp = other(me);
    const P = g.players[me];
    if (foul.length) {
      P.fouls++;
      if (kind !== 8 && P.fouls >= 3) { winner = opp; why = `${P.name} phạm 3 lỗi liên tiếp.`; }
    } else P.fouls = 0;
    if (winner !== null) {
      return finish({
        foul, fouler: foul.length ? me : null, next: me, ballInHand: false, respot, winner, why,
        message: `${g.players[winner].name} thắng ván!`,
      });
    }
    if (foul.length) {
      const warn = kind !== 8 && P.fouls === 2 ? ` (${P.name} đã phạm 2 lỗi liên tiếp)` : '';
      return finish({
        foul, fouler: me, next: opp, ballInHand: true, respot,
        message: `Lỗi: ${foul.join(', ')}. ${g.players[opp].name} được cầm bi.${warn}`,
      });
    }
    return finish({
      foul, next: keep ? me : opp, ballInHand: false, respot,
      message: keep ? `${P.name} tiếp tục đánh.` : `${note}Đến lượt ${g.players[opp].name}.`,
    });
  }

  /** 8-ball after a foul on the break: shoot from where the cue ball lies instead of taking it in hand. */
  g.playFromHere = () => {
    g.ballInHand = false;
    g.message = `${g.players[g.current].name} đánh từ thế này.`;
  };

  /**
   * Answer to an illegal 8-ball break, or to an 8 that dropped on the break: true = play on, false = break again.
   * @param self whoever answers breaks, instead of the player who just did
   */
  g.resolveRerack = (accept, self = false) => {
    g.pendingRerack = false;
    if (accept) {
      g.isBreak = false;
      g.message = `${g.players[g.current].name} chơi tiếp từ thế bi hiện tại.`;
      return { rerack: false };
    }
    const who = self ? g.current : g.breaker;
    deal(who, `Xếp lại. ${g.players[who].name} phá bi.`);
    return { rerack: true };
  };

  /** Opponent's answer to a break short of three balls: true = shoot, false = the breaker shoots and may push out. */
  g.resolveHandBack = (accept) => {
    g.pendingHandBack = false;
    if (accept) {
      g.message = `${g.players[g.current].name} đánh từ thế bi này, không được push-out.`;
      return;
    }
    g.current = g.breaker;
    g.mayPushOut = true;
    g.message = `${g.players[g.current].name} đánh tiếp (đối thủ trả lượt), được phép push-out.`;
  };

  /** After a push-out: true = receiver shoots, false = hand the shot back to the pusher. */
  g.resolvePushout = (takeShot) => {
    const pusher = g.pendingPushout?.pusher;
    g.pendingPushout = null;
    if (!takeShot && pusher !== undefined) {
      g.current = pusher;
      g.message = `${g.players[pusher].name} đánh tiếp (đối thủ trả lượt).`;
    } else g.message = `${g.players[g.current].name} đánh từ thế này.`;
  };

  /** The state before a shot, and back to it when the shot is played again. */
  g.save = () => memoryOf(g);
  g.restore = (memory) => { Object.assign(g, structuredClone(memory)); };

  return g;
}

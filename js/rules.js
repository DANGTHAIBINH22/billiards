// WPA-style rules for 8-ball, 9-ball and 10-ball. Pure logic: the caller measures what
// happened during the shot (see `report`) and the game decides fouls / turn / winner.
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
//   call: {ball, pocket}|null,
//   pushOut: bool,
// }
import { R } from './physics.js';

export const KINDS = { 8: '8-ball', 9: '9-ball', 10: '10-ball' };
const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
const STRIPES = [9, 10, 11, 12, 13, 14, 15];

const ZONE_TEXT = { box: 'trong break box', kitchen: 'sau vạch đầu bàn', table: 'ở đâu cũng được' };

export const groupOf = (id) => (id >= 1 && id <= 7 ? 'solid' : id >= 9 && id <= 15 ? 'stripe' : null);

/**
 * @param zone where the breaker puts the cue ball: 'kitchen' (behind the head string) or 'box' (break box, 9 on the spot)
 * @param threeBall WPA Playing Regulations 16: a break must also send three object balls into pockets or past the head
 *   string, or the opponent may hand the table back
 */
const DOUBLE_HIT = 'Đầu cơ chạm bi cái hai lần';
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

/** Copy of everything a game remembers; its functions stay behind. */
export const memoryOf = (g) => structuredClone(Object.fromEntries(Object.entries(g).filter(([, v]) => typeof v !== 'function')));

export function createGame({ kind, players = ['Người chơi 1', 'Người chơi 2'], zone = 'kitchen', threeBall = false }) {
  const maxBall = kind === 8 ? 15 : kind === 9 ? 9 : 10;
  const onTable = new Set(Array.from({ length: maxBall }, (_, i) => i + 1));
  const g = {
    kind,
    maxBall,
    players: players.map((name) => ({ name, group: null, pocketed: [], fouls: 0 })),
    current: 0,
    breaker: 0,
    isBreak: true,
    ballInHand: true,
    zone, // where it may be placed: 'box', 'kitchen' or 'table'
    mayPushOut: false,
    onTable,
    winner: null,
    pendingRerack: false,
    pendingHandBack: false, // the break broke the three-ball rule and the opponent has not chosen yet
    pendingPushout: null, // {pusher}
    message: `Phá bi: đặt bi cái ${ZONE_TEXT[zone]}.`,
  };

  const other = (i) => 1 - i;
  const remaining = () => [...g.onTable].sort((a, b) => a - b);
  const groupBalls = (grp) => (grp === 'solid' ? SOLIDS : STRIPES);
  const groupCleared = (p) => p.group && groupBalls(p.group).every((id) => !g.onTable.has(id));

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

  g.needsCall = () => {
    if (g.isBreak) return false;
    return kind !== 9;
  };

  /** The only ball that may be called, or null when the player has a choice. */
  g.mustCall = () => { const legal = g.legalFirst(); return kind === 8 && legal.length === 1 && legal[0] === 8 ? 8 : null; };

  /** An 8-ball shot may go uncalled: that is a safety, and the turn passes whatever drops (WPA 1.7, 4.6). An 8 that drops loses. */
  g.mayPlaySafe = () => kind === 8 && g.needsCall();

  /** The shot after a break without a foul, whoever plays it (WPA 5.4, 6.4), unless the three-ball rule takes it away. */
  g.canPushOut = () => kind !== 8 && g.mayPushOut && !g.pendingRerack && !g.pendingHandBack;

  function finish(res) {
    Object.assign(g, { current: res.next, ballInHand: res.ballInHand, zone: res.zone ?? 'table' });
    g.message = res.message;
    if (res.winner !== null && res.winner !== undefined) g.winner = res.winner;
    g.isBreak = !!res.stillBreak;
    return res;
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
      g.pendingRerack = eight;
      return finish({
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
        foul: [], next: other(me), ballInHand: false, handBackOffer: true, respot,
        message: `Luật ba bi: mới có ${report.past}/3 bi vào lỗ hoặc qua vạch đầu bàn. ${g.players[other(me)].name} chọn đánh tiếp hoặc trả lượt.`,
      });
    }
    // Legal break: keep shooting if something dropped.
    const keep = pocketed.length > 0;
    const eight = kind === 8 && pocketed.includes(8);
    g.pendingRerack = eight;
    return finish({
      foul: [], next: keep ? me : other(me), ballInHand: false, respot, winner,
      eightOffer: eight, // the breaker may break again instead (WPA 4.3 e)
      message: keep ? `${g.players[me].name} tiếp tục đánh.` : `Đến lượt ${g.players[other(me)].name}.`,
    });
  }

  g.endShot = (report) => {
    if (g.winner !== null) return null;
    if (g.isBreak) return endBreak(report);

    const me = g.current;
    const opp = other(me);
    const P = g.players[me];
    const foul = [];
    const pocketed = report.pocketed;
    const pocketedIds = pocketed.map((p) => p.id);
    const targets = g.legalFirst();
    const eightWasTarget = kind === 8 && targets.includes(8) && (targets.length === 1 || report.firstContact === 8);

    if (report.scratch) foul.push('Bi cái xuống lỗ');
    if (report.off.length) foul.push('Bi nhảy khỏi bàn');
    if (report.doubleHit) foul.push(DOUBLE_HIT);
    if (report.firstContact === null) foul.push('Không chạm bi nào');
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
      g.pendingPushout = { pusher: me };
      return finish({ foul: [], next: opp, ballInHand: false, pushOutDone: true, respot, message: `${g.players[opp].name}: chơi từ thế này hoặc trả lượt.` });
    }
    g.mayPushOut = false;

    let valid = []; // pocketed balls that count
    const respot = [];
    let winner = null;

    if (kind === 8) {
      const nonCue = pocketed;
      const made = !!report.call && report.call.ball !== 8 && pocketed.some((p) => p.id === report.call.ball && p.pocket === report.call.pocket);
      if (eightWasTarget && pocketedIds.includes(8)) {
        const okCall = report.call && report.call.ball === 8 && nonCue.find((p) => p.id === 8).pocket === report.call.pocket;
        if (!foul.length && okCall) winner = me;
        else winner = opp;
      } else if (pocketedIds.includes(8)) {
        winner = opp; // 8 dropped early
      }
      if (winner === null) {
        valid = nonCue.filter((p) => p.id !== 8).map((p) => p.id);
        // The called ball decides the group; whatever drops along with it does not matter (WPA 4.4)
        if (!P.group && !foul.length && made) {
          P.group = groupOf(report.call.ball);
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
      for (const id of report.off) if (id === 8) winner = opp;
      const keep = !foul.length && made && groupOf(report.call.ball) === P.group && winner === null;
      return conclude({ foul, keep, winner, respot });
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

    // 10-ball: ball and pocket are called. What drops stays down, all but the 10, which wins as the last ball only.
    const call = report.call;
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
      g.message = res.message = `Bi vào không đúng như đã gọi. ${g.players[opp].name}: đánh từ thế này hoặc trả lượt.`;
    }
    return res;
  };

  function conclude({ foul, keep, winner, respot }) {
    const me = g.current;
    const opp = other(me);
    const P = g.players[me];
    if (foul.length) {
      P.fouls++;
      if (kind !== 8 && P.fouls >= 3) winner = opp;
    } else P.fouls = 0;
    if (winner !== null) {
      return finish({
        foul, fouler: foul.length ? me : null, next: me, ballInHand: false, respot, winner,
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
      message: keep ? `${P.name} tiếp tục đánh.` : `Đến lượt ${g.players[opp].name}.`,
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
    if (!self) g.current = g.breaker;
    g.isBreak = true;
    g.ballInHand = true;
    g.zone = zone;
    g.mayPushOut = false;
    g.onTable.clear();
    for (let i = 1; i <= g.maxBall; i++) g.onTable.add(i);
    g.players.forEach((p) => { p.pocketed = []; p.group = null; });
    g.message = `Xếp lại. ${g.players[g.current].name} phá bi.`;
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

// Complete matches of the computer against itself, with the game's own rules and engine: how strong each level is, and
// whether a turn, a choice or a rack ever gets stuck.
//   node tools/rival-league.mjs [racks] [kinds, 8,9,10] [pairs, new-casual,...] [seed]
import { pathToFileURL } from 'node:url';
import { cloneBalls, createBall, isMoving, stepWorld, strike } from '../js/physics.js';
import { buildRack, breakZone, inZone, nearestFree, spotOnRequest, spotPosition, HEAD_SPOT, BREAK_SPOT } from '../js/racks.js';
import { createGame, readShot, touchingCue, watchShot } from '../js/rules.js';
import { cueSpec } from '../js/gear.js';
import { answer, drain, goesNowhere, think } from '../js/rival/think.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RACKS = { 8: '15', 9: '9high', 10: '10' };

/**
 * One match between two levels. Throws when the computer does what the game would not let a person do.
 * @param breakWay how to break, for trying out  @param stop called after every shot; true ends the match
 */
export function playMatch({ kind, levels, race = 1, seed = 1, rack = RACKS[kind], breakWay, opener = 0, stop }) {
  const rand = seeded(seed);
  const g = createGame({ kind, race, zone: breakZone(rack), threeBall: rack === '9high', opener });
  const log = { shots: 0, thinkMs: 0, worstMs: 0, sims: 0, stale: 0, types: {}, asked: {}, by: [0, 1].map(() => ({ shots: 0, pots: 0, tried: 0, fouls: 0, breaks: 0, safe: 0, kicks: 0, kicked: 0 })), winners: [], broke: [], run: [] };
  let balls;
  let run = 0;
  const put = (id, p) => Object.assign(balls[id], createBall(id, p.x, p.y));
  const deal = () => {
    balls = Array.from({ length: 16 }, (_, i) => Object.assign(createBall(i), { active: false }));
    for (const b of buildRack(rack, Math.floor(rand() * 1e9))) put(b.id, b);
    put(0, BREAK_SPOT);
  };
  const ctx = () => ({ balls: balls.map(({ id, x, y, active }) => ({ id, x, y, active })), memory: g.save(), level: levels[g.current], breakWay });
  const ask = (q) => { log.asked[q] = (log.asked[q] ?? 0) + 1; return answer(q, ctx()); };
  const spot = (ids) => { for (const id of ids) put(id, spotPosition(balls.filter((b) => b.active && b.id !== id))); };
  deal();
  while (g.winner === null) {
    if (++log.shots > 400 * race) throw new Error('endless match');
    if (goesNowhere(g)) { log.stale++; g.stalemate(); deal(); continue; }
    const who = g.current;
    const mine = log.by[who];
    const { isBreak } = g;
    const t0 = performance.now();
    const plan = drain(think(ctx(), { rand }));
    const ms = performance.now() - t0;
    log.thinkMs += ms; log.worstMs = Math.max(log.worstMs, ms); log.sims += plan.sims;
    log.types[plan.type] = (log.types[plan.type] ?? 0) + 1;
    if (plan.cue) {
      if (!g.ballInHand) throw new Error('moved the cue ball without having it in hand');
      if (!inZone(g.zone, plan.cue.x, plan.cue.y)) throw new Error(`cue ball put outside ${g.zone}`);
      put(0, plan.cue);
      if (balls.some((b) => b.active && b.id !== 0 && Math.hypot(b.x - plan.cue.x, b.y - plan.cue.y) < 2 * 0.028575)) throw new Error('cue ball put on another ball');
    }
    if (!balls[0].active) throw new Error('no cue ball on the table');
    if (plan.pushOut && !g.canPushOut()) throw new Error('push-out out of turn');
    if (plan.type === 'bank' || plan.type === 'combo' ? !plan.call && g.kind !== 9 : plan.call) throw new Error(`${plan.type}: called what is obvious, or kept quiet about what is not`);
    if (plan.safe && !g.mayPlaySafe()) throw new Error('no safety to call here');
    if (plan.call && (g.mustCall() ?? plan.call.ball) !== plan.call.ball) throw new Error('called the wrong ball');
    const { shot: sh, error: e } = plan;
    for (const v of [sh.angle, sh.speed, sh.a, sh.b, sh.elev, e.aim, e.angle, e.a, e.b, e.speed]) if (!Number.isFinite(v)) throw new Error(`not a number in ${JSON.stringify(plan)}`);
    const c = cueSpec(sh.cue);
    const legal = g.legalFirst();
    const touching = touchingCue(balls);
    const watch = watchShot(balls);
    const events = [];
    strike(balls[0], sh.angle + e.aim + e.angle, sh.speed * e.speed, sh.a + e.a, sh.b + e.b, sh.elev, false, c.endMass, { mass: c.mass, e: c.e });
    for (let t = 0; isMoving(balls); t += 1 / 480) {
      const seen = events.length;
      stepWorld(balls, 1 / 480, events, t);
      watch.step(balls, events.slice(seen));
      if (t > 60) throw new Error('balls never stop');
    }
    const report = readShot(events, { legal, touching, past: watch.past, call: plan.call, pushOut: plan.pushOut, safe: plan.safe });
    const { rack: before } = g;
    const res = g.endShot(report);
    Object.assign(log, { lastPlan: plan, lastRes: res, lastWho: who });
    spot(res.respot ?? []);
    if (!balls[0].active) { put(0, HEAD_SPOT); Object.assign(balls[0], nearestFree(res.zone ?? 'table', HEAD_SPOT.x, 0, balls.filter((b) => b.active && b.id !== 0)) ?? {}); }
    mine.shots++;
    if (res.foul.length) mine.fouls++;
    if (isBreak) { mine.breaks++; log.broke.push({ potted: report.pocketed.length, foul: res.foul.length > 0, scratch: report.scratch, legal: !res.rerackOffer }); } else if (['pot', 'combo', 'bank'].includes(plan.type)) {
      mine.tried++;
      if (!res.foul.length && (res.next === who || g.rackOver || g.winner === who) && report.pocketed.length) { mine.pots++; run++; }
    } else if (plan.type === 'safe') mine.safe++;
    else if (plan.type === 'kick') { mine.kicks++; mine.kicked += !res.foul.length; }
    if (g.winner !== null || g.rackOver) {
      const won = g.winner ?? g.score.findIndex((n, i) => n > (log.score?.[i] ?? 0));
      log.winners.push(won);
      log.score = [...g.score];
      if (g.winner === null) { g.nextRack(); deal(); }
      if (g.rack === before && g.winner === null) throw new Error('rack did not move on');
      continue;
    }
    if (g.current !== who || g.isBreak) run = 0;
    if (res.rerackOffer || res.eightOffer) {
      const accept = ask(res.rerackOffer ? 'playOn' : 'keepEight');
      const self = !accept && res.rerackOffer ? ask('breakSelf') : true;
      if (g.resolveRerack(accept, self).rerack) deal();
      else if (res.placeOffer && ask('fromHere')) g.playFromHere();
    } else if (res.placeOffer) { if (ask('fromHere')) g.playFromHere(); } else if (res.handBackOffer) g.resolveHandBack(ask('takeTable'));
    else if (res.wrongPocket || res.pushOutDone) g.resolvePushout(ask('takeShot'));
    if (kind === 8 && g.ballInHand && g.zone === 'kitchen' && !g.isBreak) {
      const id = spotOnRequest(balls, g.legalFirst());
      if (id !== null && ask('spotBall')) spot([id]);
    }
    if (stop?.(g, log)) break;
  }
  return { ...log, score: g.score, winner: g.winner };
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');
export function tally(list) {
  const sum = (f) => list.reduce((n, m) => n + f(m), 0);
  const types = {};
  const asked = {};
  for (const m of list) { for (const [k, n] of Object.entries(m.types)) types[k] = (types[k] ?? 0) + n; for (const [k, n] of Object.entries(m.asked)) asked[k] = (asked[k] ?? 0) + n; }
  const side = (i) => {
    const t = (k) => sum((m) => m.by[i][k]);
    return `ăn ${pct(t('pots'), t('tried'))} lỗi ${pct(t('fouls'), t('shots'))} đá băng ${pct(t('kicked'), t('kicks'))}`;
  };
  const racks = sum((m) => m.winners.length);
  return `thắng ván ${sum((m) => m.winners.filter((w) => w === 0).length)}-${sum((m) => m.winners.filter((w) => w === 1).length)} | [0] ${side(0)} | [1] ${side(1)} | ${(sum((m) => m.shots) / racks).toFixed(1)} cú/ván | nghĩ ${(sum((m) => m.thinkMs) / sum((m) => m.shots)).toFixed(0)} ms, lâu nhất ${Math.max(...list.map((m) => m.worstMs)).toFixed(0)} | bế tắc ${sum((m) => m.stale)} | ${JSON.stringify(types)} ${JSON.stringify(asked)}`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [racks = 10, kinds = '8,9,10', pairs = 'new-casual,casual-good,good-pro', seed = 1] = process.argv.slice(2);
  for (const kind of kinds.split(',').map(Number)) for (const pair of pairs.split(',')) {
    const levels = pair.split('-');
    const list = Array.from({ length: Number(racks) }, (_, i) => playMatch({ kind, levels, seed: Number(seed) * 1000 + i, opener: i % 2 }));
    console.log(`bi ${kind} ${pair}: ${tally(list)}`);
  }
}

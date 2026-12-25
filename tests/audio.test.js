import test from 'node:test';
import assert from 'node:assert/strict';
import { TABLE, createBall, strike, stepWorld, isMoving } from '../js/physics.js';
import { buildRack } from '../js/racks.js';
import { KINDS, VOICE_LIMIT, contactLength, createAudio, eventsToHits, renderBank, renderBrownLoop, renderHit, renderImpulse } from '../js/audio.js';

const SR = 48000;
const ball = (t, a, b, speed) => ({ type: 'ball', t, a, b, ax: 0, ay: 0, bx: 0, by: 0, before: { ax: speed, ay: 0, bx: 0, by: 0 }, after: { ax: 0, ay: 0, bx: speed, by: 0 } });
const cushion = (t, id, speed, x = 0, y = 0) => ({ type: 'cushion', t, id, x, y, speed });
const flat = { random: () => 0.5 };
const db = (r) => 20 * Math.log10(r);

function centroid(buf) {
  let num = 0;
  let den = 0;
  for (let f = 50; f < 16000; f += 50) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < buf.length; i++) {
      re += buf[i] * Math.cos((2 * Math.PI * f * i) / SR);
      im += buf[i] * Math.sin((2 * Math.PI * f * i) / SR);
    }
    num += f * (re * re + im * im);
    den += re * re + im * im;
  }
  return num / den;
}

/** Most hits sounding together. */
const crowd = (hits) => Math.max(0, ...hits.map((h) => hits.filter((v) => v.time <= h.time && v.end > h.time).length));

/** A break cut into 60 Hz frames, as the live loop does: fewer steps per frame in slow motion. */
function breakFrames(rate, rack = '9low') {
  const balls = [createBall(0, -TABLE.hx / 2, 0.05), ...buildRack(rack, 3).map((s) => createBall(s.id, s.x, s.y))];
  strike(balls[0], -0.04, 9.5, 0, 0);
  const frames = [];
  let t = 0;
  while (isMoving(balls)) {
    const events = [];
    for (let i = 0; i < 8 * rate; i++) { stepWorld(balls, 1 / 480, events, t); t += 1 / 480; }
    frames.push({ simTime: t, events });
  }
  return frames;
}

test('a hit keeps its physical time, kind and order', () => {
  const hits = eventsToHits([cushion(0.5, 1, 2), ball(0.1, 0, 1, 3), { type: 'pocket', t: 0.9, id: 1, x: 0, y: 0, pocket: 0, speed: 1 }, { type: 'land', t: 0.3, id: 0, x: 0, y: 0, vz: 1 }], flat);
  assert.deepEqual(hits.map((h) => [h.kind, h.time]), [['ball', 0.1], ['land', 0.3], ['cushion', 0.5], ['pocket', 0.9]]);
});

test('ball clicks span about 25 dB from 0.3 to 10 m/s and get brighter', () => {
  const [soft, hard] = [0.3, 10].map((v) => eventsToHits([ball(0, 0, 1, v)], flat)[0]);
  assert.ok(Math.abs(db(hard.loudness / soft.loudness) - 25) < 1, `${db(hard.loudness / soft.loudness)} dB`);
  assert.deepEqual([soft.brightness, hard.brightness], [0, 1]);
});

test('repeats of one contact within 4 ms are one hit, also across two calls', () => {
  assert.equal(eventsToHits([ball(0, 1, 2, 1), ball(0.003, 2, 1, 2)], flat).length, 1);
  assert.equal(eventsToHits([ball(0, 1, 2, 1), ball(0.003, 2, 1, 2)], flat)[0].speed, 2, 'the harder one counts');
  assert.equal(eventsToHits([ball(0, 1, 2, 1), ball(0.005, 1, 2, 1)], flat).length, 2);
  assert.equal(eventsToHits([ball(0, 1, 2, 1), ball(0.003, 1, 3, 1)], flat).length, 2);
  const memory = new Map();
  assert.equal(eventsToHits([ball(0, 1, 2, 1)], { ...flat, memory }).length, 1);
  assert.equal(eventsToHits([ball(0.003, 1, 2, 0.5)], { ...flat, memory }).length, 0);
});

test('inaudible hits are dropped, but a ball always makes a sound in the pocket', () => {
  assert.equal(eventsToHits([ball(0, 0, 1, 0.029), cushion(0, 1, 0.02), { type: 'land', t: 0, id: 1, x: 0, y: 0, vz: 0.01 }], flat).length, 0);
  assert.equal(eventsToHits([ball(0, 0, 1, 0.031)], flat).length, 1);
  assert.equal(eventsToHits([{ type: 'pocket', t: 0, id: 1, x: 0, y: 0, pocket: 1, speed: 0.01 }], flat).length, 1);
  assert.equal(eventsToHits([{ type: 'off', t: 0, id: 1, x: 0, y: 0 }], flat).length, 0);
});

test('a frozen ball that passes the blow on is still heard', () => {
  const balls = [createBall(0, -0.3, 0), createBall(3, 0.05715, 0), createBall(5, 0, 0)];
  strike(balls[0], 0, 4, 0, 0);
  const events = [];
  for (let t = 0; t < 0.15; t += 1 / 480) stepWorld(balls, 1 / 480, events, t);
  assert.ok(Math.max(...eventsToHits(events, flat).map((h) => h.speed)) > 3);
});

test('pan follows the side the hit is on, and distance makes it quieter', () => {
  const at = (x, y, listener) => eventsToHits([cushion(0, 1, 2, x, y)], { ...flat, listener })[0];
  const east = { x: 0, y: 0, dirX: 1, dirY: 0 }; // facing +x: +y is on the left
  assert.ok(at(0.5, 0.5, east).pan < -0.1);
  assert.ok(at(0.5, -0.5, east).pan > 0.1);
  assert.equal(Math.abs(at(1, 0, east).pan), 0);
  assert.ok(at(1.2, 0, east).loudness < at(0.4, 0, east).loudness);
  assert.ok(at(1, 0, null).pan > 0 && at(-1, 0, null).pan < 0);
});

test('the voice limit gives way to louder hits and silences the quietest', () => {
  const many = Array.from({ length: 20 }, (_, i) => cushion(0.001 * i, i, 1 + i * 0.1));
  const hits = eventsToHits(many, flat);
  assert.ok(crowd(hits) <= VOICE_LIMIT);
  const stolen = hits.filter((h) => h.stolen);
  assert.equal(stolen.length, 6);
  assert.ok(Math.max(...stolen.map((h) => h.speed)) < 1.6);
  assert.equal(eventsToHits([...many.slice(0, 14).reverse(), cushion(0.02, 99, 0.1)], flat).length, 14, 'a quieter newcomer is dropped');
  const active = hits.filter((h) => !h.stolen);
  eventsToHits([cushion(0.025, 50, 7)], { ...flat, active });
  assert.equal(active.filter((h) => h.stolen).length, 1, 'hits of earlier calls can be stolen too');
});

test('every rendered sound is clean: right length, peak below 1, no DC, silent ends', () => {
  for (const [kind, { bins, duration }] of Object.entries(KINDS)) {
    const bank = renderBank(kind, SR);
    assert.equal(bank.length, bins);
    bank.forEach((buf, i) => {
      const what = `${kind} ${i}`;
      const peak = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      assert.equal(buf.length, Math.round(duration * SR), what);
      assert.ok(peak > 0.85 && peak < 1, `${what} peak ${peak}`);
      assert.ok(Math.abs(buf.reduce((s, v) => s + v, 0) / buf.length) < 0.002, `${what} DC`);
      assert.ok(Math.abs(buf[0]) < 0.01 && Math.abs(buf.at(-1)) < 0.002, `${what} ends ${buf[0]}, ${buf.at(-1)}`);
      const tail = buf.slice(-Math.ceil(buf.length * 0.02));
      assert.ok(tail.every((v) => Math.abs(v) < 0.02), `${what} tail`);
    });
  }
  for (const seed of [11, 12]) assert.ok(renderImpulse(SR, seed).every(Number.isFinite));
});

test('contact length follows Hertz and harder hits sound brighter', () => {
  for (const [v, ms] of [[0.3, 0.51], [1, 0.4], [3, 0.32], [10, 0.25]]) assert.ok(Math.abs(contactLength(v) * 1000 - ms) < 0.006, `${v} m/s`);
  for (const [kind, { lo, hi }] of Object.entries(KINDS)) {
    if (kind === 'pocket' || kind === 'miscue') continue; // clicks that vary at random, and a scrape that is noise at any speed
    const c = [0, 0.5, 1].map((k) => centroid(renderHit(kind, lo * (hi / lo) ** k, SR)));
    assert.ok(c[0] < c[1] && c[1] < c[2], `${kind}: ${c.map(Math.round)}`);
  }
});

test('the noise loop has no seam', () => {
  const buf = renderBrownLoop(1, SR);
  let step = 0;
  for (let i = 1; i < buf.length; i++) step = Math.max(step, Math.abs(buf[i] - buf[i - 1]));
  assert.ok(Math.abs(buf[0] - buf.at(-1)) <= step, `${Math.abs(buf[0] - buf.at(-1))} against ${step}`);
});

// ---------- The player, on a stand-in AudioContext ----------
function fakeContext() {
  const starts = [];
  const param = () => ({ value: 0, setTargetAtTime(v) { this.target = v; }, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (extra = {}) => ({ connect() {}, ...extra });
  const ctx = {
    sampleRate: 8000, currentTime: 0, state: 'suspended', destination: node(), starts, gains: [],
    resume() { ctx.state = 'running'; return Promise.resolve(); },
    suspend() { ctx.state = 'suspended'; return Promise.resolve(); },
    createBuffer(channels, length) { const d = Array.from({ length: channels }, () => new Float32Array(length)); return { length, getChannelData: (i) => d[i] }; },
    createGain() { const g = node({ gain: param() }); ctx.gains.push(g); return g; },
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createConvolver: () => node(),
    createStereoPanner: () => node({ pan: param() }),
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBufferSource() {
      return node({
        playbackRate: param(),
        start(at) { if (this.loop) return; this.at = at; this.end = at + this.buffer.length / ctx.sampleRate / this.playbackRate.value; starts.push(this); },
        stop(at) { this.end = Math.min(this.end, at); },
      });
    },
  };
  return ctx;
}

function playFrames(frames, rate, jitter) {
  const ctx = fakeContext();
  const audio = createAudio({ contextFactory: () => ctx });
  audio.unlock();
  ctx.currentTime = 1;
  audio.strike(9.5);
  const origin = ctx.starts[0].at;
  frames.forEach((f, i) => {
    ctx.currentTime = 1 + f.simTime / rate + jitter(i);
    const n = ctx.starts.length;
    audio.schedule(f.events, { simTime: f.simTime, rate });
    for (const s of ctx.starts.slice(n)) assert.ok(s.at >= ctx.currentTime, 'nothing may be scheduled in the past');
    audio.rolling(3);
  });
  return { starts: ctx.starts, origin };
}

test('9-ball break: every audible hit starts within 5 ms of its physics time, at most 14 at once', () => {
  for (const rate of [1, 0.5, 0.25]) {
    const frames = breakFrames(rate);
    const all = frames.flatMap((f) => f.events);
    const jitter = (i) => 0.006 * Math.sin(i * 2.3); // uneven frames
    const { starts, origin } = playFrames(frames, rate, jitter);
    // What must be heard: the pure result over the whole shot, in real time.
    const wanted = eventsToHits(all, { ...flat, toTime: (t) => origin + t / rate });
    const got = starts.slice(1).filter((s) => s.end > s.at).map((s) => s.at).sort((p, q) => p - q);
    assert.ok(wanted.length > 25, `${wanted.length} hits`);
    for (const h of wanted) {
      const miss = Math.min(...got.map((at) => Math.abs(at - h.time)));
      assert.ok(miss < 0.005, `rate ${rate}: ${h.kind} at ${h.time.toFixed(3)} is ${(miss * 1000).toFixed(1)} ms off`);
    }
    assert.ok(Math.abs(got.length - wanted.length) <= 2, `${got.length} started, ${wanted.length} wanted`);
    assert.ok(crowd(starts.map((s) => ({ time: s.at, end: s.end }))) <= VOICE_LIMIT);
  }
});

test('a 15-ball break has more contacts than voices: the player really silences the extra ones', () => {
  const frames = breakFrames(1, '15');
  const { starts } = playFrames(frames, 1, () => 0);
  const hits = starts.map((s) => ({ time: s.at, end: s.end }));
  const unlimited = eventsToHits(frames.flatMap((f) => f.events), { ...flat, limit: 99 });
  assert.ok(crowd(unlimited) > VOICE_LIMIT, `only ${crowd(unlimited)} at once without a limit`);
  assert.ok(crowd(hits) <= VOICE_LIMIT, `${crowd(hits)} at once`);
});

test('hits of one frame are spread out, not fired together', () => {
  const ctx = fakeContext();
  const audio = createAudio({ contextFactory: () => ctx });
  audio.unlock();
  audio.strike(3);
  ctx.currentTime = 1 / 60;
  audio.schedule([ball(0.002, 0, 1, 2), cushion(0.012, 1, 2)], { simTime: 1 / 60 });
  const [, p, q] = ctx.starts;
  assert.ok(Math.abs(q.at - p.at - 0.01) < 1e-9);
  assert.ok(Math.abs(p.at - ctx.starts[0].at - 0.002) < 0.001, 'and tied to the strike');
});

test('silent and safe before unlock, without Web Audio, and when muted', () => {
  const none = createAudio({ contextFactory: () => null });
  const ctx = fakeContext();
  const locked = createAudio({ contextFactory: () => ctx });
  for (const audio of [none, locked]) {
    if (audio === none) audio.unlock();
    audio.strike(3);
    audio.schedule([ball(0, 0, 1, 2)], { simTime: 0.01 });
    audio.rolling(1);
    audio.setVolume(0.5);
    audio.setMuted(true);
    audio.setListener(0, 0, 1, 0);
    audio.stopAll();
  }
  locked.unlock();
  locked.strike(3);
  assert.equal(ctx.starts.length, 0, 'muted');
  locked.setMuted(false);
  locked.strike(3);
  assert.equal(ctx.starts.length, 1);
  locked.stopAll();
  assert.ok(ctx.starts[0].end <= ctx.currentTime + 0.01, 'stopAll cuts what is playing');
});

test('a miscue cracks: far brighter than a clean hit at any speed, and longer than two balls clicking', () => {
  for (const v of [1, 3, 8]) {
    const [slip, clean] = ['miscue', 'tip'].map((kind) => centroid(renderHit(kind, v, SR)));
    assert.ok(slip > 3 * clean, `${v} m/s: ${slip.toFixed(0)} Hz against ${clean.toFixed(0)} Hz`);
  }
  assert.ok(KINDS.miscue.duration > 5 * KINDS.ball.duration);
});

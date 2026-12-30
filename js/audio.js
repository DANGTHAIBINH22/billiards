// Billiard sounds, synthesised with Web Audio: no sample files, no DOM and no THREE.
// Three layers: sample generators (plain Float32Arrays), eventsToHits (physics events -> timed hits) and createAudio
// (the only part that touches an AudioContext). The first two are pure, so the tests cover the code that really plays.
// Coordinates are the engine's: x along the table, y across, z up.
import { TABLE } from './physics.js';

export const VOICE_LIMIT = 14;
export const MIN_SPEED = 0.03; // m/s: softer impacts are inaudible across a table
const MERGE_TIME = 0.004; // s of physics time: repeats of one contact inside this are heard as one
const PACK_LAG = 0.00012; // s between the contacts of one pack, which the engine reports at a single instant
const PACK_LAG_MAX = 0.002;
const POCKET_DROP = 0.8; // m/s a ball gains falling into the pocket, so the slowest drop is still heard

// lo..hi: speeds covered by the pre-rendered buffers. loudness = gain * (speed / hi) ^ exp; 0.82 gives a ball click
// 25 dB between 0.3 and 10 m/s. duration in s.
export const KINDS = {
  ball: { lo: 0.3, hi: 10, gain: 1, exp: 0.82, duration: 0.01, bins: 8 },
  cushion: { lo: 0.2, hi: 8, gain: 0.55, exp: 0.8, duration: 0.09, bins: 5 },
  tip: { lo: 0.4, hi: 10.5, gain: 0.5, exp: 0.6, duration: 0.045, bins: 5 },
  miscue: { lo: 0.4, hi: 10.5, gain: 0.7, exp: 0.4, duration: 0.07, bins: 3 },
  land: { lo: 0.1, hi: 3, gain: 0.5, exp: 0.8, duration: 0.06, bins: 4 },
  floor: { lo: 0.25, hi: 6, gain: 0.7, exp: 0.7, duration: 0.16, bins: 4 },
  pocket: { lo: POCKET_DROP, hi: 7, gain: 0.6, exp: 0.5, duration: 0.7, bins: 4 },
};

const TAU = 2 * Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Seeded generator, so the rendered buffers are the same on every load. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Sample generators ----------
function lowpass(cutoff, sr) {
  const k = 1 - Math.exp((-TAU * cutoff) / sr);
  let y = 0;
  return (x) => (y += k * (x - y));
}

/** Remove DC without creating a step at the ends, fade the tail to zero and normalise the peak. */
function finish(buf) {
  const n = buf.length;
  const fade = Math.max(8, Math.floor(n * 0.2));
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i >= n - fade) buf[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - (n - fade) + 1)) / fade);
    sum += buf[i];
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    buf[i] -= (sum / n) * (1 - Math.cos((TAU * i) / (n - 1)));
    peak = Math.max(peak, Math.abs(buf[i]));
  }
  if (peak > 0) for (let i = 0; i < n; i++) buf[i] *= 0.9 / peak;
  return buf;
}

/** Hertz contact length of two balls (s): 0.51 ms at 0.3 m/s, 0.40 at 1, 0.25 at 10. */
export const contactLength = (speed) => 0.0004 * Math.pow(speed, -0.2);

// Acceleration noise: two rigid balls do not ring, they radiate the derivative of the contact force (~ sin^1.5).
function addClick(buf, at, speed, amp, sr, rand) {
  const T = contactLength(speed) * sr;
  const b = clamp(Math.log(speed / KINDS.ball.lo) / Math.log(KINDS.ball.hi / KINDS.ball.lo), 0, 1);
  const tail = (0.003 + 0.005 * b) * sr;
  const hi = lowpass(2500 + 6500 * b, sr);
  const lo = lowpass(700, sr);
  for (let i = 0; i < tail && at + i < buf.length; i++) {
    const p = i / T;
    const pulse = p < 1 ? 1.5 * Math.sqrt(Math.sin(Math.PI * p)) * Math.cos(Math.PI * p) : 0;
    const n = hi(rand() * 2 - 1);
    const noise = (n - lo(n)) * Math.min(1, p) * Math.exp((-5 * i) / tail);
    buf[at + i] += amp * (pulse + 0.35 * noise);
  }
}

/** Decaying sine plus low-passed noise: the body of every sound here that is not a ball click. */
function addThud(buf, { freq, tau, cutoff, noiseTau, noise }, sr, rand) {
  const lp = lowpass(cutoff, sr);
  const makeup = Math.sqrt(sr / cutoff) * 0.5; // a low cut-off leaves little of the noise
  for (let i = 0; i < buf.length; i++) {
    const t = i / sr;
    const attack = Math.min(1, t / 0.0006);
    buf[i] += Math.sin(TAU * freq * t) * Math.exp(-t / tau) + noise * makeup * attack * lp(rand() * 2 - 1) * Math.exp(-t / noiseTau);
  }
}

const GENERATORS = {
  ball(buf, speed, b, sr, rand) { addClick(buf, 1, speed, 1, sr, rand); },
  cushion(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 80 + 80 * b, tau: 0.022, cutoff: 250 + 750 * b, noiseTau: 0.008, noise: 0.35 + 0.4 * b }, sr, rand);
  },
  tip(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 300 + 600 * b, tau: 0.006, cutoff: 1200 + 1800 * b, noiseTau: 0.0015, noise: 0.5 }, sr, rand);
  },
  // The tip skids off: a crack, then the ferrule scraping past.
  miscue(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 1500 + 700 * b, tau: 0.004, cutoff: 6000, noiseTau: 0.012, noise: 0.9 }, sr, rand);
  },
  land(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 150 + 100 * b, tau: 0.01, cutoff: 700 + 1300 * b, noiseTau: 0.003, noise: 0.5 }, sr, rand);
  },
  // A ball on floorboards: a hard knock and the hollow under them.
  floor(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 170 + 150 * b, tau: 0.022, cutoff: 700 + 1500 * b, noiseTau: 0.003, noise: 0.45 }, sr, rand);
  },
  // Leather thud, then the ball knocking against others on its way down.
  pocket(buf, speed, b, sr, rand) {
    addThud(buf, { freq: 80 + 30 * b, tau: 0.03, cutoff: 250 + 350 * b, noiseTau: 0.03, noise: 0.7 }, sr, rand);
    const clicks = 2 + Math.floor(rand() * 3);
    const span = 0.3 + 0.25 * rand();
    for (let k = 0; k < clicks; k++) {
      const at = 0.09 + (span * (k + 0.3 * rand())) / clicks;
      addClick(buf, Math.floor(at * sr), 0.6, 0.35 * Math.pow(0.6, k), sr, rand);
    }
  },
};

/** One hit as samples in [-0.9, 0.9]. `speed` is clamped to the range the kind is rendered for. */
export function renderHit(kind, speed, sampleRate, seed = 1) {
  const { lo, hi, duration } = KINDS[kind];
  const v = clamp(speed, lo, hi);
  const buf = new Float32Array(Math.round(duration * sampleRate));
  GENERATORS[kind](buf, v, Math.log(v / lo) / Math.log(hi / lo), sampleRate, rng(seed));
  return finish(buf);
}

/** Buffers of one kind from its slowest to its fastest speed; a hit's brightness picks one. */
export function renderBank(kind, sampleRate) {
  const { lo, hi, bins } = KINDS[kind];
  return Array.from({ length: bins }, (_, k) => renderHit(kind, lo * Math.pow(hi / lo, k / (bins - 1)), sampleRate, k + 1));
}

/** Brown noise that loops without a seam: the end is cross-faded into what precedes the start. */
export function renderBrownLoop(seconds, sampleRate, seed = 7) {
  const rand = rng(seed);
  const n = Math.round(seconds * sampleRate);
  const x = Math.round(0.1 * sampleRate);
  const raw = new Float32Array(n + x);
  let y = 0;
  for (let i = 0; i < raw.length; i++) raw[i] = y = y * 0.995 + (rand() * 2 - 1) * 0.05;
  const buf = raw.slice(x);
  for (let i = 0; i < x; i++) {
    const k = (i + 1) / x;
    buf[n - x + i] = buf[n - x + i] * Math.sqrt(1 - k) + raw[i] * Math.sqrt(k);
  }
  let mean = 0;
  for (const v of buf) mean += v / n;
  let peak = 0;
  for (let i = 0; i < n; i++) { buf[i] -= mean; peak = Math.max(peak, Math.abs(buf[i])); }
  for (let i = 0; i < n; i++) buf[i] *= 0.9 / peak;
  return buf;
}

/** One channel of a small-room impulse response: dark, decaying noise. */
export function renderImpulse(sampleRate, seed) {
  const rand = rng(seed);
  const lp = lowpass(3500, sampleRate);
  const buf = new Float32Array(Math.round(0.4 * sampleRate));
  for (let i = 0; i < buf.length; i++) buf[i] = lp(rand() * 2 - 1) * Math.exp(-i / (0.07 * sampleRate)) * Math.min(1, i / (0.004 * sampleRate));
  return finish(buf);
}

// ---------- Physics events -> hits ----------
const change = (e, x, y) => Math.hypot(e.after[x] - e.before[x], e.after[y] - e.before[y]);

function impactOf(e) {
  switch (e.type) {
    // Both balls change by the same amount in a lone collision. In a frozen pair or a pack the struck ball hands its
    // speed straight on and ends where it began, so ball B alone would make a hard hit silent.
    case 'ball': return { kind: 'ball', key: `ball${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`, speed: Math.max(change(e, 'bx', 'by'), change(e, 'ax', 'ay')), x: (e.ax + e.bx) / 2, y: (e.ay + e.by) / 2 };
    case 'cushion': return { kind: 'cushion', key: `cushion${e.id}`, speed: e.speed, x: e.x, y: e.y };
    case 'pocket': return { kind: 'pocket', key: `pocket${e.id}`, speed: Math.hypot(e.speed, POCKET_DROP), x: e.x, y: e.y };
    case 'land': return { kind: 'land', key: `land${e.id}`, speed: e.vz, x: e.x, y: e.y };
    case 'tip': return { kind: 'ball', key: 'tip', speed: 0.5 * e.speed, x: e.x, y: e.y }; // a dull second knock, hard to tell from the first
    default: return null; // 'off': the ball is still in the air, there is nothing to hear yet
  }
}

/** Stereo position and distance gain. Without a listener the camera is taken to look across the table. */
function placeInStereo(x, y, listener) {
  if (!listener) return { pan: (0.35 * x) / TABLE.hx, near: 1 };
  const rx = x - listener.x;
  const ry = y - listener.y;
  const d = Math.hypot(rx, ry);
  const len = Math.hypot(listener.dirX, listener.dirY) || 1;
  const right = (rx * listener.dirY - ry * listener.dirX) / len;
  return { pan: clamp((0.7 * right) / (d + 0.4), -0.7, 0.7), near: 1 / (0.6 + 0.4 * Math.max(d, 0.5)) };
}

function makeHit(kind, speed, time, { pan, near }, random) {
  const k = KINDS[kind];
  const detune = 1 + 0.06 * (random() - 0.5);
  return {
    kind,
    time,
    end: time + k.duration / detune,
    speed,
    loudness: k.gain * Math.pow(Math.min(speed / k.hi, 1.1), k.exp) * near,
    brightness: clamp(Math.log(speed / k.lo) / Math.log(k.hi / k.lo), 0, 1),
    pan,
    detune,
  };
}

/**
 * Keep at most `limit` hits sounding at any moment. A newcomer to a full house silences the quietest hit, or is
 * dropped if it is the quietest itself. A silenced hit gets an earlier `end` and `stolen: true`, also in `active`.
 */
function limitVoices(hits, active, limit) {
  const kept = [];
  for (const h of hits) {
    const busy = active.concat(kept).filter((v) => v.end > h.time);
    if (busy.length >= limit) {
      const quietest = busy.reduce((q, v) => (v.loudness < q.loudness ? v : q));
      if (quietest.loudness >= h.loudness) continue;
      quietest.end = h.time;
      quietest.stolen = true;
    }
    kept.push(h);
  }
  return kept.filter((h) => h.end > h.time);
}

/**
 * Turn physics events into hits, sorted by time.
 * @param opts.toTime maps physics time to the caller's clock (default: unchanged)
 * @param opts.listener { x, y, dirX, dirY } or null
 * @param opts.active hits from earlier calls that may still sound; they count towards `limit` and can be stolen
 * @param opts.memory Map kept between calls, so repeats that straddle two calls still merge
 * @returns [{ kind, time, end, speed, loudness, brightness, pan, detune }], loudness and brightness about 0..1
 */
export function eventsToHits(events, { toTime = (t) => t, listener = null, limit = VOICE_LIMIT, active = [], memory = new Map(), random = Math.random } = {}) {
  const batch = [];
  let packT = null;
  let packIndex = 0;
  for (const e of [...events].sort((p, q) => p.t - q.t)) {
    const hit = impactOf(e);
    if (!hit || !(hit.speed >= MIN_SPEED)) continue;
    const last = memory.get(hit.key);
    if (last && e.t >= last.t && e.t - last.t < MERGE_TIME) {
      if (batch.includes(last)) { last.speed = Math.max(last.speed, hit.speed); continue; }
      if (hit.speed <= last.speed) continue; // the first one is already playing
    }
    hit.t = e.t;
    hit.lag = 0;
    if (hit.kind === 'ball') {
      packIndex = e.t === packT ? packIndex + 1 : 0;
      packT = e.t;
      hit.lag = Math.min(packIndex * PACK_LAG, PACK_LAG_MAX);
    }
    memory.set(hit.key, hit);
    batch.push(hit);
  }
  const hits = batch.map((h) => makeHit(h.kind, h.speed, toTime(h.t) + h.lag, placeInStereo(h.x, h.y, listener), random));
  return limitVoices(hits.sort((p, q) => p.time - q.time), active, limit);
}

// ---------- Playback ----------
const LOOK_AHEAD = 0.035; // s between a frame and the sound of its last step: the hits of one frame must all lie ahead
const RESYNC = 0.08; // s of drift between the two clocks that forces a jump (dropped frames, tab switch)
const NUDGE = 0.0002; // s per frame of gentle correction below that
const FADE = 0.0015; // s, ends a stolen voice without a click

const defaultContext = () => {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  return Ctx ? new Ctx({ latencyHint: 'interactive' }) : null;
};

/**
 * @param options.contextFactory returns an AudioContext, or null when there is none (everything is then a no-op)
 * Call unlock() from a user gesture first; until the context runs, every other call is safe and silent.
 */
export function createAudio({ contextFactory = defaultContext, volume = 0.7, muted = false } = {}) {
  let ctx = null;
  let nodes = null;
  let banks = null;
  let voices = []; // { hit, src, gain }
  let listener = null;
  let clock = null; // physics time `t` is heard at context time `at`
  const memory = new Map();

  const level = () => (muted ? 0 : volume * volume);
  const running = () => !!ctx && ctx.state === 'running';

  function toBuffer(...channels) {
    const buf = ctx.createBuffer(channels.length, channels[0].length, ctx.sampleRate);
    channels.forEach((c, i) => buf.getChannelData(i).set(c));
    return buf;
  }

  function gainNode(value, ...to) {
    const g = ctx.createGain();
    g.gain.value = value;
    for (const n of to) g.connect(n);
    return g;
  }

  /** The brown-noise loop through a filter: used for both the rolling balls and the room tone. */
  function noiseLoop(buffer, type, freq, q, gain, offset) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    src.connect(filter);
    filter.connect(gain);
    src.start(0, offset);
    return filter;
  }

  function build() {
    const sr = ctx.sampleRate;
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -8;
    out.knee.value = 6;
    out.ratio.value = 4;
    out.attack.value = 0.001;
    out.release.value = 0.12;
    out.connect(ctx.destination);
    const master = gainNode(level(), out);
    const room = ctx.createConvolver();
    room.buffer = toBuffer(renderImpulse(sr, 11), renderImpulse(sr, 12));
    room.connect(gainNode(0.25, master));
    const bus = gainNode(0.5, master, room);
    const brown = toBuffer(renderBrownLoop(3, sr));
    const roll = gainNode(0, master);
    const rollFilter = noiseLoop(brown, 'bandpass', 150, 0.7, roll, 0);
    noiseLoop(brown, 'lowpass', 400, 0.5, gainNode(0.006, master), 1.3);
    nodes = { master, bus, roll, rollFilter };
    banks = Object.fromEntries(Object.keys(KINDS).map((k) => [k, renderBank(k, sr).map((b) => toBuffer(b))]));
  }

  // A hidden page stops simulating, so its room tone stops too.
  function followVisibility() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
    });
  }

  function unlock() {
    if (!ctx) {
      try {
        ctx = contextFactory();
        if (!ctx) return;
        build();
      } catch (err) {
        console.warn('Sound is off:', err); // no usable audio device: play on in silence
        ctx = null;
        return;
      }
      followVisibility();
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); // iOS also reports 'interrupted'
  }

  function play(hit) {
    const bank = banks[hit.kind];
    const src = ctx.createBufferSource();
    src.buffer = bank[Math.round(hit.brightness * (bank.length - 1))];
    src.playbackRate.value = hit.detune;
    const gain = gainNode(hit.loudness);
    src.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = hit.pan;
      gain.connect(pan);
      pan.connect(nodes.bus);
    } else gain.connect(nodes.bus);
    src.start(hit.time);
    voices.push({ hit, src, gain, cut: false });
  }

  function cut(voice, end) {
    const from = Math.max(end - FADE, ctx.currentTime);
    voice.gain.gain.setValueAtTime(voice.hit.loudness, from);
    voice.gain.gain.linearRampToValueAtTime(0, Math.max(end, from));
    voice.src.stop(Math.max(end, from));
    voice.cut = true;
  }

  function prune() {
    voices = voices.filter((v) => v.hit.end > ctx.currentTime);
  }

  function playAll(hits) {
    for (const h of hits) play(h);
    for (const v of voices) if (v.hit.stolen && !v.cut) cut(v, v.hit.end);
  }

  /** Keep physics time tied to the context clock, ignoring frame jitter so the gaps between hits stay exact. */
  function syncClock(simTime, rate) {
    const ideal = ctx.currentTime + LOOK_AHEAD;
    if (!clock || simTime < clock.t) {
      memory.clear();
      clock = { t: simTime, at: ideal };
      return;
    }
    let at = clock.at + (simTime - clock.t) / rate;
    const drift = ideal - at;
    at = Math.abs(drift) > RESYNC ? ideal : at + clamp(drift, -NUDGE, NUDGE);
    clock = { t: simTime, at };
  }

  return {
    unlock,
    setVolume(v) {
      volume = clamp(v, 0, 1);
      if (ctx) nodes.master.gain.setTargetAtTime(level(), ctx.currentTime, 0.015);
    },
    setMuted(on) {
      muted = !!on;
      if (ctx) nodes.master.gain.setTargetAtTime(level(), ctx.currentTime, 0.015);
    },
    /** Where the ears are and which way they face, in engine coordinates. */
    setListener(x, y, dirX, dirY) { listener = { x, y, dirX, dirY }; },

    /**
     * Tip meets ball. Also starts the shot's clock: physics time 0 is this moment.
     * @param contact ms the tip stays on the ball: a hard one leaves sooner and sounds brighter
     */
    strike(speed, { contact = 1.2, miscue = false } = {}) {
      if (!running()) return;
      prune();
      memory.clear();
      clock = { t: 0, at: ctx.currentTime + LOOK_AHEAD };
      if (level() === 0) return;
      const place = listener ? { pan: 0, near: 1 } : placeInStereo(0, 0, null);
      const hit = makeHit(miscue ? 'miscue' : 'tip', speed, clock.at, place, Math.random);
      hit.detune *= Math.sqrt(1.2 / contact);
      playAll(limitVoices([hit], voices.map((v) => v.hit), VOICE_LIMIT));
    },

    /**
     * Call once per simulated frame, also with no events: it keeps the clocks together.
     * @param events physics events added since the last call
     * @param timing.simTime physics time reached, timing.rate physics seconds per real second (0.5 = half speed)
     */
    schedule(events, { simTime, rate = 1 }) {
      if (!running()) return;
      prune();
      syncClock(simTime, rate);
      if (!events.length || level() === 0) return;
      const toTime = (t) => clock.at + (t - clock.t) / rate;
      // A long frame can leave its first hit in the past: move the whole clock, never one hit alone.
      const late = ctx.currentTime + 0.002 - toTime(Math.min(...events.map((e) => e.t)));
      if (late > 0) clock.at += late;
      playAll(eventsToHits(events, { toTime, listener, active: voices.map((v) => v.hit), memory }));
    },

    /** A ball that has left the table lands on the floor, now. */
    knock(speed, x, y) {
      if (!running() || level() === 0) return;
      prune();
      const hit = makeHit('floor', speed, ctx.currentTime + 0.002, placeInStereo(x, y, listener), Math.random);
      playAll(limitVoices([hit], voices.map((v) => v.hit), VOICE_LIMIT));
    },

    /** Summed speed (m/s) of the balls on the cloth, each frame. Pass 0 when they stop. */
    rolling(speedSum) {
      if (!running()) return;
      const now = ctx.currentTime;
      nodes.roll.gain.setTargetAtTime(0.09 * (1 - Math.exp(-speedSum / 3)), now, 0.06);
      nodes.rollFilter.frequency.setTargetAtTime(150 + 450 * Math.min(1, speedSum / 10), now, 0.06);
    },

    /** Silence the shot at once (undo, new table, leaving a replay). The room tone stays. */
    stopAll() {
      clock = null;
      memory.clear();
      if (!ctx) return;
      prune();
      for (const v of voices) cut(v, ctx.currentTime + FADE);
      voices = [];
      nodes.roll.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    },
  };
}

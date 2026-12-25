import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharge, MIN_CHARGE } from '../js/player/charge.js';
import { pullFor, strokeTimeline } from '../js/player/cue-pose.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} instead of ${b}`);

test('T-010.AC6: power follows the time held, up in 1.5 s, down in 1.5 s, and round again', () => {
  for (const [seconds, want] of [[0.3, 0.2], [0.75, 0.5], [1.5, 1], [2.25, 0.5], [3.75, 0.5], [4.5, 1], [6.3, 0.2]]) {
    for (const fps of [30, 60, 144]) {
      const c = createCharge();
      c.press(1000);
      for (let t = 1000; t < 1000 + seconds * 1000; t += 1000 / fps) c.powerAt(t); // what the screen asks for on the way
      near(c.release(1000 + seconds * 1000), want, 1e-9, `${seconds} s at ${fps} fps`);
    }
  }
  const c = createCharge();
  c.press(0);
  near(c.powerAt(3000), 0, 1e-9, 'empty after 3 s');
});

test('T-010.AC7: key repeat, a tap, a cancel and a stray release', () => {
  const c = createCharge();
  assert.equal(c.release(50), null, 'released without a press');
  c.press(0);
  for (let t = 500; t < 750; t += 30) c.press(t); // the operating system repeats a key that is held
  near(c.release(750), 0.5, 1e-9, 'repeat does not start over');
  c.press(1000);
  assert.equal(c.release(1000 + 1500 * MIN_CHARGE - 1), null, 'a tap is not a soft shot');
  assert.equal(c.held, false);
  c.press(2000);
  c.cancel();
  assert.equal(c.held, false);
  assert.equal(c.release(3000), null, 'letting go after a cancel does nothing');
  c.press(4000);
  assert.equal(c.release(3990), null, 'a clock that steps back');
});

test('the cue comes back with the power and goes forward at once from where it is', () => {
  let last = 0;
  for (let share = 0; share <= 1; share += 0.1) {
    const pull = pullFor(0.4 + share * 6.6, { maxPull: 0.2, share });
    assert.ok(pull >= last && pull <= 0.2);
    last = pull;
  }
  const line = strokeTimeline(3, { drawn: 0.12, maxFollow: 0.1 });
  assert.equal(line.offsetAt(-1), 0.12);
  assert.equal(line.offsetAt(0), 0.12);
  let x = 0.12;
  for (let t = 0; t < line.total; t += 0.004) { const y = line.offsetAt(t); assert.ok(y <= x + 1e-12); x = y; }
  near(line.offsetAt(line.contactAt), 0, 1e-9, 'tip on ball');
  assert.ok(line.contactAt < 0.12, `forward in ${line.contactAt} s`);
  assert.equal(strokeTimeline(3).offsetAt(0), 0, 'a shot by the button still starts at the ball');
});

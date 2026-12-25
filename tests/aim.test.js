import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, POCKETS, R } from '../js/physics.js';
import { predict, cutShot, aimForOffset, aimForThickness, aimForPocket, thicknessFraction, cutFromThickness, throwLabel } from '../js/aim.js';

const setup = (cue, obj) => { const c = createBall(0, cue.x, cue.y); const o = createBall(1, obj.x, obj.y); return [c, o]; };
const shot = (angle) => ({ angle, speed: 1.5, a: 0, b: 0 });

test('thickness fractions and cut angles match the usual table', () => {
  assert.equal(thicknessFraction(0.5), '1/2');
  assert.equal(thicknessFraction(0.76), '3/4');
  assert.equal(thicknessFraction(1), '1/1');
  assert.ok(Math.abs(cutFromThickness(0.5) - 30) < 1e-9);
  assert.ok(Math.abs(cutFromThickness(0.25) - 48.59) < 0.01);
});

test('aimForThickness produces the requested overlap in the real prediction', () => {
  const [c, o] = setup({ x: -0.8, y: -0.1 }, { x: 0.2, y: 0.05 });
  for (const t of [1, 0.75, 0.5, 0.25, 0.125]) {
    for (const side of [1, -1]) {
      const { info } = predict([c, o], shot(aimForThickness(c, o, t, side)), 1);
      assert.ok(info.hit, `hit t=${t}`);
      assert.ok(Math.abs(info.thickness - t) < 0.005, `t=${t} got ${info.thickness}`);
      if (t < 1) assert.equal(Math.sign(info.cut), side);
    }
  }
});

test('aimForPocket sends the object ball into the side pocket', () => {
  for (const [obj, idx, cut] of [[{ x: 0.25, y: 0.3 }, 5, 25], [{ x: 0.3, y: -0.25 }, 4, 20], [{ x: -0.35, y: 0.2 }, 5, 15]]) {
    const start = cutShot(obj, POCKETS[idx], cut, 0.6);
    const [c, o] = setup(start.cue, obj);
    const r = aimForPocket(c, o, POCKETS[idx], { balls: [c, o], shot: { speed: 2.5, a: 0, b: 0 }, tMax: 4 });
    assert.ok(r);
    assert.ok(Math.abs(Math.abs(r.cut) - cut) < 4);
    const { info } = predict([c, o], { ...shot(r.angle), speed: 2.5 }, 4);
    assert.equal(info.pocketOf[1], idx);
  }
});

test('aimForOffset: signed lateral offset maps to thickness and side', async () => {
  const { R } = await import('../js/physics.js');
  const [c, o] = setup({ x: -0.8, y: -0.1 }, { x: 0.2, y: 0.05 });
  for (const [s, t] of [[0, 1], [R, 0.5], [-R, 0.5], [1.98 * R, 0.01]]) {
    const { info } = predict([c, o], shot(aimForOffset(c, o, s)), 1);
    assert.ok(info.hit);
    assert.ok(Math.abs(info.thickness - t) < 0.006, `s=${s} got ${info.thickness}`);
    if (s !== 0) assert.equal(Math.sign(info.cut), Math.sign(s));
  }
  assert.equal(aimForOffset(createBall(0, 0, 0), createBall(1, 0.05, 0), 0), null);
});

test('T-012.AC22 the analysis tells how friction turns the object ball: a cut goes fuller, outside spin takes that away', () => {
  const [c, o] = setup({ x: 0, y: 0 }, { x: 0.2, y: 0 }); // close, so that the cue ball arrives still sliding
  for (const side of [1, -1]) {
    const angle = aimForThickness(c, o, 0.5, side); // the object ball leaves to the left for +1
    const plain = predict([c, o], { ...shot(angle), speed: 1.2, b: -0.08 }, 1).info;
    assert.ok(plain.thrown * side < -2, `${plain.thrown}`);
    assert.match(throwLabel(plain), /^[2-6]\.\d° \(dày hơn\)$/);
    const outside = predict([c, o], { ...shot(angle), speed: 1.2, a: side * 0.45, b: -0.08 }, 1).info;
    assert.ok(outside.thrown * side > 0, `${outside.thrown}`);
    assert.match(throwLabel(outside), /mỏng hơn/);
  }
  const straight = predict([c, o], { ...shot(aimForOffset(c, o, 0)), a: 0.2 }, 1).info;
  assert.match(throwLabel({ ...straight, cut: 0, absCut: 0 }), /sang trái/, 'right spin throws it to the left');
  // a ball frozen to the object ball turns it as well, whatever the size of the turn
  for (const at of [30, 60, 100, 150].map((d) => (d * Math.PI) / 180)) {
    const next = createBall(2, o.x + 2 * R * 1.00001 * Math.cos(at), 2 * R * 1.00001 * Math.sin(at));
    for (const t of [1, 0.75, 0.5]) {
      const { info } = predict([c, o, next], shot(aimForThickness(c, o, t, 1)), 1);
      const single = predict([c, info.object.id === 1 ? o : next], shot(aimForThickness(c, o, t, 1)), 1).info;
      if (info.thrown !== null) assert.ok(Math.abs(info.thrown - single.thrown) < 0.4, `${info.thrown} instead of ${single.thrown}`);
      else assert.equal(throwLabel(info), null);
    }
  }
});

test('T-012.AC24 the turn shown for the cue ball is the one it has made when it rolls', () => {
  const [c, o] = setup({ x: -0.5, y: 0 }, { x: 0, y: 0 });
  for (const b of [0.3, 0, -0.3]) {
    const s = { ...shot(aimForThickness(c, o, 0.5, 1)), speed: 1.6, b };
    const { info, sim } = predict([c, o], s, 6);
    const rail = sim.events.find((e) => e.type === 'cushion' && e.id === 0)?.t ?? Infinity;
    const [p, q] = sim.paths[0].filter((k) => k[2] < rail - 0.02).slice(-2);
    const real = Math.abs(((Math.atan2(q[1] - p[1], q[0] - p[0]) - info.inDir) * 180) / Math.PI);
    assert.ok(Math.abs(info.cueTurn - real) < 1.5, `b ${b}: shown ${info.cueTurn}, rolled ${real}`);
  }
});

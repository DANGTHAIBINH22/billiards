import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, strike, simulate } from '../js/physics.js';
import { createFilm, captionAt, hitText } from '../js/film.js';
import { cueSpec } from '../js/gear.js';

const { mass, e, endMass } = cueSpec();
const table = () => [createBall(0, -0.4, 0), createBall(1, 0.3, 0.02), createBall(2, 0.9, -0.3)];
const shot = { angle: 0, speed: 2, a: 0.1, b: 0.2, elev: 0.05, endMass, stick: { mass, e } };
const places = (balls) => balls.map((b) => [b.x, b.y, b.active]);

test('T-020 a film ends where the same shot ends on the table', () => {
  const live = table();
  strike(live[0], shot.angle, shot.speed, shot.a, shot.b, shot.elev, false, endMass, shot.stick);
  const sim = simulate(live, { tMax: 30 });
  const film = createFilm({ balls: table(), shot });
  assert.deepEqual(places(film.final), places(sim.final));
  while (!film.done) film.step(1 / 60);
  assert.deepEqual(places(film.balls), places(sim.final));
});

test('T-020 winding to a moment shows what playing up to it shows, back and forth', () => {
  const film = createFilm({ balls: table(), shot });
  const other = createFilm({ balls: table(), shot });
  for (let t = 0; t < 1.1 - 1e-9; t += 1 / 480) other.step(1 / 480);
  film.seek(film.duration);
  film.seek(1.1);
  assert.deepEqual(places(film.balls), places(other.balls));
  film.seek(0);
  assert.deepEqual(places(film.balls), places(table()));
  while (!film.done) film.step(0.02);
  assert.deepEqual(places(film.balls), places(film.final));
});

test('T-020 the film says what happens in order, the hit first', () => {
  const film = createFilm({ balls: table(), shot });
  assert.equal(film.hit.id, 1);
  assert.match(film.story[0].text, /^Bi cái chạm bi 1/);
  assert.equal(captionAt(film.story, 0), null);
  assert.equal(captionAt(film.story, film.duration), film.story.at(-1).text);
  assert.ok(film.story.every((s, i, all) => i === 0 || s.t >= all[i - 1].t));
});

test('T-020 thickness and side are told as the player sees them', () => {
  // The ball lies to the left of the way, so it is its right cheek that is met
  const film = createFilm({ balls: [createBall(0, -0.4, 0), createBall(1, 0.3, 0.028575)], shot: { ...shot, a: 0 } });
  assert.match(hitText(film.hit), /1\/2 bi, má phải/);
  const other = createFilm({ balls: [createBall(0, -0.4, 0), createBall(1, 0.3, -0.028575)], shot: { ...shot, a: 0 } });
  assert.match(hitText(other.hit), /1\/2 bi, má trái/);
});

test('T-020 a ball met twice at one moment, as on a rail, is told once', () => {
  const list = JSON.parse(readFileSync(new URL('../lessons/chay-dan/index.json', import.meta.url), 'utf8')).groups.flatMap((g) => g.drills);
  for (const d of list) {
    const [angle, power, a, b] = d.shot;
    const film = createFilm({ balls: d.balls.map(([id, x, y]) => createBall(id, x, y)), shot: { ...shot, angle: (angle * Math.PI) / 180, speed: 0.4 + power * 0.055, a, b } });
    assert.ok(film.story.filter((s) => s.text.startsWith(`Bi cái chạm bi ${film.hit.id} `)).length === 1, d.id);
  }
});

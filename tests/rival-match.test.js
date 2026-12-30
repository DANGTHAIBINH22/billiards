// The computer against itself: whole racks and matches by the real rules, at every level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/rival/levels.js';
import { playMatch } from '../tools/rival-league.mjs';

const NAMES = Object.keys(LEVELS);
for (const kind of [8, 9, 10]) {
  for (const [i, level] of NAMES.entries()) {
    test(`${kind}-ball, ${level}: a rack is played to its end by the rules`, () => {
      const other = NAMES[(i + 1) % NAMES.length]; // playMatch throws on anything a person would not be let do
      const m = playMatch({ kind, levels: [level, other], seed: 40 + kind + i });
      assert.equal(m.winners.length, 1);
      assert.ok(m.shots < 150, `${m.shots} shots`);
    });
  }
}

test('a match goes on over several racks with the break taking turns', () => {
  const m = playMatch({ kind: 9, levels: ['good', 'new'], race: 2, seed: 5 });
  assert.ok(m.winners.length >= 2 && Math.max(...m.score) === 2);
  assert.ok(m.by[0].breaks > 0 && m.by[1].breaks > 0);
});

test('better levels make more of their shots', () => {
  const made = (level) => {
    let n = 0;
    for (let i = 0; i < 6; i++) { const m = playMatch({ kind: 8, levels: [level, level], seed: 90 + i, stop: (g, log) => log.shots > 12 }); n += (m.by[0].pots + m.by[1].pots) / Math.max(1, m.by[0].tried + m.by[1].tried) / 6; }
    return n;
  };
  const [low, high] = [made('new'), made('pro')];
  assert.ok(high > low + 0.25, `${low.toFixed(2)} against ${high.toFixed(2)}`);
});

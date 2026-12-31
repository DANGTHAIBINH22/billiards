// node tools/chay-dan/build.mjs [dir of fresh solutions]: takes them into solved.json, then writes lessons/chay-dan/index.json
// from solved.json and texts.mjs. The site and the game read only that file.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { createBall } from '../../js/physics.js';
import { createFilm } from '../../js/film.js';
import { cueElevation } from '../../js/player/cue-pose.js';
import { engineShot, legalOf, play, traits } from './solve.mjs';
import { evaluateGoal } from '../../js/lesson.js';
import { drillScenario } from '../../js/site/drills.js';
import { slopes } from '../../tests/hand-headers.js';
import { LAYOUTS } from './layouts.mjs';
import { GROUPS, TEXTS } from './texts.mjs';

const here = (p) => new URL(p, import.meta.url);
const file = here('solved.json');
const solved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const [, , fresh] = process.argv;
if (fresh) for (const f of readdirSync(fresh)) { const { id, end, ...s } = JSON.parse(readFileSync(`${fresh}/${f}`, 'utf8')); solved[id] = s; }
const known = LAYOUTS.filter((l) => solved[l.id]).map((l) => l.id);
writeFileSync(file, `{\n${known.sort().map((id) => `  "${id}": ${JSON.stringify(solved[id])}`).join(',\n')}\n}\n`);

/** Fewest points that stay within `eps` m of the way (Douglas and Peucker). */
function simplify(pts, eps) {
  const [p, q] = [pts[0], pts.at(-1)];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  let far = 0;
  let k = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = l < 1e-9 ? Math.hypot(pts[i][0] - p[0], pts[i][1] - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - pts[i][1]) - (p[0] - pts[i][0]) * (q[1] - p[1])) / l;
    if (d > far) { far = d; k = i; }
  }
  return far > eps ? [...simplify(pts.slice(0, k + 1), eps).slice(0, -1), ...simplify(pts.slice(k), eps)] : [p, q];
}
const r3 = (v) => Number(v.toFixed(3));

/** How hard: how often a player of the computer's "Phong trào" level gets the best this exercise has to give. */
const levelOf = ({ level, casual }) => { const p = level === 'dui' ? casual.dui : casual.ok - 0.15; return p >= 0.7 ? 1 : p >= 0.5 ? 2 : 3; };

/** The power the cue starts with: 25, or the nearest at which simply pressing "Đánh" is no solution. */
function startPower(d) {
  for (const from of [25, 20, 30, 35, 40, 45, 15]) {
    const { balls, shot, goal } = drillScenario({ ...d, from });
    const start = balls.map((b) => createBall(b.id, b.x, b.y));
    const passes = slopes(start, (shot.angle * Math.PI) / 180, shot).some((elev) => {
      const film = createFilm({ balls: start, shot: { ...engineShot(shot), elev } });
      return evaluateGoal(goal, film.all, film.final, start).level === 'dui';
    });
    if (!passes) return from;
  }
  throw new Error(`${d.id}: the straight shot solves it`);
}

function drill(spec) {
  const s = solved[spec.id];
  const { title, goal, tip } = TEXTS[spec.id];
  const start = s.balls.map((b) => createBall(b.id, b.x, b.y));
  const shot = engineShot(s.shot);
  const r = play(spec, start, shot);
  if (r.level !== s.level) throw new Error(`${spec.id}: ${r.level} instead of ${s.level}`);
  const film = createFilm({ balls: start, shot: { ...shot, elev: cueElevation(start[0], shot.angle, { tipA: shot.a, tipB: shot.b, balls: start }), endMass: undefined, stick: null } });
  const f = traits(r);
  const d = {
    id: spec.id, title, goal, tip, level: levelOf(s), best: s.level, kind: spec.kind, ...(spec.suit && { suit: spec.suit }), first: legalOf(spec, start).includes(f.id) ? f.id : legalOf(spec, start)[0],
    balls: s.balls.map((b) => [b.id, b.x, b.y]), shot: [s.shot.angle, s.shot.power, s.shot.a, s.shot.b],
    ways: Object.fromEntries([...film.paths].map(([id, path]) => [id, simplify(path, 0.008).map(([x, y]) => [r3(x), r3(y)])])),
  };
  const from = startPower(d);
  return from === 25 ? d : { ...d, from };
}

const easy = (d) => { const s = solved[d.id]; return s.level === 'dui' ? s.casual.dui : s.casual.ok - 0.15; };
const groups = GROUPS.map((g) => ({
  ...g, drills: LAYOUTS.filter((l) => l.cat === g.id && solved[l.id]).map(drill).sort((p, q) => p.level - q.level || easy(q) - easy(p)),
})).filter((g) => g.drills.length);
mkdirSync(here('../../lessons/chay-dan/'), { recursive: true });
writeFileSync(here('../../lessons/chay-dan/index.json'), `{"v":1,"groups":[\n${groups.map((g) => `{"id":${JSON.stringify(g.id)},"title":${JSON.stringify(g.title)},"about":${JSON.stringify(g.about)},"drills":[\n${g.drills.map((d) => JSON.stringify(d)).join(',\n')}\n]}`).join(',\n')}\n]}\n`);
const all = groups.flatMap((g) => g.drills);
console.log(`${all.length} exercises, ${all.filter((d) => d.best === 'dui').length} dui`);
for (const g of groups) console.log(g.title, g.drills.length, 'levels', [1, 2, 3].map((l) => g.drills.filter((d) => d.level === l).length).join('/'));
console.log('missing:', LAYOUTS.filter((l) => !solved[l.id]).map((l) => l.id).join(' '));

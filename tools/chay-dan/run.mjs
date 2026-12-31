// node tools/chay-dan/run.mjs layouts-file out-dir id... : solves in this process, one JSON per layout
import { writeFileSync, existsSync } from 'node:fs';
import { solve, traits } from './solve.mjs';
import { LAYOUTS } from './layouts.mjs';
const [, , out, ...ids] = process.argv;
for (const spec of LAYOUTS.filter((l) => ids.includes(l.id))) {
  const t = performance.now();
  const s = solve(spec, process.env.LOUD ? console.log : undefined);
  const sec = ((performance.now() - t) / 1000).toFixed(0);
  if (!s) { console.log(`${spec.id}: NOTHING (${sec}s)`); continue; }
  const f = traits(s.result);
  console.log(`${spec.id}: ${s.result.level} good ${s.good.dui.toFixed(2)}/${s.good.ok.toFixed(2)} casual ${s.casual.dui.toFixed(2)}/${s.casual.ok.toFixed(2)} | ${JSON.stringify(s.shot)} v${f.speed.toFixed(2)} th${f.th?.toFixed(2)} before[${f.before}] cue[${f.after}] obj${f.id}[${f.obj}] hits${f.hits} near${(f.near * 100).toFixed(0)}cm(${f.by}) dist${f.dist.toFixed(2)} cd${f.cd.toFixed(2)} od${f.od?.toFixed(2)} rail${(100 * f.rail).toFixed(0)} seen${f.seen.toFixed(2)} (${sec}s)`);
  writeFileSync(`${out}/${spec.id}.json`, JSON.stringify({ id: spec.id, balls: s.start.map((b) => ({ id: b.id, x: b.x, y: b.y })), shot: s.shot, level: s.result.level, good: s.good, casual: s.casual, end: s.result.balls.map((b) => ({ id: b.id, x: +b.x.toFixed(4), y: +b.y.toFixed(4), on: b.active })) }));
}

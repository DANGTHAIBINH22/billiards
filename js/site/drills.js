// The safety exercises ("chạy đạn"): their list, how one becomes a table to play on, and the best result of each.
// lessons/chay-dan/index.json is written by tools/chay-dan/build.mjs, which works the model shots out with the engine.
import { validateScenario } from '../scenario.js';
import { loadJson } from './catalog.js';
import { browserStorage } from './progress.js';

export const DRILLS_PAGE = '/bai-hoc/chay-dan/';
export const LEVELS = { 1: 'Dễ', 2: 'Vừa', 3: 'Nâng cao' };
const GRADES = { dui: 'Đui', kho: 'Khó', de: 'Còn dễ', loi: 'Không đạt' };
export const gradeLabel = (level) => GRADES[level] ?? '';

/** Flat, in order, each with its group. Throws when the file is not shaped as expected. */
export function flattenDrills(index) {
  if (!Array.isArray(index?.groups)) throw new Error('Danh sách bài chạy đạn không hợp lệ');
  return index.groups.flatMap((g) => g.drills.map((d) => ({ ...d, groupId: g.id, groupTitle: g.title, levelLabel: LEVELS[d.level] })));
}

let kept = null;
/** @returns the list; kept once it is there */
export async function loadDrills(fetchImpl = fetch) {
  kept ??= loadJson('chay-dan/index.json', 'danh sách bài chạy đạn', fetchImpl).catch((err) => { kept = null; throw err; });
  const index = await kept;
  return Object.assign(flattenDrills(index), { groups: index.groups });
}

export function findDrill(list, id) {
  const i = list.findIndex((d) => d.id === id);
  if (i < 0) throw new Error('Không tìm thấy bài chạy đạn này');
  return i;
}

const START_POWER = 25;
/** The table of an exercise. The cue starts out pointing at the ball that has to be hit, with a power (`from`, where 25 will not do) that solves nothing. */
export function drillScenario(d) {
  const balls = d.balls.map(([id, x, y]) => ({ id, x, y }));
  const cue = balls.find((b) => b.id === 0);
  const first = balls.find((b) => b.id === d.first);
  const [angle, power, a, b] = d.shot;
  return validateScenario({
    v: 1, id: d.id, title: d.title, prompt: d.goal, balls,
    shot: { angle: (Math.atan2(first.y - cue.y, first.x - cue.x) * 180) / Math.PI, power: d.from ?? START_POWER, a: 0, b: 0 },
    demo: { angle, power, a, b },
    goal: { safety: d.kind === 8 ? { kind: 8, suit: d.suit } : { kind: d.kind } },
    lines: 'aim', view: 'top',
  });
}

// ---------- Best results, kept in this browser ----------
export const DRILLS_KEY = 'bida.drills.v1';
const RANK = { kho: 1, dui: 2 };

export function readDrills(storage = browserStorage()) {
  const best = {};
  try {
    const raw = JSON.parse(storage?.getItem(DRILLS_KEY));
    for (const [id, level] of Object.entries(raw?.v === 1 && raw.best ? raw.best : {})) if (Object.hasOwn(RANK, level)) best[id] = level;
  } catch { /* nothing kept, or not by us */ }
  return { v: 1, best };
}

/** Keep a result if it beats what is there. Returns whether anything was stored. */
export function saveDrill(id, level, storage = browserStorage()) {
  if (!storage || !Object.hasOwn(RANK, level)) return false;
  const now = readDrills(storage);
  if (Object.hasOwn(now.best, id) && RANK[now.best[id]] >= RANK[level]) return false;
  now.best[id] = level;
  try { storage.setItem(DRILLS_KEY, JSON.stringify(now)); return true; } catch { return false; }
}

/** As good as this exercise gets: some leave nothing to hide behind. */
export const isMastered = (d, best) => RANK[best[d.id]] >= RANK[d.best];

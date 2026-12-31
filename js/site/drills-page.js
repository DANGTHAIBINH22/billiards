// The list of safety exercises: a picture of each, what it asks, and how far the player has come.
import { gradeLabel, isMastered, loadDrills, readDrills, DRILLS_KEY, LEVELS } from './drills.js';

const $ = (id) => document.getElementById(id);
const drillUrl = (id) => `/gia-lap/?drill=${encodeURIComponent(id)}`;
const NS = 'http://www.w3.org/2000/svg';
const HX = 1.27;
const HY = 0.635;
const R = 0.0286;
const COLOURS = ['#ffffff', '#f2c230', '#2f6fd6', '#d8402f', '#6b3fa0', '#ef7d22', '#1f8a4c', '#8c2f39', '#1b1b1f'];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function svg(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
}

/** The table from above: balls where they start, and the ways of the model shot. Drawn larger than true, to be read small. */
function picture(d) {
  const root = svg('svg', { viewBox: '-1.36 -0.725 2.72 1.45', role: 'img', 'aria-label': `Sơ đồ: ${d.title}` });
  svg('rect', { x: -1.36, y: -0.725, width: 2.72, height: 1.45, rx: 0.06, class: 'rail' }, root);
  svg('rect', { x: -HX, y: -HY, width: 2 * HX, height: 2 * HY, class: 'cloth' }, root);
  for (const x of [-HX, 0, HX]) for (const y of [-HY, HY]) svg('circle', { cx: x, cy: y * 1.03, r: 0.062, class: 'pocket' }, root);
  for (const [id, pts] of Object.entries(d.ways)) {
    svg('polyline', { points: pts.map(([x, y]) => `${x},${-y}`).join(' '), class: id === '0' ? 'way cue' : Number(id) === d.first ? 'way first' : 'way' }, root);
  }
  const end = d.ways[0]?.at(-1);
  if (end) svg('circle', { cx: end[0], cy: -end[1], r: R * 1.45, class: 'stop' }, root);
  for (const [id, x, y] of d.balls) {
    const g = svg('g', { transform: `translate(${x} ${-y})` }, root);
    svg('circle', { r: R * 1.45, fill: COLOURS[id > 8 ? id - 8 : id], stroke: id > 8 ? '#fff' : 'rgba(0,0,0,.5)', 'stroke-width': id > 8 ? 0.014 : 0.006 }, g);
    if (id) svg('text', { x: 0, y: -0.062, class: 'num' }, g).textContent = id;
  }
  return root;
}

function card(d, best) {
  const a = el('a', `drill-card${isMastered(d, best) ? ' done' : ''}`);
  a.href = drillUrl(d.id);
  a.id = d.id;
  const text = el('span', 'drill-text');
  const line = el('span', 'drill-meta');
  line.append(el('span', '', `${LEVELS[d.level]} · ${d.kind} bi`));
  const got = best[d.id];
  if (got) line.append(el('span', `grade ${got}`, gradeLabel(got)));
  else if (d.best === 'kho') line.append(el('span', '', 'tối đa: khó'));
  text.append(el('span', 'drill-title', d.title), line);
  a.append(picture(d), text);
  return a;
}

let list = null;
let filter = '0';

function paint() {
  if (!list) return;
  const { best } = readDrills();
  const root = $('drills');
  root.setAttribute('aria-busy', 'false');
  const wanted = (d) => (filter === '0' ? true : filter === 'left' ? !isMastered(d, best) : d.level === Number(filter));
  const sections = list.groups.map((g) => {
    const mine = list.filter((d) => d.groupId === g.id && wanted(d));
    if (!mine.length) return null;
    const section = el('section', 'drill-group');
    const all = list.filter((d) => d.groupId === g.id);
    const h = el('h2', '', g.title);
    h.append(el('small', '', `${all.filter((d) => best[d.id]).length}/${all.length}`));
    const grid = el('div', 'drill-grid');
    grid.append(...mine.map((d) => card(d, best)));
    section.append(h, el('p', 'note', g.about), grid);
    return section;
  }).filter(Boolean);
  if (!sections.length) sections.push(el('p', 'state', filter === 'left' ? 'Bạn đã làm xong hết các bài.' : 'Không có bài nào ở mức này.'));
  root.replaceChildren(...sections);

  const passed = list.filter((d) => best[d.id]).length;
  const hooked = list.filter((d) => best[d.id] === 'dui').length;
  const next = list.find((d) => !best[d.id]) ?? list.find((d) => !isMastered(d, best)) ?? list[0];
  $('go').hidden = false;
  $('go').href = drillUrl(next.id);
  $('go').textContent = passed ? `Tập tiếp: ${next.title}` : 'Bắt đầu bài đầu tiên';
  $('progressLine').hidden = !passed;
  $('progressLine').replaceChildren(el('b', '', `Đã đạt ${passed}/${list.length} bài`), `, trong đó ${hooked} bài làm đui.`);
  $('filter').hidden = false;
}

async function boot() {
  window.__load?.done(); // from here on this page says itself what goes wrong
  try {
    list = await loadDrills();
  } catch (err) {
    const box = el('div', 'state');
    box.setAttribute('role', 'alert');
    const retry = el('button', 'btn', 'Thử lại');
    retry.type = 'button';
    retry.addEventListener('click', boot);
    box.append(el('p', '', `${err.message}. Kiểm tra mạng rồi thử lại nhé.`), retry);
    $('drills').replaceChildren(box);
    return;
  }
  paint();
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'center' }); // back from that exercise
}

$('filter').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  filter = b.dataset.level;
  for (const other of $('filter').children) other.setAttribute('aria-pressed', String(other === b));
  paint();
});
addEventListener('storage', (e) => { if (e.key === DRILLS_KEY || e.key === null) paint(); });
addEventListener('pageshow', (e) => { if (e.persisted) paint(); });
boot();

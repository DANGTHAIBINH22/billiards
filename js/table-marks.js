// Thin lines on the cloth: head string, long string, rack outline and break box, by game (WPA Rules of Play 2.1).
import * as THREE from 'three';
import { TABLE } from './physics.js';
import { BREAK_BOX_Y, FOOT_SPOT, HEAD_STRING_X, breakZone, rackOutline } from './racks.js';

const WIDTH = 0.0022; // m, a line drawn with a chalk pencil
const LIFT = 0.0003; // m above the cloth, under the spots

/** Lines as flat ribbons, one quad for each stretch. `paths`: lists of { x, y } on the table. */
function ribbons(paths) {
  const at = [];
  const index = [];
  for (const path of paths) for (let i = 1; i < path.length; i++) {
    const [p, q] = [path[i - 1], path[i]];
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = ((p.y - q.y) / d) * (WIDTH / 2);
    const ny = ((q.x - p.x) / d) * (WIDTH / 2);
    const n = at.length / 3;
    for (const [c, k] of [[p, 1], [p, -1], [q, 1], [q, -1]]) at.push(c.x + k * nx, LIFT, -(c.y + k * ny));
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap((v, i) => (i % 3 === 1 ? [] : [v])), 2));
  g.setIndex(index);
  return g;
}

/** What is drawn for a rack; without one only the lines every table has. */
export function markPaths(rack) {
  const { hx, hy } = TABLE;
  const paths = [
    [{ x: HEAD_STRING_X, y: -hy }, { x: HEAD_STRING_X, y: hy }],
    [{ x: FOOT_SPOT.x, y: 0 }, { x: hx, y: 0 }], // balls are spotted along this one
  ];
  if (!rack) return paths;
  const outline = rackOutline(rack);
  paths.push([...outline, outline[0]]);
  if (breakZone(rack) === 'box') for (const side of [-1, 1]) paths.push([{ x: HEAD_STRING_X, y: side * BREAK_BOX_Y }, { x: -hx, y: side * BREAK_BOX_Y }]);
  return paths;
}

/** @param material lit like the table's other small parts */
export function createMarks(material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'marks';
  let shown; // the rack drawn now; undefined before the first
  return Object.assign(mesh, {
    setRack(rack) {
      if (rack === shown) return;
      shown = rack;
      mesh.geometry.dispose();
      mesh.geometry = ribbons(markPaths(rack));
    },
  });
}

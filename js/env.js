// The pool hall: floor, panelled walls, sconces, a second table in the background, the lamp over our table,
// the lights and the reflections. Walls and background carry painted light, so they cost no lighting at run time.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from '../vendor/RectAreaLightUniformsLib.js';
import { TIERS } from './quality.js';
import { CLOTHS, DEFAULT_CLOTH } from './table-style.js';
import { LAMP, ROOM, installLampShadow } from './shading.js';

const FLOOR_Y = ROOM.floorY; // table cloth is at y = 0, so the table stands 0.8 m tall
const { hx: RW, hz: RD, height: H } = ROOM;
const SPOT_INTENSITY = 3.6; // cd, stands in for the area light on the low tier

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const floorTexture = () => canvasTexture(1024, 1024, (g) => {
  for (let i = 0; i < 16; i++) {
    // Two boards per row; the second runs over the edge of the tile and comes in again on the left.
    const cut = Math.random() * 500;
    const cut2 = cut + 300 + Math.random() * 200;
    const tones = [72 + Math.random() * 26, 72 + Math.random() * 26];
    for (const [x, w, shade] of [[cut2 - 1024, 1024, tones[1]], [cut, cut2 - cut, tones[0]], [cut2, 1024, tones[1]]]) {
      g.fillStyle = `rgb(${shade + 30}, ${shade + 4}, ${shade - 20})`;
      g.fillRect(x, i * 64, w, 64);
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(x, i * 64, 2, 64);
    }
    g.lineWidth = 1;
    for (let k = 0; k < 16; k++) {
      const y = i * 64 + 3 + Math.random() * 58;
      g.strokeStyle = `rgba(${Math.random() < 0.7 ? '0,0,0' : '160,110,70'},${0.08 + Math.random() * 0.16})`;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(300, y + (Math.random() - 0.5) * 7, 700, y + (Math.random() - 0.5) * 7, 1024, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, i * 64 + 62, 1024, 2);
  }
}, [3.4, 2.7]);

const PX = 128; // wall texture, pixels per metre
const DADO = 1.12; // m, height of the panelling
const SCONCE_H = 1.78; // m above the floor

/** One wall with its light already painted in: panelling below, plaster above, a warm pool around each sconce. */
const wallTexture = (len, sconces) => canvasTexture(len * PX, H * PX, (g, w, h) => {
  const y = (m) => h - m * PX;
  const box = (x0, y0, x1, y1, style) => { g.fillStyle = style; g.fillRect(x0 * PX, y(y1), (x1 - x0) * PX, (y1 - y0) * PX); };
  box(0, DADO, len, H, '#a3967a');
  for (let i = 0; i < 260; i++) { // uneven old plaster
    const [px, py, r] = [Math.random() * w, Math.random() * y(DADO), 20 + Math.random() * 90];
    const grd = g.createRadialGradient(px, py, 0, px, py, r);
    const rgb = Math.random() < 0.5 ? '60,50,36' : '205,190,160';
    grd.addColorStop(0, `rgba(${rgb},.09)`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd;
    g.fillRect(px - r, Math.max(0, py - r), 2 * r, Math.min(py + r, y(DADO)) - Math.max(0, py - r));
  }
  box(0, 0, len, DADO, '#80644a');
  const n = Math.round(len / 0.62);
  const step = len / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * step + 0.07;
    const x1 = (i + 1) * step - 0.07;
    box(i * step, 0, (i + 1) * step, DADO, `rgba(${Math.random() < 0.5 ? '0,0,0' : '120,70,40'},${Math.random() * 0.14})`);
    box(x0, 0.2, x1, DADO - 0.16, 'rgba(0,0,0,.42)'); // moulding in shadow
    box(x0 + 0.02, 0.2, x1, DADO - 0.18, 'rgba(165,122,84,.5)'); // its lit edge
    box(x0 + 0.03, 0.215, x1 - 0.015, DADO - 0.19, '#745a43');
  }
  box(0, DADO - 0.05, len, DADO, '#957453');
  box(0, DADO - 0.065, len, DADO - 0.05, 'rgba(0,0,0,.5)');
  box(0, 0, len, 0.14, '#553526');
  box(0, H - 0.09, len, H, '#5c4536');
  // Painted light: a dim even level, darker into the floor and ceiling, plus the pool around each sconce.
  const light = document.createElement('canvas');
  light.width = w / 4;
  light.height = h / 4;
  const lg = light.getContext('2d');
  lg.scale(0.25, 0.25);
  const base = lg.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#3a332c');
  base.addColorStop(0.55, '#5a5046');
  base.addColorStop(1, '#3c332b');
  lg.fillStyle = base;
  lg.fillRect(0, 0, w, h);
  lg.globalCompositeOperation = 'lighter';
  for (const s of sconces) {
    for (const [r, alpha] of [[2.6, 0.34], [1.1, 0.42]]) {
      const [px, py] = [s * PX, y(SCONCE_H + 0.16)];
      const grd = lg.createRadialGradient(px, py, 0, px, py, r * PX);
      for (let k = 0; k <= 8; k++) grd.addColorStop(k / 8, `rgba(255,208,150,${alpha * (1 - k / 8) ** 2})`);
      lg.fillStyle = grd;
      lg.fillRect(0, 0, w, h);
    }
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(light, 0, 0, w, h);
});

function framed(w, h, draw) {
  const map = canvasTexture(320, Math.round((320 * h) / w), draw);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: '#4c463e' }));
  const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.03), new THREE.MeshBasicMaterial({ color: '#130c08' }));
  rim.position.z = -0.017;
  pic.add(rim);
  return pic;
}

/** Frosted glass of a sconce: hottest at the bulb, warmer and dimmer to the rim. */
const shadeTexture = () => canvasTexture(8, 64, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  for (const [at, c] of [[0, '#b87a3c'], [0.45, '#ffdfae'], [0.7, '#ffe9c4'], [1, '#a8642c']]) grd.addColorStop(at, c);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
});

/** House rules, as on the wall of any Vietnamese pool hall. */
const rulesBoard = () => framed(0.8, 1.05, (g, w, h) => {
  g.fillStyle = '#1c2f27';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9c9a2';
  g.textAlign = 'center';
  g.font = 'bold 40px Georgia, "Times New Roman", serif';
  g.fillText('NỘI QUY', w / 2, 66);
  g.fillRect(w / 2 - 50, 84, 100, 2);
  g.font = '21px Georgia, "Times New Roman", serif';
  ['Giữ gìn mặt nỉ', 'Không ngồi lên bàn', 'Không hút thuốc', 'Trả cơ về giá', 'Tính giờ theo bàn'].forEach((s, i) => g.fillText(s, w / 2, 136 + i * 50));
});

/** A small club poster: three balls on cream paper. */
const poster = (title, colours) => framed(0.86, 1.12, (g, w, h) => {
  g.fillStyle = '#cdbf9c';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4a3a28';
  g.lineWidth = 3;
  g.strokeRect(14, 14, w - 28, h - 28);
  colours.forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(w / 2 + (i - 1) * 74, h * (i === 1 ? 0.3 : 0.46), 42, 0, 7);
    g.fill();
  });
  g.fillStyle = '#33271a';
  g.textAlign = 'center';
  g.font = 'bold 54px Georgia, "Times New Roman", serif';
  g.fillText(title, w / 2, h * 0.76);
  g.fillRect(w / 2 - 60, h * 0.82, 120, 3);
});

const basic = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

function mesh(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function buildWalls(room) {
  const glass = new THREE.MeshBasicMaterial({ map: shadeTexture(), color: new THREE.Color('#ffffff').multiplyScalar(2.2) });
  const brass = basic('#5a4020');
  const wall = (len, x, z, turn, sconces) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, z);
    g.rotation.y = turn;
    room.add(g);
    mesh(g, new THREE.PlaneGeometry(len, H), new THREE.MeshBasicMaterial({ map: wallTexture(len, sconces) }), 0, H / 2, 0);
    for (const s of sconces) {
      mesh(g, new THREE.CylinderGeometry(0.065, 0.045, 0.17, 16, 1, true), glass, s - len / 2, SCONCE_H, 0.1);
      mesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), brass, s - len / 2, SCONCE_H - 0.17, 0.08);
    }
    return g;
  };
  const back = wall(2 * RW, 0, -RD, 0, [2.2, 7, 11.8]);
  const front = wall(2 * RW, 0, RD, Math.PI, [2.2, 7, 11.8]);
  const left = wall(2 * RD, -RW, 0, Math.PI / 2, [2.1, 8.9]);
  wall(2 * RD, RW, 0, -Math.PI / 2, [1.6, 5.5, 9.4]);
  const hang = (g, o, x, y) => { o.position.set(x, y, 0.035); g.add(o); };
  hang(back, poster('BIDA', ['#8a2a1c', '#c49a2a', '#1f4a3a']), -2.4, 1.85);
  hang(back, rulesBoard(), 2.4, 1.85);
  hang(front, poster('9 BI', ['#1d3a6b', '#c49a2a', '#8a2a1c']), 2.3, 1.85);
  hang(front, poster('SÀI GÒN', ['#1f4a3a', '#7a1f1f', '#c49a2a']), -2.6, 1.85);

  // Cue rack between the sconces of the left wall.
  mesh(left, new THREE.BoxGeometry(1.1, 0.07, 0.07), basic('#2a180f'), 0, 0.35, 0.05);
  mesh(left, new THREE.BoxGeometry(1.1, 0.07, 0.07), basic('#2a180f'), 0, 1.45, 0.05);
  const stick = new THREE.CylinderGeometry(0.007, 0.011, 0.75, 10);
  const grip = new THREE.CylinderGeometry(0.011, 0.015, 0.72, 10);
  for (let i = 0; i < 8; i++) {
    mesh(left, stick, basic('#8a6a42'), -0.44 + i * 0.125, 1.42, 0.09);
    mesh(left, grip, basic(i % 3 ? '#1a1416' : '#3a1712'), -0.44 + i * 0.125, 0.69, 0.09);
  }
}

/** Another table further down the hall under its own lamp, painted rather than lit. Returns what changes its cloth. */
function buildSecondTable(room) {
  const g = new THREE.Group();
  g.position.set(4.75, 0, 0.5);
  g.rotation.y = Math.PI / 2;
  room.add(g);
  const paint = ({ edge, glow, fade }) => canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
    c.save();
    c.scale(1, h / w);
    const grd = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w * 0.56);
    grd.addColorStop(0, glow);
    grd.addColorStop(1, `rgba(${fade},0)`);
    c.fillStyle = grd;
    c.fillRect(0, 0, w, w);
    c.restore();
  });
  const bed = new THREE.MeshBasicMaterial();
  mesh(g, new THREE.PlaneGeometry(2.64, 1.37), bed, 0, 0.012, 0).rotation.x = -Math.PI / 2;
  const rail = basic('#24130c');
  const cushion = basic('#ffffff');
  for (const s of [-1, 1]) {
    mesh(g, new THREE.BoxGeometry(2.92, 0.09, 0.14), rail, 0, 0.005, s * 0.755);
    mesh(g, new THREE.BoxGeometry(0.14, 0.09, 1.65), rail, s * 1.39, 0.005, 0);
    mesh(g, new THREE.BoxGeometry(2.5, 0.036, 0.05), cushion, 0, 0.028, s * 0.66);
    mesh(g, new THREE.BoxGeometry(0.05, 0.036, 1.2), cushion, s * 1.295, 0.028, 0);
    for (const e of [-1, 1]) mesh(g, new THREE.CylinderGeometry(0.075, 0.095, 0.6, 16), basic('#120a07'), s * 1.1, -0.5, e * 0.55);
  }
  mesh(g, new THREE.BoxGeometry(2.86, 0.2, 1.6), basic('#1a0e09'), 0, -0.13, 0);
  const ball = new THREE.SphereGeometry(0.0286, 16, 12);
  [['#d8d2c2', -0.7, 0.1], ['#b98a10', 0.35, -0.2], ['#8f1a1a', 0.6, 0.28], ['#16306e', 0.05, 0.4], ['#141414', 0.85, -0.05]].forEach(([c, x, z]) => mesh(g, ball, basic(c, 0.8), x, 0.04, z));
  mesh(g, new THREE.BoxGeometry(2.0, 0.11, 0.36), basic('#0b1a14'), 0, 1.3, 0);
  mesh(g, new THREE.PlaneGeometry(1.9, 0.28), basic('#ffe2b4', 2.2), 0, 1.243, 0).rotation.x = Math.PI / 2;
  const hang = new THREE.CylinderGeometry(0.004, 0.004, 1.05, 6);
  for (const x of [-0.8, 0.8]) mesh(g, hang, basic('#1a1512'), x, 1.88, 0);
  // Light spilled on the floor around it.
  const pool = canvasTexture(128, 128, (c, w) => {
    const grd = c.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,200,140,.22)');
    grd.addColorStop(1, 'rgba(255,200,140,0)');
    c.fillStyle = grd;
    c.fillRect(0, 0, w, w);
  });
  mesh(g, new THREE.PlaneGeometry(5.4, 4), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false }), 0, FLOOR_Y + 0.004, 0).rotation.x = -Math.PI / 2;
  return (cloth) => {
    bed.map?.dispose();
    bed.map = paint(cloth.far);
    bed.needsUpdate = true;
    cushion.color.set(cloth.far.cushion);
  };
}

function buildFurniture(room) {
  const wood = new THREE.MeshStandardMaterial({ color: '#3a2116', roughness: 0.45 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#4d1518', roughness: 0.55 });
  const seat = new THREE.CylinderGeometry(0.19, 0.18, 0.07, 28);
  const stem = new THREE.CylinderGeometry(0.025, 0.035, 0.66, 14);
  const foot = new THREE.CylinderGeometry(0.19, 0.22, 0.03, 28);
  const put = (geo, mat, x, y, z) => { mesh(room, geo, mat, x, FLOOR_Y + y, z); };
  for (const [x, z] of [[-2.5, -3.5], [-1.7, -3.7], [1.6, 3.6], [2.4, 3.5], [-5.6, -1.9]]) {
    put(seat, seatMat, x, 0.72, z);
    put(stem, wood, x, 0.36, z);
    put(foot, wood, x, 0.015, z);
  }
  // High side table with a cube of chalk and a glass of iced tea.
  put(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 32), wood, -2.1, 0.98, -3.95);
  put(stem, wood, -2.1, 0.62, -3.95);
  put(stem, wood, -2.1, 0.33, -3.95);
  put(foot, wood, -2.1, 0.015, -3.95);
  put(new THREE.BoxGeometry(0.022, 0.022, 0.022), new THREE.MeshStandardMaterial({ color: '#2c62b8', roughness: 0.9 }), -2.0, 1.01, -3.85);
  put(new THREE.CylinderGeometry(0.035, 0.028, 0.12, 20), new THREE.MeshStandardMaterial({ color: '#8a5a22', roughness: 0.1 }), -2.2, 1.06, -3.9);
}

/** The lamp: a shallow housing, a rim around the opening, and the lit diffuser recessed inside it. */
function buildLamp(room) {
  const parts = [];
  const put = (geo, mat, x, y, z) => { parts.push(mesh(room, geo, mat, x, y, z)); return parts.at(-1); };
  const { halfL: l, halfW: w, y } = LAMP;
  const paint = new THREE.MeshStandardMaterial({ color: '#0d2118', roughness: 0.35, metalness: 0.2 });
  const brass = new THREE.MeshStandardMaterial({ color: '#9a7a3c', metalness: 1, roughness: 0.35 });
  const lid = new THREE.CylinderGeometry(1, 1, 1, 4, 1, false, Math.PI / 4); // four-sided: wider at the bottom
  lid.scale(Math.SQRT1_2, 1, Math.SQRT1_2);
  const top = put(lid, paint, 0, y + 0.075, 0);
  const p = lid.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) > 0;
    p.setXYZ(i, Math.sign(Math.round(p.getX(i) * 9)) * (up ? l - 0.12 : l + 0.045), up ? 0.055 : -0.055, Math.sign(Math.round(p.getZ(i) * 9)) * (up ? w - 0.09 : w + 0.045));
  }
  lid.computeVertexNormals();
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(2 * l + 0.1, 0.035, 0.02), brass, 0, y + 0.005, s * (w + 0.04));
    put(new THREE.BoxGeometry(0.02, 0.035, 2 * w + 0.1), brass, s * (l + 0.04), y + 0.005, 0);
    put(new THREE.PlaneGeometry(2 * l + 0.08, 0.034), basic('#d8c49a', 1.2), 0, y + 0.006, s * (w + 0.029)).rotation.y = s > 0 ? Math.PI : 0;
  }
  const tubes = canvasTexture(64, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 64);
    for (const [at, c] of [[0, '#cfc7b8'], [0.28, '#ffffff'], [0.5, '#e9e2d4'], [0.72, '#ffffff'], [1, '#cfc7b8']]) grd.addColorStop(at, c);
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  });
  const glow = put(new THREE.PlaneGeometry(2 * l + 0.06, 2 * w + 0.06), new THREE.MeshBasicMaterial({ map: tubes, color: new THREE.Color(LAMP.color).multiplyScalar(LAMP.radiance) }), 0, y + 0.012, 0);
  glow.rotation.x = Math.PI / 2;
  const drop = FLOOR_Y + H - top.position.y;
  for (const x of [-0.8, 0.8]) put(new THREE.CylinderGeometry(0.004, 0.004, drop, 6), basic('#1a1512'), x, top.position.y + drop / 2, 0);
  return { parts, glow };
}

export function buildRoom(scene, renderer) {
  installLampShadow();
  RectAreaLightUniformsLib.init();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const dusk = new THREE.Color('#0d0a08');
  scene.background = dusk;
  scene.fog = new THREE.Fog(dusk, 8, 26);

  const room = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.42 });
  const floor = mesh(room, new THREE.PlaneGeometry(2 * RW, 2 * RD), floorMat, 0, FLOOR_Y, 0);
  floor.rotation.x = -Math.PI / 2;
  // The table's shadow from a two-metre lamp has no edge anywhere: painted, since a shadow map would draw one.
  const shade = canvasTexture(256, 256, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [at, a] of [[0, 0.82], [0.45, 0.76], [0.65, 0.45], [0.85, 0.12], [1, 0]]) grd.addColorStop(at, `rgba(0,0,0,${a})`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
  mesh(room, new THREE.PlaneGeometry(6.4, 4.4), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }), 0, FLOOR_Y + 0.002, 0).rotation.x = -Math.PI / 2;
  mesh(room, new THREE.PlaneGeometry(2 * RW, 2 * RD), basic('#2a231c'), 0, FLOOR_Y + H, 0).rotation.x = Math.PI / 2;
  buildWalls(room);
  const paintSecondTable = buildSecondTable(room);
  const setCloth = (name) => paintSecondTable(CLOTHS[name]);
  setCloth(DEFAULT_CLOTH);
  buildFurniture(room);
  const lamp = buildLamp(room);
  scene.add(room);

  // The lamp is one long area light. Three cannot shadow those, so a spot at its centre lends its shadow map
  // (see installLampShadow); the spot itself only shines on the low tier, where the area light is off.
  const area = new THREE.RectAreaLight(LAMP.color, LAMP.radiance, 2 * LAMP.halfL, 2 * LAMP.halfW);
  area.position.set(0, LAMP.y, 0);
  area.lookAt(0, 0, 0);
  const spot = new THREE.SpotLight(LAMP.color, 0, 0, Math.PI / 3, 0.35, 1.6);
  spot.position.set(0, LAMP.y - 0.02, 0);
  spot.castShadow = true;
  spot.shadow.camera.near = 0.3;
  spot.shadow.camera.far = 3.2;
  spot.shadow.bias = -0.0004;
  scene.add(area, spot, spot.target, new THREE.HemisphereLight('#ffe0bd', '#5a4634', 0.55));

  const pmrem = new THREE.PMREMGenerator(renderer);
  let baked = null;

  /**
   * Render the environment map from our own room, from just above the cloth. The lit panel is left out: the area
   * light already gives its light and its highlight. Twice, so that the second pass sees the light of the first.
   */
  function bakeEnvironment(hiddenObjects = []) {
    const hidden = [lamp.glow, ...hiddenObjects].filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const eye = new THREE.CubeCamera(0.02, 30, target);
    eye.position.set(...ROOM.bake);
    for (let pass = 0; pass < 2; pass++) {
      eye.update(renderer, scene);
      const old = baked;
      baked = pmrem.fromCubemap(target.texture);
      scene.environment = baked.texture;
      old?.dispose();
    }
    target.dispose();
    for (const o of hidden) o.visible = true;
  }

  function setQuality(tier) {
    const t = TIERS[tier];
    area.visible = t.areaLight;
    // The floor fills the picture in the overhead views; its faint gloss is worth paying for on the high tier only.
    if (t.ballReflection > 1) delete floorMat.defines.LAMP_MATTE;
    else floorMat.defines.LAMP_MATTE = '';
    floorMat.needsUpdate = true;
    spot.intensity = t.areaLight ? 0 : SPOT_INTENSITY;
    spot.shadow.normalBias = t.areaLight ? 0.002 : 0.006; // on the low tier balls shade themselves through the map
    if (spot.shadow.mapSize.x !== t.shadowMap) {
      spot.shadow.mapSize.set(t.shadowMap, t.shadowMap);
      spot.shadow.map?.dispose();
      spot.shadow.map = null;
    }
  }
  setQuality('high');

  // Until the caller bakes the finished scene, a plain sheet of cloth stands in for the table.
  const sheet = mesh(scene, new THREE.PlaneGeometry(2.54, 1.27), new THREE.MeshStandardMaterial({ color: CLOTHS[DEFAULT_CLOTH].bed, roughness: 1 }), 0, 0, 0);
  sheet.rotation.x = -Math.PI / 2;
  bakeEnvironment();
  scene.remove(sheet);
  sheet.geometry.dispose();
  sheet.material.dispose();

  return { floorY: FLOOR_Y, lampY: 1.3, lampParts: lamp.parts, bakeEnvironment, setQuality, setCloth };
}

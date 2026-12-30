// Cue models. Local +z runs from the tip towards the butt; the tip sits at the origin.
import * as THREE from 'three';
import { receiveLamp } from './shading.js';

/** Solid of revolution from [z, radius] pairs, with uv.x around and uv.y in metres along the cue. */
function turned(profile, mat) {
  const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z)), 40);
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i));
  g.rotateX(Math.PI / 2); // lathe axis y -> z
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const cyl = (rButt, rTip, len, z0, mat) => turned([[z0, rTip], [z0 + len, rButt]], mat);

const mat = (o) => receiveLamp(new THREE.MeshStandardMaterial(o), { key: 'cue' });

function canvasTexture(w, h, repeatY, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Straight-grained maple: long faint lines along the shaft, a few short dark flecks. Drawn once, shared. */
let maple = null;
function mapleTexture() {
  maple ??= canvasTexture(256, 1024, 1 / 0.36, (g, w, h) => {
    g.fillStyle = '#e2c08c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * w;
      g.strokeStyle = `rgba(${Math.random() < 0.65 ? '142,96,48' : '255,234,196'},${0.05 + Math.random() * 0.13})`;
      g.lineWidth = 0.6 + Math.random() * 2.6;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 3 * Math.random(), h * 0.3, x - 3 * Math.random(), h * 0.7, x, h);
      g.stroke();
    }
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(110,68,30,${0.12 + Math.random() * 0.2})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1.2, 8 + Math.random() * 26);
    }
  });
  return maple;
}

/** Irish linen: fine cross-wound thread with pale specks. */
const linenTexture = () => canvasTexture(256, 256, 1 / 0.02, (g, w, h) => {
  g.fillStyle = '#17171b';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, y, w, 2);
    for (let x = 0; x < w; x += 6) {
      g.fillStyle = `rgba(214,214,224,${Math.random() < 0.3 ? 0.5 : 0.1})`;
      g.fillRect(x, y + 3, 4, 3);
    }
  }
});

const steel = () => mat({ color: '#b9bec6', metalness: 1, roughness: 0.22 });

const DRAWN_TIP = 12.2; // mm, the tip the profile below was drawn with
const SLIM = 0.4; // m from the tip over which another tip size runs out into the same shaft

/** Give the front of a cue the thickness of its tip. */
function thicken(front, mm) {
  const k = mm / DRAWN_TIP;
  for (const { geometry } of front) {
    const { position } = geometry.attributes;
    const drawn = (geometry.userData.drawn ??= position.array.slice());
    for (let i = 0; i < position.count; i++) {
      const s = 1 + (k - 1) * Math.max(0, 1 - drawn[3 * i + 2] / SLIM);
      position.setXY(i, drawn[3 * i] * s, drawn[3 * i + 1] * s);
    }
    position.needsUpdate = true;
  }
}

const PLAY_LOOK = { cap: '#2c62b8', side: '#6b4a30', ferrule: '#efe9da', accent: '#8f1219' };
/** The break cue is told apart at the end the player looks at: hard pale tip, dark ferrule, blue rings. */
export const BREAK_LOOK = { cap: '#d8d2c0', side: '#c9c2ae', ferrule: '#1b1d22', accent: '#1f4f9e' };

/** The computer's own cue. */
export const RIVAL_LOOK = { cap: '#2f7a55', side: '#6b4a30', ferrule: '#efe9da', accent: '#1d6b4a' };

/**
 * Playing cue: maple shaft, white ferrule, blue tip, black butt with linen wrap and red ring accents.
 * userData.setFront({ mm, dark }) changes the tip size and the shaft.
 */
export function makeCue(look = PLAY_LOOK) {
  const L = 1.45;
  const g = new THREE.Group();
  const leather = mat({ color: look.side, roughness: 0.9 });
  const chalked = mat({ color: look.cap, roughness: 1 });
  const lacquer = mat({ color: '#0b0a0d', roughness: 0.16 });
  const red = mat({ color: look.accent, roughness: 0.25 });
  const wood = mat({ map: mapleTexture(), roughness: 0.38 });
  const carbon = mat({ color: '#23262c', roughness: 0.42 });
  const front = [
    // Domed tip: the chalked cap, then the leather side.
    turned([[0, 0.0001], [0.0002, 0.0018], [0.0009, 0.0037], [0.002, 0.0051], [0.0034, 0.0058], [0.0055, 0.0061], [0.0075, 0.0061]], chalked),
    turned([[0.0075, 0.0061], [0.012, 0.0061]], leather),
    turned([[0.012, 0.0062], [0.037, 0.0062], [0.0371, 0.0063]], mat({ color: look.ferrule, roughness: 0.3 })),
    // Pro taper: nearly straight where it slides on the hand, then opening up to the joint.
    turned([[0.037, 0.0063], [0.16, 0.00655], [0.3, 0.0072], [0.45, 0.0088], [0.6, 0.0108], [0.757, 0.0125]], wood),
  ];
  g.add(
    ...front,
    turned([[0.757, 0.0125], [0.758, 0.0135], [0.764, 0.0135]], red),
    turned([[0.764, 0.0135], [0.781, 0.0135]], steel()),
    turned([[0.781, 0.0135], [0.787, 0.0135]], red),
    cyl(0.0141, 0.0135, 0.113, 0.787, lacquer),
    cyl(0.0142, 0.0142, 0.004, 0.9, steel()),
    cyl(0.0144, 0.0142, 0.012, 0.904, red),
    cyl(0.0145, 0.0145, 0.004, 0.916, steel()),
    cyl(0.0152, 0.0144, 0.08, 0.92, lacquer),
    turned([[1.0, 0.0153], [1.002, 0.0155], [1.278, 0.0163], [1.28, 0.0161]], mat({ map: linenTexture(), roughness: 0.8 })),
    cyl(0.0165, 0.0161, 0.148, 1.28, lacquer),
    cyl(0.0166, 0.0166, 0.006, 1.408, steel()),
    turned([[1.428, 0.0162], [1.445, 0.0155], [L, 0.012], [L, 0.0001]], mat({ color: '#0a0a0a', roughness: 0.85 }))
  );
  g.userData.length = L;
  g.userData.shadowRadii = [0.0062, 0.016];
  g.userData.setFront = ({ mm, dark }) => {
    thicken(front, mm);
    front.at(-1).material = dark ? carbon : wood;
  };
  return g;
}

/** Jump cue: short, heavy-looking, hard white tip, glossy graphite body. */
export function makeJumpCue() {
  const L = 1.02;
  const g = new THREE.Group();
  const graphite = mat({ color: '#101217', roughness: 0.18 });
  g.add(
    turned([[0, 0.0001], [0.0003, 0.003], [0.0015, 0.0055], [0.003, 0.0065], [0.01, 0.0065]], mat({ color: '#e6e4dd', roughness: 0.6 })),
    cyl(0.0072, 0.0072, 0.03, 0.01, mat({ color: '#cfd2d6', roughness: 0.25 })),
    cyl(0.0165, 0.0075, 0.46, 0.04, graphite),
    turned([[0.5, 0.0165], [0.7, 0.0175], [0.92, 0.0182], [L - 0.004, 0.0185], [L, 0.015], [L, 0.0001]], graphite),
    cyl(0.0188, 0.0188, 0.012, 0.62, mat({ color: '#c08a12', roughness: 0.3 })),
    cyl(0.0192, 0.0192, 0.22, 0.7, mat({ map: linenTexture(), roughness: 0.85 }))
  );
  g.userData.length = L;
  g.userData.shadowRadii = [0.0072, 0.0185];
  return g;
}

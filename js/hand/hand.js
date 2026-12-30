// The player's bridge hand: loads the baked meshes, poses them to the cue and swaps bridges.
import * as THREE from 'three';
import { solvePose, poseAt, bonesOf, SLEEVE, sleeveSize } from './rig.js';
import { modelOf, posture } from './bridge.js';

export const KINDS = ['open', 'closed', 'rail', 'raised'];
export const SKINS = { light: '#d9a07c', tan: '#b9795a', brown: '#93593d', dark: '#6f432e' };
const SWAP = 0.42; // s to lift the hand, change the bridge and set it down again
const LIFT = 0.07; // m
const VIEWS = { Uint16Array, Int8Array, Uint8Array };

/** Split a baked file into its header and typed arrays. */
export function parseHand(buffer) {
  const len = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  const arrays = {};
  for (const [k, a] of Object.entries(header.arrays)) arrays[k] = new VIEWS[a.type](buffer, 4 + len + a.offset, a.length);
  return { header, arrays };
}

const boneMatrix = (b, out) => out.set(b.m[0], b.m[1], b.m[2], b.p[0], b.m[3], b.m[4], b.m[5], b.p[1], b.m[6], b.m[7], b.m[8], b.p[2], 0, 0, 0, 1);

function skinMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.58, sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color('#7a3322'), envMapIntensity: 0.8 });
  const u = { uSkin: { value: new THREE.Color(SKINS.tan) }, uGlove: { value: 1 } };
  m.userData.uniforms = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tint;\nattribute vec4 spot;\nvarying vec4 vTint;\nvarying vec4 vSpot;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; vSpot = spot; vRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkin; uniform float uGlove; varying vec4 vTint; varying vec4 vSpot; varying vec3 vRest;
float hHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hNoise(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hHash(i), hHash(i + vec3(1,0,0)), f.x), mix(hHash(i + vec3(0,1,0)), hHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hHash(i + vec3(0,0,1)), hHash(i + vec3(1,0,1)), f.x), mix(hHash(i + vec3(0,1,1)), hHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hHem() { return (vTint.b - 0.5) * 0.04; } // metres inside the glove's edge
float hGlove() { return uGlove * smoothstep(-0.0004, 0.0004, hHem()); }
float hCrease(vec3 p) { // folds of skin across the back of a finger joint, 0 to 1
  float d = (vSpot.r - 0.5) * 24.0 + (hNoise(p * 350.0) - 0.5) * 1.1; // mm from the joint
  vec3 k = (vec3(d + 2.3, d, d - 2.1)) / vec3(0.34, 0.45, 0.34);
  return min(dot(exp(-k * k), vec3(0.7, 1.0, 0.7)), 1.0) * smoothstep(0.62, 0.85, vSpot.g) * step(abs(vSpot.r - 0.5), 0.49); }
float hNailIn() { return (vTint.g - 0.5) * 0.012; } // metres inside a nail's outline
float hNail() { return smoothstep(-0.00015, 0.00015, hNailIn()); }
float hNailEdge() { float k = (hNailIn() + 0.0001) / 0.00035; return exp(-k * k); }
float hStrap() { float x = vSpot.b * 0.16 - 0.04; return smoothstep(-0.0165, -0.0160, x) * (1.0 - smoothstep(0.0055, 0.0060, x)); }
float hSeam() { return (1.0 - smoothstep(0.02, 0.05, abs(vSpot.g - 0.5))) * step(0.55, vSpot.b); } // along the sides of the fingers
float hHeight(vec3 p) { // pores and fine creases, or the ribs of a knitted glove, in metres
  float skin = 0.00010 * hNoise(p * 900.0) + 0.00016 * hNoise(p * vec3(520.0, 160.0, 260.0));
  float knit = 0.00016 * (0.5 + 0.5 * sin(p.x * 4200.0)) * (0.6 + 0.4 * sin(p.y * 4200.0));
  skin = skin * (1.0 - hNail()) - 0.00032 * hCrease(p) + 0.00030 * smoothstep(-0.0002, 0.0005, hNailIn());
  float strap = 0.0011 + 0.00010 * sin(p.y * 6000.0);
  knit = mix(knit, strap, hStrap()) + 0.00035 * hSeam();
  return mix(skin, knit, hGlove()); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float gl = hGlove();
float mottle = hNoise(vRest * 140.0) * 0.5 + hNoise(vRest * 420.0) * 0.5;
vec3 sk = uSkin * mix(vec3(1.0), vec3(1.10, 0.74, 0.68), vTint.r * 0.75) * (0.90 + 0.20 * mottle);
sk *= 1.0 - vec3(0.26, 0.34, 0.36) * hCrease(vRest);
sk = mix(sk, uSkin * vec3(1.20, 1.02, 1.02) + vec3(0.07, 0.035, 0.035), 0.8 * hNail());
sk *= 1.0 - 0.30 * hNailEdge();
vec3 gv = vec3(0.027, 0.029, 0.036) * (0.8 + 0.4 * mottle);
gv = mix(gv, vec3(0.055, 0.058, 0.068) * (0.85 + 0.3 * mottle), hStrap());
gv += vec3(0.034) * hSeam();
float seam = gl * (1.0 - smoothstep(0.0030, 0.0038, hHem()));
diffuseColor.rgb = mix(mix(sk, gv, gl), vec3(0.055, 0.058, 0.07), seam * 0.8);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.30, hNail()), 0.86, gl);')
      // stretch fabric catches light at a grazing angle, which is what separates one dark finger from the next
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor = mix(material.sheenColor, vec3(0.20, 0.21, 0.25), gl);\nmaterial.sheenRoughness = mix(material.sheenRoughness, 0.42, gl);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ // bump from the height above, using screen-space derivatives (no texture coordinates on a baked hand)
  vec3 dx = dFdx(-vViewPosition); vec3 dy = dFdy(-vViewPosition);
  float h0 = hHeight(vRest); float hx = hHeight(vRest + dFdx(vRest)) - h0; float hy = hHeight(vRest + dFdy(vRest)) - h0;
  vec3 r1 = cross(dy, normal); vec3 r2 = cross(normal, dx); float det = dot(dx, r1);
  float fade = 1.0 - smoothstep(0.0004, 0.0016, length(dx)); // below a pixel it would only shimmer
  normal = normalize(abs(det) * normal - fade * sign(det) * (hx * r1 + hy * r2)); }`);
  };
  return m;
}

/** Plain weave as a bump map; one tile is 4 mm of cloth. */
function weaveTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const over = (x + y) % 2;
    for (let i = 0; i < 8; i++) {
      const v = Math.round(90 + 130 * Math.sin((Math.PI * (i + 0.5)) / 8));
      g.fillStyle = `rgb(${v},${v},${v})`;
      if (over) g.fillRect(x * 8, y * 8 + i, 8, 1); else g.fillRect(x * 8 + i, y * 8, 1, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Shirt cuff and sleeve from the forearm back past the player's eye. Local +x points to the hand. */
function makeSleeve() {
  const { length: LENGTH, cuff: CUFF } = SLEEVE;
  const START = -SLEEVE.start; // the cuff's edge, behind the wrist
  const AROUND = 56;
  // Profile from inside the cuff, round its edge and back along the arm: [distance behind the edge, change of radius]
  const profile = [[0.03, -0.0045], [0.004, -0.0030], [0.0008, -0.0022], [0, -0.0010], [0.0008, 0], [0.0030, 0.0003], [0.0042, -0.0002], [0.0055, 0.0003]];
  for (let d = 0.012; d < CUFF - 0.006; d += 0.008) profile.push([d, 0.0003]);
  profile.push([CUFF - 0.005, 0.0003], [CUFF - 0.0038, -0.0003], [CUFF - 0.0025, 0.0003], [CUFF, 0], [CUFF + 0.0015, -0.0016]);
  for (let d = CUFF + 0.006; d < LENGTH; d += 0.007) profile.push([d, null]);
  const pos = [];
  const uv = [];
  const idx = [];
  profile.forEach(([d, bump], row) => {
    const loose = THREE.MathUtils.smoothstep(d, CUFF, CUFF + 0.05);
    const { wide, thick } = sleeveSize(d); // shared with the search for a place, so the arm that is checked is the arm that is drawn
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * 2 * Math.PI;
      // gathered at the cuff, then slack folds that run at a slant and fade in and out along the arm
      const gather = 0.0011 * Math.sin(a * 13 + 0.7) * Math.exp(-Math.max(0, d - CUFF) / 0.022);
      const slant = Math.sin(d * 62 + 2 * a + 1.4 * Math.sin(d * 19 + a)) * (0.5 + 0.5 * Math.sin(d * 23 + a + 1));
      const cross = Math.sin(d * 105 - 3 * a + 0.8) * (0.5 + 0.5 * Math.sin(d * 31 - 2 * a));
      const r = bump ?? loose * (0.0030 * slant + 0.0014 * cross) + gather;
      pos.push(START - d, Math.cos(a) * (wide + r), Math.sin(a) * (thick + r));
      uv.push((a * 0.05) / 0.004, d / 0.004);
    }
    if (row) for (let i = 0; i < AROUND; i++) {
      const p = row * (AROUND + 1) + i;
      const q = p - AROUND - 1;
      idx.push(q, p, q + 1, q + 1, p, p + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // one normal along the line where the tube closes on itself
  const n = g.attributes.normal;
  for (let row = 0; row < profile.length; row++) {
    const p = row * (AROUND + 1);
    const q = p + AROUND;
    const v = [n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)];
    const l = Math.hypot(...v) || 1;
    for (const k of [p, q]) n.setXYZ(k, v[0] / l, v[1] / l, v[2] / l);
  }
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({
    color: '#20293a', roughness: 0.94, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color('#56698c'),
    bumpMap: weaveTexture(), bumpScale: 0.6, side: THREE.DoubleSide,
  }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export async function loadHand(url = new URL('../../assets/hand/', import.meta.url).href, fetcher = fetch) {
  const files = await Promise.all(KINDS.map(async (kind) => {
    const res = await fetcher(`${url}${kind}.bin`);
    if (!res.ok) throw new Error(`hand ${kind}: ${res.status}`);
    return parseHand(await res.arrayBuffer());
  }));
  const material = skinMaterial();
  const hands = {};
  const models = {};
  const group = new THREE.Group(); // engine frame: x along the table, y across, z up
  group.rotation.x = -Math.PI / 2;
  const seat = new THREE.Group();
  group.add(seat);
  for (const { header, arrays } of files) {
    hands[header.kind] = header;
    const n = header.vertices;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = header.min[i % 3] + (arrays.pos[i] / 65535) * header.size[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(arrays.nor, 4), 3, 0, true));
    g.setAttribute('tint', new THREE.BufferAttribute(arrays.col, 4, true));
    g.setAttribute('spot', new THREE.BufferAttribute(arrays.spot, 4, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(arrays.joint, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(arrays.weight, 4, true));
    g.setIndex(new THREE.BufferAttribute(arrays.idx, 1));
    const rest = bonesOf(solvePose(poseAt(header.table, header.bindH, header.bindElev)));
    const bones = rest.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
    const inverses = rest.map((b) => boneMatrix(b, new THREE.Matrix4()).invert());
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.add(...bones); // all bones are placed directly in the mesh's own frame, no hierarchy
    mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
    mesh.frustumCulled = false; // the rest-pose bounds do not follow the bones
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    seat.add(mesh);
    models[header.kind] = { mesh, bones };
  }
  const sleeve = makeSleeve();
  seat.add(sleeve);

  let shown = null; // placement currently drawn
  let wanted = null;
  let swap = 0; // 1 -> 0 while changing bridges
  let offset = 0; // of the cue, see posture()
  const pose = (place, lift) => {
    const model = modelOf(place.kind);
    const bones = bonesOf(posture(hands[model], place, offset));
    for (const [k, m] of Object.entries(models)) m.mesh.visible = k === model;
    const { bones: target } = models[model];
    bones.forEach((b, i) => { boneMatrix(b, target[i].matrix); target[i].matrixWorldNeedsUpdate = true; });
    sleeve.matrixAutoUpdate = false;
    sleeve.matrix.copy(target[0].matrix);
    sleeve.matrixWorldNeedsUpdate = true;
    seat.position.set(place.x, place.y, place.surface + lift);
    seat.rotation.z = place.angle;
    seat.scale.y = place.mirror ? -1 : 1;
  };

  return {
    object: group,
    hands,
    /** Where the hand should be; null hides it. A different bridge is made with the hand lifted off the cloth. */
    set(place) {
      const change = place && shown && place.kind !== shown.kind;
      wanted = place;
      if (!shown || !place) { shown = place; swap = 0; } else if (change && swap === 0) swap = 1; else if (!change) shown = place;
    },
    update(dt, cueOffset = 0) {
      offset = cueOffset;
      group.visible = !!shown;
      if (!shown) return;
      let lift = 0;
      if (swap > 0) {
        const before = swap;
        swap = Math.max(0, swap - dt / SWAP);
        if (before > 0.5 && swap <= 0.5) shown = wanted ?? shown;
        lift = LIFT * Math.sin(Math.PI * swap);
      }
      pose({ ...shown }, lift);
    },
    get swapping() { return swap > 0; },
    /** The arm in its sleeve belongs to the player's own eyes; someone else's comes with the rest of them. */
    showArm(on) { sleeve.visible = on; },
    /** Where the wrist is in the world, or null without a hand on the table. */
    wrist() {
      if (!group.visible) return null;
      group.updateMatrixWorld();
      return { at: sleeve.localToWorld(new THREE.Vector3(-0.1, 0, 0)) };
    },
    setLook({ glove, skin }) {
      material.userData.uniforms.uGlove.value = glove ? 1 : 0;
      material.userData.uniforms.uSkin.value.set(SKINS[skin] ?? SKINS.tan);
    },
  };
}

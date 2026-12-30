// The computer's player as one sees it at the table: walks round with the cue in the hand, bends down behind the shot,
// strokes. One skinned mesh, so that it costs a phone two draw calls. World frame of the picture: x along the table,
// y up from the cloth, z = -y of the engine.
import * as THREE from 'three';
import { ROOM } from '../shading.js';
import { SKINS } from '../hand/hand.js';

const FLOOR = ROOM.floorY;
const HIP = 0.93; // m above the floor
const TORSO = 0.5; // pelvis to the base of the neck
const THIGH = 0.45;
const SHIN = 0.45;
const ANKLE = 0.075;
const UPPER = 0.3;
const FORE = 0.27;
const GRIP = 1.13; // m from the tip to the hand at the back of the cue
const STRIDE = 0.68; // m a step

const LOOK = { shirt: '#5a1f2b', trousers: '#1b1d23', shoe: '#0c0c0e', cap: '#15171c', skin: SKINS.light, sole: '#3a3a3a', belt: '#0a0a0b' };
/** Bones: each is placed straight in the world, there is no hierarchy to go through. */
const BONES = ['pelvis', 'chest', 'head', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL'];
const AT = Object.fromEntries(BONES.map((n, i) => [n, i]));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (e0, e1, v) => { const k = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };

/** Collects the parts into one geometry; every part is drawn in the frame of its first bone. */
function clay() {
  const pos = [];
  const nor = [];
  const col = [];
  const joint = [];
  const weight = [];
  const idx = [];
  const c = new THREE.Color();
  function push(geometry, color, bone, place) {
    if (place) geometry.applyMatrix4(place);
    const base = pos.length / 3;
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    c.set(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
      joint.push(AT[bone], 0, 0, 0);
      weight.push(1, 0, 0, 0);
    }
    for (let i = 0; i < geometry.index.count; i++) idx.push(base + geometry.index.getX(i));
    geometry.dispose();
  }
  /**
   * A limb or the trunk: rings along -y (or +y) of its first bone, `rows` = [distance, half width x, half depth z, colour, shift z].
   * Past `bend` the rings go with the second bone, whose own frame starts there.
   */
  function tube(rows, [first, second], bend, { up = false, around = 14, soft = 0.07 } = {}) {
    const base = pos.length / 3;
    const dir = up ? 1 : -1;
    rows.forEach(([d, rx, rz, color, dz = 0], r) => {
      c.set(color);
      const prev = rows[Math.max(0, r - 1)];
      const next = rows[Math.min(rows.length - 1, r + 1)];
      const lean = -((next[1] - prev[1]) / Math.max(1e-4, next[0] - prev[0])) * dir;
      const k = second ? smooth(bend - soft, bend + soft, d) : 0;
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * 2 * Math.PI;
        const n = V(Math.cos(a) / rx, 0, Math.sin(a) / rz).normalize();
        n.y = lean;
        n.normalize();
        pos.push(Math.cos(a) * rx, dir * d, Math.sin(a) * rz + dz);
        nor.push(n.x, n.y, n.z);
        col.push(c.r, c.g, c.b);
        joint.push(AT[first], second ? AT[second] : 0, 0, 0);
        weight.push(1 - k, k, 0, 0);
      }
      if (r) for (let i = 0; i < around; i++) {
        const p = base + r * (around + 1) + i;
        const q = p - around - 1;
        idx.push(...(up ? [q, p, q + 1, q + 1, p, p + 1] : [q, q + 1, p, q + 1, p + 1, p]));
      }
    });
  }
  function done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joint, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    g.setIndex(idx);
    return g;
  }
  return { push, tube, done };
}

const ball = (rx, ry, rz, w = 16, h = 12, ...part) => new THREE.SphereGeometry(1, w, h, ...part).scale(rx, ry, rz);
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));

/** Frames of the bones: +y up along the body, +z to where the figure faces, +x to its left. */
function sculpt() {
  const m = clay();
  const { shirt, trousers, shoe, cap, skin, sole, belt } = LOOK;
  // Trunk, from below the belt up to the collar
  m.tube([
    [-0.1, 0.02, 0.02, trousers], [-0.09, 0.12, 0.09, trousers], [-0.02, 0.168, 0.118, trousers], [0.06, 0.165, 0.115, trousers], [0.075, 0.162, 0.113, belt], [0.1, 0.16, 0.112, belt],
    [0.102, 0.17, 0.12, shirt], [0.18, 0.165, 0.118, shirt], [0.27, 0.172, 0.12, shirt], [0.36, 0.188, 0.122, shirt], [0.43, 0.192, 0.112, shirt], [0.475, 0.165, 0.094, shirt], [0.505, 0.1, 0.074, shirt], [0.525, 0.064, 0.064, shirt], [0.53, 0.05, 0.052, shirt],
  ], ['pelvis', 'chest'], 0.2, { up: true, around: 22, soft: 0.14 });
  // Neck and head: the frame starts at the base of the neck
  m.tube([[-0.03, 0.052, 0.054, skin], [0.05, 0.05, 0.053, skin], [0.1, 0.052, 0.058, skin]], ['head'], 9, { up: true });
  m.push(ball(0.076, 0.108, 0.094, 20, 16), skin, 'head', at(0, 0.165, 0.014));
  m.push(ball(0.054, 0.05, 0.06), skin, 'head', at(0, 0.095, 0.036)); // jaw
  m.push(ball(0.012, 0.022, 0.018, 8, 8), skin, 'head', at(0, 0.152, 0.106)); // nose
  for (const x of [-1, 1]) m.push(ball(0.012, 0.028, 0.018, 8, 8), skin, 'head', at(x * 0.077, 0.158, 0.004));
  m.push(ball(0.0795, 0.1, 0.096, 20, 8, 0, 2 * Math.PI, 0, Math.PI * 0.5), cap, 'head', at(0, 0.182, 0.01, -0.12));
  m.push(new THREE.CylinderGeometry(0.075, 0.078, 0.007, 18, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.15), cap, 'head', at(0, 0.196, 0.07, 0.16)); // brim
  m.push(ball(0.079, 0.06, 0.05), '#2a1c14', 'head', at(0, 0.15, -0.045)); // hair below the cap
  for (const [s, x] of [['R', -1], ['L', 1]]) {
    m.tube([
      [-0.04, 0.01, 0.01, shirt], [-0.033, 0.03, 0.033, shirt], [-0.012, 0.047, 0.05, shirt], [0.03, 0.051, 0.054, shirt], [0.12, 0.047, 0.05, shirt], [0.22, 0.043, 0.045, shirt], [UPPER, 0.042, 0.043, shirt], [UPPER + 0.08, 0.04, 0.042, shirt], [UPPER + 0.17, 0.034, 0.036, shirt],
      [UPPER + 0.23, 0.034, 0.036, shirt], [UPPER + 0.25, 0.037, 0.039, shirt], [UPPER + 0.262, 0.036, 0.038, shirt], [UPPER + 0.263, 0.023, 0.026, skin], [UPPER + FORE + 0.012, 0.022, 0.026, skin],
    ], [`arm${s}`, `fore${s}`], UPPER);
    m.push(ball(0.034, 0.045, 0.03, 12, 10), skin, `hand${s}`, at(0, -0.035, 0)); // a closed hand
    m.push(ball(0.013, 0.03, 0.014, 8, 8), skin, `hand${s}`, at(-x * 0.024, -0.02, 0.026, 0.5));
    m.tube([
      [-0.08, 0.02, 0.02, trousers], [-0.06, 0.07, 0.08, trousers], [0, 0.088, 0.1, trousers], [0.12, 0.082, 0.09, trousers], [0.3, 0.066, 0.07, trousers], [THIGH, 0.06, 0.063, trousers], [THIGH + 0.12, 0.057, 0.062, trousers], [THIGH + 0.3, 0.052, 0.056, trousers], [THIGH + SHIN - 0.01, 0.056, 0.062, trousers], [THIGH + SHIN + 0.02, 0.055, 0.061, trousers],
    ], [`leg${s}`, `shin${s}`], THIGH);
    m.push(ball(0.044, 0.05, 0.128, 14, 10), shoe, `foot${s}`, at(0, -0.034, 0.05));
    m.push(new THREE.BoxGeometry(0.078, 0.02, 0.23), sole, `foot${s}`, at(0, -ANKLE + 0.01, 0.052));
  }
  return m.done();
}

/** Two bones from a to b with the joint towards `pole`: where it bends. Lengths stretch a little rather than let go. */
export function elbowOf(a, b, l1, l2, pole, out = V()) {
  const d = Math.max(a.distanceTo(b), 1e-4);
  const reach = Math.max(1, d / ((l1 + l2) * 0.998));
  const [p, q] = [l1 * reach, l2 * reach];
  const along = Math.max(-p, Math.min(p, (d * d + p * p - q * q) / (2 * d)));
  const high = Math.sqrt(Math.max(p * p - along * along, 0));
  const dir = V().subVectors(b, a).divideScalar(d);
  const side = V().copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (side.lengthSq() < 1e-8) side.set(0, 1, 0).addScaledVector(dir, -dir.y);
  return out.copy(a).addScaledVector(dir, along).addScaledVector(side.normalize(), high);
}

const _x = V();
const _y = V();
const _z = V();
/** A bone at `p` with its y axis along `up` and z as near to `front` as can be. */
function frame(matrix, p, up, front) {
  _y.copy(up).normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(_y.y, _y.z, _y.x);
  _z.normalize();
  _x.crossVectors(_y, _z);
  return matrix.makeBasis(_x, _y, _z).setPosition(p);
}

export function createFigure() {
  const geometry = sculpt();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
  mesh.add(...bones);
  // The rest pose: every bone at the origin of its own part, the second bone of a limb where the first one ends
  const rest = { chest: V(0, 0.2, 0), foreR: V(0, -UPPER, 0), foreL: V(0, -UPPER, 0), shinR: V(0, -THIGH, 0), shinL: V(0, -THIGH, 0) };
  const inverses = BONES.map((n) => new THREE.Matrix4().setPosition(rest[n] ?? V()).invert());
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;

  const me = { x: 2.2, y: 1.2, heading: Math.PI, step: 0, gait: 0, down: 0 };
  const set = (name, p, up, front) => { frame(bones[AT[name]].matrix, p, up, front); bones[AT[name]].matrixWorldNeedsUpdate = true; };
  const world = (x, y, up) => V(x, up, -y);
  const UP = V(0, 1, 0);
  const Z = V(0, 0, 1);
  const lerp = (a, b, k) => V().lerpVectors(a, b, k);

  return {
    object: mesh,
    get place() { return { x: me.x, y: me.y }; },
    get down() { return me.down; },
    /** Stand somewhere at once. */
    put({ x, y }, heading) { Object.assign(me, { x, y, heading, gait: 0, down: 0 }); },
    /** A step on the way: where it is now, and how far that was. */
    walk({ x, y, heading, moved }, dt) {
      me.step += Math.hypot(x - me.x, y - me.y) / STRIDE;
      me.x = x;
      me.y = y;
      me.gait += ((moved ? 1 : 0) - me.gait) * (1 - Math.exp(-dt * 9));
      if (moved) this.face(heading, dt);
    },
    face(heading, dt, rate = 7) {
      const turn = Math.atan2(Math.sin(heading - me.heading), Math.cos(heading - me.heading));
      me.heading += turn * (1 - Math.exp(-dt * rate));
    },
    halt(dt) { me.gait *= Math.exp(-dt * 9); },
    bend(k) { me.down = Math.max(0, Math.min(1, k)); },

    /**
     * Draw it. @param cue the model in the hand, lying where the shot has it, or null
     * @param shot { x, y, angle }: the cue ball and the line  @param wrist { at, dir } of the bridge hand in the world, or null
     */
    draw(cue, shot, wrist) {
      if (!mesh.visible) return;
      const w = smooth(0, 1, me.down);
      const h = me.heading;
      const ahead = V(Math.cos(h), 0, -Math.sin(h));
      const left = V(-Math.sin(h), 0, -Math.cos(h));
      const swing = me.gait * Math.sin(me.step * Math.PI);
      const bob = 0.018 * me.gait * Math.abs(Math.cos(me.step * Math.PI));

      // Standing
      const s = {};
      s.pelvis = world(me.x, me.y, FLOOR + HIP - bob);
      s.neck = V().copy(s.pelvis).addScaledVector(UP, TORSO - 0.004).addScaledVector(ahead, 0.03);
      s.ahead = V().copy(ahead);
      s.across = V().copy(left).addScaledVector(ahead, 0.1 * swing);
      s.look = V().copy(ahead).addScaledVector(UP, -0.35);
      s.crown = V(0, 1, 0).addScaledVector(ahead, 0.18);
      s.wristR = V().copy(s.pelvis).addScaledVector(left, -0.27).addScaledVector(ahead, 0.2).addScaledVector(UP, 0.12);
      s.wristL = V().copy(s.pelvis).addScaledVector(left, 0.25).addScaledVector(ahead, 0.04 - 0.16 * swing).addScaledVector(UP, -0.07 + 0.03 * Math.abs(swing));
      s.poleR = V().copy(ahead).multiplyScalar(-1).addScaledVector(left, -0.5);
      s.poleL = V().copy(ahead).multiplyScalar(-1).addScaledVector(left, 0.3);
      const foot = (side, k) => {
        const lift = me.gait * 0.07 * Math.max(0, Math.cos(me.step * Math.PI) * k);
        return world(me.x, me.y, FLOOR + ANKLE + lift).addScaledVector(left, side * (0.1 + 0.02 * (1 - me.gait))).addScaledVector(ahead, 0.24 * swing * k);
      };
      s.footL = foot(1, 1);
      s.footR = foot(-1, -1);
      s.toeL = s.toeR = ahead;

      const p = s;
      const standing = cue && { at: V(), turn: new THREE.Quaternion() };
      if (cue) { // carried upright in the right hand
        const back = V(0, -1, 0).addScaledVector(ahead, -0.1).addScaledVector(left, 0.08).normalize();
        standing.turn.setFromUnitVectors(Z, back);
        standing.at.copy(s.wristR).addScaledVector(back, -GRIP);
      }
      if (w > 0 && shot && cue) {
        const d = V(Math.cos(shot.angle), 0, -Math.sin(shot.angle));
        const l = V(-Math.sin(shot.angle), 0, -Math.cos(shot.angle));
        const back = V(0, 0, 1).applyQuaternion(cue.quaternion);
        const on = (u) => V().copy(cue.position).addScaledVector(back, u);
        const b = {};
        // Over the cue: chin above it, the back nearly flat, as far over the table as arms and legs allow
        b.pelvis = V().copy(s.pelvis).addScaledVector(d, -0.05).addScaledVector(UP, -0.03);
        const chin = on(0.74);
        const neck = V().copy(chin).addScaledVector(UP, 0.17).addScaledVector(l, 0.03);
        const spine = V().subVectors(neck, b.pelvis);
        const far = spine.length();
        if (far > TORSO * 1.12) spine.multiplyScalar((TORSO * 1.12) / far);
        if (far < TORSO) { // the ball is close: the hips go back instead
          const flat = Math.sqrt(Math.max(TORSO * TORSO - spine.y * spine.y, 0.01));
          b.pelvis.set(neck.x, b.pelvis.y, neck.z).addScaledVector(V(spine.x, 0, spine.z).normalize(), -flat);
          spine.subVectors(neck, b.pelvis);
        }
        b.neck = V().copy(b.pelvis).add(spine);
        b.ahead = V(0, -1, 0).addScaledVector(d, 0.25); // the chest looks down
        b.across = V().copy(l).addScaledVector(d, 0.42).addScaledVector(UP, -0.18);
        b.look = V().copy(d).addScaledVector(UP, -0.12);
        b.crown = V().copy(d).multiplyScalar(0.62).addScaledVector(UP, 0.78);
        b.wristR = on(GRIP).addScaledVector(UP, 0.035);
        b.wristL = wrist ? V().copy(wrist.at) : on(0.24);
        b.poleR = V(0, 1, 0).addScaledVector(d, -0.5).addScaledVector(l, -0.25);
        b.poleL = V(0, -0.5, 0).addScaledVector(l, 0.9).addScaledVector(d, -0.2);
        const g = world(me.x, me.y, FLOOR + ANKLE);
        b.footL = V().copy(g).addScaledVector(l, 0.15).addScaledVector(d, 0.02);
        b.footR = V().copy(g).addScaledVector(l, -0.13).addScaledVector(d, -0.2);
        b.toeL = V().copy(d).addScaledVector(l, 0.35);
        b.toeR = V().copy(d).addScaledVector(l, -0.45);
        for (const k of Object.keys(b)) p[k] = lerp(s[k], b[k], w);
      }
      if (cue && w < 1) {
        cue.position.lerpVectors(standing.at, cue.position, w);
        cue.quaternion.slerpQuaternions(standing.turn, cue.quaternion, w);
        // the right hand stays on it all the way
        const back = V(0, 0, 1).applyQuaternion(cue.quaternion);
        p.wristR.copy(cue.position).addScaledVector(back, GRIP).addScaledVector(UP, 0.03 * w);
      }

      const spine = V().subVectors(p.neck, p.pelvis);
      const upright = V().copy(UP).lerp(spine, 0.55 + 0.35 * w).normalize();
      set('pelvis', p.pelvis, upright, p.ahead);
      set('chest', V().copy(p.pelvis).addScaledVector(upright, 0.2), V().subVectors(p.neck, V().copy(p.pelvis).addScaledVector(upright, 0.2)), p.ahead);
      set('head', p.neck, p.crown, p.look);
      const chest = V().subVectors(p.neck, p.pelvis).normalize();
      const across = p.across.addScaledVector(chest, -p.across.dot(chest) * 0.7).normalize();
      for (const [n, k] of [['R', -1], ['L', 1]]) {
        const shoulder = V().copy(p.neck).addScaledVector(across, k * 0.178).addScaledVector(chest, -0.065);
        const hand = p[`wrist${n}`];
        const elbow = elbowOf(shoulder, hand, UPPER, FORE, p[`pole${n}`]);
        set(`arm${n}`, shoulder, V().subVectors(shoulder, elbow), p.look);
        set(`fore${n}`, elbow, V().subVectors(elbow, hand), p.look);
        set(`hand${n}`, hand, n === 'R' ? lerp(V().subVectors(elbow, hand).normalize(), UP, 0.5) : V().subVectors(elbow, hand), p.look);
        const hip = V().copy(p.pelvis).addScaledVector(lerp(left, across, 0.5 * w).setY(0).normalize(), k * 0.09).addScaledVector(UP, -0.02);
        const ankle = p[`foot${n}`];
        const knee = elbowOf(hip, ankle, THIGH, SHIN, V().copy(p[`toe${n}`]).addScaledVector(UP, 0.05));
        set(`leg${n}`, hip, V().subVectors(hip, knee), p[`toe${n}`]);
        set(`shin${n}`, knee, V().subVectors(knee, ankle), p[`toe${n}`]);
        set(`foot${n}`, ankle, UP, p[`toe${n}`]);
      }
      if (wrist && w > 0.8) bones[AT.handL].matrix.scale(V(1e-3, 1e-3, 1e-3)); // the real bridge hand is there
      mesh.updateMatrixWorld(true);
      mesh.skeleton.update();
    },
  };
}

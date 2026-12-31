// The player at the table: bridge hand, cue and eye, placed from the engine state. The shot is played with the cue as it
// lies here: its slope and tip contact go to the physics (ADR-0004), everything else is only a picture.
import * as THREE from 'three';
import { R } from '../physics.js';
import { chooseBridge, glide, restHeight, shaftHeight } from '../hand/bridge.js';
import { cueElevation, followRoom, followThrough, naturalTip, pullFor, strokeTimeline } from './cue-pose.js';
import { createRoam } from './roam.js';
import { WALK_IN, STANCE_FOV, STEP, REACH, besideCue, carriesCue, crouchLimit, headAt, nearLimit, eyeFor, verticalFov, blendStance } from './stance.js';

const ADDRESS_GAP = 0.012; // m between tip and ball while aiming
const NO_HAND_PULL = 0.2; // m of backstroke when no bridge fits
const CROWDED = 0.05; // m: a ball this close to the hand or shaft after the shot makes the player lift them
const FULL_TURN = 2 * Math.PI;
const BEND = 9; // 1/s: how fast the head follows a change of crouch or cue
const RISE = 16; // 1/s: how fast hand and cue get to a new height

const _back = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();
const _look = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** Distance from point p to segment ab, in the plane of the cloth. */
function toSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

/** @param cues the cue models by kind: { play, break, jump } */
export function createBody({ camera, cues }) {
  let hand = null; // arrives later: the game is playable while it loads, and without it
  let bridge = null;
  let elevation = 0;
  let flattest = 0;
  let drawn = null; // { elev, b, place }: how cue and hand are shown, on their way to `elevation`, the tip contact and `bridge`
  let maxPull = NO_HAND_PULL;
  let maxFollow = 0;
  let address = null; // { x, y, angle, a, b, kind }: frozen when the ball is struck
  let offset = ADDRESS_GAP; // tip travel along the cue, + = drawn back
  let lifted = false;
  let lefty = false;
  // Eye: walks from where it was to where the stance wants it.
  let from = null;
  let walk = 1;
  let walkTime = WALK_IN;
  let eye = null;
  let bent = null; // crouch the head is at, on its way to the one asked for
  let stood = STEP.usual; // m from the cue ball, likewise
  let leaned = REACH.usual; // the same when down
  const roam = createRoam();
  let seat = null; // the eye while someone else is at the table

  /**
   * Take position for the current table and shot. Call whenever either changes, never after the strike.
   * `raise`: slope (rad) the player wants for the playing cue, 0 = as flat as it goes.
   * `freeTip`: the player has not said where to hit the ball, so it is hit where the cue can stay flat.
   */
  function setUp({ balls, shot, kind = 'play', jumpElev, raise = 0, freeTip, settings }) {
    const cue = balls[0];
    const jump = kind === 'jump';
    const tipA = shot.a;
    const tipB = freeTip && !jump && cue.active ? naturalTip(cue, shot.angle, { balls, raise }) : shot.b;
    if (!address || address.x !== cue.x || address.y !== cue.y || address.kind !== kind) drawn = null; // another shot: nothing to glide from
    address = { x: cue.x, y: cue.y, angle: shot.angle, a: tipA, b: tipB, kind, active: cue.active };
    lifted = false;
    lefty = settings.hand === 'left';
    const minimum = jump ? jumpElev : raise || undefined;
    elevation = cueElevation(cue, shot.angle, { tipA, tipB, balls, minimum });
    flattest = !raise || jump ? elevation : cueElevation(cue, shot.angle, { tipA, tipB: freeTip ? naturalTip(cue, shot.angle, { balls }) : tipB, balls });
    bridge = null;
    if (hand && cue.active) {
      bridge = chooseBridge(balls, shot.angle, hand.hands, {
        preferred: settings.bridge, tipA, tipB, jump, elev: elevation, lefty: settings.hand === 'left', previous: hand.place,
      });
      hand.place = bridge;
    }
    if (bridge) elevation = bridge.elev; // a little steeper where the hand needs the room
    maxPull = bridge ? Math.min(0.3, bridge.distance - 0.02) : NO_HAND_PULL; // the tip must not leave the hand
    maxFollow = followRoom(cue, shot.angle, elevation, { tipA, tipB });
  }

  /**
   * How cue and hand would lie with the tip at height `b` and the cue `raise` steep, whatever lies there now. The hand is
   * chosen without a look at the one on the table, so that the same bridge height always means the same shot.
   */
  function lie({ balls, shot, kind = 'play', settings }, b, raise) {
    const place = { tipA: shot.a, tipB: b };
    const elev = cueElevation(balls[0], shot.angle, { ...place, balls, minimum: raise || undefined });
    const p = hand && chooseBridge(balls, shot.angle, hand.hands, { ...place, preferred: settings.bridge, jump: kind === 'jump', elev, lefty: settings.hand === 'left' });
    return p ? { elev: p.elev, height: restHeight(p), kind: p.kind } : { elev, height: shaftHeight(NO_HAND_PULL, elev, b), kind: null };
  }

  function poseCue() {
    const { x, y, angle, a, kind, active } = address;
    const { b } = drawn;
    for (const k of Object.keys(cues)) cues[k].visible = k === kind && active && !lifted;
    const cx = Math.cos(angle);
    const sy = Math.sin(angle);
    const ce = Math.cos(drawn.elev);
    const se = Math.sin(drawn.elev);
    _back.set(-cx * ce, se, sy * ce); // tip -> butt
    _up.set(cx * se, ce, -sy * se);
    _right.set(sy, 0, cx);
    const depth = Math.sqrt(Math.max(1 - a * a - b * b, 0)) * R;
    const cue = cues[kind];
    cue.position.set(x, R, -y).addScaledVector(_back, depth + offset).addScaledVector(_right, a * R).addScaledVector(_up, b * R);
    cue.quaternion.setFromUnitVectors(Z, _back);
  }

  function target(stance, fov, pitch) {
    const down = stance === 'down';
    const scale = fov / STANCE_FOV.down; // one setting for all stances
    if (stance === 'watching' && seat) return seat;
    if (stance === 'walking') return roam.eye(verticalFov('standing', STANCE_FOV.standing * scale, camera.aspect));
    return eyeFor(stance, address, address.angle, {
      fov: down ? fov : STANCE_FOV.standing * scale, aspect: camera.aspect, pitch, elev: elevation, crouch: bent, mirror: bridge?.mirror ?? lefty, away: stood, reach: leaned,
    });
  }

  return {
    get bridge() { return bridge; },
    /** Slope (rad) and tip contact the ball will be struck with. */
    get elevation() { return elevation; },
    /** The slope it would have if the player had not raised it. */
    get flattest() { return flattest; },
    /** Height above the cloth (m) of the spot on the bridge hand that carries the cue, or null without a hand. */
    get bridgeHeight() { return bridge && restHeight(bridge); },
    get tip() { return { a: address?.a ?? 0, b: address?.b ?? 0 }; },
    /** Crouch level the cue does not let the head go under. */
    crouchLimit: (reach) => crouchLimit(elevation, reach),
    /** Height of the eye above the cloth when down (m). */
    eyeHeight: (crouch, reach) => headAt(elevation, crouch, reach).z,
    /** Standing beside a steep cue, where the player cannot choose how far from the ball the head is. */
    get beside() { return besideCue(elevation); },
    /** Nearest the player can stand to the ball with the cue at this slope (m). */
    get nearLimit() { return nearLimit(elevation); },
    /** Standing so far back that the cue comes along. */
    get carriesCue() { return carriesCue(stood); },
    roam,
    get maxPull() { return maxPull; },
    get walking() { return walk < 1; },
    /** Seconds until the eye is where the stance wants it. */
    get walkLeft() { return (1 - walk) * walkTime; },
    get offset() { return offset; },
    /** Hand and cue have been taken away from a ball that came back. */
    get lifted() { return lifted; },
    get seat() { return seat; },
    /** Where the player watches from: an eye as in stance.js. */
    sit(eyeThere) { seat = eyeThere; },
    setHand(h) { hand = h; },
    setUp,
    lie,
    /** Choose the hand afresh next time, as lie() does. */
    regrip() { if (hand) hand.place = null; },

    timeline: (speed, drawn) => strokeTimeline(speed, { maxPull, maxFollow, drawn }),
    pull: (speed, share) => pullFor(speed, { maxPull, share }),
    follow: (speed) => followThrough(speed, { maxFollow }),

    /** Tip travel: `value` at once, or eased towards the address gap when the hand lets go. */
    setOffset(value) { offset = value; },
    settle(dt, value = ADDRESS_GAP, rate = 12) { offset += (value - offset) * (1 - Math.exp(-dt * rate)); },

    /** After the strike: take hand and cue away when a ball comes back at them. */
    watch(balls) {
      if (lifted || !address) return;
      const back = bridge?.distance ?? NO_HAND_PULL;
      const heel = { x: address.x - Math.cos(address.angle) * (back + 0.05), y: address.y - Math.sin(address.angle) * (back + 0.05) };
      const tip = { x: address.x - Math.cos(address.angle) * offset, y: address.y - Math.sin(address.angle) * offset };
      lifted = balls.some((b) => b.active && toSegment(b, heel, tip) < R + CROWDED && b.vx * (heel.x - b.x) + b.vy * (heel.y - b.y) > 0);
    },

    /** Draw hand and cue. The arm has no body to belong to, so it is only shown through the player's own eyes. */
    draw(dt, { ownEyes, cueShown }) {
      if (!address) return;
      const k = drawn ? 1 - Math.exp(-dt * RISE) : 1;
      drawn = {
        elev: drawn ? drawn.elev + (elevation - drawn.elev) * k : elevation,
        b: drawn ? drawn.b + (address.b - drawn.b) * k : address.b,
        place: drawn ? glide(drawn.place, bridge, k, address) : bridge,
      };
      poseCue();
      if (!cueShown) for (const cue of Object.values(cues)) cue.visible = false;
      if (!hand) return;
      hand.set(ownEyes && cueShown && address.active && !lifted ? drawn.place : null);
      hand.update(dt, offset);
    },

    /** Start moving the eye from where the camera is now. */
    walkFrom(cameraPose, instant) {
      from = cameraPose;
      const to = address ? Math.hypot(cameraPose.pos[0] - address.x, cameraPose.pos[1] - address.y) : 0;
      walkTime = WALK_IN * Math.max(1, Math.min(1.8, to / 1.2));
      walk = instant ? 1 : 0;
    },

    /** Move the eye. `frozen` keeps it where it is: a player holds the head still until the balls stop. */
    look(dt, { stance, fov, pitch, crouch, away, reach, frozen, still }) {
      if (!address) return;
      // The limit moves with the cue, and jumps when the hand changes its bridge: let the head follow, not the picture.
      const ease = 1 - Math.exp(-dt * BEND);
      leaned = walk < 1 || still ? reach : leaned + (reach - leaned) * ease;
      const want = Math.max(crouch, crouchLimit(elevation, leaned));
      bent = bent === null || walk < 1 || still ? want : bent + (want - bent) * ease;
      const place = Math.max(away, nearLimit(elevation));
      stood = walk < 1 || still ? place : stood + (place - stood) * ease;
      if (!frozen || !eye || walk < 1) {
        walk = Math.min(1, walk + dt / walkTime);
        const to = target(stance, fov, pitch);
        eye = walk < 1 && from ? blendStance(from, to, walk) : to;
      }
      camera.position.set(eye.pos[0], eye.pos[2], -eye.pos[1]);
      _look.set(eye.look[0], eye.look[2], -eye.look[1]);
      camera.lookAt(_look);
      if (Math.abs(camera.fov - eye.fov) > 1e-3) { camera.fov = eye.fov; camera.updateProjectionMatrix(); }
    },
    get lookAt() { return _look; },
  };
}

/** Where a camera is now, in the form the stances use. */
export function poseOf(camera) {
  const d = camera.getWorldDirection(new THREE.Vector3());
  const p = camera.position;
  return { pos: [p.x, -p.z, p.y], look: [p.x + d.x, -(p.z + d.z), p.y + d.y], fov: camera.fov };
}

/** Direction from the cue ball to face next: the nearest of the balls worth looking at, or null. */
export function facing(balls, wanted) {
  const c = balls[0];
  const far = (b) => Math.hypot(b.x - c.x, b.y - c.y);
  const list = balls.filter((b) => b.active && b.id !== 0);
  const legal = wanted ? list.filter((b) => wanted.includes(b.id)) : [];
  const best = (legal.length ? legal : list).sort((p, q) => far(p) - far(q))[0];
  return best ? ((Math.atan2(best.y - c.y, best.x - c.x) + FULL_TURN) % FULL_TURN) : null;
}

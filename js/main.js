import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { R, TABLE, createBall, cloneBalls, strike, stepWorld, isMoving, setClothSpeed, sunk, POCKETS } from './physics.js';
import { masseAim, predict, thicknessLabel, thicknessFraction, throwLabel, aimForOffset, aimForThickness, aimForPocket, cutShot } from './aim.js';
import { buildTable } from './table.js';
import { buildRoom } from './env.js';
import { makeBallMesh, syncBall, setBallQuality, BALL_COLORS } from './balls.js';
import { BREAK_LOOK, RIVAL_LOOK, makeCue, makeJumpCue } from './cue.js';
import { ribbon, flightLine, arcPoints, disposeGroup } from './draw.js';
import { buildRack, spotPosition, spotOnRequest, breakZone, inZone, nearestFree, rackKindOf, BREAK_BOX_Y, BREAK_SPOT, HEAD_STRING_X, HEAD_SPOT, RACK_KINDS } from './racks.js';
import { looksPlain } from './call.js';
import { createGame, frozenToRail, groupOf, KINDS, readShot, rotationBall, struckTwice, touchingCue, watchShot } from './rules.js';
import { TIP_LIMIT, TIP_MAX, LESSON_ID, RAISE, validateScenario, decodeScenario, encodeScenario, scenarioFromState, shotToState } from './scenario.js';
import { naturalTip, raiseStep } from './player/cue-pose.js';
import { moveBridge, moveBridgeTo } from './player/lift.js';
import { POCKET_NAMES, evaluateGoal } from './lesson.js';
import { canOpenLesson, canUseFeature } from './site/access.js';
import { browserStorage, markPassed } from './site/progress.js';
import { loadCatalog } from './site/catalog.js';
import { TIERS, adjust, createFrameMonitor, loadLearned, pickInitialTier, saveLearned } from './quality.js';
import { createAudio } from './audio.js';
import { createDrops } from './drops.js';
import { createRecorder, createPlayback, replayCamera } from './replay.js';
import { captionAt, createFilm, hitText } from './film.js';
import { readLeave, sightLines, targetsOf } from './safety.js';
import { DRILLS_PAGE, drillScenario, findDrill, gradeLabel, loadDrills, readDrills, saveDrill } from './site/drills.js';
import { loadHand } from './hand/hand.js';
import { createBody, poseOf, facing } from './player/body.js';
import { DEFAULT_GEAR, SPREAD, ballSpeed, chalkAfter, cueSpec, gearFactor, gripLimit, miscued, slipChance, slips } from './gear.js';
import { createGhost, createQSkills, loadScores, saveScore } from './solo.js';
import { createStroke, powerFromSpeed, strayed, STROKE_PRESETS } from './player/stroke.js';
import { createCharge } from './player/charge.js';
import { CHEEK_EYE, REACH, STEP, WALK_IN } from './player/stance.js';
import { gameKey, typedKey } from './keys.js';
import { DEFAULT_SETTINGS, EYE_KEYS, eyeIsStandard, hasOldEye, loadSettings, saveSettings } from './player/settings.js';
import { LEVELS } from './rival/levels.js';
import { createThinker } from './rival/rival.js';
import { createFigure } from './rival/figure.js';
import { clearOfTable, seatFor, standFor, walkBetween } from './rival/stand.js';
import { answer, goesNowhere } from './rival/think.js';

const DEG = 180 / Math.PI;
const $ = (id) => document.getElementById(id);

// ---------- State ----------
const state = {
  balls: [],
  shot: { angle: 0, power: 35, a: 0, b: 0 },
  tipSet: false, // the player has said where to hit the ball, be it the centre; otherwise it is hit where the cue lies flat
  jump: false,
  elev: 35 / DEG,
  horizon: 2.5,
  lines: 'aim', // off | aim | full
  tool: 'aim', // aim | move | add | remove
  addId: 1,
  view: 'persp', // persp | top | player | cheek
  stance: 'standing', // standing | down | walking (round the table), in the player view
  away: STEP.usual, // m from the cue ball to the standing player
  pitch: 0, // rad the standing player looks up from the usual spot
  // aim -> grip (cue in the player's hand), or swing (shot fired by the button, after charge when it is held to load the
  // power) -> run -> aim, or modal while something has to be answered first. replay is entered from aim or modal and goes back there.
  // The computer's turn starts with rival instead of aim: walking up and aiming. From there on it is swing -> run as for anyone.
  phase: 'aim',
  charge: null, // { by } while the power is being loaded: 'key' or the button held
  swing: null, // { t, line, speed, power } while the button's stroke plays
  struck: null, // the shot in progress or just finished: { speed, power, byHand, t, follow }
  turn: null, // the computer is at the table: see "The computer's turn"
  replay: null,
  replayTop: null, // watch replays from above: true or false once the player has said so in this view
  undo: null, // everything as it was before the last shot, for retakeShot()
  beforeTop: 'player', // the view the "from above" button goes back to
  turned: false, // seen from above on a tall screen, with the head of the table at the bottom
  slowmo: false,
  dirty: true,
  pending: null,
  game: null,
  matchRack: '15',
  rack: null, // the rack this table was set up with: decides which lines are drawn on the cloth
  practice: { preset: 'cut30', seed: 1, zone: null }, // zone: where the cue ball may go for the break
  callPocket: null,
  safeWarned: false, // told once this turn that an uncalled 8 loses
  callTold: false, // told once this match which shots have to be called
  callBall: null, // tapped by the player for a combination; otherwise the ball that is on
  show: { deg: true, cheek: true }, // what to label on the object ball: cut angle, contact point / thickness
  cheek: false, // drag on the table sets the contact point on the object ball
  cheekSide: 1, // +1: object ball leaves to the left of the cue path
  aimBall: null,
  aimPocket: null, // { idx, angle } while the angle still comes from the pocket button
  cheekCam: { ...CHEEK_EYE }, // eye on the aim line behind the cue ball, where a player's is
  events: [],
  watch: null, // follows the balls through a shot for the rules, see watchShot
  simT: 0,
  shotCtx: null,
  breakOffered: false,
  tipHome: null, // { b, free, at, ... }: where the tip belongs while a low bridge has taken it down to `at`, see liftBridge
  raise: 0, // rad: how steeply the player holds the playing cue for a masse; 0 = as flat as the table lets it lie
  cue: 'play', // the cue in hand, one of CUES in gear.js
  chalk: 1, // left on its tip, 0-1
  clothSpeed: 'medium', // the one the engine runs on
  breakPower: false, // power slider reaches break speed; offered only for a break and cleared after the shot
  scenario: null, // table loaded from a share link or lesson file; "reset" returns to it
  lesson: null, // { demo, saved } while the scenario has a goal: one graded shot, then retry
  drill: null, // { list, i } while the lesson is one of the safety exercises
};

// The jump cue is asked about all over: a view of `cue`.
Object.defineProperty(state, 'jump', { get: () => state.cue === 'jump', set: (on) => { if (on !== state.jump) state.cue = on ? 'jump' : 'play'; } });

let eyeMoved = hasOldEye(); // the player comes back to a new standard position of the eye and has not been told
const settings = loadSettings();
/** The player's own playing cue. A lesson is played with the standard one, or its model shot would not fit everyone, and so does the computer. */
const gear = () => (state.lesson || state.turn ? DEFAULT_GEAR : settings);
const spec = (kind = state.cue) => cueSpec(kind, gear());
const tipOffset = () => Math.hypot(body.tip.a, body.tip.b);
const powerToSpeed = (p) => ballSpeed(p, state.cue, gear(), tipOffset(), { breakPower: state.breakPower, elev: body.elevation }); // m/s
const ASSIST_LINES = { real: 'off', aim: 'aim', full: 'full' };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isPhone = () => innerWidth <= 760;
const noKeys = () => isPhone() || innerHeight <= 500 || matchMedia('(pointer: coarse)').matches; // no use naming keys there
/** From taking hold of the cue until the balls stop, nothing may turn the shot any more. */
const angleLocked = () => state.phase !== 'aim' && state.phase !== 'modal';
const shotLocked = () => ['grip', 'charge', 'swing', 'rival'].includes(state.phase);

// ---------- Scene ----------
const stage = $('stage');
const renderer = openRenderer();
function openRenderer() {
  try { return new THREE.WebGLRenderer({ antialias: true }); } catch (err) { window.__load?.fail('webgl'); throw err; }
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const MAX_ZOOM_OUT = 6; // m, camera distance limit when the table already fits
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 40) /* the player's own sleeve is 20 cm away */;
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 0.8;
controls.maxDistance = MAX_ZOOM_OUT;
controls.maxPolarAngle = Math.PI * 0.49;
controls.mouseButtons = { LEFT: -1, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_ROTATE };

const room = buildRoom(scene, renderer);
const table = buildTable(scene);
const fixtures = new Set(scene.children); // what balls and metal mirror; anything added later moves

const meshes = [];
for (let i = 0; i < 16; i++) {
  const m = makeBallMesh(i);
  scene.add(m);
  meshes.push(m);
}
const cueModels = { play: makeCue(), break: makeCue(BREAK_LOOK), jump: makeJumpCue() };
const cues = Object.values(cueModels);
for (const cue of cues) cue.visible = false; // the body shows the one in hand
scene.add(...cues);
applyCueLook();
const overlay = new THREE.Group();
scene.add(overlay);
applyTableLook();

function applyCueLook() {
  cueModels.play.userData.setFront({ mm: spec('play').tipMm, dark: gear().shaft === 'low' });
}

/** Purely a matter of looks: balls, aim and game stay as they are. */
function applyTableLook() {
  table.setStyle(settings.table);
  table.setCloth(settings.cloth);
  table.setMarks(state.rack, settings.marks);
  room.setCloth(settings.cloth);
  bakeRoom();
}
function bakeRoom() { room.bakeEnvironment(scene.children.filter((o) => !fixtures.has(o))); }
// A phone may take the graphics memory back while another app is in front. Three.js uploads models and textures again,
// but what was rendered on the card itself is gone.
renderer.domElement.addEventListener('webglcontextrestored', bakeRoom);

const body = createBody({ camera, cues: cueModels });
const handReady = loadHand().catch(() => loadHand()).then((hand) => {
  scene.add(hand.object);
  hand.setLook(settings);
  body.setHand(hand);
  state.hand = hand;
  state.dirty = true;
}).catch((err) => {
  console.warn('Playing without the bridge hand:', err);
  toast('Chưa tải được bàn tay cầu cơ. Vẫn chơi được, tải lại trang để thử lại.', 6000);
});

const figure = createFigure(); // the computer's player
const rivalCue = makeCue(RIVAL_LOOK);
scene.add(figure.object, rivalCue);
cues.push(rivalCue); // it throws a shadow like the others

const audio = createAudio({ volume: settings.volume, muted: settings.muted });
const recorder = createRecorder();

// ---------- Quality ----------
const frames = createFrameMonitor();
function applyTier(tier, sharp = 1) {
  state.sharp = sharp;
  renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tier].pixelRatio) * sharp);
  if (tier === state.tier) return;
  state.tier = tier;
  room.setQuality(tier);
  table.setQuality(tier);
  setBallQuality(tier);
}
function applyQuality() {
  frames.reset();
  if (settings.quality !== 'auto') { applyTier(settings.quality); return; }
  const { tier, sharp } = loadLearned(browserStorage()) ?? { sharp: 1, tier: pickInitialTier({
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency,
    memory: navigator.deviceMemory ?? 8, // Safari and Firefox do not tell
    width: innerWidth,
  }) };
  applyTier(tier, sharp);
}
/** Follow what the device manages. New shaders make it stop for a moment, so those wait until nothing is going on. */
let wanted = null;
function watchQuality(ms) {
  const step = frames.sample(ms);
  if (step) wanted = adjust({ tier: state.tier, sharp: state.sharp }, step);
  if (!wanted || (wanted.tier !== state.tier && state.phase !== 'aim' && state.phase !== 'modal')) return;
  if (wanted.tier !== state.tier || wanted.sharp !== state.sharp) {
    applyTier(wanted.tier, wanted.sharp);
    saveLearned(wanted, browserStorage());
  }
  wanted = null;
}
applyQuality();

// Highlight of where the cue ball may go for a break: the break box, or everything behind the head string.
const boxMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(TABLE.hx / 2, 1),
  new THREE.MeshBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false })
);
boxMesh.rotation.x = -Math.PI / 2;
boxMesh.position.set(-TABLE.hx + TABLE.hx / 4, 0.003, 0);
const boxLine = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 1), new THREE.MeshBasicMaterial({ color: '#f2c14e', toneMapped: false }));
boxLine.rotation.x = -Math.PI / 2;
boxLine.position.set(HEAD_STRING_X, 0.0035, 0);
const boxGroup = new THREE.Group();
boxGroup.add(boxMesh, boxLine);
boxGroup.visible = false;
scene.add(boxGroup);
function showZone(zone) {
  boxGroup.visible = zone !== 'table';
  boxGroup.scale.z = 2 * (zone === 'box' ? BREAK_BOX_Y : TABLE.hy); // the planes are 1 m wide
}

const callRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 40), new THREE.MeshBasicMaterial({ color: '#6be3a0', toneMapped: false, side: THREE.DoubleSide }));
callRing.rotation.x = -Math.PI / 2;
callRing.visible = false;
scene.add(callRing);

// Around the ball that has to be hit first, where the numbers decide it: in sight from any view.
const targetRing = new THREE.Mesh(new THREE.RingGeometry(R * 1.4, R * 1.75, 48), new THREE.MeshBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
targetRing.rotation.x = -Math.PI / 2;
targetRing.visible = false;
scene.add(targetRing);

// Lesson targets (pocket to aim for, zone where the cue ball must stop). Unlike `overlay` they stay during the shot.
const goalMarks = new THREE.Group();
scene.add(goalMarks);
const sightMarks = new THREE.Group(); // what the next player can see, once a safety has been played
const filmMarks = new THREE.Group(); // the ways of the balls in a film, as far as it has run
scene.add(sightMarks, filmMarks);

// ---------- Layout / camera ----------
const avail = { w: 1, h: 1 }; // part of the viewport not covered by the control panel
const LONG_SIDE = TABLE.hx + 0.22; // m from the middle to just outside the rails
const SHORT_SIDE = TABLE.hy + 0.2;
const BUTTON_ROW = 84; // px, with the line of text about the last shot
const seenFromAbove = () => (state.replay ? state.replay.top : state.view === 'top');
const MIN_TABLE_W = 600; // below this the lesson cards overlap the table rather than shrink it further
const MIN_DRILL_W = 300; // an exercise is about where every ball lies: none may be under a card

function layout() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const panel = $('panel');
  const pr = panel.getBoundingClientRect();
  const collapsed = panel.classList.contains('collapsed');
  const above = seenFromAbove();
  const bar = $('playBar').offsetHeight;
  if (w <= 760 && (h > 500 || !above)) {
    // From above the whole table has to stay clear: of the row of buttons over the bar, or of the replay's card
    const row = state.replay?.film ? $('film').offsetHeight + 16 : !above ? 0 : state.replay ? $('shotCard').offsetHeight + 16 : BUTTON_ROW;
    const ph = (collapsed ? bar : pr.height) + row;
    const bottomOf = (id) => ($(id).hidden ? 0 : $(id).getBoundingClientRect().bottom);
    const top = Math.max(bottomOf('hud'), bottomOf('score'), bottomOf('lesson'));
    document.body.style.setProperty('--cards-b', `${Math.round(top)}px`);
    Object.assign(avail, { w, h: h - ph - top });
    camera.setViewOffset(w, h, 0, (ph - top) / 2, w, h);
  } else if (above) {
    const bottom = state.replay?.film ? 8 : bar + (h > 500 ? 74 : 52); // the hint and the last shot's card
    const room = h - bottom;
    const rightOf = (id) => ($(id).hidden ? 0 : $(id).getBoundingClientRect().right);
    const edge = collapsed ? 0 : pr.width + 32;
    const least = Math.min(state.drill ? MIN_DRILL_W : MIN_TABLE_W, (room * LONG_SIDE) / SHORT_SIDE);
    let left = Math.max(rightOf('hud'), rightOf('score'), rightOf('lesson'), rightOf('film'), h > 500 || state.replay ? 0 : 112) + 8; // 112: the last shot's buttons
    let right = state.replay ? edge : w - $('topToggle').getBoundingClientRect().left;
    const squeeze = Math.max(0, Math.min(1, (w - edge - least) / (left + right - edge || 1)));
    left *= squeeze; // on a narrow window the cards may lie over the ends of the table
    right = edge + (right - edge) * squeeze;
    Object.assign(avail, { w: w - right - left, h: room });
    camera.setViewOffset(w, h, (right - left) / 2, bottom / 2, w, h);
  } else {
    const right = collapsed ? 0 : pr.width + 32;
    // A lesson stacks its cards down the left edge: keep the table clear of them when the window is wide enough.
    const cards = state.lesson ? $(state.replay?.film ? 'film' : 'lesson').getBoundingClientRect().right + 16 : 0;
    const left = w - right - cards >= MIN_TABLE_W ? cards : 0;
    Object.assign(avail, { w: w - right - left, h });
    camera.setViewOffset(w, h, (right - left) / 2, bar / 2, w, h); // the bar covers the cue otherwise
  }
  camera.updateProjectionMatrix();
}
new ResizeObserver(() => layout()).observe($('hud'));
new ResizeObserver(() => {
  document.body.style.setProperty('--score-h', `${$('score').offsetHeight}px`);
  layout();
}).observe($('score'));
new ResizeObserver(() => {
  const h = $('playBar').offsetHeight;
  document.body.style.setProperty('--bar-h', `${h ? h + 8 : 0}px`);
  layout();
}).observe($('playBar'));
// The analysis card sits right under the lesson card, whose height depends on the prompt and the result.
new ResizeObserver(() => {
  document.body.style.setProperty('--lesson-h', `${$('lesson').offsetHeight}px`);
  layout();
}).observe($('lesson'));

new ResizeObserver(() => document.body.style.setProperty('--shot-h', `${$('shotCard').offsetHeight}px`)).observe($('shotCard'));

const orbits = () => state.view === 'persp' || state.view === 'top';
function resize() {
  layout();
  if (state.replay) { placeReplayCamera(); state.replay.resized = true; } else if (orbits()) frameView(state.view);
}

function fitDistance(halfW, halfH) {
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const full = renderer.domElement.clientHeight || innerHeight;
  return Math.max(halfW / (t * (avail.w / full)), halfH / (t * (avail.h / full)));
}

/** Does the text of the exercise speak of upper and lower rails? The safety exercises never do. */
const namesSides = () => !!state.lesson && !state.scenario.goal.safety;
function frameView(view) {
  // From above, a tall screen shows the table lengthways, nearly twice as large. A lesson keeps it lying: its text says
  // "top right pocket" and "upper rail". Which way it lies depends on the screen alone: it must not flip as the panel opens.
  const turned = view === 'top' && !namesSides() && innerHeight > innerWidth;
  const fit = turned ? fitDistance(SHORT_SIDE, LONG_SIDE) : fitDistance(LONG_SIDE, SHORT_SIDE);
  // On a narrow portrait screen the whole table only fits from beyond the usual limit; without this the table ran
  // off both sides of a phone and the far pockets could not be seen.
  controls.maxDistance = Math.max(MAX_ZOOM_OUT, fit * 1.2);
  controls.enableDamping = false; // drops what is left of a swing, which would tilt or shift the new picture
  controls.update();
  controls.enableDamping = true;
  if (view === 'top') camera.position.set(turned ? -0.0001 : 0, fit * 1.02, turned ? 0 : 0.0001);
  else camera.position.set(0, fit * 0.9, fit * 0.7);
  controls.target.set(0, 0, 0);
  controls.update();
  turnNames(turned);
}

const TURNED_NAMES = ['góc dưới-phải', 'góc trên-phải', 'góc dưới-trái', 'góc trên-trái', 'giữa phải', 'giữa trái'];
const pocketName = (idx) => (state.turned ? TURNED_NAMES : POCKET_NAMES)[idx];
/** Pockets are called by where they are in the picture, so their names and buttons turn with the table. */
function turnNames(turned) {
  if (turned === state.turned) return;
  state.turned = turned;
  for (const id of ['pocketBtns', 'aimPockets']) {
    $(id).classList.toggle('turned', turned);
    for (const idx of turned ? [3, 1, 5, 4, 2, 0] : [2, 5, 3, 0, 4, 1]) {
      const b = $(id).querySelector(`[data-pocket="${idx}"]`);
      b.textContent = pocketName(idx).replace('góc trên-', 'Góc T-').replace('góc dưới-', 'Góc D-').replace('giữa', 'Giữa');
      $(id).append(b);
    }
  }
  updateCallUI();
}

/** Dragging the picture from above must not carry the table out of sight. */
function keepTableInSight() {
  const t = controls.target;
  const dx = Math.max(-TABLE.hx, Math.min(TABLE.hx, t.x)) - t.x;
  const dz = Math.max(-TABLE.hy, Math.min(TABLE.hy, t.z)) - t.z;
  if (!dx && !dz) return;
  t.x += dx; t.z += dz;
  camera.position.x += dx; camera.position.z += dz;
}

/** Scenario files and old share links still name the two views the player view replaced. */
const OLD_VIEWS = { cue: 'down', fps: 'standing' };

function setView(name) {
  if (state.phase === 'replay') stopReplay();
  cancelGrip();
  cancelCharge();
  const v = name in OLD_VIEWS ? 'player' : name;
  const entering = v === 'player' && state.view !== 'player';
  if (v === 'top' && state.view !== 'top') state.beforeTop = state.view;
  if (v !== state.view) state.replayTop = null;
  if (name in OLD_VIEWS) changeStance(OLD_VIEWS[name], entering);
  state.view = v;
  if (entering) { controls.maxDistance = MAX_ZOOM_OUT; body.walkFrom(poseOf(camera), true); }
  // The game is played on the table itself and the panel stays one tap away, except where its tools are the point.
  if (!isPhone() && !state.panelPinned) setPanel(v === 'cheek' || (v !== 'player' && !!state.lesson && innerHeight > 500 && (namesSides() || innerWidth >= 1280)));
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  $('topToggle').classList.toggle('on', v === 'top');
  $('topToggle').setAttribute('aria-pressed', String(v === 'top'));
  controls.enabled = orbits();
  // From above the picture is moved, not tilted
  controls.enableRotate = v !== 'top';
  controls.enablePan = v === 'top';
  controls.touches.TWO = v === 'top' ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE;
  controls.mouseButtons.RIGHT = v === 'top' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  const fov = v === 'cheek' ? 20 : 42;
  if (v !== 'player' && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  endDrag();
  applyCueGhost();
  syncPlayBar();
  layout();
  if (orbits()) frameView(v); // last: the panel has come or gone, and with it the room for the table
  else turnNames(false);
  state.dirty = true;
}
/** To the view from above, and back to where the player was. */
const toggleTop = () => setView(state.view === 'top' ? state.beforeTop : 'top');

/**
 * Make the cue ball see-through so the overlap with the object ball is readable: in the cheek view, and for a player low
 * on the cue who wants it and plays with assistance.
 */
function applyCueGhost() {
  const low = state.view === 'player' && state.stance === 'down' && settings.ghost && state.lines !== 'off';
  const on = !state.turn && (low || state.view === 'cheek');
  const m = meshes[0].material;
  if (m.transparent === on) return;
  m.transparent = on;
  m.opacity = on ? 0.4 : 1;
  m.depthWrite = !on;
  m.needsUpdate = true;
}

const camGoal = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const anchor = { x: 0, y: 0 }; // cue ball at address: the eye does not run after it once it has been struck
function updateCheekCamera(dt) {
  if (!angleLocked() && state.phase !== 'modal') Object.assign(anchor, { x: state.balls[0].x, y: state.balls[0].y });
  const c = anchor;
  const d = new THREE.Vector3(Math.cos(state.shot.angle), 0, -Math.sin(state.shot.angle));
  // Eye on the aim line where a player has it, looking at the object ball's depth: the cue ball overlaps it like in real life.
  if (state.phase === 'aim') {
    const t = cheekTarget();
    const along = t ? Math.max(0.3, (t.x - c.x) * Math.cos(state.shot.angle) + (t.y - c.y) * Math.sin(state.shot.angle)) : 0.8;
    const { dist, h } = state.cheekCam;
    camGoal.pos.set(c.x, 0, -c.y).addScaledVector(d, -dist).setY(h);
    // Look between the two balls: with the object ball far off the cue ball would sink behind the play bar.
    const down = (Math.atan2(h - R, dist) + Math.atan2(h - R, dist + along)) / 2;
    camGoal.look.set(c.x, 0, -c.y).addScaledVector(d, along).setY(h - (dist + along) * Math.tan(down));
  }
  const k = 1 - Math.exp(-dt * 25); // direct manipulation must not lag
  camera.position.lerp(camGoal.pos, k);
  controls.target.lerp(camGoal.look, k);
  camera.lookAt(controls.target);
}

// ---------- Table setups ----------
function newBalls() {
  state.balls = Array.from({ length: 16 }, (_, i) => {
    const b = createBall(i, 0, 0);
    b.active = false;
    return b;
  });
}

function place(id, x, y) {
  Object.assign(state.balls[id], { x, y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, fall: 0, stick: null, active: true });
}

function placeRack(kind, seed) {
  newBalls();
  for (const b of buildRack(kind, seed)) place(b.id, b.x, b.y);
  place(0, BREAK_SPOT.x, 0);
}

function setPreset(name, seed = (Math.random() * 1e9) | 0) {
  const corner = { x: TABLE.hx, y: TABLE.hy };
  leaveScenario();
  state.practice = { preset: name, seed, zone: null };
  state.raise = 0;
  letTipGo(true);
  state.tipHome = null;
  state.tipSet = false;
  newBalls();
  if (name.startsWith('rack')) {
    placeRack(name.slice(4), seed);
    state.shot.angle = 0;
    state.shot.power = 85;
  } else if (name === 'straight') {
    place(0, -0.6, 0);
    place(1, 0.1, 0);
    state.shot.angle = 0;
  } else if (name.startsWith('cut')) {
    const target = { x: 0.55, y: -0.05 };
    const s = cutShot(target, corner, Number(name.slice(3)), 0.6);
    place(0, s.cue.x, s.cue.y);
    place(1, target.x, target.y);
    state.shot.angle = s.angle;
  } else if (name === 'empty') {
    place(0, HEAD_SPOT.x, 0);
    state.shot.angle = 0;
  }
  state.game = null;
  document.body.classList.remove('match');
  setLines(ASSIST_LINES[settings.assist]);
  normalizeAngle();
  state.undo = null;
  afterSetup();
}

const ON_LINE = 0.002; // m: free play goes on taking a ball right on the head string, as lessons and links sent around have it
/** In free play the balls themselves say where the cue ball may go: as long as a full rack stands, a break is still to come. */
function syncZone() {
  const kind = state.game || state.lesson ? null : rackKindOf(state.balls);
  const zone = kind && breakZone(kind);
  state.practice.zone = zone;
  const c = state.balls[0];
  if (!zone || !c.active || inZone(zone, c.x, c.y, ON_LINE)) return;
  Object.assign(c, nearestFree(zone, c.x, c.y, state.balls.filter((b) => b.active && b.id !== 0)) ?? {});
  toast(`Khung bi còn nguyên: bi cái được đặt lại ${PLACE_TEXT[zone]}`);
}

function afterSetup() {
  endReplay();
  endTurn();
  Object.assign(state, { watching: false, leaving: null, rivalHere: state.rivalHere && !!state.game?.rival });
  drops.clear();
  shuffleTurns();
  applyCueLook();
  recorder.clear(); // the last shot belongs to a table that is gone
  applyClothSpeed();
  state.chalk = 1;
  syncZone();
  state.rack = rackKindOf(state.balls);
  table.setMarks(state.rack, settings.marks);
  cancelCharge();
  state.phase = 'aim';
  state.swing = null;
  state.aimBall = null;
  state.aimPocket = null;
  state.pitch = 0;
  state.away = STEP.usual;
  if (!state.lesson) state.stance = 'standing';
  $('winner').hidden = true;
  $('shotCard').hidden = true;
  audio.stopAll();
  audio.rolling(0);
  body.walkFrom(poseOf(camera), true); // a new table: no walk across the room
  syncMeshes();
  syncUI();
  syncModeUI();
  state.dirty = true;
}

/** A game for one: `mode` is 'ghost' or 'qskills'. */
function startSolo({ mode, kind, rack9 = '9high', race = 5, box = true }) {
  state.callTold = false;
  if (!allowed('solo')) return;
  leaveScenario();
  const k = Number(kind);
  state.matchRack = mode === 'qskills' || k === 8 ? '15' : k === 9 ? rack9 : '10';
  state.game = mode === 'qskills'
    ? createQSkills({ best: Math.max(...loadScores(), -Infinity) > -Infinity ? Math.max(...loadScores()) : null })
    : createGhost({ kind: k, race: Number(race), zone: box ? breakZone(state.matchRack) : 'kitchen', threeBall: state.matchRack === '9high' });
  setLines('off');
  document.body.classList.add('match');
  dealRack();
}

function dealRack() {
  placeRack(state.matchRack, (Math.random() * 1e9) | 0);
  state.shot = { angle: 0, power: 85, a: 0, b: 0 };
  state.tipSet = false;
  state.cue = 'play';
  state.raise = 0;
  state.tipHome = null;
  state.callPocket = null;
  state.callBall = null;
  state.safeWarned = false;
  $('pushOut').checked = $('safe').checked = false;
  state.undo = null;
  afterSetup();
  takeTurns();
}

/**
 * @param opener who breaks first  @param box break from the break box where the rack has one
 * @param level one of LEVELS: the second player is the computer
 */
function startMatch({ kind, rack9 = '9high', names, threeBall = true, race = 1, opener = 0, box = true, level = null }) {
  state.callTold = false;
  if (!allowed(level ? 'rival' : 'match')) return;
  const k = Number(kind);
  leaveScenario();
  state.matchRack = k === 8 ? '15' : k === 9 ? rack9 : '10';
  state.game = createGame({
    kind: k, players: names, race: Number(race), opener,
    zone: box ? breakZone(state.matchRack) : 'kitchen', threeBall: threeBall && state.matchRack === '9high',
  });
  if (level) {
    state.game.rival = { level }; // kept with the game, so it is saved and taken back along with it
    thinker.start(); // the first shot need not wait for the worker to load
  }
  setLines('off'); // a match is played like a real one unless the players ask for help
  document.body.classList.add('match');
  dealRack();
}

// ---------- Scenarios (share links, lessons) ----------
function placeScenarioBalls() {
  newBalls();
  for (const b of state.scenario.balls) place(b.id, b.x, b.y);
  state.undo = null;
}

function loadShot(s) {
  const st = shotToState(s);
  state.shot = st.shot;
  state.tipSet = true; // a lesson or shared shot says where to hit the ball
  state.cue = st.jump ? 'jump' : st.breakPower && !state.lesson ? 'break' : 'play';
  if (st.elev) state.elev = st.elev;
  state.breakPower = st.breakPower;
  state.raise = st.raise;
  state.tipHome = null;
}

function applyScenario(sc, { keepView = false } = {}) {
  endReplay();
  const view = keepView && state.lesson ? null : sc.view;
  state.scenario = sc;
  state.lesson = sc.goal ? { demo: false, saved: null } : null;
  state.practice = { preset: 'custom', seed: 0, zone: null };
  state.game = null;
  document.body.classList.remove('match');
  document.body.classList.toggle('lesson', !!state.lesson);
  placeScenarioBalls();
  loadShot(sc.shot);
  if (state.lesson) {
    state.tool = 'aim';
    setCheek(false);
    setLines(sc.lines);
  }
  renderLesson();
  afterSetup();
  if (view) setView(view); else resize();
  state.beforeTop = 'player';
}

function leaveScenario() {
  if (!state.scenario) return;
  endReplay();
  state.scenario = null;
  state.lesson = null;
  state.drill = null;
  endBreakPower(); // it came with the lesson's shot
  document.body.classList.remove('lesson');
  renderLesson();
  resize(); // the table gets the lesson cards' column back
}

function normalizeAngle() {
  let a = state.shot.angle * DEG;
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  state.shot.angle = a / DEG;
}

const shownBalls = () => state.replay?.play.balls ?? state.balls;
const drops = createDrops(); // balls that have left the bed: in the pockets, on the floor
// What is drawn: the balls between their last two steps, and those that have dropped. `out`: not on the bed.
const drawn = Array.from({ length: 16 }, (_, id) => ({ ...createBall(id), active: false, out: false }));
const before = drawn.map(() => ({ x: 0, y: 0, z: 0, there: false }));
/** The engine moves in steps of 1/480 s, the screen in its own: without this a rolling ball trembles. */
function keepPlaces(balls) {
  balls.forEach((b, i) => { const p = before[i]; p.x = b.x; p.y = b.y; p.z = b.z - sunk(b); p.there = b.active; });
}
/** @param dt s the balls have turned for  @param share how far the picture is between the last two steps, 0 to 1 */
function syncMeshes(dt = 0, share = 1) {
  shownBalls().forEach((b, i) => {
    const d = drawn[i];
    d.active = b.active;
    d.out = false;
    if (b.active) {
      drops.remove(b.id);
      const p = before[i];
      const [x, y, z] = [b.x, b.y, b.z - sunk(b)];
      const k = p.there ? share : 1;
      d.x = k < 1 ? p.x + (x - p.x) * k : x;
      d.y = k < 1 ? p.y + (y - p.y) * k : y;
      d.z = k < 1 ? p.z + (z - p.z) * k : z;
    } else {
      const gone = drops.get(b.id);
      if (gone) { d.active = d.out = true; d.x = gone.x; d.y = gone.y; d.z = gone.z; }
    }
    const turns = b.active ? b : drops.get(b.id);
    if (turns) { d.wx = turns.wx; d.wy = turns.wy; d.wz = turns.wz; }
    syncBall(meshes[i], d, dt);
  });
}
/** New balls on the table: no two with their number the same way up. */
function shuffleTurns() { for (const m of meshes) m.quaternion.random(); }

// ---------- Prediction overlay ----------
function pathPts(path, from, to) {
  return path.filter((p) => p[2] >= from && p[2] <= to).map((p) => [p[0], p[1]]);
}

function wrapPi(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function drawOverlay(result) {
  disposeGroup(overlay);
  callRing.visible = false;
  if (state.lines === 'off' || state.phase !== 'aim') return;
  const full = state.lines === 'full';
  const { sim, info } = result;
  const cuePath = sim.paths[0] || [];
  const tHit = info.hit ? info.t : Infinity;

  const pre = pathPts(cuePath, 0, tHit);
  if (info.hit) pre.push([info.ghost.x, info.ghost.y]);
  overlay.add(ribbon(pre, { width: 0.006, color: '#ffffff' }));

  if (!state.jump && body.elevation * DEG >= MASSE_FROM) drawMasseAim();

  // Jump: show the real 3D flight and the landing spot.
  const airborne = cuePath.filter((p) => p[3] > 0.001);
  const jumps = state.jump || info.maxHeight > 0.01; // a hard shot skims the cloth for a few millimetres: not worth drawing
  if (jumps && airborne.length > 2) {
    const first = cuePath.indexOf(airborne[0]);
    const last = cuePath.indexOf(airborne[airborne.length - 1]);
    const seg = cuePath.slice(Math.max(first - 1, 0), Math.min(last + 2, cuePath.length));
    overlay.add(flightLine(seg.map((p) => [p[0], p[1], p[3]]), '#7ff0ff'));
  }
  if (jumps && info.landing && info.maxHeight > 0.004) {
    overlay.add(ribbon(arcPoints(info.landing.x, info.landing.y, R * 0.9, 0, Math.PI * 2, 32), { width: 0.004, color: '#7ff0ff', y: 0.006 }));
  }

  if (info.hit) {
    if (full) {
      const post = [[info.ghost.x, info.ghost.y], ...pathPts(cuePath, tHit + 1e-6, Infinity)];
      overlay.add(ribbon(post, { width: 0.005, color: '#6fd3ff', dash: 0.03 }));
    }
    for (const [id, path] of Object.entries(sim.paths)) {
      if (id === '0' || path.length < 3) continue;
      const isObj = Number(id) === info.object.id;
      if (!full && !isObj) continue;
      overlay.add(ribbon(path.map((p) => [p[0], p[1]]), { width: isObj ? 0.007 : 0.005, color: isObj ? '#f2c14e' : '#ff9a56', dash: isObj ? 0 : 0.03 }));
    }

    const ghost = new THREE.Mesh(
      new THREE.SphereGeometry(R, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false })
    );
    ghost.position.set(info.ghost.x, R, -info.ghost.y);
    overlay.add(ghost);
    overlay.add(ribbon(arcPoints(info.ghost.x, info.ghost.y, R, 0, Math.PI * 2, 40), { width: 0.0025, color: '#ffffff', y: 0.005 }));

    // Contact point on the object ball ("má bi"): midway between the ghost and the object centre.
    if (state.show.cheek) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 14, 10), new THREE.MeshBasicMaterial({ color: '#ff4d3d', toneMapped: false, depthTest: false }));
    dot.position.set((info.ghost.x + info.object.x) / 2, R, -(info.ghost.y + info.object.y) / 2);
    dot.renderOrder = 10;
    overlay.add(dot);
    overlay.add(ribbon(arcPoints(info.object.x, info.object.y, R * 1.08, 0, Math.PI * 2, 40), { width: 0.003, color: '#ff4d3d', y: 0.005 }));
    }

    if (full) {
      const tx = -Math.sin(info.lineDir);
      const ty = Math.cos(info.lineDir);
      overlay.add(ribbon(
        [[info.ghost.x - tx * 0.35, info.ghost.y - ty * 0.35], [info.ghost.x + tx * 0.35, info.ghost.y + ty * 0.35]],
        { width: 0.0025, color: '#c9d1dc', dash: 0.02, y: 0.0035 }
      ));
    }
    const sweep = wrapPi(info.lineDir - info.inDir);
    if (state.show.deg && Math.abs(sweep) > 0.01) {
      overlay.add(ribbon(arcPoints(info.ghost.x, info.ghost.y, 0.1, info.inDir, sweep), { width: 0.004, color: '#f2c14e', y: 0.006 }));
    }
  }

  if (state.view === 'cheek' && info.hit && state.show.cheek) drawCheekRuler(info);

  for (const e of sim.events) {
    if (e.type !== 'pocket') continue;
    if (!full && e.id !== info.object?.id) continue;
    overlay.add(ribbon(arcPoints(e.x, e.y, 0.05, 0, Math.PI * 2, 32), { width: 0.006, color: e.id === 0 ? '#ff7a7a' : '#6be3a0', y: 0.006 }));
  }
}

const MASSE_FROM = 30; // degrees: with a flatter cue the curve is too slight to aim by
/** Coriolis' way to aim: the point on the cloth the cue points at, and the line the ball will roll along in the end. */
function drawMasseAim() {
  const c = state.balls[0];
  const { point, direction } = masseAim(c, shotNow(powerToSpeed(state.shot.power)));
  const go = (d) => [c.x + d * Math.cos(direction), c.y + d * Math.sin(direction)];
  const toRail = (at, way, half) => (Math.abs(way) < 1e-6 ? Infinity : (half - R - Math.sign(way) * at) / Math.abs(way));
  const end = Math.min(0.45, toRail(c.x, Math.cos(direction), TABLE.hx), toRail(c.y, Math.sin(direction), TABLE.hy));
  if (end > R * 2) overlay.add(ribbon([go(R * 1.2), go(end)], { width: 0.004, color: '#c79bff', dash: 0.018, y: 0.0045 }));
  const [tx, ty] = go(end);
  if (end > R * 2) for (const turn of [2.6, -2.6]) overlay.add(ribbon([[tx, ty], [tx + 0.03 * Math.cos(direction + turn), ty + 0.03 * Math.sin(direction + turn)]], { width: 0.004, color: '#c79bff', y: 0.0045 }));
  overlay.add(ribbon(arcPoints(point.x, point.y, 0.006, 0, Math.PI * 2, 20), { width: 0.0025, color: '#c79bff', y: 0.005 }));
}

/**
 * Ruler across the object ball (seen from the eye on the aim line): ticks at 0, 1/4 .. 1 of its width measured from
 * the edge nearest the cue path. The ghost ball's far edge sits on the tick equal to the thickness; the cue ball itself, being
 * nearer to the eye, covers more of the object ball than it will hit, as it does at a table.
 */
function drawCheekRuler(info) {
  const c = state.balls[0];
  const a = state.shot.angle;
  const lateral = Math.cos(a) * (info.object.y - c.y) - Math.sin(a) * (info.object.x - c.x);
  const along = Math.cos(a) * (info.object.x - c.x) + Math.sin(a) * (info.object.y - c.y);
  const side = lateral >= 0 ? 1 : -1;
  const near = Math.round(info.thickness * 4); // tick the cue edge is closest to
  const geo = new THREE.BoxGeometry(0.0016, 2 * R + 0.014, 0.0016);
  for (let k = 0; k <= 4; k++) {
    const lat = lateral - side * R + side * 2 * R * (k / 4); // from the edge facing the path, towards the far edge
    const x = c.x + Math.cos(a) * along - Math.sin(a) * lat;
    const y = c.y + Math.sin(a) * along + Math.cos(a) * lat;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: k === near ? '#ff4d3d' : '#f2c14e', toneMapped: false, depthTest: false }));
    m.position.set(x, R, -y);
    m.renderOrder = 11;
    overlay.add(m);
  }
}

/** Numbers as they are written in Vietnamese. */
const comma = (text) => text.replace(/(\d)\.(\d)/g, '$1,$2');
const _v = new THREE.Vector3();
/** Label shown next to the object ball, honouring the angle / thickness toggles. */
function cutText(info) {
  if (!info?.hit) return '';
  const parts = [];
  if (state.show.deg) parts.push(`${info.absCut.toFixed(1)}°`);
  if (state.show.cheek) parts.push(`má ${thicknessFraction(info.thickness)}${info.thickness < 0.0625 ? '' : ' bi'}`);
  return comma(parts.join(' · '));
}

let labelHalf = 0;
const LABEL_GAP = 22; // px between the label and the top of the ball it belongs to
/** Numbers beside the balls while an exercise is seen from above, where the balls are too small to be read. */
const _tag = new THREE.Vector3();
const TAG_SPOTS = [[17, -14], [-17, -14], [17, 14], [-17, 14], [20, 0], [-20, 0], [0, -20], [0, 20]]; // px from the ball to the middle of its number
function updateBallTags() {
  const on = !!state.lesson && !namesSides() && seenFromAbove();
  const box = $('ballTags');
  if (box.hidden !== !on) box.hidden = !on;
  if (!on) return;
  const at = drawn.map((d) => {
    if (!d.active || d.out) return null;
    _tag.set(d.x, 0, -d.y).project(camera);
    return [((_tag.x + 1) / 2) * innerWidth, ((1 - _tag.y) / 2) * innerHeight];
  });
  const others = [...at];
  for (let id = 1; id < 16; id++) {
    const tag = box.children[id - 1] ?? box.appendChild(Object.assign(document.createElement('span'), { textContent: id }));
    const p = at[id];
    if (tag.hidden !== !p) tag.hidden = !p;
    if (!p) continue;
    // Not over another ball or its number; it stays on the side it was on while that is free
    const room = ([dx, dy]) => Math.min(...others.map((q, i) => (q && i !== id ? Math.hypot(q[0] - p[0] - dx, q[1] - p[1] - dy) : Infinity)));
    let spot = Number(tag.dataset.spot ?? 0);
    if (room(TAG_SPOTS[spot]) < 16) spot = TAG_SPOTS.reduce((best, s, i) => (room(s) > room(TAG_SPOTS[best]) ? i : best), 0);
    tag.dataset.spot = spot;
    others.push([p[0] + TAG_SPOTS[spot][0], p[1] + TAG_SPOTS[spot][1]]);
    tag.style.transform = `translate(${(p[0] + TAG_SPOTS[spot][0]).toFixed(1)}px, ${(p[1] + TAG_SPOTS[spot][1]).toFixed(1)}px) translate(-50%, -50%)`;
  }
}

function updateCutLabel() {
  const label = $('cutLabel');
  const info = state.pending?.info;
  const text = cutText(info);
  if (!info?.hit || !['aim', 'grip', 'charge'].includes(state.phase) || state.lines === 'off' || !text) {
    label.hidden = true;
    return;
  }
  if (state.view === 'cheek') {
    label.hidden = false;
    label.textContent = text;
    label.style.left = `${avail.w / 2}px`;
    // On phones the HUD spans the width: sit just below it instead of over it.
    const hudBottom = isPhone() && !$('hud').hidden ? $('hud').getBoundingClientRect().bottom + 22 : 0; // label is centred on its top edge
    label.style.top = `${Math.max(56, hudBottom)}px`;
    return;
  }
  const mid = info.inDir + wrapPi(info.lineDir - info.inDir) / 2;
  _v.set(info.ghost.x + 0.15 * Math.cos(mid), 0.01, -(info.ghost.y + 0.15 * Math.sin(mid))).project(camera);
  label.hidden = _v.z > 1 || Math.abs(_v.x) > 1;
  let y = (-_v.y * 0.5 + 0.5) * innerHeight;
  if (state.view !== 'top') { // from a low eye the label would cover the very ball it describes
    _v.set(info.object.x, 2 * R, -info.object.y).project(camera);
    y = Math.min(y, (-_v.y * 0.5 + 0.5) * innerHeight - LABEL_GAP);
  }
  if (label.textContent !== text) { label.textContent = text; labelHalf = 0; }
  labelHalf ||= label.offsetWidth / 2 + 4; // asking for it makes the browser lay the page out
  const half = labelHalf;
  label.style.left = `${Math.max(half, Math.min(innerWidth - half, (_v.x * 0.5 + 0.5) * innerWidth))}px`;
  label.style.top = `${y}px`;
}

// ---------- Cheek (contact point) aiming ----------
function setAngle(a) {
  if (angleLocked()) return;
  state.shot.angle = a;
  normalizeAngle();
  syncUI();
  state.dirty = true;
}

/** Object ball being aimed at: explicit pick, else what the current line hits, else the nearest ball. */
function cheekTarget() {
  const picked = state.aimBall != null ? state.balls[state.aimBall] : null;
  if (picked?.active && picked.id !== 0) return picked;
  const hitId = state.pending?.info?.object?.id;
  if (hitId != null) return state.balls[hitId];
  const c = state.balls[0];
  const d = (b) => Math.hypot(b.x - c.x, b.y - c.y);
  return state.balls.filter((b) => b.active && b.id !== 0).sort((u, v) => d(u) - d(v))[0] || null;
}

function applyThickness(t) {
  const target = cheekTarget();
  if (!target || state.phase !== 'aim') return;
  const a = aimForThickness(state.balls[0], target, t, state.cheekSide);
  if (a == null) { toast('Bi cái quá sát bi mục tiêu để chọn má này.'); return; }
  state.aimBall = target.id;
  state.aimPocket = null;
  setAngle(a);
}

function applyPocket(idx) {
  const target = cheekTarget();
  if (!target || state.phase !== 'aim') return;
  // Turning the cue changes how it lies over the rail, and that changes the shot a little: aim once more from there.
  for (let pass = 0; pass < 2; pass++) {
    if (pass || state.dirty) refreshAim();
    const r = aimForPocket(state.balls[0], target, POCKETS[idx], { balls: state.balls, shot: shotNow(powerToSpeed(state.shot.power)), tMax: state.horizon });
    if (!r) { toast('Từ vị trí này không thể đưa bi vào lỗ đó (phải đánh từ phía sau bi mục tiêu).'); return; }
    state.aimBall = target.id;
    state.cheekSide = Math.sign(r.cut) || state.cheekSide;
    setAngle(r.angle);
  }
  state.aimPocket = { idx, angle: state.shot.angle };
}

/** Pointer drag around the object ball: the cursor direction picks the contact point on its rim. */
function cheekAt(p) {
  const t = cheekTarget();
  const c = state.balls[0];
  if (!t) return;
  const d = Math.hypot(p.x - t.x, p.y - t.y);
  if (d < R * 0.3) return;
  let ux = (p.x - t.x) / d;
  let uy = (p.y - t.y) / d;
  const cx = c.x - t.x;
  const cy = c.y - t.y;
  const cl = Math.hypot(cx, cy);
  if (cl < 2 * R) return;
  // The cue ball can only touch the half of the object ball that faces it.
  if (ux * cx + uy * cy < 0) {
    const s = Math.sign(-ux * cy + uy * cx) || 1;
    ux = (-s * cy) / cl;
    uy = (s * cx) / cl;
  }
  state.aimBall = t.id;
  state.aimPocket = null;
  setAngle(Math.atan2(t.y + 2 * R * uy - c.y, t.x + 2 * R * ux - c.x));
}

/** Drag in the cheek view: horizontal moves the object ball across the cue ball (changes the thickness), vertical lifts the eye. */
function cheekViewDrag(dx, dy) {
  const t = cheekTarget();
  const c = state.balls[0];
  const cam = state.cheekCam;
  cam.h = Math.max(0.05, Math.min(0.45, cam.h + dy * 0.0008));
  if (!t) { setAngle(state.shot.angle - dx * 0.0015); return; }
  const a = state.shot.angle;
  const lateral = Math.cos(a) * (t.y - c.y) - Math.sin(a) * (t.x - c.x); // + = object ball left of the path
  const along = Math.cos(a) * (t.x - c.x) + Math.sin(a) * (t.y - c.y);
  const metresPerPx = (2 * (cam.dist + along) * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  const next = aimForOffset(c, t, lateral - dx * metresPerPx); // the ball follows the finger
  if (next === null) return;
  state.aimBall = t.id;
  state.aimPocket = null;
  setAngle(next);
}

function syncCheekUI(info) {
  const out = $('cheekReadout');
  document.querySelectorAll('#aimPockets button').forEach((b) => b.classList.remove('on'));
  if (!info.hit) { out.textContent = 'Chưa chạm bi nào: bấm vào bi mục tiêu, rồi chọn má.'; return; }
  if (Math.abs(info.cut) > 0.3) state.cheekSide = Math.sign(info.cut);
  document.querySelectorAll('#thickSide button').forEach((b) => b.classList.toggle('on', Number(b.dataset.side) === state.cheekSide));
  const pct = Math.round(info.thickness * 100);
  const thick = $('thick');
  if (document.activeElement !== thick) thick.value = Math.max(3, pct);
  $('thickOut').textContent = `${pct}% · ${thicknessFraction(info.thickness)}`;
  const shown = [];
  if (state.show.deg) shown.push(`góc cắt <b>${info.absCut.toFixed(1)}°</b>`);
  if (state.show.cheek) shown.push(`má <b>${thicknessFraction(info.thickness)}${info.thickness < 0.0625 ? '' : ' bi'}</b> (${pct}%)`);
  let html = `Bi ${info.object.id}: ${shown.join(' = ') || 'đã ẩn góc và má'}, bi đi sang ${info.cut > 0 ? 'trái' : 'phải'}`;
  if (state.aimBall != null && state.aimBall !== info.object.id) html += `<br>⚠ Đang chọn bi ${state.aimBall} nhưng cơ chạm bi ${info.object.id} trước.`;
  const ap = state.aimPocket;
  if (ap && Math.abs(ap.angle - state.shot.angle) < 1e-9) {
    document.querySelector(`#aimPockets button[data-pocket="${ap.idx}"]`)?.classList.add('on');
    const ok = info.pocketOf[info.object.id] === ap.idx;
    html += `<br>${ok ? '✓ Bi vào ' : '✗ Chưa vào '}lỗ ${pocketName(ap.idx)}${ok ? '' : ' (tăng lực, đổi má hoặc bị bi/đầu hàm chặn)'}`;
  }
  out.innerHTML = comma(html);
}

// ---------- HUD ----------
const side = (deg) => (Math.abs(deg) < 0.05 ? '' : deg > 0 ? ' (trái)' : ' (phải)');

const metricLists = document.querySelectorAll('.metrics');
let shownRows = '';
function renderHud(info) {
  syncCheekUI(info);
  $('hud').hidden = state.lines === 'off';
  document.body.classList.toggle('unaided', state.lines === 'off');
  const rows = [];
  if (info.hit) {
    if (state.show.deg) rows.push(['Góc cắt', `${info.absCut.toFixed(1)}°${side(info.cut)}`, true]);
    if (state.show.cheek) rows.push(['Má bi', thicknessLabel(info.thickness), true]);
    rows.push(['Bi mục tiêu', `bi ${info.object.id}${info.air ? ' (bi nhảy chạm)' : ''}`]);
    rows.push(['Bi mục tiêu đi', `${(info.objExitDir * DEG).toFixed(1)}° · ${info.objExitSpeed.toFixed(2)} m/s`]);
    const thrown = throwLabel(info);
    if (thrown) rows.push(['Lệch do ma sát', thrown]);
    if (info.cueExitSpeed > 0.02) {
      rows.push(['Bi cái sau va chạm', `${(info.cueExitDir * DEG).toFixed(1)}° · ${info.cueExitSpeed.toFixed(2)} m/s`]);
      rows.push(['Góc tách', `${info.split.toFixed(1)}°`]);
    } else rows.push(['Bi cái sau va chạm', 'dừng tại chỗ (stun)']);
    if (info.cueTurn !== null) rows.push(['Bi cái đổi hướng', `${info.cueTurn.toFixed(0)}° khi đã lăn`]);
    if (info.cushionsBeforeHit) rows.push(['Bi cái ăn băng trước khi chạm', String(info.cushionsBeforeHit)]);
  } else rows.push(['Góc cắt', '—']);
  rows.push(['Độ dốc cơ', `${Math.round(body.elevation * DEG)}°`]);
  if (state.jump) {
    rows.push(['Độ cao tối đa', `${(info.maxHeight * 100).toFixed(1)} cm`]);
    if (info.landing) rows.push(['Hạ cánh sau', `${info.landing.t.toFixed(2)} s`]);
  }
  const html = comma(rows.map(([k, v, hl]) => `<dt${hl ? ' class="hl"' : ''}>${k}</dt><dd${hl ? ' class="hl"' : ''}>${v}</dd>`).join(''));
  $('hudMore').textContent = settings.details ? 'Bớt số liệu' : 'Thêm số liệu';
  $('hudMore').setAttribute('aria-expanded', String(settings.details));
  $('hud').classList.toggle('all', settings.details);
  if (html !== shownRows) { shownRows = html; for (const list of metricLists) list.innerHTML = html; }

  const v = $('verdict');
  v.className = '';
  if (hitsTwice()) { v.textContent = 'Đầu cơ sẽ chạm bi cái hai lần (lỗi): đánh nhẹ hơn, cắt mỏng hơn hoặc dùng cơ nhảy'; v.className = 'bad'; }
  else if (info.jumpedOff) { v.textContent = 'Bi cái bay khỏi bàn!'; v.className = 'bad'; }
  else if (info.scratch) { v.textContent = 'Bi cái rơi lỗ (scratch)'; v.className = 'bad'; }
  else if (info.pocketed.length) { v.textContent = `Bi ${info.pocketed.join(', ')} vào lỗ`; v.className = 'ok'; }
  else if (!info.hit) v.textContent = 'Bi cái không chạm bi nào trong thời gian dự đoán';
  else v.textContent = '';

  const { a, b } = body.tip;
  const tips = [];
  if (b > 0.05) tips.push('Cule (đẩy): bi cái chạy theo sau khi va chạm.');
  if (b < -0.05) tips.push('Trô (kéo): bi cái lùi lại sau va chạm.');
  if (Math.abs(a) > 0.05) tips.push(`Phê ${a > 0 ? 'phải' : 'trái'}: bi cái lệch nhẹ khi rời cơ (squirt), làm bi mục tiêu lệch (throw) và đổi góc nảy khi ăn băng.`);
  if (!state.jump && body.elevation * DEG >= MASSE_FROM) tips.push('Massé: cơ dựng và chạm lệch bên làm bi đi vòng. Vạch tím là hướng cuối của bi, lực mạnh hơn chỉ làm vòng xa hơn.');
  if (state.jump) tips.push('Gậy nhảy: nâng cơ càng cao bi bay càng cao nhưng ngắn; cần đủ lực để vượt bi cản.');
  $('tips').textContent = tips.join(' ');
}

$('hudMore').addEventListener('click', () => changeSetting('details', !settings.details));

function syncUI() {
  const s = state.shot;
  $('angle').value = (s.angle * DEG).toFixed(2);
  $('angleOut').textContent = comma(`${(s.angle * DEG).toFixed(2)}°`);
  $('powerMini').value = s.power;
  $('horizonOut').textContent = comma(`${state.horizon.toFixed(1)} s`);
  $('elevOut').textContent = `${Math.round(state.elev * DEG)}°`;
  for (const b of document.querySelectorAll('#cueKind button')) {
    b.classList.toggle('on', b.dataset.cue === state.cue);
    b.setAttribute('aria-pressed', String(b.dataset.cue === state.cue));
  }
  $('cueBox').hidden = !!state.lesson;
  syncChalk();
  $('jumpBox').hidden = !state.jump;
  syncRaise();
  syncBreakPower();
  syncTip();
}

/** The cue's slope: what the player asked for, and what it really is, which rails and balls may keep steeper. */
function syncRaise() {
  const deg = state.raise * DEG;
  const text = state.raise ? `${Math.round(body.elevation * DEG)}°` : `tự động (${Math.round(body.elevation * DEG)}°)`;
  for (const id of ['raise', 'raiseMini']) $(id).value = state.raise ? Math.round(deg) : RAISE.min - 1;
  $('raiseOut').textContent = text;
  $('raiseMiniOut').textContent = `${Math.round(body.elevation * DEG)}°`;
  $('raiseBox').hidden = state.jump;
  $('powerMiniOut').textContent = `${state.shot.power}% · ${powerToSpeed(state.shot.power).toFixed(1).replace('.', ',')} m/s`; // less of it with a steep cue
}
const OTHER_AIM = 10 / DEG; // rad the aim may turn before it counts as another shot
let unfolded = null; // which slider beside the play bar is unfolded: 'lift' | 'raise' | 'eye' | null
$('poseToggle').addEventListener('click', () => { document.body.classList.toggle('pose-open'); syncPlayBar(); });
for (const id of ['lift', 'raise', 'eye']) $(`${id}Toggle`).addEventListener('click', () => { unfolded = unfolded === id ? null : id; syncPlayBar(); });

/** Hold the playing cue steeper (degrees); under the least slope it goes back to lying as flat as it can. */
function setRaise(deg) {
  if (shotLocked() || state.jump) return;
  state.raise = deg < RAISE.min ? 0 : Math.min(deg, RAISE.max) / DEG;
  if (!state.raise) letTipGo(true); else if (tipHome()?.b !== state.shot.b) state.tipHome = null; // no longer low: the tip stays where it is now
  syncUI();
  state.dirty = true;
}

/** The bridge hand up or down, the tip staying where it is on the ball: by `steps` of a millimetre, or to a height (mm). */
function liftBridge(steps, height) {
  if (shotLocked() || !state.balls[0].active) return;
  const input = playerInput();
  const { a, b } = freeTip() ? naturalContact(input) : state.shot;
  const least = Number($('elev').min) / DEG;
  const table = {
    lie: (tipB, raise) => body.lie({ ...input, shot: { ...state.shot, a } }, tipB, raise),
    a, ...(state.jump ? { low: least, top: Number($('elev').max) / DEG } : { top: RAISE.max / DEG }),
  };
  const now = { b, raise: state.jump ? state.elev : state.raise, free: freeTip(), home: tipHome() };
  const next = height === undefined ? moveBridge(now, steps, table) : moveBridgeTo(now, height / 1000, table);
  if (next.end) toast(liftEnd(next.end), 1800);
  else if (next.b < b && (now.home?.b ?? b) === b) toast('Cơ đã nằm thấp hết mức: hạ nữa thì đầu cơ hạ theo', 2600);
  state.shot.b = next.free ? 0 : next.b;
  state.tipSet = !next.free;
  state.tipHome = next.home && { ...next.home, at: next.b, x: state.balls[0].x, y: state.balls[0].y, angle: state.shot.angle };
  if (state.jump) state.elev = next.raise; else state.raise = next.raise;
  body.regrip();
  body.setUp(playerInput()); // the slider under the finger must read the new height at once, not at the next frame
  syncUI();
  state.dirty = true;
}
/** Where the tip goes back to when the bridge comes up again. Moved by hand since, or the cue raised, it stays where it is. */
const tipHome = () => (state.tipHome?.at === state.shot.b ? state.tipHome : null);
/** A tip held where the game had put it, for a rail or a ball, means nothing in another place: it is the game's again. */
function letTipGo(anyway) {
  const h = tipHome();
  const c = state.balls[0];
  if (!h?.free || h.b === 0) return;
  if (!anyway && h.x === c.x && h.y === c.y && Math.abs(Math.atan2(Math.sin(h.angle - state.shot.angle), Math.cos(h.angle - state.shot.angle))) < OTHER_AIM) return;
  state.shot.b = 0;
  state.tipSet = false;
  state.tipHome = null;
}
const naturalContact = (input) => ({ a: 0, b: state.jump ? 0 : naturalTip(state.balls[0], state.shot.angle, { balls: state.balls, raise: input.raise }) });
function liftEnd(end) {
  if (end === 'slip') return 'Hạ nữa thì đầu cơ trượt khỏi bi';
  if (end === 'high') return `Cầu tay đã cao hết mức. Muốn cơ dốc nữa thì chỉnh "${state.jump ? 'Độ nâng gậy' : 'Dựng cơ'}"`;
  return `Cầu tay đã thấp hết mức${settings.bridge === 'closed' && !state.jump ? '. Cầu hở hạ được thấp hơn' : ''}`;
}
function syncLift() {
  const high = body.bridgeHeight;
  const text = high === null ? '' : `${(high * 100).toFixed(1).replace('.', ',')} cm`;
  for (const id of ['lift', 'liftMini']) if (high !== null) $(id).value = Math.round(high * 1000);
  for (const id of ['liftOut', 'liftMiniOut']) $(id).textContent = text;
}

/** Pick up another cue. Whoever changes cues chalks the new one. */
function takeCue(kind) {
  if (kind === state.cue) return;
  state.cue = kind;
  state.chalk = 1;
  syncUI();
  syncPlayBar();
  state.dirty = true;
}

function chalkUp() {
  if (shotLocked()) return;
  state.chalk = 1;
  syncUI();
}

function syncChalk() {
  const own = !settings.autoChalk && !state.lesson;
  $('chalk').hidden = $('chalkMini').hidden = !own;
  const left = Math.round(state.chalk * 100);
  $('chalk').textContent = `Bôi lơ (còn ${left}%)`;
  $('chalkMini').textContent = `Lơ ${left}%`;
  $('chalkMini').classList.toggle('low', safeOffset() < TIP_LIMIT);
}

/** The player has left the tip contact alone, so it goes where the cue can lie flat. */
const freeTip = () => !state.tipSet && state.shot.a === 0 && state.shot.b === 0;
const shownTip = () => (freeTip() ? body.tip : state.shot);

/** Largest tip offset that cannot slip with the chalk that is left. */
const safeOffset = () => gripLimit(spec(), state.lesson ? 1 : state.chalk) - SPREAD;

/** The shot as it is set up would be a double hit. Said only to who has asked for help: it depends on what the aim meets. */
const hitsTwice = () => state.lines !== 'off' && !!state.pending && struckTwice(state.pending.sim.events, touchingCue(state.balls));

function syncTip() {
  const { a, b } = shownTip();
  const pct = (v) => Math.round(Math.abs(v / TIP_LIMIT) * 100);
  const parts = [];
  parts.push(Math.abs(b) < 0.01 ? 'Giữa dọc' : `${b > 0 ? 'Cule' : 'Trô'} <b>${pct(b)}%</b>${freeTip() ? ' (tự nâng)' : ''}`);
  parts.push(Math.abs(a) < 0.01 ? 'Không phê' : `Phê ${a > 0 ? 'phải' : 'trái'} <b>${pct(a)}%</b>`);
  syncLift();
  const chance = state.lesson ? 0 : slipChance(Math.hypot(a, b), gripLimit(spec(), state.chalk));
  if (chance > 0) parts.push(`<b class="warn">${chance < 1 ? `Dễ trượt cơ (${Math.round(chance * 100)}%)` : 'Sẽ trượt cơ'}</b>`);
  $('tipReadout').innerHTML = parts.join('<br>');
  const twice = chance <= 0 && hitsTwice();
  $('slipMini').hidden = chance <= 0 && !twice; // with the panel closed this is the only warning
  $('slipMini').textContent = twice ? 'Chạm 2 lần' : `Trượt ${Math.round(chance * 100)}%`;
  drawTipPad();
}

/** The break cue goes back with the power it was picked up for. */
function endBreakPower() {
  if (state.breakPower && state.cue === 'break') state.cue = 'play';
  state.breakPower = false;
}

/** Break power is on offer for a break only: a fresh rack, a match break, or a scenario saved as a break. */
function syncBreakPower() {
  const cue = state.balls[0];
  const g = state.game;
  const pack = state.balls.filter((b) => b.active && b.id !== 0).length >= 7;
  const atBreak = g ? g.isBreak : state.practice.zone || state.scenario?.shot.breakPower === true;
  const offered = !state.jump && !!cue?.active && cue.x <= HEAD_STRING_X + 1e-6 && pack && !!atBreak;
  if (!offered && state.breakPower && state.phase === 'aim') { endBreakPower(); state.dirty = true; }
  state.breakOffered = offered;
  $('breakMini').hidden = !offered;
  $('breakMini').setAttribute('aria-pressed', String(state.breakPower));
  $('breakMini').classList.toggle('on', state.breakPower);
}

function syncModeUI() {
  const match = !!state.game;
  const lesson = !!state.lesson;
  $('practiceGroup').hidden = match || lesson;
  $('reset').hidden = match || lesson;
  $('score').hidden = !match;
  // A lesson fixes its own assist level, and the auto-aim buttons would solve a potting drill outright.
  $('linesGroup').hidden = lesson;
  $('pocketAim').hidden = lesson;
  syncAssist();
  document.querySelectorAll('#presets button').forEach((b) => b.classList.toggle('on', !match && b.dataset.preset === state.practice.preset));
  document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === state.tool));
  $('addChips').hidden = state.tool !== 'add';
  refreshMatchUI();
  layout();
}

// ---------- Match UI ----------
const dot = (id) => `<span class="dot" style="background:${BALL_COLORS[id]};${id >= 9 ? 'box-shadow: inset 0 0 0 3px #f3f0e6;' : ''}${[2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15].includes(id) ? 'color:#fff' : ''}">${id}</span>`;
const GROUP_LABEL = { solid: 'Trơn (1-7)', stripe: 'Sọc (9-15)' };

const PLACE_TEXT = { box: 'trong break box', kitchen: 'sau vạch đầu bàn', table: 'ở đâu cũng được' };
function refreshMatchUI() {
  const g = state.game;
  $('moveCue').hidden = !(g?.canMoveCue?.() && state.phase === 'aim');
  $('callGroup').hidden = !(g && g.needsCall() && state.phase === 'aim');
  $('pushGroup').hidden = !(g && g.canPushOut() && state.phase === 'aim');
  $('stalemate').hidden = !(g?.stalemate && !g.isBreak && state.phase === 'aim');
  if (!g) return;
  if (g.solo) { refreshSoloUI(g); return; }
  g.players.forEach((p, i) => {
    const el = $(`pl${i}`);
    el.classList.toggle('turn', g.current === i);
    el.querySelector('.nm').textContent = p.name;
    const what = g.kind === 8 ? (p.group ? GROUP_LABEL[p.group] : 'Bàn mở') : KINDS[g.kind];
    el.querySelector('.grp').textContent = g.race > 1 ? `${g.score[i]} / ${g.race} · ${what}` : what;
    el.querySelector('.pots').innerHTML = p.pocketed.map(dot).join('');
    el.querySelector('.foul').textContent = g.kind !== 8 && p.fouls ? `Lỗi liên tiếp: ${p.fouls}/3` : '';
  });
  if (g.ending && (g.rackOver || g.winner !== null)) { $('scoreMsg').textContent = g.ending.title; return; }
  if (rivalToPlay()) { $('scoreMsg').textContent = g.message; return; } // nothing there is for the player to do
  const legal = g.legalFirst();
  const grp = g.players[g.current].group;
  const want = g.kind === 8
    ? (legal.length === 1 && legal[0] === 8 ? 'bi 8' : grp ? GROUP_LABEL[grp] : legal.includes(8) ? 'bi nào cũng được, kể cả bi 8' : 'bi trơn hoặc sọc')
    : `bi ${legal[0]}`;
  const bih = g.ballInHand && !g.isBreak ? ` · Ấn giữ bi cái để đặt ${PLACE_TEXT[g.zone]}` : '';
  // The card covers part of the room: on the break of 8-ball there is nothing to choose, so nothing more to say
  $('scoreMsg').textContent = g.isBreak && g.kind === 8 ? g.message : `${g.message} Mục tiêu: ${want}.${bih}`;
}

function refreshSoloUI(g) {
  g.rows().forEach((r, i) => {
    const el = $(`pl${i}`);
    el.classList.toggle('turn', i === 0);
    el.querySelector('.nm').textContent = r.name;
    el.querySelector('.grp').textContent = r.line;
    el.querySelector('.pots').innerHTML = r.pots.map(dot).join('');
    el.querySelector('.foul').textContent = '';
  });
  if (g.rackOver) { $('scoreMsg').textContent = g.rackOver.title; return; }
  const group = g.kind === 8 && g.players[0].group;
  const legal = g.legalFirst();
  const want = legal.length === 1 ? ` Mục tiêu: bi ${legal[0]}.` : group ? ` Mục tiêu: ${GROUP_LABEL[group]}.` : '';
  $('scoreMsg').textContent = `${g.message}${want}${g.ballInHand && !g.isBreak ? ` Ấn giữ bi cái để đặt ${PLACE_TEXT[g.zone]}.` : ''}`;
}

function updateCallUI() {
  const g = state.game;
  $('callLine').hidden = !(g?.needsCall() && state.phase === 'aim');
  if (!g || !g.needsCall()) { callRing.visible = false; return; }
  const ball = calledBall(g);
  const auto = ball != null ? expectedPocket(ball) : undefined;
  const pocket = state.callPocket ?? auto;
  renderCallBalls(g, ball);
  document.querySelectorAll('#pocketBtns button').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.pocket) === pocket);
    b.setAttribute('aria-pressed', Number(b.dataset.pocket) === pocket);
  });
  const safe = saysSafe(g);
  $('safeBox').hidden = !(g.mayPlaySafe?.() && !g.solo);
  $('callInfo').textContent = safe ? '(xin chạy đạn)' : pocket != null ? `${ball == null ? 'bi chạm đầu tiên' : `bi ${ball}`} → ${pocketName(pocket)}` : g.callsAll ? '(chọn lỗ)' : '(cú thẳng khỏi chỉ)';
  // The panel with the buttons is usually closed: the call has to show on the scoreboard as well.
  const tap = state.view === 'player' && state.stance === 'down' ? 'đứng dậy rồi chạm' : 'chạm';
  $('callLine').textContent = safe
    ? 'Xin chạy đạn: bi vào vẫn nhường lượt.'
    : pocket != null
      ? `Chỉ lỗ: ${ball == null ? 'bi chạm đầu tiên' : `bi ${ball}`} → ${pocketName(pocket)}`
      : g.callsAll
        ? `Bi ${ball}, chưa chỉ lỗ: ${tap} vào lỗ.`
        : `Cú thẳng khỏi chỉ lỗ. Cân băng, đôn bi: ${tap} lỗ.`;
  if (pocket != null && !safe) {
    const p = POCKETS[pocket];
    callRing.position.set(p.x, 0.006, -p.y);
    callRing.visible = state.phase === 'aim';
  } else callRing.visible = false;
}

/** Balls to call for a combination, once the pocket is called: where no prediction tells which one is meant. */
let callBallsShown = '';
function renderCallBalls(g, called) {
  const el = $('callBalls');
  const legal = g.legalFirst();
  const ids = state.lines !== 'off' || onlyCall(g) != null || (state.callPocket == null && !g.callsAll) ? [] : state.balls.filter((b) => b.active && b.id !== 0 && (g.kind !== 8 || legal.includes(b.id))).map((b) => b.id);
  el.hidden = ids.length === 0;
  if (`${ids}` !== callBallsShown) {
    callBallsShown = `${ids}`;
    el.innerHTML = ids.map((id) => `<button data-ball="${id}" aria-label="Chỉ bi ${id}">${dot(id)}</button>`).join('');
  }
  for (const b of el.children) b.setAttribute('aria-pressed', Number(b.dataset.ball) === called); // in place, so the focus stays
}

/** The only ball that may be called, if there is just one. */
const onlyCall = (g) => g.mustCall?.() ?? null;

/** Ball the call is about. Without assistance it must not follow the prediction, which would tell what the aim hits. */
function calledBall(g) {
  const only = onlyCall(g);
  if (only != null) return only;
  if (state.lines !== 'off') {
    const info = state.pending?.info;
    // A combination: the ball that drops, not the one that is hit
    const drops = Object.keys(info?.pocketOf ?? {}).map(Number).find((id) => id !== 0 && (g.kind !== 8 || g.legalFirst().includes(id)));
    return info?.pocketOf?.[info.object?.id] != null ? info.object.id : drops ?? info?.object?.id;
  }
  if (state.balls[state.callBall]?.active) return state.callBall;
  return g.kind === 8 ? undefined : g.legalFirst()[0]; // any ball of the group may be meant: the one that is hit first, then
}

/** The player has called a safety, which 8-ball allows. */
const saysSafe = (g) => !!g.mayPlaySafe?.() && !g.solo && $('safe').checked;

let calledAt = -1e4;
/** Call a pocket; the same one again takes the call back. */
function callPocket(idx) {
  const off = state.callPocket === idx;
  calledAt = performance.now();
  state.callPocket = off ? null : idx;
  if (off) state.callBall = null;
  updateCallUI();
  return !off;
}

/** Pocket the prediction sends `ball` to. Without assistance the player has to say it. */
const expectedPocket = (ball) => (state.lines === 'off' ? undefined : state.pending?.info?.pocketOf?.[ball]);

let toastTimer = 0;
function toast(msg, ms = 3800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Ask access.js whether a feature may be used; tells the visitor when it may not. */
function allowed(feature) {
  if (canUseFeature(feature)) return true;
  toast('Tính năng này thuộc gói Pro');
  return false;
}

function ask(title, text, a, b) {
  return new Promise((resolve) => {
    const d = $('choice');
    $('choiceTitle').textContent = title;
    $('choiceText').textContent = text;
    $('choiceA').textContent = a;
    $('choiceB').textContent = b;
    // The rules wait for an answer: Escape is not one
    const closed = () => {
      if (!d.returnValue) { d.showModal(); return; }
      d.removeEventListener('close', closed);
      resolve(d.returnValue === 'a');
    };
    d.addEventListener('close', closed);
    d.returnValue = '';
    d.showModal();
  });
}

// ---------- Tip pad ----------
const pads = [$('tipPad'), $('tipMini')];
const drawTipPad = () => pads.forEach(drawPad);
function drawPad(pad) {
  const small = pad.id === 'tipMini';
  if (!small && $('tipBox').hidden) return; // drawn when it opens
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const size = pad.clientWidth || (small ? 64 : 200);
  if (pad.width !== Math.round(size * dpr)) pad.width = pad.height = Math.round(size * dpr);
  const g = pad.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = c - 2;
  const grad = g.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.1, c, c, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#c9ccd2');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(c, c, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(c, 4); g.lineTo(c, size - 4); g.moveTo(4, c); g.lineTo(size - 4, c);
  g.stroke();
  g.setLineDash([4, 3]);
  g.strokeStyle = 'rgba(200,40,40,.7)';
  g.beginPath();
  g.arc(c, c, r * Math.min(TIP_LIMIT, safeOffset()), 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  if (!small) {
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('CULE', c, 20);
    g.fillText('TRÔ', c, size - 11);
    g.fillText('TRÁI', 24, c - 5);
    g.fillText('PHẢI', size - 24, c - 5);
  }
  g.fillStyle = '#2f6fe0';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  const tip = shownTip();
  g.arc(c + tip.a * r, c - tip.b * r, r * 0.14, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function setTipFromPointer(pad, e) {
  const rect = pad.getBoundingClientRect();
  const r = rect.width / 2 - 2;
  let a = (e.clientX - rect.left - rect.width / 2) / r;
  let b = -(e.clientY - rect.top - rect.height / 2) / r;
  const m = Math.hypot(a, b);
  const most = state.lesson ? TIP_LIMIT : TIP_MAX;
  if (m > most) { a *= most / m; b *= most / m; }
  setTip(a, b);
}

function setTip(a, b) {
  if (shotLocked()) return;
  state.tipSet = true;
  state.shot.a = Math.abs(a) < 0.015 ? 0 : a;
  state.shot.b = Math.abs(b) < 0.015 ? 0 : b;
  syncUI();
  state.dirty = true;
}

{
  const pad = $('tipPad');
  let held = false;
  pad.addEventListener('pointerdown', (e) => { held = true; pad.setPointerCapture(e.pointerId); setTipFromPointer(pad, e); });
  pad.addEventListener('pointermove', (e) => held && setTipFromPointer(pad, e));
  for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, () => (held = false));
}

function openTip(open) {
  $('tipBox').hidden = !open;
  $('tipOpen').setAttribute('aria-expanded', String(open));
  if (open) drawTipPad();
}
$('tipOpen').addEventListener('click', () => openTip($('tipBox').hidden));
// It goes away as soon as the player turns to something else, and that press still does what it was meant to.
addEventListener('pointerdown', (e) => { if (!$('tipBox').hidden && !e.target.closest?.('#tipBox, #tipOpen')) openTip(false); }, { capture: true });

// ---------- Table pointer interaction ----------
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();
const pointers = new Map(); // id -> { x, y, touch }: fingers and buttons down on the table
let drag = null;

function tablePoint(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.z } : null;
}

function aimAt(p) {
  const c = state.balls[0];
  if (Math.hypot(p.x - c.x, p.y - c.y) < R * 0.5) return;
  state.shot.angle = Math.atan2(p.y - c.y, p.x - c.x);
  state.aimPocket = null;
  syncUI();
  state.dirty = true;
}

const targetBall = () => {
  const { kind } = state.scenario?.goal?.safety ?? {};
  return state.balls[kind === 9 || kind === 10 ? targetsOf(kind, null, state.balls)[0] : rotationBall(state.game)];
};

/** In 9- and 10-ball, turn cue and eyes to the lowest ball. The player goes on aiming from there. */
function faceTarget() {
  const t = targetBall();
  if (!t?.active) return;
  state.aimBall = t.id;
  aimAt(t);
  if (state.stance === 'walking') body.roam.face(t);
}

/** Where may the cue ball be dropped right now? */
function cueZone() {
  return (state.game ? state.game.zone : state.practice.zone) ?? 'table';
}

function canPlace(id, x, y) {
  if (!inZone(id === 0 ? cueZone() : 'table', x, y)) return false;
  return state.balls.every((b) => b.id === id || !b.active || Math.hypot(b.x - x, b.y - y) >= 2 * R);
}

function nearestBall(p, maxD = R * 1.8, includeCue = true) {
  return state.balls
    .filter((b) => b.active && (includeCue || b.id !== 0) && Math.hypot(b.x - p.x, b.y - p.y) < maxD)
    .sort((u, v) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y))[0];
}

function renderAddChips() {
  $('addChips').innerHTML = Array.from({ length: 15 }, (_, i) => i + 1)
    .map((i) => `<button data-add="${i}" class="${i === state.addId ? 'on' : ''}" ${state.balls[i]?.active ? 'disabled' : ''}>${i}</button>`)
    .join('');
}

function addBallAt(p) {
  const id = state.addId;
  if (state.balls[id].active) { toast(`Bi ${id} đã có trên bàn`); return; }
  if (!canPlace(id, p.x, p.y)) { toast('Vị trí bị chồng bi hoặc ngoài bàn'); return; }
  place(id, p.x, p.y);
  syncZone();
  syncMeshes();
  state.dirty = true;
  const next = Array.from({ length: 15 }, (_, i) => i + 1).find((i) => !state.balls[i].active);
  if (next) state.addId = next;
  renderAddChips();
}

// ---------- Placing balls by hand ----------
const GRAB = { touch: 24, mouse: 14 }; // px round the ball's centre that at least count as the ball (48 px across for a finger)
const HOLD = 300; // ms to hold still when down on the cue, where a drag plays the stroke
const _screen = new THREE.Vector3();

/** In free play the cue ball may always be put somewhere else; in a match with ball in hand; in a lesson never. */
const mayPlaceCue = () => state.phase === 'aim' && state.balls[0].active && !state.lesson && (!state.game || (state.game.ballInHand && state.game.winner === null));

/** Where a ball is on the screen: centre and radius in px, or null behind the eye. */
function onScreen(b) {
  const rect = renderer.domElement.getBoundingClientRect();
  const px = (dx, up) => {
    _screen.set(b.x + dx * _right.x, R + up, -b.y + dx * _right.z).project(camera);
    return { x: rect.left + ((_screen.x + 1) / 2) * rect.width, y: rect.top + ((1 - _screen.y) / 2) * rect.height, z: _screen.z };
  };
  _right.setFromMatrixColumn(camera.matrixWorld, 0);
  const c = px(0, 0);
  if (c.z > 1) return null;
  const side = px(R, 0);
  return { ...c, r: Math.hypot(side.x - c.x, side.y - c.y) };
}
const _right = new THREE.Vector3();

/** Whether the pointer is on the cue ball, with some room for a finger but never taking the press from another ball. */
function overCue(e) {
  const reach = (b, least) => {
    const s = onScreen(b);
    return s ? Math.hypot(e.clientX - s.x, e.clientY - s.y) / Math.max(s.r * 1.15, least) : Infinity;
  };
  const mine = reach(state.balls[0], GRAB[e.pointerType === 'touch' ? 'touch' : 'mouse']);
  return mine <= 1 && state.balls.every((b) => b.id === 0 || !b.active || reach(b, 1) > Math.min(mine, 1));
}

/** Take hold of a ball. It keeps its place under the pointer, also while the player is still standing up. */
function pickUp(id, e, rising = state.view === 'player' && body.walking) {
  const { x, y } = state.balls[id];
  drag = { kind: 'ball', id, from: { x, y }, pointer: e.pointerId, at: { clientX: e.clientX, clientY: e.clientY }, off: null, rising };
  keepGrasp();
  el.style.cursor = 'grabbing';
}
function keepGrasp() {
  const p = tablePoint(drag.at);
  const b = state.balls[drag.id];
  drag.off = p && { x: b.x - p.x, y: b.y - p.y };
}

function dragBall(e) {
  drag.at = { clientX: e.clientX, clientY: e.clientY };
  if (drag.rising) return; // the camera is still moving: it takes the grasp along
  const p = tablePoint(e);
  if (!p) return;
  if (!drag.off) { keepGrasp(); return; }
  const others = state.balls.filter((b) => b.active && b.id !== drag.id);
  const to = nearestFree(drag.id === 0 ? cueZone() : 'table', p.x + drag.off.x, p.y + drag.off.y, others);
  if (!to) return;
  Object.assign(state.balls[drag.id], to);
  syncMeshes();
  state.aimPocket = null;
  state.dirty = true;
}

/** Whatever the pointer was doing is over. */
function endDrag() {
  if (drag?.kind === 'ball') {
    const { id, from } = drag;
    el.style.cursor = '';
    syncZone();
    if (id === 0 && Math.hypot(state.balls[0].x - from.x, state.balls[0].y - from.y) > 1e-6) faceTarget();
    if (state.view === 'player' && state.stance !== 'walking') body.walkFrom(poseOf(camera), reducedMotion.matches);
    state.dirty = true;
  }
  clearTimeout(drag?.timer);
  drag = null;
}

/** Down on the cue the same press may become a stroke; held still on the ball it picks the ball up instead. */
function liftWhenHeld(address, e) {
  address.timer = setTimeout(() => {
    if (drag !== address || !mayPlaceCue() || address.aiming || Math.hypot(address.now.x - address.x, address.now.y - address.y) >= DECIDE) return;
    changeStance('standing');
    pickUp(0, { pointerId: e.pointerId, clientX: address.now.x, clientY: address.now.y }, true);
  }, HOLD);
}

const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press must stay a press
el.addEventListener('pointerdown', (e) => {
  if (state.phase === 'replay') { stopReplay(); return; }
  if (e.button !== 0) return;
  if (state.phase === 'grip') { if (e.pointerId !== drag?.pointer) cancelGrip(); return; } // a second finger lets go
  if (state.phase !== 'aim') return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
  if (pointers.size > 1) {
    endDrag();
    if (pointers.size === 2 && canStep() && [...pointers.values()].every((q) => q.touch)) drag = { kind: 'pinch', apart: fingersApart(), away: distanceNow() };
    return;
  }
  el.setPointerCapture(e.pointerId);
  const p = tablePoint(e);
  const g = state.game;
  const player = state.view === 'player';

  if (player && state.stance === 'down' && (g || state.tool === 'aim')) {
    drag = { kind: 'address', pointer: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, touch: e.pointerType === 'touch', path: [], now: { x: e.clientX, y: e.clientY } };
    if (mayPlaceCue() && overCue(e)) liftWhenHeld(drag, e);
    return;
  }
  if (mayPlaceCue() && overCue(e)) { pickUp(0, e); return; }
  const editable = !g && !state.lesson;
  if (editable && p && state.tool === 'move') {
    const near = nearestBall(p);
    if (near) pickUp(near.id, e);
    return;
  }
  if (editable && p && state.tool === 'add') { addBallAt(p); return; }
  if (editable && p && state.tool === 'remove') {
    const near = nearestBall(p, R * 1.8, false);
    if (near) { near.active = false; syncZone(); syncMeshes(); state.dirty = true; renderAddChips(); }
    return;
  }
  if (state.view === 'cheek' && (g || state.tool === 'aim')) { drag = { kind: 'cheekView', x: e.clientX, y: e.clientY }; return; }
  if (state.cheek && p && (g || state.tool === 'aim')) {
    const near = nearestBall(p, R * 1.6, false);
    if (near) state.aimBall = near.id;
    if (cheekTarget()) { drag = { kind: 'cheek' }; cheekAt(p); return; }
  }
  if (player) drag = { kind: 'turn', walking: state.stance === 'walking', x: e.clientX, y: e.clientY, moved: 0 };
  else if (p && !callAt(p)) { drag = { kind: 'aim', x: e.clientX, y: e.clientY, was: state.shot.angle }; aimAt(p); }
});

const fingersApart = () => { const [p, q] = pointers.values(); return Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)); };

el.addEventListener('pointermove', (e) => {
  const at = pointers.get(e.pointerId);
  if (at) { at.x = e.clientX; at.y = e.clientY; }
  if (drag?.kind === 'pinch') { stepTo(drag.away * (drag.apart / fingersApart())); return; }
  if (!drag) {
    if (e.pointerType === 'mouse') el.style.cursor = mayPlaceCue() && overCue(e) ? 'grab' : state.cheek ? 'crosshair' : '';
    return;
  }
  if (drag.kind === 'address') { if (e.pointerId === drag.pointer) addressMove(e); return; }
  if (state.phase !== 'aim') return;
  if (drag.kind === 'ball') { if (e.pointerId === drag.pointer) dragBall(e); return; }
  if (drag.kind === 'turn') {
    drag.moved += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (drag.walking) body.roam.look(-(e.clientX - drag.x) * TURN, -(e.clientY - drag.y) * 0.002);
    else {
      state.pitch = Math.max(-0.45, Math.min(0.35, state.pitch - (e.clientY - drag.y) * 0.002));
      setAngle(state.shot.angle - (e.clientX - drag.x) * TURN);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    return;
  }
  if (drag.kind === 'cheekView') {
    cheekViewDrag(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
    return;
  }
  const p = tablePoint(e);
  if (!p) return;
  if (drag.kind === 'aim') aimAt(p);
  else if (drag.kind === 'cheek') cheekAt(p);
});

const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (drag?.kind === 'key') return; // the key holds the cue, not the button
  if (state.phase === 'grip' && drag?.pointer === e.pointerId) cancelGrip();
  if (drag?.kind === 'turn' && drag.moved < TAP && e.type === 'pointerup') tapTable(tablePoint(e));
  if (drag?.kind === 'aim' && e.type === 'pointerup' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < TAP) {
    const p = tablePoint(e);
    if (p && callBallAt(p)) setAngle(drag.was);
  }
  if (drag?.kind === 'ball' && e.pointerId !== drag.pointer) return;
  endDrag();
};
el.addEventListener('pointerup', endPointer);
el.addEventListener('pointercancel', endPointer);
el.addEventListener('dblclick', () => { if (performance.now() - calledAt < 600) return; /* two taps for a call, not one double one */ if (state.view === 'player' && state.stance === 'standing') changeStance('down'); });
el.addEventListener('wheel', (e) => {
  if (state.view !== 'player') return; // elsewhere the wheel zooms
  e.preventDefault();
  const px = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 5 : 1); // Shift turns the wheel sideways; ctrl marks two fingers pinching a trackpad
  const notch = Math.max(-60, Math.min(60, px));
  if (e.shiftKey) bend(-notch * 0.001);
  else stepBy(notch / 60, 0.12);
}, { passive: false });

// ---------- Playing as the player ----------
const TURN = 0.0028; // rad per px, looking around while standing
const FINE = 0.0003; // rad per px, shifting the aim when down on the cue
const STEP_PACE = 0.8; // m/s, stepping in or back behind the shot
const TAP = 6; // px a finger may wander and still be a tap
const DECIDE = 8; // px before a drag on the cue is taken for aiming (sideways) or for a stroke (back)
const STROKE_KEY = 'KeyF';
let stroke = null;

/** Call the pocket at `p`. @returns true when there is one: nobody aims at a pocket by pressing on it */
function callAt(p) {
  if (!state.game?.needsCall()) return false;
  const idx = POCKETS.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.14);
  if (idx < 0) return false;
  const more = state.lines === 'off' && onlyCall(state.game) == null ? ' Đôn bi thì chạm thêm bi sẽ vào.' : '';
  toast(callPocket(idx) ? `Chỉ lỗ ${pocketName(idx)}.${more} Chạm lại lỗ để bỏ.` : 'Đã bỏ chỉ lỗ', more ? 3800 : 2200);
  return true;
}

/**
 * With a pocket called, a tap on a ball says that this one goes in (a combination). The aim stays where it is.
 * Where every shot is called the ball may come first: it is then aimed at as well.
 * @returns whether the tap was for the call alone
 */
function callBallAt(p) {
  const g = state.game;
  if (!g?.needsCall() || (state.callPocket == null && !g.callsAll) || state.lines !== 'off' || onlyCall(g) != null) return false;
  const b = nearestBall(p, R * 2.5, false);
  if (!b) return false;
  state.callBall = b.id;
  calledAt = performance.now();
  updateCallUI();
  toast(state.callPocket == null ? `Chỉ bi ${b.id}` : `Chỉ bi ${b.id} vào lỗ ${pocketName(state.callPocket)}`, 2200);
  return state.callPocket != null;
}

/** Standing: a tap on a ball turns the player towards it, a tap on a pocket calls it. */
function tapTable(p) {
  if (!p || state.phase !== 'aim' || callAt(p) || callBallAt(p)) return;
  const b = nearestBall(p, R * 2.5, false);
  if (!b) return;
  aimAt(b);
  if (state.stance === 'walking') changeStance('standing'); // over to that shot
}

function changeStance(stance, instant = false) {
  if (shotLocked() || state.phase === 'replay' || state.stance === stance) return;
  state.stance = stance;
  state.pitch = 0;
  if (stance === 'walking') {
    body.roam.enter(poseOf(camera).pos);
    state.away = STEP.usual;
  }
  if (state.view === 'player') {
    body.walkFrom(poseOf(camera), instant || reducedMotion.matches);
    if (!instant && reducedMotion.matches) fadeIn();
  }
  if (stance === 'down' && eyeMoved) {
    eyeMoved = false;
    saveSettings(settings);
    toast('Mắt đã về vị trí chuẩn mới. Muốn khác thì chỉnh xa gần, cao thấp như trước', 5000);
  }
  applyCueGhost();
  syncPlayBar();
  updateCallUI(); // what it says to tap depends on it
}

/** The eye back to where a player has it, in the player's view as in the aiming view. */
function resetEye() {
  Object.assign(state.cheekCam, CHEEK_EYE);
  for (const key of EYE_KEYS) settings[key] = DEFAULT_SETTINGS[key];
  saveSettings(settings);
  if (state.stance === 'standing') state.away = STEP.usual;
  syncSettings();
  syncPlayBar();
  toast('Mắt về vị trí chuẩn', 1500);
}

/** Lower the head over the cue (-) or raise it (+). The level is kept for the next shots; a steep cue only blocks it. */
function bend(delta) {
  if (state.view !== 'player' || state.stance !== 'down' || state.phase !== 'aim') return;
  setCrouch(Math.max(settings.crouch, body.crouchLimit(settings.reach)) + delta);
}
/** Wheel, keys and slider alike. Going lower than the cue lets the head go is refused, not stored up. */
function setCrouch(want) {
  const least = body.crouchLimit(settings.reach);
  if (want < least - 1e-3) tellBlocked();
  if (want <= least && settings.crouch <= least) return;
  changeSetting('crouch', Math.max(least, Math.min(1, want)));
}
const canStep = () => state.view === 'player' && state.stance !== 'walking' && state.phase === 'aim';
const distanceNow = () => (state.stance === 'down' ? settings.reach : Math.max(state.away, body.nearLimit));
/** Closer to the cue ball (-) or further back (+) by a share of `stride`, the metres it takes when standing. */
const stepBy = (share, stride) => stepTo(distanceNow() + share * stride * (state.stance === 'down' ? 0.5 : 1));
/** Closer to the cue ball or further back, staying on the shot line: on foot when standing, with the head when down on the cue. */
function stepTo(want) {
  if (!canStep()) return;
  if (state.stance === 'down') {
    if (body.beside) { toast('Cơ dựng gần thẳng đứng nên chỉ đứng được cạnh cơ', 1800); return; }
    const reach = Math.max(REACH.near, Math.min(REACH.far, want));
    if (reach !== settings.reach) changeSetting('reach', reach); // kept for the next shots, like the crouch
    return;
  }
  const least = body.nearLimit;
  if (want < least - 1e-3 && least > STEP.near) toast('Cơ đang dựng nên không bước vào gần hơn được', 1800);
  state.away = Math.max(least, Math.min(STEP.far, want));
  syncEyeReset();
}
const tellBlocked = () => toast(body.elevation * DEG < 7 ? 'Đã cúi sát cơ' : `Cơ đang dốc ${Math.round(body.elevation * DEG)}° nên không cúi thấp hơn được`, 1800);

/** Stands in for camera moves when the visitor asked for less motion. */
const fadeIn = () => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });

/** One gesture on the cue: mostly sideways shifts the aim, drawing back takes hold of it. */
function addressMove(e) {
  if (state.phase === 'grip') { feedStroke(e); return; }
  if (state.phase !== 'aim') return;
  drag.now = { x: e.clientX, y: e.clientY };
  if (!drag.aiming) {
    drag.path.push(...samplesOf(e));
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) < DECIDE) return;
    if (dy > Math.abs(dx)) {
      const { path } = drag;
      if (body.walking || !takeGrip(drag.t, drag.touch, drag.y)) { drag = null; return; }
      feedSamples(path);
      return;
    }
    if (Math.abs(dx) <= Math.abs(dy)) return; // pushing forward from rest: nothing to do yet
    drag.aiming = true;
  } else setAngle(state.shot.angle - (e.clientX - drag.x) * FINE);
  drag.x = e.clientX;
  drag.y = e.clientY;
}

const samplesOf = (e) => {
  const list = e.getCoalescedEvents?.() ?? [];
  return (list.length ? list : [e]).map((s) => ({ t: s.timeStamp, x: s.clientX, y: s.clientY }));
};

function takeGrip(t, touch, y) {
  if (state.phase !== 'aim' || !state.balls[0].active) return false;
  if (state.dirty) refreshAim(); // the cue must lie where it is about to be struck from
  const ctx = shotContext();
  if (!ctx) return false;
  const preset = touch ? STROKE_PRESETS.touch : STROKE_PRESETS.mouse;
  // Near the bottom of the screen there is less room to draw back: the same cue travel then takes fewer pixels.
  const room = Math.max(90, Math.min(preset.maxPull / preset.metresPerPx, screen.height - (window.screenY + y) - 10));
  stroke = createStroke({
    ...preset,
    top: ballSpeed(100, state.cue, gear(), tipOffset(), { breakPower: state.breakOffered, elev: body.elevation }),
    inputTop: preset.inputTop / settings.sensitivity,
    metresPerPx: preset.maxPull / room,
    maxPull: body.maxPull,
  });
  stroke.grip(t);
  stroke.last = null;
  state.shotCtx = ctx;
  state.phase = 'grip';
  syncPlayBar();
  return true;
}

const feedStroke = (e) => feedSamples(samplesOf(e));
function feedSamples(list) {
  for (const s of list) {
    if (!stroke) return;
    const prev = stroke.last ?? (drag?.kind === 'address' ? drag : s);
    stroke.last = s;
    const res = stroke.move(s.t, prev.y - s.y, s.x - prev.x);
    if (!res.strike) continue;
    stroke = null;
    saveUndo();
    contact(res.speed, true, body.follow(res.speed).offsetAt, res.drift);
    return;
  }
}

function cancelGrip() {
  if (state.phase !== 'grip') return;
  stroke?.release();
  stroke = null;
  drag = null;
  state.phase = 'aim';
  syncPlayBar();
}
addEventListener('blur', () => { cancelGrip(); cancelCharge(); if (drag?.kind === 'ball') endDrag(); keys.clear(); });
// The key grips without holding a button down: any mouse movement then moves the cue.
addEventListener('pointermove', (e) => { if (state.phase === 'grip' && drag?.kind === 'key') feedStroke(e); });

// ---------- Controls wiring ----------
$('angle').addEventListener('input', (e) => { if (!angleLocked()) setAngle(Number(e.target.value) / DEG); syncUI(); });
const nudge = (deg) => setAngle(state.shot.angle + deg / DEG);
$('angleMinus').addEventListener('click', () => nudge(-0.1));
$('anglePlus').addEventListener('click', () => nudge(0.1));
$('powerMini').addEventListener('input', (e) => { if (!shotLocked()) state.shot.power = Number(e.target.value); syncUI(); state.dirty = true; });
$('horizon').addEventListener('input', (e) => { state.horizon = Number(e.target.value); syncUI(); state.dirty = true; });
function setJumpSlope(deg) {
  if (!shotLocked()) state.elev = Math.max(Number($('elev').min), Math.min(Number($('elev').max), Math.round(deg))) / DEG;
  syncUI();
  state.dirty = true;
}
$('elev').addEventListener('input', (e) => setJumpSlope(Number(e.target.value)));
$('cueKind').addEventListener('click', (e) => {
  const kind = e.target.closest('button')?.dataset.cue;
  if (kind && !shotLocked()) takeCue(kind);
});
for (const id of ['chalk', 'chalkMini']) $(id).addEventListener('click', chalkUp);
for (const id of ['raise', 'raiseMini']) $(id).addEventListener('input', (e) => setRaise(Number(e.target.value)));
for (const id of ['lift', 'liftMini']) $(id).addEventListener('input', (e) => liftBridge(0, Number(e.target.value)));
/** A break is played with the break cue, unless the player then picks another one. */
const setBreakPower = (on) => {
  if (!shotLocked()) {
    state.breakPower = on && allowed('breakPower');
    if (!state.lesson) takeCue(state.breakPower ? 'break' : 'play');
  }
  syncUI();
  state.dirty = true;
};
$('breakMini').addEventListener('click', () => setBreakPower(!state.breakPower));
$('slowmo').addEventListener('change', (e) => {
  state.slowmo = e.target.checked && allowed('slowmo');
  e.target.checked = state.slowmo;
});
$('tipPresets').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.tip;
  if (t) { const [a, b] = t.split(',').map(Number); setTip(a, b); }
});
$('views').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.view; if (v) setView(v); });
$('lines').addEventListener('click', (e) => { const l = e.target.closest('button')?.dataset.lines; if (l) chooseAssist(l); });
$('tools').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.tool;
  if (!t) return;
  state.tool = t;
  if (t === 'add') {
    state.addId = Array.from({ length: 15 }, (_, i) => i + 1).find((i) => !state.balls[i].active) || 1;
    renderAddChips();
  }
  syncModeUI();
});
$('addChips').addEventListener('click', (e) => {
  const id = Number(e.target.closest('button')?.dataset.add);
  if (id) { state.addId = id; renderAddChips(); }
});
$('presets').addEventListener('click', (e) => { const p = e.target.closest('button')?.dataset.preset; if (p && state.phase === 'aim') setPreset(p); });
/** After a click with the mouse or a finger the space bar shoots again; after the keyboard the focus stays. */
const dropFocus = (e) => { if (e.detail > 0) document.activeElement?.blur(); };
$('pocketBtns').addEventListener('click', (e) => {
  const p = e.target.closest('button')?.dataset.pocket;
  if (p === undefined) return;
  callPocket(Number(p));
  dropFocus(e);
});
$('safe').addEventListener('change', updateCallUI);
$('callBalls').addEventListener('click', (e) => {
  const id = e.target.closest('button')?.dataset.ball;
  if (id === undefined) return;
  state.callBall = Number(id);
  updateCallUI();
  dropFocus(e);
});
const setCheek = (on) => { state.cheek = on; $('cheekMode').checked = on; renderer.domElement.style.cursor = on ? 'crosshair' : ''; };
$('cheekMode').addEventListener('change', (e) => setCheek(e.target.checked));
const setShow = (key, on) => {
  state.show[key] = on;
  $(key === 'deg' ? 'showDeg' : 'showCheek').checked = on;
  state.dirty = true;
};
$('showDeg').addEventListener('change', (e) => setShow('deg', e.target.checked));
$('showCheek').addEventListener('change', (e) => setShow('cheek', e.target.checked));
$('thickChips').addEventListener('click', (e) => { const t = e.target.closest('button')?.dataset.t; if (t) applyThickness(Number(t)); });
$('thick').addEventListener('input', (e) => applyThickness(Number(e.target.value) / 100));
$('thickSide').addEventListener('click', (e) => {
  const sd = e.target.closest('button')?.dataset.side;
  if (!sd) return;
  state.cheekSide = Number(sd);
  applyThickness(state.pending?.info?.hit ? state.pending.info.thickness : Number($('thick').value) / 100);
});
$('aimPockets').addEventListener('click', (e) => { const p = e.target.closest('button')?.dataset.pocket; if (p !== undefined) applyPocket(Number(p)); });
$('retake').addEventListener('click', retakeShot);
$('replayTop').addEventListener('click', toggleReplayTop);
$('topToggle').addEventListener('click', toggleTop);
$('reset').addEventListener('click', () => {
  if (state.phase !== 'aim') return;
  if (state.scenario) applyScenario(state.scenario);
  else setPreset(state.practice.preset, state.practice.seed);
});
$('menuBtn').addEventListener('click', () => $('menu').showModal());
$('winnerBtn').addEventListener('click', () => {
  $('winner').hidden = true;
  const g = state.game;
  if (g?.rackOver && g.winner === null) { g.nextRack(); dealRack(); } else $('menu').showModal();
});
$('stalemate').addEventListener('click', async () => {
  const g = state.game;
  if (state.phase !== 'aim' || !g?.stalemate) return;
  if (g.rival && !answer('rackAgain', rivalView())) { toast('Máy chưa đồng ý: ván này còn đánh được'); return; }
  if (!await ask('Ván bế tắc?', 'Cả hai cùng đồng ý thì xếp lại bi, không tính ván này. Người phá ván này phá lại.', 'Xếp lại', 'Chơi tiếp')) return;
  g.stalemate();
  dealRack();
});
$('moveCue').addEventListener('click', () => {
  if (state.phase !== 'aim') return;
  state.game?.moveCue?.();
  if (state.game?.ballInHand) placeCueAfterFoul({ zone: state.game.zone });
  syncMeshes();
  refreshMatchUI();
  state.dirty = true;
});
function setPanel(open) {
  $('panel').classList.toggle('collapsed', !open);
  document.body.classList.toggle('panel-open', open);
  $('panelToggle').setAttribute('aria-expanded', String(open));
  $('panelToggle').textContent = open ? 'Ẩn bảng' : 'Điều khiển';
}
$('panelToggle').addEventListener('click', () => {
  const open = $('panel').classList.contains('collapsed');
  state.panelPinned = open;
  setPanel(open);
  syncPlayBar();
  layout();
  drawTipPad(); // it has no size while hidden
  if (orbits()) frameView(state.view);
});

function setLines(l) {
  if (l === 'full' && !allowed('fullLines')) l = 'aim';
  state.lines = l;
  state.dirty = true;
  $('hud').hidden = l === 'off';
  document.body.classList.toggle('unaided', l === 'off');
  if (l === 'off') { disposeGroup(overlay); $('cutLabel').hidden = true; } // at once, even with the cue already in hand
  applyCueGhost();
  syncAssist();
}

function syncAssist() {
  document.querySelectorAll('#lines button').forEach((b) => b.classList.toggle('on', b.dataset.lines === state.lines));
  // At "Thật" nothing may tell the player what a real table does not. A lesson sets its own level.
  $('cheekGroup').hidden = state.lines === 'off' && !state.lesson;
}

/** Picked by the visitor: remembered for practice, while a match goes back to "Thật" next time. */
function chooseAssist(l) {
  setLines(l);
  if (!state.game && !state.lesson) changeSetting('assist', Object.keys(ASSIST_LINES).find((k) => ASSIST_LINES[k] === state.lines));
}

// ---------- Play bar and settings ----------
function syncPlayBar() {
  document.body.classList.toggle('rival', !!state.turn);
  document.body.classList.toggle('replay', state.phase === 'replay');
  const on = state.view === 'player';
  const down = state.stance === 'down';
  const walking = state.stance === 'walking';
  const hold = settings.space === 'hold';
  const top = state.view === 'top';
  $('playBar').hidden = false;
  $('stance').hidden = $('roam').hidden = $('bridge').hidden = !on;
  document.body.classList.toggle('top', top);
  $('crouchBox').hidden = !on || walking || (down && body.beside); // upright beside a steep cue there is nothing to choose
  const span = down ? REACH : STEP;
  $('step').min = span.near;
  $('step').max = span.far;
  $('raiseCard').hidden = !on || walking;
  $('poseToggle').hidden = !on || walking;
  $('poseToggle').setAttribute('aria-expanded', String(document.body.classList.contains('pose-open')));
  $('raiseToggle').hidden = state.jump; // the jump cue has its own slider
  $('eyeToggle').hidden = !down;
  $('eyeToggle').disabled = body.crouchLimit(settings.reach) >= 1; // not hidden: the sliders beside it would move under the finger
  syncEyeReset();
  const open = unfolded && ($(`${unfolded}Toggle`).hidden || $(`${unfolded}Toggle`).disabled) ? null : unfolded;
  for (const id of ['lift', 'raise', 'eye']) {
    $(`${id}Mini`).hidden = open !== id;
    $(`${id}Toggle`).setAttribute('aria-expanded', String(open === id));
  }
  const pad = on && walking;
  if (!pad && !$('walkPad').hidden) keys.clear(); // an arrow that vanishes under the finger never says it was let go
  $('walkPad').hidden = !pad;
  document.body.classList.toggle('player', on);
  document.body.classList.toggle('lefty', settings.hand === 'left');
  document.body.classList.toggle('raised', body.elevation * DEG >= 30 && state.raise > 0); // the player then stands beside the cue
  $('stance').textContent = down ? 'Đứng dậy' : 'Cúi xuống';
  $('roam').classList.toggle('on', walking);
  $('roam').setAttribute('aria-pressed', String(walking));
  $('shootMini').textContent = hold ? 'Giữ để bắn' : 'Bắn';
  document.querySelectorAll('#bridge button').forEach((b) => {
    b.classList.toggle('on', b.dataset.bridge === settings.bridge);
    b.setAttribute('aria-pressed', String(b.dataset.bridge === settings.bridge));
  });
  syncHint(on, down, walking, top);
  const busy = state.phase !== 'aim' && state.phase !== 'charge'; // a button held down must stay alive to be let go
  $('shootMini').disabled = busy;
  $('stance').disabled = $('roam').disabled = shotLocked() || state.phase === 'replay';
}

const HINTS_KEY = 'bida.shots.v1';
const LEARNING = 6; // shots after which a player knows how to play one; "Cách chơi" stays a tap away
let shotsPlayed = Number(browserStorage()?.getItem(HINTS_KEY)) || 0;
function countShot() {
  if (shotsPlayed > LEARNING) return;
  shotsPlayed++;
  try { browserStorage()?.setItem(HINTS_KEY, shotsPlayed); } catch { /* private window: they start again next time */ }
}
/** One line over the bar: a warning whenever there is one, and how to play for whoever is new. */
function syncHint(on, down, walking, top) {
  let text = on && down ? hardPlace() : null;
  if (!text && shotsPlayed < LEARNING) {
    const fingers = noKeys();
    const place = mayPlaceCue() && !(on && down) ? 'Ấn giữ bi cái: đặt bi · ' : '';
    const more = fingers ? '' : ' · H: xem đủ phím';
    text = top ? `${place}Kéo trên bàn: ngắm${fingers ? '' : ' · Space: bắn'} · ${fingers ? 'Bấm Nhìn trên lần nữa' : 'Phím 2'}: quay lại${more}`
      : !on ? `${place}Kéo trên bàn: ngắm · ${fingers ? 'Hai ngón' : 'Chuột phải'}: xoay hình${fingers ? '' : ' · Space: bắn'}${more}`
      : walking ? `Kéo: nhìn quanh · ${fingers ? 'Mũi tên' : 'W A S D'}: bước đi · Chạm vào bi: tới sau bi đó${more}`
      : down ? `Kéo ngang: chỉnh hướng · Kéo về rồi đẩy tới: đánh${fingers ? ' · Chụm hai ngón: xa, gần' : ' · W S: xa, gần'}${more}`
      : `${place}Kéo: xoay hướng ngắm · Chạm vào bi: ngắm bi đó${fingers ? '' : ' · C: cúi xuống'}${more}`;
  }
  $('hint').textContent = text ?? '';
  $('hint').hidden = !text;
}

const HELP = {
  touch: [
    ['Ngắm', [['Kéo trên màn hình', 'xoay hướng ngắm'], ['Chạm vào một bi', 'ngắm thẳng bi đó'], ['Cúi xuống, kéo ngang', 'chỉnh thật nhỏ'], ['Chụm hai ngón', 'xa, gần']]],
    ['Đánh', [['Bắn', 'đánh với lực trên thanh'], ['Cúi xuống, kéo về rồi đẩy tới', 'tự ra cơ, lực theo tay'], ['Bi trắng nhỏ trên thanh', 'chọn điểm chạm: cule, trô, phê']]],
    ['Bàn', [['Ấn giữ bi cái', 'nhấc và đặt bi khi được phép'], ['Nhìn trên', 'xem cả bàn, bấm lần nữa để quay lại'], ['Tư thế', 'xa gần, cầu tay cao thấp, dựng cơ, mắt'], ['Mắt chuẩn', 'đưa mắt về vị trí chuẩn, hiện khi bạn đã chỉnh khác'], ['Điều khiển', 'góc nhìn, mức trợ giúp, xếp bi']]],
  ],
  keys: [
    ['Ngắm', [['Kéo chuột', 'xoay hướng ngắm'], ['← →', 'chỉnh 0,1°, thêm Shift: 1°'], ['A D', 'xoay đều'], ['C', 'cúi xuống, đứng dậy'], ['W S, lăn chuột', 'lại gần, lùi ra'], ['V', 'đi quanh bàn']]],
    ['Đánh', [['Space', 'bắn với lực trên thanh'], ['Kéo về rồi đẩy tới khi cúi, hoặc giữ F', 'tự ra cơ, lực theo tay'], ['↑ ↓', 'cầu tay cao, thấp'], ['Shift ↑ ↓', 'mắt cao, thấp'], ['0', 'mắt về vị trí chuẩn'], ['Q E', 'hạ, dựng cơ (massé)'], ['B', 'cầu hở, cầu khép'], ['X', 'bôi lơ']]],
    ['Xem', [['1 2 3 4 5', 'toàn bàn, từ trên, cúi, đứng, ngắm má'], ['R', 'xem lại cú vừa đánh'], ['Z', 'đánh lại cú vừa đánh'], ['L', 'đổi mức trợ giúp'], ['G M T', 'hiện góc, hiện má bi, kéo má bi']]],
  ],
};
function openHelp() {
  $('settings').close();
  $('helpBody').replaceChildren(...HELP[noKeys() ? 'touch' : 'keys'].map(([title, rows]) => {
    const part = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = title;
    const list = document.createElement('dl');
    for (const [what, does] of rows) {
      const [a, b] = [document.createElement('dt'), document.createElement('dd')];
      a.textContent = what;
      b.textContent = does;
      list.append(a, b);
    }
    part.append(h, list);
    return part;
  }));
  $('help').showModal();
  $('help').scrollTop = 0;
}
for (const b of document.querySelectorAll('.helpBtn')) b.addEventListener('click', openHelp);

/** Which way the ball will bend, or what is missing for it to bend at all. */
function masseHint() {
  const { a, b } = body.tip;
  if (Math.abs(a) < 0.05) return 'Dựng cơ: chạm lệch trái hoặc phải thì bi mới vòng';
  return `Massé: bi vòng sang ${a > 0 ? 'phải' : 'trái'}${b < -0.05 ? '' : ' · chạm thấp hơn thì vòng gắt hơn'}`;
}

/** Said instead of the usual hint where a real player would struggle too. */
function hardPlace() {
  if (hitsTwice()) return 'Hai bi quá sát: lực này sẽ chạm bi cái hai lần (lỗi). Đánh nhẹ hơn hoặc cắt mỏng hơn';
  const frozen = touchingCue(state.balls);
  if (frozen.length) return `Bi cái dính bi ${frozen.join(', ')}: đánh thẳng vào bi này không tính chạm hai lần`;
  const stuck = state.game ? frozenToRail(state.balls).filter((id) => state.game.legalFirst().includes(id)) : [];
  if (stuck.length) return `Bi ${stuck.join(', ')} dính băng: ép vào lại băng đó chưa tính là chạm băng`;
  if (!state.hand || state.jump) return null;
  if (state.raise && Math.round(body.elevation * DEG) >= 30) return masseHint();
  if (!body.bridge) return 'Thế này không kê được tay: thử hướng khác hoặc chạm cao hơn';
  const slope = Math.round(body.elevation * DEG);
  if (freeTip() && body.tip.b > 0.05) return `Bi sát vật cản: tự chạm cao cho cơ thoải, dốc ${slope}°`;
  return Math.round(body.flattest * DEG) >= 20 ? `Cơ phải dốc ${slope}° để vượt vật cản: chạm cao hơn thì đỡ dốc` : null;
}

function changeSetting(key, value) {
  settings[key] = value;
  saveSettings(settings);
  if (key === 'glove' || key === 'skin') state.hand?.setLook(settings);
  if (key === 'volume') audio.setVolume(value);
  if (key === 'muted') audio.setMuted(value);
  if (key === 'quality') applyQuality();
  if (key === 'table' || key === 'cloth') applyTableLook();
  if (['tip', 'tipSize', 'shaft'].includes(key)) applyCueLook();
  if (key === 'clothSpeed' && (state.phase === 'aim' || state.phase === 'modal')) applyClothSpeed(); // else once the balls lie still
  if (key === 'autoChalk') state.chalk = 1;
  if (key === 'marks') table.setMarks(state.rack, value);
  if (key === 'ghost') applyCueGhost();
  syncSettings();
  syncUI();
  if (key === 'crouch' || key === 'reach') { // only the eye moves
    if ($('eyeToggle').disabled !== body.crouchLimit(settings.reach) >= 1) syncPlayBar();
    return;
  }
  syncPlayBar();
  state.dirty = true; // bridge and hand are chosen again
}

/** A lesson runs on the reference table. A replay belongs to the table it was played on. */
function applyClothSpeed() {
  const cloth = state.lesson ? 'medium' : settings.clothSpeed;
  if (cloth === state.clothSpeed) return;
  state.clothSpeed = cloth;
  setClothSpeed(cloth);
  recorder.clear();
  $('shotCard').hidden = true;
}

/** What the player's cue does, in numbers: the names of tips and shafts promise more than they hold. */
function gearNote() {
  const cue = cueSpec('play', settings);
  const b = createBall(0);
  strike(b, 0, 1, TIP_LIMIT, 0, 0, false, cue.endMass);
  const vi = (v) => v.toFixed(1).replace('.', ',');
  return `Cơ này: phê hết cỡ thì bi cái bạt ${vi(Math.abs(Math.atan2(b.vy, b.vx)) * DEG)}°, bi đi ${vi(100 * gearFactor('play', settings))}% tốc độ so với cơ chuẩn. Tẩy mềm hay cứng không làm đổi lượng xoáy.`;
}

/** The way back is offered where the eye is set, and only to who has moved it. */
const syncEyeReset = () => {
  const moved = state.stance === 'down' ? !body.beside && !eyeIsStandard(settings) : state.stance === 'standing' && Math.abs(distanceNow() - Math.max(STEP.usual, body.nearLimit)) > 0.02;
  if ($('eyeReset').hidden === moved) $('eyeReset').hidden = !moved;
};
$('eyeReset').addEventListener('click', resetEye);
$('eyeResetSet').addEventListener('click', resetEye);

const settingsForm = $('settingsForm');
function syncSettings() {
  for (const field of settingsForm.elements) {
    if (!(field.name in settings)) continue;
    if (field.type === 'checkbox') field.checked = settings[field.name];
    else if (field.type === 'radio') field.checked = field.value === settings[field.name];
    else field.value = settings[field.name];
  }
  $('hurry').setAttribute('aria-pressed', String(settings.rivalFast));
  $('gearNote').textContent = gearNote();
  $('fovOut').textContent = `${Math.round(settings.fov)}°`;
  syncEyeReset();
  $('sensitivityOut').textContent = `${comma(settings.sensitivity.toFixed(1))}×`;
  $('volumeOut').textContent = `${Math.round(settings.volume * 100)}%`;
  for (const b of document.querySelectorAll('.muteBtn')) {
    b.querySelector('use').setAttribute('href', settings.muted ? '#i-muted' : '#i-sound');
    b.setAttribute('aria-label', settings.muted ? 'Bật tiếng' : 'Tắt tiếng');
    b.setAttribute('aria-pressed', String(settings.muted));
  }
}
settingsForm.addEventListener('input', (e) => {
  const f = e.target;
  if (f.name in settings) changeSetting(f.name, f.type === 'checkbox' ? f.checked : f.type === 'range' ? Number(f.value) : f.value);
});
for (const b of document.querySelectorAll('.settingsBtn')) b.addEventListener('click', () => $('settings').showModal());
for (const b of document.querySelectorAll('.muteBtn')) b.addEventListener('click', () => changeSetting('muted', !settings.muted));
$('bridge').addEventListener('click', (e) => { const b = e.target.closest('button')?.dataset.bridge; if (b) changeSetting('bridge', b); });
const toggleStance = () => changeStance(state.stance === 'down' ? 'standing' : 'down');
$('stance').addEventListener('click', toggleStance);
const toggleRoam = () => changeStance(state.stance === 'walking' ? 'standing' : 'walking');
$('roam').addEventListener('click', toggleRoam);
$('eyeMini').addEventListener('input', (e) => setCrouch(Number(e.target.value)));
$('step').addEventListener('input', (e) => stepTo(Number(e.target.value)));
// Walking by touch: the arrows stand in for the keys while they are held.
for (const b of document.querySelectorAll('#walkPad button')) {
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.key); });
  for (const end of ['pointerup', 'pointercancel']) b.addEventListener(end, () => keys.delete(b.dataset.key));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
// With "hold for power" the shoot button is held like the space bar. A click made by the keyboard has no length.
{
  const id = 'shootMini';
  const b = $(id);
  b.addEventListener('click', (e) => { if (settings.space !== 'hold' || e.detail === 0) shoot(); });
  b.addEventListener('pointerdown', (e) => {
    if (settings.space !== 'hold' || e.button !== 0) return;
    b.setPointerCapture(e.pointerId);
    startCharge(e.timeStamp, id);
  });
  b.addEventListener('pointerup', (e) => { if (state.charge?.by === id) releaseCharge(e.timeStamp); });
  b.addEventListener('pointercancel', () => { if (state.charge?.by === id) cancelCharge(); });
  b.addEventListener('contextmenu', (e) => { if (settings.space === 'hold') e.preventDefault(); });
}
$('replay').addEventListener('click', () => (state.phase === 'replay' ? stopReplay() : startReplay()));
// Browsers only let sound start from a gesture.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => audio.unlock(), { capture: true });

/** One press of Q or E. */
function raiseByKey(sign) {
  if (state.view === 'player' && state.stance === 'walking') toast('Đang đi quanh bàn. Bấm V để quay lại rồi dựng cơ.', 1800);
  else if (state.jump) setJumpSlope(state.elev * DEG + sign * 2);
  else setRaise(raiseStep(state.raise * DEG, body.elevation * DEG, sign, RAISE.min, body.flattest * DEG));
}
const keys = new Set();
let toldInput = false;
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.target.matches?.('input[type="text"], textarea')) return;
  const code = gameKey(e);
  if (typedKey(e) !== undefined && !toldInput) { // the letters are put right one by one, but a key held down is lost
    toldInput = true;
    toast('Bộ gõ tiếng Việt đang đổi phím của game. Hãy chuyển bộ gõ sang tiếng Anh khi chơi.', 7000);
  }
  if (!code) return;
  if (e.target.matches?.('select')) { // a list keeps the focus after a choice: letters still belong to the game
    if (!code.startsWith('Key')) return;
    e.preventDefault();
  }
  if (state.turn && code === 'Space') { e.preventDefault(); if (!e.repeat) $('hurry').click(); return; }
  if (state.phase === 'replay') {
    if (e.repeat) return;
    if (state.replay.film && code === 'Space') { e.preventDefault(); toggleFilm(); }
    else if (state.replay.film && code.startsWith('Arrow')) { e.preventDefault(); windFilm(state.replay.film.t + (code === 'ArrowLeft' || code === 'ArrowDown' ? -0.5 : 0.5)); }
    else if (['Space', 'Escape', 'KeyR'].includes(code)) { e.preventDefault(); stopReplay(); }
    else if (code === 'KeyZ') retakeShot();
    else if (code === 'Digit2') toggleReplayTop();
    return;
  }
  if (code === 'Space' && e.target.matches?.('#callGroup button')) return; // picks the ball or pocket instead of shooting
  if (code === 'Space') {
    e.preventDefault();
    if (e.repeat) return; // held down, it would shoot again as soon as the balls stop
    if (settings.space !== 'hold') shoot();
    else startCharge(e.timeStamp, 'key');
  }
  else if (code === 'Escape') { if (state.phase === 'grip') cancelGrip(); else if (state.phase === 'charge') cancelCharge(); else if (state.view === 'player') changeStance('standing'); }
  else if (code === 'KeyC') { if (state.view === 'player') toggleStance(); else setView('cue'); }
  else if (code === 'KeyB') changeSetting('bridge', settings.bridge === 'open' ? 'closed' : 'open');
  else if (code === 'KeyR') { if (recorder.last()) startReplay(); else toast('Chưa có cú đánh nào để xem lại', 1800); }
  else if (code === 'KeyZ') retakeShot();
  else if (code === 'Digit2') toggleTop();
  else if (code === 'Digit0') { if (state.phase === 'aim') resetEye(); }
  else if (code === STROKE_KEY) {
    if (state.view !== 'player') return;
    if (state.stance !== 'down') changeStance('down');
    else if (!body.walking && takeGrip(e.timeStamp, false, innerHeight / 2)) drag = { kind: 'key' };
  }
  else if (code === 'ArrowLeft') { nudge(e.shiftKey ? 1 : 0.1); e.preventDefault(); }
  else if (code === 'ArrowRight') { nudge(e.shiftKey ? -1 : -0.1); e.preventDefault(); }
  else if ((code === 'ArrowUp' || code === 'ArrowDown') && !e.target.matches?.('input')) {
    e.preventDefault();
    if (e.shiftKey) bend(code === 'ArrowUp' ? 0.05 : -0.05);
    else if (state.view === 'player' && state.stance === 'walking') toast('Đang đi quanh bàn. Bấm V để quay lại rồi chỉnh cầu tay.', 1800);
    else liftBridge(code === 'ArrowUp' ? 1 : -1);
  }
  else if (code === 'KeyQ' || code === 'KeyE') raiseByKey(code === 'KeyE' ? 1 : -1);
  else if (code === 'KeyH') openHelp();
  else if (code === 'KeyV') { if (state.view !== 'player') setView('fps'); toggleRoam(); }
  else if (code === 'KeyX') chalkUp();
  else if (code === 'KeyT') setCheek(!state.cheek);
  else if (code === 'KeyG') setShow('deg', !state.show.deg);
  else if (code === 'KeyM') setShow('cheek', !state.show.cheek);
  else if (code === 'KeyL' && !state.lesson) chooseAssist({ off: 'aim', aim: 'full', full: 'off' }[state.lines]);
  else if (['Digit1', 'Digit3', 'Digit4', 'Digit5'].includes(code)) setView({ 1: 'persp', 3: 'cue', 4: 'fps', 5: 'cheek' }[code.slice(5)]);
  else if ((code === 'KeyW' || code === 'KeyS') && typedKey(e) !== undefined && canStep()) stepBy(code === 'KeyS' ? 1 : -1, 0.1); // the input method lets go at once: one step per press
  else keys.add(code);
});
addEventListener('keyup', (e) => {
  if (e.key === 'Meta') keys.clear(); // macOS never reports the release of a key let go while Cmd was down
  const code = typedKey(e) ?? e.code;
  keys.delete(code);
  if (code === 'Space' && state.charge?.by === 'key') { e.preventDefault(); releaseCharge(e.timeStamp); }
  if (code === STROKE_KEY && drag?.kind === 'key') cancelGrip();
});

$('hurry').addEventListener('click', (e) => { changeSetting('rivalFast', !settings.rivalFast); dropFocus(e); });

// Menu
const GHOST_NOTE = 'Bạn phá rồi được cầm bi. Dọn hết bàn thì thắng ván; trượt hoặc lỗi thì bóng ma thắng ván.';
function skillsNote() {
  const list = loadScores();
  const past = list.length ? ` Lần trước ${list.at(-1)} điểm, cao nhất ${Math.max(...list)}.` : '';
  return `10 lượt, tối đa 200 điểm. Gọi bi và lỗ, đánh bi nào cũng được: 1 điểm mỗi bi. 5 bi cuối đánh theo thứ tự số: 2 điểm mỗi bi. Trượt là hết lượt.${past}`;
}
const menuForm = $('menuForm');
function syncMenu() {
  const f = new FormData(menuForm);
  const rival = f.get('mode') === 'rival';
  const match = f.get('mode') === 'match' || rival;
  const ghost = f.get('mode') === 'ghost';
  $('ruleSet').hidden = !(match || ghost);
  $('names').hidden = !match || rival;
  $('level').hidden = !rival;
  $('levelNote').textContent = `${LEVELS[f.get('level')]?.note ?? ''}.`;
  $('openers').querySelectorAll('span').forEach((e, i) => { e.textContent = rival ? ['Bạn', 'Máy'][i] : `Người ${i + 1}`; });
  $('race').hidden = !(match || ghost);
  $('opener').hidden = !match;
  $('rack9').hidden = !((match || ghost) && f.get('kind') === '9');
  $('threeBall').hidden = !match;
  $('rulesMore').hidden = $('rack9').hidden && $('opener').hidden;
  $('modeNote').textContent = { ghost: GHOST_NOTE, qskills: skillsNote() }[f.get('mode')] ?? '';
  $('modeNote').hidden = !$('modeNote').textContent;
}
menuForm.addEventListener('change', syncMenu);
const MENU_KEY = 'bida.menu.v1';
/** The menu opens with what was played last. */
function recallMenu() {
  let last;
  try { last = JSON.parse(browserStorage()?.getItem(MENU_KEY)); } catch { /* nothing usable */ }
  if (!last || typeof last !== 'object') return;
  for (const field of menuForm.elements) {
    if (!field.name || !(field.name in last)) continue;
    if (field.type === 'radio') field.checked = field.value === last[field.name];
    else if (field.type === 'checkbox') field.checked = !!last[field.name];
    else if (typeof last[field.name] === 'string') field.value = last[field.name].slice(0, 18);
  }
  for (const name of ['mode', 'kind', 'rack9', 'race', 'opener', 'level']) { // a value that is no longer there leaves none chosen
    if (!menuForm.elements[name].value) menuForm.querySelector(`[name="${name}"]`).checked = true;
  }
}
function rememberMenu(f) {
  try { browserStorage()?.setItem(MENU_KEY, JSON.stringify({ ...Object.fromEntries(f), threeBall: f.has('threeBall'), box: f.has('box') })); } catch { /* not kept */ }
}
$('menu').addEventListener('close', () => {
  if ($('menu').returnValue !== 'start') return;
  const f = new FormData(menuForm);
  rememberMenu(f);
  if (f.get('mode') === 'match' || f.get('mode') === 'rival') {
    const level = f.get('mode') === 'rival' ? f.get('level') : null;
    startMatch({ kind: f.get('kind'), rack9: f.get('rack9'), threeBall: f.has('threeBall'), box: f.has('box'), race: f.get('race'), level, opener: f.get('opener') === 'draw' ? Math.floor(Math.random() * 2) : Number(f.get('opener')), names: level ? ['Bạn', `Máy (${LEVELS[level].label})`] : [f.get('p0') || 'Người chơi 1', f.get('p1') || 'Người chơi 2'] });
  } else if (f.get('mode') !== 'practice') {
    startSolo({ mode: f.get('mode'), kind: f.get('kind'), rack9: f.get('rack9'), race: f.get('race'), box: f.has('box') });
  } else setPreset(['empty', 'custom'].includes(state.practice.preset) ? 'cut30' : state.practice.preset, state.practice.seed);
});

// ---------- The computer's turn ----------
const RIVAL = 1; // the computer is the second player
const FAST = 3; // times the usual pace, when the player has asked for it
const LOOK = 0.5; // s it looks at the table before it moves
const BEND_DOWN = 0.75; // s
const PLACE = 0.8; // s to put the cue ball down
const HAND_DOWN = 0.85; // share of the way down at which the bridge hand is on the table
const FEEL_OUT = 0.62; // s each of the strokes in the air before the real one
const RIVAL_BODY = { bridge: 'open', hand: 'right' };
const RIVAL_SKIN = { glove: true, skin: 'light' };
const thinker = createThinker();

/** Is it the computer that has to do something now? */
const rivalToPlay = () => { const g = state.game; return !!g?.rival && g.current === RIVAL && g.winner === null && !g.rackOver; };
const watchesTurn = () => state.view === 'player' || state.view === 'cheek';
/** What the computer gets to see: the balls and the game, as anyone at the table does. */
const rivalView = () => ({
  balls: state.balls.map(({ id, x, y, active }) => ({ id, x, y, active })), memory: state.game.save(), level: state.game.rival.level, cloth: state.clothSpeed,
});

/** The question the rules ask of whoever is to shoot: a dialog for a person, the computer decides for itself and says so. */
async function decide(question, title, text, a, b) {
  if (!rivalToPlay()) return ask(title, text, a, b);
  const yes = answer(question, rivalView());
  toast(`${state.game.players[RIVAL].name} chọn: ${yes ? a : b}`);
  return yes;
}

const TURN_KEYS = ['tipSet', 'raise', 'elev', 'chalk', 'cue', 'breakPower', 'tipHome'];
/** Whoever is up plays: the computer walks to the table by itself. */
function takeTurns() {
  if (!rivalToPlay()) return;
  startTurn();
}

async function startTurn() {
  const g = state.game;
  if (goesNowhere(g)) {
    state.phase = 'modal';
    if (await ask('Ván bế tắc?', 'Đã nhiều cú liền không bi nào vào lỗ. Máy đề nghị xếp lại bi, không tính ván này.', 'Xếp lại', 'Chơi tiếp')) { g.stalemate(); dealRack(); return; }
    g.dry = 0;
    if (state.game !== g) return;
  }
  const turn = {
    mine: { shot: { ...state.shot }, ...Object.fromEntries(TURN_KEYS.map((k) => [k, state[k]])) }, // the player's own cue and power, to be given back
    step: 'look', t: 0, plan: null, walk: null, from: null, error: null,
    asPlayed: (shot) => ({ ...shot, angle: shot.angle + turn.error.angle, speed: shot.speed * turn.error.speed, a: shot.a + turn.error.a, b: shot.b + turn.error.b }),
  };
  state.turn = turn;
  state.phase = 'rival';
  Object.assign(state, { tipSet: true, raise: 0, chalk: 1, breakPower: false, tipHome: null });
  endDrag();
  clearAids();
  applyCueGhost();
  state.hand?.setLook(RIVAL_SKIN);
  state.hand?.showArm(false);
  state.leaving = null;
  if (!state.rivalHere) rivalArrives();
  if (!state.watching) { // the player stays where they are until it is known where to look on from
    body.sit(poseOf(camera));
    state.watching = true;
    state.seated = false;
  }
  tellTurn('Máy đang xem bàn');
  refreshMatchUI();
  syncPlayBar();
  const plan = await thinker.think(rivalView());
  if (state.turn === turn) turn.plan = plan; // else a new game was started meanwhile
}

/** Somewhere to watch from, unless the present place still does: someone who looks on does not get up for every shot. */
function takeSeat(player, balls) {
  const [x, y] = body.seat.pos;
  const kept = state.seated ? { x, y } : null;
  const eye = seatFor({ now: watchesTurn() || kept ? { x, y } : { x: 0, y: -1.6 }, kept, player, balls, aspect: camera.aspect });
  if (!eye) return;
  body.sit(eye);
  state.seated = true;
  if (!watchesTurn()) return;
  body.walkFrom(poseOf(camera), reducedMotion.matches);
  if (reducedMotion.matches) fadeIn();
}

/** Lay the computer's cue on a line. */
function rivalAddress(angle) {
  state.shot.angle = angle;
  body.setUp({ ...playerInput(), settings: { ...settings, ...RIVAL_BODY }, freeTip: false });
}

/** One line about what is going on, where the player's own controls are at other times. */
function tellTurn(text) { $('rivalSays').textContent = text; }
function planText({ type, call, pushOut, safe, first }) {
  const { game: g } = state;
  if (pushOut) return 'Máy chơi push-out';
  if (type === 'break') return 'Máy phá bi';
  if (call && g.needsCall()) return `Máy ${type === 'bank' ? 'cân băng' : 'đôn bi'}, chỉ bi ${call.ball} → ${pocketName(call.pocket)}`;
  if (type === 'hit') return `Máy chỉ tìm cách chạm bi ${first}`;
  if (safe) return 'Máy xin chạy đạn';
  return type === 'safe' ? `Máy đánh thủ vào bi ${first}` : type === 'kick' ? `Máy đánh băng tìm bi ${first}` : `Máy ngắm bi ${first}`;
}

const ease = (k) => k * k * (3 - 2 * k);
/** The turn as one sees it: looks, puts the cue ball down if it has it in hand, walks up, bends down, aims, strokes. */
function runTurn(dt) {
  const w = state.turn;
  const go = (step) => { w.step = step; w.t = 0; };
  w.t += dt;
  const { plan } = w;
  const c = state.balls[0];
  if (w.step === 'look') {
    figure.halt(dt);
    figure.face(Math.atan2(-figure.place.y, -figure.place.x), dt);
    figure.bend(figure.down - dt / BEND_DOWN);
    if (!plan || w.t < LOOK || figure.down > 0) return;
    if (plan.cue) w.from = { x: c.x, y: c.y };
    const to = plan.cue ?? c;
    w.stand = standFor(to, plan.shot.angle);
    w.walk = walkBetween(figure.place, w.stand);
    takeSeat(w.stand, [to, state.balls[plan.first] ?? to]);
    tellTurn(planText(plan));
    if (plan.call && !plan.pushOut && state.game.needsCall()) showCall(plan.call.pocket);
    go('walk');
  } else if (w.step === 'walk') {
    const k = Math.min(1, w.walk.seconds > 0.05 ? w.t / w.walk.seconds : 1);
    if (w.from) { // carried over and put down on the way, by a hand one does not see from here
      const p = Math.min(1, w.t / PLACE);
      Object.assign(c, { x: w.from.x + (plan.cue.x - w.from.x) * ease(p), y: w.from.y + (plan.cue.y - w.from.y) * ease(p), z: 0.09 * Math.sin(Math.PI * p) });
      if (p === 1) { c.z = 0; w.from = null; }
      syncMeshes();
    }
    figure.walk(w.walk.at(k), dt);
    if (k < 1 || w.from) return;
    state.cue = plan.shot.cue;
    Object.assign(state.shot, { a: plan.shot.a, b: plan.shot.b });
    rivalAddress(plan.shot.angle);
    // The hand may hold the cue a little steeper than was reckoned with: then it is laid once more
    w.angle = plan.shot.angle;
    if (Math.abs(body.elevation - plan.shot.elev) > 0.002) thinker.relay(rivalView(), { ...plan, cue: null }, shotNow(plan.shot.speed)).then((angle) => { if (Number.isFinite(angle) && Math.abs(angle - w.angle) < 0.05) w.angle = angle; });
    w.wander = (Math.random() < 0.5 ? -1 : 1) * (0.012 + 0.02 * Math.random());
    w.strokes = 2 + Math.floor(2 * Math.random());
    go('bend');
  } else if (w.step === 'bend') {
    figure.halt(dt);
    figure.face(plan.shot.angle, dt, 9);
    figure.bend(w.t / BEND_DOWN);
    rivalAddress(aimNow(w, 0));
    if (w.t >= BEND_DOWN) go('aim');
  } else if (w.step === 'aim') {
    const all = w.strokes * FEEL_OUT + 0.45;
    figure.halt(dt);
    figure.face(plan.shot.angle, dt, 9);
    rivalAddress(aimNow(w, Math.min(1, w.t / (all - 0.5))));
    const s = w.t < w.strokes * FEEL_OUT ? (1 - Math.cos((2 * Math.PI * w.t) / FEEL_OUT)) / 2 : 0;
    body.setOffset(0.012 + s * Math.min(0.11, body.maxPull * 0.5));
    if (w.t < all) return;
    const speed = plan.shot.speed;
    w.error = plan.error;
    state.shotCtx = { call: plan.call, pushOut: plan.pushOut, safe: plan.safe };
    state.phase = 'swing';
    state.swing = { t: 0, line: body.timeline(speed), speed, power: powerFromSpeed(speed / gearFactor(state.cue, gear(), tipOffset()), false, plan.type === 'break', body.elevation) };
  }
}
/** The line the cue lies on while it aims: a little off at first, and in the end as true as this player sees it. */
const aimNow = (w, k) => w.angle + w.plan.error.aim * ease(k) + w.wander * (1 - ease(k)) * Math.cos(3 * k);

function showCall(pocket) {
  const p = POCKETS[pocket];
  callRing.position.set(p.x, 0.006, -p.y);
  callRing.visible = true;
}

/** Cue, tip and power are the player's own again. The one who watched keeps the seat until the next turn is known. */
function endTurn() {
  const { turn } = state;
  if (!turn) return;
  state.turn = null;
  state.hand?.showArm(true);
  const { shot, ...rest } = turn.mine;
  Object.assign(state, rest);
  Object.assign(state.shot, { power: shot.power, a: shot.a, b: shot.b });
  if (state.balls[0]) state.balls[0].z = 0;
  state.hand?.setLook(settings);
  callRing.visible = false;
  applyCueGhost();
  syncPlayBar();
}

/** The computer has finished: up from the table and out of the player's way. */
function rivalStandsBack() {
  if (!state.game?.rival || !state.rivalHere) return;
  const { x, y } = figure.place;
  const to = clearOfTable({ x, y }, 0.95);
  state.leaving = { walk: walkBetween(figure.place, to), t: 0 };
}

/** Before its first turn of a match: a few steps from the table. */
function rivalArrives() {
  const c = state.balls[0];
  figure.put(clearOfTable({ x: c.x - 1.2, y: c.y + 1.4 }, 0.7), -Math.PI / 2);
  state.rivalHere = true;
}

const TOO_NEAR = 0.7; // m from the eye: nobody looks at the inside of someone's shirt
/** Everything about the figure that goes on whoever's turn it is, and drawing it with its cue. */
function drawFigure(dt) {
  const on = !!state.rivalHere && !!state.game?.rival;
  const above = seenFromAbove();
  const { x, y } = figure.place;
  const aside = state.view === 'persp' && !state.turn && figure.down === 0; // over the whole table it would only be in the player's way
  figure.object.visible = on && state.phase !== 'replay' && !above && !aside && Math.hypot(camera.position.x - x, camera.position.z + y) > TOO_NEAR;
  rivalCue.visible = on && state.phase !== 'replay' && (figure.object.visible || figure.down > 0.3);
  if (!on) return;
  if (!state.turn) {
    figure.bend(figure.down - dt / BEND_DOWN);
    const l = state.leaving;
    if (l && figure.down === 0) {
      l.t += dt;
      const k = Math.min(1, l.walk.seconds > 0.05 ? l.t / l.walk.seconds : 1);
      figure.walk(l.walk.at(k), dt);
      if (k === 1) state.leaving = null;
    } else figure.halt(dt);
    if (!state.leaving) figure.face(Math.atan2(-y, -x), dt, 4);
  } else {
    const shown = cueModels[state.cue]; // where the body has laid it; the computer brings a cue of its own
    shown.visible = false;
    rivalCue.position.copy(shown.position);
    rivalCue.quaternion.copy(shown.quaternion);
    state.rivalShot = { angle: state.shot.angle };
  }
  figure.draw(rivalCue, state.rivalShot, state.turn && figure.down > HAND_DOWN ? state.hand?.wrist() : null);
}
/** Is the figure doing something that has to be seen? */
const figureMoves = () => !!state.rivalHere && (figure.down > 0 || !!state.leaving);

// ---------- Shot lifecycle ----------
/** Would anyone at the table see which ball is meant for which pocket? A hand's stroke has no power yet: hard enough to get there. */
const aimedStraight = () => looksPlain(predict(state.balls, shotNow(powerToSpeed(Math.max(50, state.shot.power))), 2.5).sim.events, state.balls);

/** What the rules need to know about the shot, or null (with a word to the player) when it may not be played yet. */
function shotContext() {
  const g = state.game;
  const c = state.balls[0];
  if ((g && (g.winner !== null || g.rackOver)) || drag?.kind === 'ball') return null;
  if ((g ? g.ballInHand : state.practice.zone) && !inZone(cueZone(), c.x, c.y, g ? undefined : ON_LINE)) { toast(`Bi cái phải nằm ${PLACE_TEXT[cueZone()]}`); return null; }

  const pushOut = !!(g && $('pushOut').checked && g.canPushOut());
  const safe = !!g?.needsCall() && saysSafe(g);
  let call = null;
  if (g?.needsCall() && !pushOut) {
    const ball = calledBall(g);
    const pocket = state.callPocket ?? (ball != null ? expectedPocket(ball) : undefined);
    if (safe) call = null;
    else if (pocket != null && (ball != null || !g.callsAll)) call = { ball: ball ?? null, pocket };
    else if (g.callsAll) { toast(state.view === 'player' ? 'Đứng dậy và chạm vào lỗ muốn chỉ trước khi đánh' : 'Chạm vào lỗ muốn chỉ trước khi đánh'); return null; }
    else if (!(g.mustCall() === 8 ? state.safeWarned : state.callTold) && !aimedStraight()) {
      // Not a straight shot. Said once a match, so that a safety is not held up every time; on the 8 every turn, as it costs the rack.
      state.safeWarned = state.callTold = true;
      toast(`${g.mustCall() === 8 ? 'Cân băng hay đôn mà chưa chỉ lỗ thì bi 8 vào là thua.' : 'Cân băng hay đôn bi thì chỉ lỗ trước, không thì bi vào không tính.'} Chỉ chạy đạn thì đánh lại lần nữa.`, 5200);
      return null;
    }
  }
  return { call, pushOut, safe };
}

const AIM_KEYS = ['tipSet', 'raise', 'elev', 'chalk', 'cue', 'breakPower', 'callPocket', 'callBall', 'safeWarned'];
/** Right before a shot: the table, how the player meant to play it, and what the game knew. */
function saveUndo() {
  state.undo = {
    ...Object.fromEntries(AIM_KEYS.map((k) => [k, state[k]])),
    balls: cloneBalls(state.balls), drops: drops.save(), shot: { ...state.shot }, tipHome: state.tipHome,
    stance: state.stance === 'walking' ? 'standing' : state.stance, pushOut: $('pushOut').checked, safe: $('safe').checked, game: state.game?.save(),
  };
}

/** The turn has only just come back from the computer: a press now was meant for its turn. */
const justUp = () => !!state.game?.rival && performance.now() - (state.resumed ?? -1e4) < 400;

/** Fired by the button or the space bar: exactly the power on the slider, with the stroke played for the eye. */
function shoot() {
  if (state.phase !== 'aim' || !state.balls[0].active || justUp()) return;
  if (state.dirty) refreshAim(); // a lesson's demo is loaded and played at once: the card must not describe the aim before it
  const ctx = shotContext();
  if (!ctx) return;
  saveUndo();
  state.shotCtx = ctx;
  let wait = 0;
  if (state.view === 'player' && (state.stance !== 'down' || body.walking)) {
    changeStance('down');
    wait = reducedMotion.matches ? 0.15 : Math.max(WALK_IN, body.walkLeft);
  }
  const speed = powerToSpeed(state.shot.power);
  body.setUp(playerInput()); // the slider may have moved since the last frame
  state.phase = 'swing';
  state.swing = { t: -wait, line: body.timeline(speed), speed };
  clearAids();
}

const charge = createCharge();
/** Take the cue back with the power growing, for as long as the key or button is held. */
function startCharge(t, by) {
  if (state.phase !== 'aim' || !state.balls[0].active || justUp()) return;
  if (state.dirty) refreshAim();
  const ctx = shotContext();
  if (!ctx) return;
  state.shotCtx = ctx;
  if (state.view === 'player') changeStance('down');
  charge.press(t);
  state.charge = { by };
  state.phase = 'charge';
  $('charge').hidden = false;
  syncPlayBar();
}

function cancelCharge() {
  if (state.phase !== 'charge') return;
  charge.cancel();
  state.charge = null;
  state.phase = 'aim';
  $('charge').hidden = true;
  syncPlayBar();
}

/** Let go: the cue comes forward from where it is, with the power reached at that moment. */
function releaseCharge(t) {
  if (state.phase !== 'charge') return;
  const share = charge.powerAt(t);
  if (charge.release(t) === null) { cancelCharge(); return; }
  saveUndo();
  const speed = powerToSpeed(100 * share);
  state.charge = null;
  state.phase = 'swing';
  state.swing = { t: state.view === 'player' ? -body.walkLeft : 0, line: body.timeline(speed, body.pull(speed, share)), speed, power: Math.max(1, Math.round(100 * share)) };
  $('charge').hidden = true;
  clearAids();
}

function runCharge(dt) {
  if (document.querySelector('dialog[open]')) { cancelCharge(); return; } // the key will be let go over there
  const share = charge.powerAt(performance.now());
  body.settle(dt, body.pull(powerToSpeed(100 * share), share), 30);
  $('chargeFill').style.clipPath = `inset(0 ${100 * (1 - share)}% 0 0)`; // clipped, so that red still means nearly full
  $('chargeOut').textContent = `${Math.round(100 * share)}%`;
}

/** The shot as the cue lies now: exactly what the engine is given, for the prediction and for the strike alike. */
const shotNow = (speed) => ({ angle: state.shot.angle, speed, ...body.tip, elev: body.elevation, jump: state.jump, endMass: spec().endMass, stick: { mass: spec().mass, e: spec().e } });

/** Tip on ball. From here on the shot belongs to the engine. */
function contact(speed, byHand, follow, stray = 0) {
  let shot = shotNow(speed);
  const power = byHand ? powerFromSpeed(speed / gearFactor(state.cue, gear(), tipOffset()), state.jump, state.breakOffered, body.elevation) : state.swing.power ?? state.shot.power;
  // With help switched on the push is only reported; a lesson judges the aim it was given.
  if (state.turn) shot = state.turn.asPlayed(shot);
  else if (state.lines === 'off' && settings.handError && !state.lesson) shot = strayed(shot, stray, TIP_MAX);
  const off = Math.hypot(shot.a, shot.b);
  shot.speed *= gearFactor(state.cue, gear(), off) / gearFactor(state.cue, gear(), tipOffset());
  const grip = gripLimit(spec(), state.chalk);
  const slipped = !state.lesson && slips(off, grip, Math.random());
  if (slipped) shot = miscued(shot, Math.min(grip, off), Math.random(), spec().mass);
  state.chalk = settings.autoChalk || state.lesson ? 1 : chalkAfter(state.chalk, off);
  const { sim } = predict(state.balls, shot, 0.12); // of the shot as it was hit; longer than the cue goes on for
  const touching = touchingCue(state.balls);
  drops.sweep();
  recorder.begin({ balls: state.balls, shot });
  strike(state.balls[0], shot.angle, shot.speed, shot.a, shot.b, shot.elev, shot.jump, shot.endMass, shot.stick);
  follow = heldBack(state.balls[0].stick, sim.events) ?? follow;
  audio.strike(speed, { contact: spec().contact, miscue: slipped });
  if (slipped) toast(state.turn ? 'Máy trượt cơ!' : 'Trượt cơ! Đầu cơ chạm quá xa tâm bi');
  acc = 0;
  state.events = [];
  state.watch = watchShot(state.balls);
  state.simT = 0;
  state.swing = null;
  drag = null;
  state.struck = { drops: drops.save(), speed: shot.speed, power, byHand, stray, slipped, touching, t: 0, follow };
  state.phase = 'run';
  clearAids();
}

/** The cue stops as short as it can when the cue ball meets something straight away: the same motion the engine reckons with. */
function heldBack(stick, events) {
  if (!stick) return null;
  const { speed, brake } = stick;
  const met = events.find((e) => (e.type === 'cushion' && e.id === 0) || (e.type === 'ball' && (e.a === 0 || e.b === 0)));
  if (!met || met.t > speed / brake) return null;
  return (t) => { const k = Math.min(t, speed / brake); return 0.5 * brake * k * k - speed * k; };
}

function clearAids() {
  $('shotCard').hidden = true;
  syncPlayBar();
  disposeGroup(overlay);
  callRing.visible = false;
  $('cutLabel').hidden = true;
  $('callGroup').hidden = true;
  $('pushGroup').hidden = true;
  $('stalemate').hidden = true;
  $('moveCue').hidden = true;
  syncLessonButtons();
}

/** The last shot is over and its result stands on the table: a graded lesson shot, or the end of a rack. */
const settled = () => state.phase === 'modal' && !!(state.lesson || (state.game && (state.game.winner !== null || state.game.rackOver)));

/** Everything back to where it was before the last shot, to play it again: balls, aim, and the game's score, turn and fouls. */
async function retakeShot() {
  if (state.phase === 'replay') stopReplay();
  if (state.lesson) { retryLesson(); return; }
  if (state.phase !== 'aim' && !settled()) return;
  const g = state.game;
  const u = state.undo;
  if (!u) { toast('Chưa có cú đánh nào để đánh lại', 1800); return; }
  endDrag();
  // It takes something away from one of two people at the table: neither should do it by a slip of the finger.
  if (g && !g.solo && !g.rival && !await ask('Đánh lại cú vừa rồi?', 'Bi, lượt, lỗi và bi đã ăn trở về như trước cú đánh.', 'Đánh lại', 'Không')) return;
  state.balls = cloneBalls(u.balls);
  drops.restore(u.drops);
  state.shot = { ...u.shot };
  for (const k of AIM_KEYS) state[k] = u[k];
  state.tipHome = u.tipHome;
  state.undo = null;
  $('pushOut').checked = u.pushOut;
  $('safe').checked = u.safe;
  if (g) {
    g.restore(u.game);
    if ('retaken' in g) g.retaken = true;
    $('winner').hidden = true;
  }
  state.phase = 'aim';
  state.watching = false;
  state.stance = u.stance;
  state.pitch = 0;
  applyClothSpeed();
  syncZone();
  $('shotCard').hidden = true;
  if (state.view === 'player') {
    body.walkFrom(poseOf(camera), reducedMotion.matches);
    if (reducedMotion.matches) fadeIn();
  }
  applyCueGhost();
  syncMeshes();
  syncUI();
  syncPlayBar();
  refreshMatchUI();
  state.dirty = true;
  if (g?.rival) { rivalStandsBack(); }
  toast(!g ? 'Bi đã về chỗ cũ, đánh lại nhé' : g.rival ? 'Bàn và tỉ số đã về trước cú vừa rồi của bạn. Máy sẽ đánh lại từ đó.' : g.solo === 'qskills' ? 'Bi và điểm đã về như trước. Có đánh lại nên tổng điểm lần này không được lưu.' : `Đánh lại: lượt của ${g.players[g.current].name}`);
}

const buildReport = () => readShot(state.events, { legal: state.game?.legalFirst(), touching: state.struck?.touching, past: state.watch?.past, ...state.shotCtx });

function respot(ids) {
  for (const id of ids) {
    const p = spotPosition(state.balls.filter((b) => b.active && b.id !== id));
    place(id, p.x, p.y);
  }
}

function placeCueAfterFoul(res) {
  const c = state.balls[0];
  place(0, HEAD_SPOT.x, 0);
  Object.assign(c, nearestFree(res.zone ?? 'table', HEAD_SPOT.x, 0, state.balls.filter((b) => b.active && b.id !== 0)) ?? {});
}

/** 8-ball after a foul on the break: the cue ball where it lies, or in hand behind the head string (WPA 4.3 g, h). */
async function askPlace(g, res) {
  if (await decide('fromHere', 'Lỗi phá bi', `${res.foul.join(', ')}. ${g.players[g.current].name} chọn:`, 'Đánh từ thế này', 'Cầm bi, đặt sau vạch đầu')) g.playFromHere();
  else placeCueAfterFoul(res);
}

/** Cue ball in hand behind the head string and nothing to hit beyond it: the shooter may have a ball spotted (WPA 1.6). */
async function offerSpot(g) {
  const id = g.ballInHand && g.zone === 'kitchen' && !g.isBreak ? spotOnRequest(state.balls, g.legalFirst()) : null;
  if (id === null) return;
  if (await decide('spotBall', 'Bi đều nằm sau vạch đầu', `${g.players[g.current].name} được xin đặt bi ${id} lên chấm cuối bàn.`, `Đặt bi ${id} lên chấm`, 'Giữ nguyên')) respot([id]);
}

async function finishShot() {
  const g = state.game;
  if (!state.turn) countShot();
  recorder.end({ balls: state.balls }); // before anything is spotted or moved
  audio.rolling(0);
  showShotCard();
  // Free play and matches break once. A lesson repeats its shot, so its break power stays as the learner has it.
  if (!state.lesson) endBreakPower();
  endTurn(); // cue, power and tip are the player's own again
  if (!g) {
    if (state.lesson) { finishLessonShot(); return; }
    if (!state.balls[0].active) place(0, HEAD_SPOT.x, 0);
    syncZone();
    resumeAim();
    return;
  }

  state.phase = 'modal';
  $('callLine').hidden = true;
  const res = g.endShot(buildReport());
  if (res.respot?.length) respot(res.respot);
  if (!state.balls[0].active) placeCueAfterFoul(res);
  state.callPocket = null;
  state.callBall = null;
  state.safeWarned = false;
  $('pushOut').checked = $('safe').checked = false;
  syncMeshes();
  if (g.rackOver || g.winner !== null) $('toast').classList.remove('show'); // it talks about a rack that is over
  else toast(res.message);

  if (g.rackOver) {
    rivalStandsBack();
    if (g.solo === 'qskills' && g.winner !== null && !g.retaken) saveScore(g.total);
    $('winnerText').textContent = g.rackOver.title;
    $('winnerNote').textContent = g.rackOver.text;
    $('winnerBtn').textContent = g.winner !== null ? 'Ván mới' : 'Tiếp tục';
    $('winner').hidden = false;
    refreshMatchUI();
    return;
  }
  if (res.rerack) {
    const { undo } = state;
    dealRack();
    state.undo = undo; // the break itself may still be taken again
    showShotCard();
    return;
  }
  if (g.winner !== null) {
    rivalStandsBack();
    $('winnerNote').textContent = g.ending.text;
    $('winnerBtn').textContent = 'Ván mới';
    $('winnerText').textContent = g.ending.title;
    $('winner').hidden = false;
    refreshMatchUI();
    return;
  }
  if (res.rerackOffer || res.eightOffer) {
    const name = g.players[g.current].name;
    const why = `${res.foul.length ? `Lỗi: ${res.foul.join(', ')}. ` : ''}${res.rerackOffer ? 'Chưa đủ 4 bi chạm băng và không có bi vào lỗ. ' : ''}`;
    const accept = await decide(res.rerackOffer ? 'playOn' : 'keepEight', res.rerackOffer ? 'Phá bi không hợp lệ' : 'Bi 8 vào lỗ khi phá', `${why}${name} chọn:`, res.rerackOffer ? 'Chơi tiếp thế bi này' : 'Đặt lại bi 8 và đánh tiếp', 'Xếp lại và phá lại');
    const self = !accept && res.rerackOffer ? await decide('breakSelf', 'Xếp lại', `${name} chọn người phá:`, 'Tôi phá', 'Người vừa phá') : true;
    if (g.resolveRerack(accept, self).rerack) placeRack(state.matchRack, (Math.random() * 1e9) | 0);
    else if (res.placeOffer) await askPlace(g, res);
  } else if (res.placeOffer) await askPlace(g, res);
  else if (res.handBackOffer) {
    g.resolveHandBack(await decide('takeTable', 'Chưa đủ luật ba bi', `${g.message}`, 'Tôi đánh', 'Trả lượt cho người phá'));
    toast(g.message);
  } else if (res.wrongPocket) {
    g.resolvePushout(await decide('takeShot', 'Bi vào không tính', `${res.why}${g.players[g.current].name}: đánh từ thế bi hiện tại hay trả lượt?`, 'Tôi đánh', 'Trả lượt cho đối thủ'));
  } else if (res.pushOutDone) {
    const take = await decide('takeShot', 'Push-out', `${g.players[g.current].name}: chơi từ thế bi hiện tại hay trả lượt?`, 'Tôi đánh', 'Trả lượt cho đối thủ');
    g.resolvePushout(take);
  }
  if (g.kind === 8) await offerSpot(g);
  resumeAim();
}

function resumeAim() {
  state.phase = 'aim';
  applyClothSpeed();
  if (rivalToPlay()) { state.tipSet = false; state.tipHome = null; state.raise = 0; takeTurns(); return; }
  rivalStandsBack();
  state.watching = false;
  if (state.view === 'cheek' && camera.fov !== 20) { camera.fov = 20; camera.updateProjectionMatrix(); applyCueGhost(); }
  state.resumed = performance.now();
  if (!state.lesson) state.tipSet = false; // chosen for the shot that was just played
  letTipGo(true);
  if (state.game) state.raise = 0; // practising a masse means playing it again and again
  if (state.stance === 'walking' && state.view === 'player') {
    const next = facing(state.balls, state.game?.legalFirst());
    if (next !== null) setAngle(next);
    faceTarget();
  } else if (state.view === 'player') {
    // Stand up and walk round to the next shot, facing a ball that can be played.
    state.stance = 'standing';
    state.pitch = 0;
    state.away = STEP.usual;
    const next = facing(state.balls, state.game?.legalFirst());
    if (next !== null) setAngle(next);
    faceTarget();
    body.walkFrom(poseOf(camera), reducedMotion.matches);
    if (reducedMotion.matches) fadeIn();
  } else if (state.stance === 'down') state.stance = 'standing'; // whoever comes back from another view is not still bent over the old shot
  if (state.view !== 'player') faceTarget(); // the cue turns to it, whatever the picture shows
  syncPlayBar();
  syncMeshes();
  refreshMatchUI();
  state.dirty = true;
}

/** How straight the cue went through, measured on the hand itself. */
function strayText(stray) {
  const mm = Math.abs(stray) * 1000;
  return mm < 0.5 ? 'ra cơ thẳng' : `tay lệch ${stray > 0 ? 'phải' : 'trái'} ${mm.toFixed(1).replace('.', ',')} mm`;
}

/** What just happened, once the balls have stopped: also the only analysis there is without assistance. */
function showShotCard() {
  const { speed, power, byHand, stray, slipped } = state.struck;
  const played = recorder.last();
  if (played && state.struck.cut === undefined) { // worked out now: at the strike it would make the picture stop
    const { info } = predict(played.balls, played.shot, state.horizon);
    state.struck.cut = info.hit ? info.absCut : null;
    state.struck.thrown = info.hit && Math.abs(info.thrown) >= 1 ? throwLabel(info) : null;
  }
  const { cut = null, thrown = null } = state.struck;
  const first = buildReport().firstContact;
  const parts = [`${byHand ? 'Lực tay' : 'Lực'} ${power}/100 (${speed.toFixed(1)} m/s)`];
  if (slipped) parts.push('trượt cơ');
  if (struckTwice(state.events, state.struck.touching)) parts.push('đầu cơ chạm bi cái hai lần (lỗi)');
  if (byHand) parts.push(strayText(stray));
  parts.push(first === null ? 'không chạm bi nào' : `chạm bi ${first}${cut === null ? '' : `, cắt ${cut.toFixed(0)}°`}`);
  if (thrown) parts.push(`ma sát kéo lệch ${thrown}`); // phones hide the analysis panel, and this is why many a good aim misses
  const down = state.events.filter((e) => e.type === 'pocket').map((e) => (e.id === 0 ? 'bi cái rơi lỗ' : `bi ${e.id} vào lỗ`));
  $('shotText').textContent = comma([...parts, ...down.slice(0, 4)].join(' · '));
  $('replay').textContent = 'Xem lại';
  $('replay').hidden = !recorder.last();
  $('replayTop').hidden = true;
  $('retake').hidden = !!state.lesson; // "Thử lại" on the lesson's card does it
  $('shotCard').hidden = false;
}

// ---------- Replay ----------
const REPLAY_RATE = 0.5;
const REPLAY_HOLD = 1; // s on the final position
function startReplay() {
  const record = recorder.last();
  if (!record || (state.phase !== 'aim' && !settled())) return;
  endDrag();
  state.replay = {
    play: createPlayback(record), record, hold: 0, back: state.phase, top: state.replayTop ?? state.view === 'top', resized: false,
    saved: { drops: drops.save(), pos: camera.position.clone(), look: controls.target.clone(), fov: camera.fov, turned: state.turned },
  };
  drops.restore(state.struck.drops);
  state.phase = 'replay';
  $('shotText').textContent = 'Đang xem lại, chậm ½';
  $('replay').textContent = 'Dừng xem lại';
  $('replayTop').hidden = false;
  $('retake').hidden = !!state.lesson;
  $('shotCard').hidden = false;
  disposeGroup(overlay);
  callRing.visible = false;
  controls.enabled = false;
  syncPlayBar();
  syncLessonButtons();
  placeReplayCamera();
  if (reducedMotion.matches) fadeIn();
  audio.strike(record.shot.speed, { miscue: !!record.shot.miscue });
}

/** Behind the cue ball, standing, with the far end of the table in sight. */
function shooterCamera({ balls, shot }) {
  const [c, s] = [Math.cos(shot.angle), Math.sin(shot.angle)];
  const { x, y } = balls[0];
  return { pos: { x: x - 1.25 * c, y: y - 1.25 * s, z: 1.05 }, look: { x: x + 0.55 * c, y: y + 0.55 * s, z: 0 }, fov: 62 };
}

/** Where a replay is watched from: beside the table, close to the shot, or from above with the whole table in sight. */
function placeReplayCamera() {
  const { top, record } = state.replay;
  const own = !!state.replay.film && camera.aspect < 1; // beside the table a tall screen shows mostly floor
  $('replayTop').textContent = top ? 'Nhìn cạnh bàn' : 'Nhìn từ trên';
  $('filmTop').textContent = !top ? 'Nhìn từ trên' : own ? 'Mắt người đánh' : 'Nhìn cạnh bàn';
  const cam = top ? { fov: 42 } : own ? shooterCamera(record) : replayCamera(record, camera.aspect);
  camera.fov = cam.fov;
  layout();
  if (top) { frameView('top'); return; }
  camera.position.set(cam.pos.x, cam.pos.z, -cam.pos.y);
  camera.lookAt(cam.look.x, cam.look.z, -cam.look.y);
}

function toggleReplayTop() {
  if (!state.replay) return;
  if (state.replay.film) filmTop = !state.replay.top; else state.replayTop = !state.replay.top;
  state.replay.top = !state.replay.top;
  placeReplayCamera();
}

function runReplay(dt) {
  const r = state.replay;
  if (r.film) { runFilm(dt); return; }
  runDrops(dt * REPLAY_RATE);
  const events = r.play.step(dt * REPLAY_RATE, keepPlaces);
  drops.take(events);
  hearBalls(events, r.play.balls, r.play.simTime, REPLAY_RATE);
  syncMeshes(dt * REPLAY_RATE, r.play.share);
  if (r.play.done && (r.hold += dt) > REPLAY_HOLD) stopReplay();
}

/** Forget the replay and show the live table again; the caller decides what comes next. */
function endReplay() {
  if (!state.replay) return;
  const { saved, back, film } = state.replay;
  if (film) clearFilm();
  state.replay = null;
  drops.restore(saved.drops);
  state.phase = back;
  audio.stopAll();
  audio.rolling(0);
  camera.position.copy(saved.pos);
  controls.target.copy(saved.look);
  camera.fov = saved.fov;
  camera.updateProjectionMatrix();
  controls.enabled = orbits();
  turnNames(saved.turned);
}

function stopReplay() {
  if (state.replay.film) { closeFilm(); return; }
  const { resized } = state.replay;
  endReplay();
  syncMeshes();
  showShotCard();
  applyClothSpeed(); // the settings stay within reach during a replay; a new cloth takes the old shot and its card away
  syncPlayBar();
  syncLessonButtons();
  layout();
  if (resized && orbits()) frameView(state.view); // the phone was turned meanwhile
  state.dirty = true;
}

// ---------- Lesson ----------
function drawGoalMarks(goal) {
  disposeGroup(goalMarks);
  if (!goal) return;
  for (const want of goal.pot || []) {
    if (want.pocket == null) continue;
    const p = POCKETS[want.pocket];
    const ring = ribbon(arcPoints(p.x, p.y, 0.075, 0, Math.PI * 2, 48), { width: 0.009, color: '#f2c14e', y: 0.0065 });
    ring.material.depthTest = false; // the rails and pocket liner would hide most of it
    goalMarks.add(ring);
  }
  if (goal.cueZone) {
    const z = goal.cueZone;
    goalMarks.add(ribbon(arcPoints(z.x, z.y, z.r, 0, Math.PI * 2, 72), { width: 0.005, color: '#6fd3ff', dash: 0.02, y: 0.0032 }));
  }
}

function renderLesson() {
  const sc = state.scenario;
  const on = !!state.lesson;
  $('lesson').hidden = !on;
  document.body.classList.toggle('drill', on && !!sc.goal.safety);
  drawGoalMarks(on ? sc.goal : null);
  disposeGroup(sightMarks);
  if (!on) return;
  // Scenario text is untrusted (share links): text nodes only, never markup.
  $('lessonTitle').textContent = sc.title || 'Bài tập';
  $('lessonPrompt').textContent = sc.prompt;
  // Opened full screen from a lesson page (phones do this): offer the way back. Embedded, the page is already there.
  const back = $('lessonBack');
  const d = state.drill;
  back.hidden = (!sc.id && !d) || document.body.classList.contains('embed');
  back.textContent = d ? '← Các bài chạy đạn' : '← Về bài học';
  if (d) back.href = `${DRILLS_PAGE}#${sc.id}`; else if (sc.id) back.href = `/bai-hoc/?id=${encodeURIComponent(sc.id)}`;
  renderDrill();
  renderLessonResult(null);
  syncLessonButtons();
}

/** What a safety exercise has beside a lesson: its place in the list, the best result so far, a tip on request. */
function renderDrill() {
  const d = state.drill;
  $('drillBar').hidden = !d;
  $('drillTip').hidden = true;
  $('lessonTip').setAttribute('aria-expanded', 'false');
  if (!d) return;
  const now = d.list[d.i];
  const best = readDrills().best[now.id];
  $('drillWhere').textContent = `${now.groupTitle} · ${d.i + 1}/${d.list.length} · ${now.levelLabel}`;
  $('drillBest').textContent = best ? gradeLabel(best) : '';
  $('drillBest').className = best ?? '';
  $('drillPrev').disabled = d.i === 0;
  $('drillNext').disabled = d.i === d.list.length - 1;
  $('drillTip').textContent = now.tip;
}

function openDrill(i) {
  const d = state.drill;
  if (!d?.list[i]) return;
  d.i = i;
  const sc = drillScenario(d.list[i]);
  applyScenario(sc, { keepView: true });
  history.replaceState(null, '', `?drill=${encodeURIComponent(sc.id)}`); // a reload, or the way back, finds this one
}
for (const [id, step] of [['drillPrev', -1], ['drillNext', 1], ['lessonNext', 1]]) $(id).addEventListener('click', () => openDrill(state.drill.i + step));
$('lessonTip').addEventListener('click', () => {
  $('drillTip').hidden = !$('drillTip').hidden;
  $('lessonTip').setAttribute('aria-expanded', String(!$('drillTip').hidden));
});

/** Straight ways to the balls the next player has to hit: green where one is open, red up to the ball that blocks it. */
function drawSight(balls, leave) {
  disposeGroup(sightMarks);
  if (!leave) return;
  const shown = [...leave.targets].sort((p, q) => q.seen - p.seen || p.d - q.d).slice(0, 3);
  const cue = balls.find((b) => b.id === 0);
  for (const t of shown) for (const { to, free } of sightLines(balls, t.id)) {
    sightMarks.add(ribbon([[cue.x, cue.y], [to.x, to.y]], { width: 0.009, color: free ? '#6be3a0' : '#ff6b6b', y: 0.005 }));
  }
}

function shotText(s) {
  const pct = (v) => Math.round(Math.abs(v / TIP_LIMIT) * 100);
  const tip = [];
  if (Math.abs(s.b) >= 0.01) tip.push(`${s.b > 0 ? 'cule' : 'trô'} ${pct(s.b)}%`);
  if (Math.abs(s.a) >= 0.01) tip.push(`phê ${s.a > 0 ? 'phải' : 'trái'} ${pct(s.a)}%`);
  return comma(`Hướng cơ ${s.angle.toFixed(2)}°`) + ` · Lực ${s.power}% · Điểm chạm: ${tip.join(', ') || 'giữa bi'}`;
}

const HEADING = /^(Đui|Khó|Còn dễ|Lỗi): /; // of a safety's result: it stands over the list already
function renderLessonResult(res) {
  $('lessonResult').hidden = !res;
  if (!res) return;
  const demo = state.lesson.demo;
  const v = $('lessonVerdict');
  v.textContent = demo ? 'Cú mẫu' : res.level ? gradeLabel(res.level) : res.pass ? 'Đạt' : 'Chưa đạt';
  v.className = demo ? '' : res.level === 'dui' ? 'best' : res.pass ? 'ok' : 'bad';
  $('lessonChecks').replaceChildren(...res.checks.map((c) => {
    const li = document.createElement('li');
    li.className = c.ok ? 'ok' : 'bad';
    li.textContent = `${c.ok ? '✓' : '✗'} ${res.level ? c.text.replace(HEADING, '').replace(/^./u, (l) => l.toUpperCase()) : c.text}`;
    return li;
  }));
  $('lessonNote').textContent = demo ? shotText(state.scenario.demo) : '';
}

function syncLessonButtons() {
  if (!state.lesson) return;
  const aiming = state.phase === 'aim' || state.phase === 'charge';
  const done = state.phase === 'modal';
  syncPlayBar(); // the shoot button is on the bar
  const film = !!state.scenario.goal.safety;
  const passed = done && film && !$('lessonVerdict').classList.contains('bad') && state.drill && state.drill.i < state.drill.list.length - 1;
  $('lessonRetry').hidden = !done;
  $('lessonRetry').textContent = film ? 'Đánh lại' : 'Thử lại';
  $('lessonRetry').classList.toggle('primary', !passed);
  $('lessonNext').hidden = !passed;
  $('lessonTip').hidden = !state.drill || done;
  $('lessonDemo').textContent = film ? 'Xem video' : 'Xem cú mẫu';
  $('lessonDemo').hidden = !state.scenario.demo;
  $('lessonDemo').disabled = !aiming && !done;
  $('lessonRetry').disabled = state.phase === 'replay';
}

const startBalls = () => state.scenario.balls.map((b) => createBall(b.id, b.x, b.y));
// A lesson is one graded shot. The balls stay where they stopped so the result can be read off the table.
function finishLessonShot() {
  state.phase = 'modal';
  const result = evaluateGoal(state.scenario.goal, state.events, state.balls, startBalls());
  drawSight(state.balls, result.leave);
  renderLessonResult(result);
  syncLessonButtons();
  // Watching the model shot is not passing the lesson.
  if (state.drill) { if (result.pass) saveDrill(state.scenario.id, result.level); renderDrill(); syncLessonButtons(); } else if (result.pass && !result.level && !state.lesson.demo && state.scenario.id) markPassed(state.scenario.id);
}

function retryLesson() {
  const ls = state.lesson;
  if (!ls || state.phase !== 'modal') return;
  // After a demo the learner gets their own settings back, to adjust them rather than start over.
  if (ls.saved) Object.assign(state, ls.saved);
  ls.saved = null;
  ls.demo = false;
  placeScenarioBalls();
  renderLessonResult(null);
  disposeGroup(sightMarks);
  afterSetup();
  syncLessonButtons();
}

function playDemo() {
  const ls = state.lesson;
  const sc = state.scenario;
  if (!ls || !sc.demo || (state.phase !== 'aim' && state.phase !== 'modal')) return;
  if (!ls.saved) ls.saved = { shot: { ...state.shot }, jump: state.jump, elev: state.elev, breakPower: state.breakPower, raise: state.raise };
  ls.demo = true;
  placeScenarioBalls();
  loadShot(sc.demo);
  renderLessonResult(null);
  afterSetup();
  shoot();
}

$('lessonRetry').addEventListener('click', retryLesson);
$('lessonDemo').addEventListener('click', () => (state.scenario.goal.safety ? openFilm() : playDemo()));

// ---------- The model shot of a safety, as a film ----------
const FILM_LEAD = 1.5; // s of aim and stroke before the hit
const FILM_RATES = [1, 0.5, 0.25];
let filmTop = true; // from above the ways of both balls are plain; the player's choice stays for the next film
let filmRate = 0;
const AIM_STATE = ['shot', 'cue', 'elev', 'breakPower', 'raise', 'tipHome', 'tipSet'];

function openFilm() {
  const sc = state.scenario;
  if (!state.lesson || !sc.demo || (state.phase !== 'aim' && state.phase !== 'modal')) return;
  endDrag();
  if (state.dirty) refreshAim();
  audio.stopAll();
  const mine = Object.fromEntries(AIM_STATE.map((k) => [k, state[k]]));
  placeScenarioBalls();
  loadShot(sc.demo);
  drops.clear();
  body.setUp(playerInput()); // the cue lies as it would for this shot, and that is what the engine is given
  const speed = powerToSpeed(state.shot.power);
  const shot = shotNow(speed);
  const start = cloneBalls(state.balls);
  const play = createFilm({ balls: start, shot });
  const line = body.timeline(speed, body.pull(speed, state.shot.power / 100));
  const ways = [...play.paths].filter(([id]) => id === 0 || id === play.hit?.id || play.paths.has(id)).map(([id, path]) => {
    const way = ribbon(path, { width: id === 0 ? 0.008 : 0.006, color: id === 0 ? '#ffffff' : id === play.hit?.id ? '#f2c14e' : '#ff9a56', times: path.map((p) => p[2]) });
    filmMarks.add(way);
    return way;
  });
  disposeGroup(overlay);
  disposeGroup(sightMarks);
  $('cutLabel').hidden = true;
  const verdict = evaluateGoal(sc.goal, play.all, play.final, start);
  state.replay = {
    play, record: { balls: start, shot, final: play.final }, hold: 0, back: 'aim', top: filmTop, resized: false,
    film: { t: -FILM_LEAD, playing: true, line, ways, mine, start, verdict, intro: play.hit ? `Ngắm ${hitText(play.hit)}` : 'Ngắm' },
    saved: { drops: drops.save(), pos: camera.position.clone(), look: controls.target.clone(), fov: camera.fov, turned: state.turned },
  };
  state.phase = 'replay';
  controls.enabled = false;
  $('film').hidden = false;
  $('lesson').hidden = true;
  document.body.classList.add('film');
  $('filmTitle').textContent = sc.title;
  $('filmShot').textContent = shotText(sc.demo).split(' · ').slice(1).join(' · ');
  drawTipDot($('filmTip'), sc.demo);
  $('filmSeek').min = -FILM_LEAD;
  $('filmSeek').max = play.duration;
  keepPlaces(play.balls);
  syncMeshes();
  syncPlayBar();
  syncLessonButtons();
  syncFilm();
  placeReplayCamera();
}

function runFilm(dt) {
  const r = state.replay;
  const { film: f, play } = r;
  const rate = FILM_RATES[filmRate];
  const was = f.t;
  if (f.playing) {
    f.t += dt * rate;
    const ran = Math.min(f.t, f.t - Math.max(was, 0));
    if (f.t > 0) {
      if (was <= 0) audio.strike(r.record.shot.speed, {});
      const events = play.step(Math.max(0, ran), keepPlaces);
      drops.take(events);
      hearBalls(events, play.balls, play.simTime, rate);
      syncMeshes(Math.max(0, ran), play.share);
      if (play.done) { f.t = play.duration; f.playing = false; audio.rolling(0); }
    }
    runDrops(dt * rate);
  }
  const { line } = f;
  const at = line.contactAt + f.t;
  if (at < 0) body.settle(dt, line.offsetAt(0)); else body.setOffset(line.offsetAt(at));
  syncFilm();
}

function syncFilm() {
  const { film: f, play } = state.replay;
  const over = play.done && f.t >= play.duration;
  for (const way of f.ways) way.geometry.setDrawRange(0, 6 * way.userData.times.filter((t) => t <= f.t).length);
  const say = over ? f.verdict.checks.at(-1).text : f.t < 0 ? f.intro : captionAt(play.story, f.t) ?? f.intro;
  if ($('filmSay').textContent !== say) $('filmSay').textContent = say;
  $('filmSay').classList.toggle('best', over && f.verdict.level === 'dui');
  if (over !== f.told) { f.told = over; if (over) drawSight(play.final, f.verdict.leave); else disposeGroup(sightMarks); }
  if (document.activeElement !== $('filmSeek') || f.playing) $('filmSeek').value = f.t;
  $('filmPlay').textContent = f.playing ? 'Dừng' : over ? 'Xem lại' : 'Chạy';
  $('filmRate').textContent = ['1×', '½×', '¼×'][filmRate];
}

function toggleFilm() {
  const { film: f, play } = state.replay;
  if (f.playing) audio.rolling(0);
  else if (play.done) windFilm(-FILM_LEAD);
  f.playing = !f.playing;
  syncFilm();
}

function windFilm(t) {
  const { film: f, play, saved } = state.replay;
  f.t = Math.max(-FILM_LEAD, Math.min(play.duration, t));
  play.seek(f.t);
  drops.restore(saved.drops);
  audio.stopAll();
  audio.rolling(0);
  keepPlaces(play.balls);
  syncMeshes();
  if (f.t >= play.duration) f.playing = false;
  syncFilm();
}

/** Everything of the film goes, and the player has their own shot back. The caller sets the table. */
function clearFilm() {
  Object.assign(state, state.replay.film.mine);
  disposeGroup(filmMarks);
  disposeGroup(sightMarks);
  $('film').hidden = true;
  $('lesson').hidden = false;
  document.body.classList.remove('film');
}

function closeFilm() {
  const { resized } = state.replay;
  endReplay();
  placeScenarioBalls();
  renderLessonResult(null);
  afterSetup();
  syncLessonButtons();
  layout();
  if (orbits() && (resized || state.view === 'top')) frameView(state.view);
}
$('filmPlay').addEventListener('click', toggleFilm);
$('filmRate').addEventListener('click', () => { filmRate = (filmRate + 1) % FILM_RATES.length; syncFilm(); });
$('filmTop').addEventListener('click', toggleReplayTop);
$('filmClose').addEventListener('click', closeFilm);
$('filmSeek').addEventListener('input', () => { state.replay.film.playing = false; windFilm(Number($('filmSeek').value)); });

/** Where the tip meets the cue ball, seen from behind it. */
function drawTipDot(canvas, { a, b }) {
  const px = canvas.width;
  const g = canvas.getContext('2d');
  const r = px / 2 - 2;
  g.clearRect(0, 0, px, px);
  g.beginPath(); g.arc(px / 2, px / 2, r, 0, 2 * Math.PI); g.fillStyle = '#f4f1e8'; g.fill();
  g.strokeStyle = 'rgba(0, 0, 0, .25)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(px / 2, 4); g.lineTo(px / 2, px - 4); g.moveTo(4, px / 2); g.lineTo(px - 4, px / 2); g.stroke();
  g.beginPath(); g.arc(px / 2 + a * r, px / 2 - b * r, px * 0.1, 0, 2 * Math.PI); g.fillStyle = '#d64532'; g.fill();
}

// ---------- Share / load ----------
async function shareTable() {
  if (state.phase !== 'aim' || !allowed('share')) return;
  let sc;
  try {
    sc = scenarioFromState(state.balls, { ...state.shot, ...shownTip() }, state.jump, state.elev, state.breakPower, state.raise);
  } catch (err) {
    toast(err.message);
    return;
  }
  const url = new URL('/gia-lap/', document.baseURI); // baseURI also resolves inside a srcdoc frame
  url.searchParams.set('s', encodeScenario(sc));
  try {
    await navigator.clipboard.writeText(url.href);
    toast('Đã copy link thế bi');
  } catch {
    // No clipboard on plain http or inside some iframes: let the user copy it by hand.
    $('shareUrl').value = url.href;
    $('shareBox').showModal();
    $('shareUrl').select();
  }
}
$('share').addEventListener('click', shareTable);

const LESSON_TIMEOUT = 8000;
/**
 * A lesson the catalogue marks as locked for this visitor is not requested at all. If the catalogue itself cannot
 * be read the lesson is allowed: this check is presentation, not protection (see site/access.js).
 */
async function lessonLocked(id) {
  let lessons;
  try {
    lessons = await loadCatalog();
  } catch {
    return false;
  }
  const entry = lessons.find((l) => l.id === id);
  return !!entry && !canOpenLesson(entry);
}

async function fetchLesson(id) {
  if (!LESSON_ID.test(id)) throw new Error('Mã bài học không hợp lệ');
  if (await lessonLocked(id)) throw new Error('Bài này thuộc gói Pro');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LESSON_TIMEOUT);
  let raw;
  try {
    const res = await fetch(new URL(`../lessons/${id}.json`, import.meta.url), { signal: ctl.signal });
    if (!res.ok) throw new Error(res.status === 404 ? 'missing' : 'failed');
    // The server answers unknown paths with index.html (status 200), so a missing lesson only shows up here.
    raw = await res.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Tải bài học quá lâu, hãy thử lại');
    throw new Error(err.message === 'missing' || err instanceof SyntaxError ? 'Không tìm thấy bài học' : 'Chưa tải được bài học. Kiểm tra mạng rồi thử lại');
  } finally {
    clearTimeout(timer);
  }
  return validateScenario(raw);
}

/** Scenario named by the page URL, or null (with a toast) when it cannot be loaded. */
async function scenarioFromUrl(query) {
  try {
    if (query.has('s')) return decodeScenario(query.get('s'));
    if (query.has('drill')) {
      const list = await loadDrills();
      const i = findDrill(list, query.get('drill'));
      state.drill = { list, i };
      return drillScenario(list[i]);
    }
    return await fetchLesson(query.get('lesson'));
  } catch (err) {
    if (query.has('lesson') || query.has('drill')) window.__load?.fail('lesson', `${err.message}.`); else toast(err.message, 6000);
    return null;
  }
}

const SIM_DT = 1 / 480;
let acc = 0;
function runSimulation(dt) {
  const rate = state.slowmo && !(state.turn && settings.rivalFast) ? 0.25 : 1;
  const heard = state.events.length;
  runDrops(dt * rate);
  let still = !isMoving(state.balls);
  if (!still) {
    acc += dt * rate;
    for (let steps = 0; acc >= SIM_DT && steps < 80; steps++) {
      const seen = state.events.length;
      keepPlaces(state.balls);
      stepWorld(state.balls, SIM_DT, state.events, state.simT);
      state.watch.step(state.balls, state.events.slice(seen));
      state.simT += SIM_DT;
      acc -= SIM_DT;
    }
    still = !isMoving(state.balls);
  }
  const events = state.events.slice(heard);
  drops.take(events);
  syncMeshes(dt * rate, still ? 1 : acc / SIM_DT);
  hearBalls(events, state.balls, state.simT, rate);
  if (still && !drops.falling) finishShot(); // not before the last one is down: it may be put back on the table
}

function runDrops(dt) {
  for (const k of drops.step(dt)) audio.knock(k.speed, k.x, k.y);
}

function hearBalls(events, balls, simTime, rate) {
  audio.schedule(events, { simTime, rate }); // also without events: it keeps the clocks together
  audio.rolling(balls.reduce((sum, b) => sum + (b.active ? Math.hypot(b.vx, b.vy) : 0), 0));
}

// ---------- Main loop ----------
const playerInput = () => ({ balls: state.balls, shot: state.shot, kind: state.cue, jumpElev: state.elev, raise: state.raise, freeTip: freeTip(), settings });

function refreshAim() {
  letTipGo();
  body.setUp(playerInput());
  // At "Thật" nothing of the prediction is shown or told, so it is not worked out either
  state.pending = state.lines === 'off' ? null : predict(state.balls, shotNow(powerToSpeed(state.shot.power)), state.horizon);
  syncRaise();
  syncTip(); // it goes with the way the cue lies and with what the ball runs into
  if (state.pending) {
    drawOverlay(state.pending);
    renderHud(state.pending.info);
  }
  syncBreakPower(); // the cue ball may have been dragged out of the kitchen
  updateCallUI();
  syncPlayBar(); // the hint depends on the bridge
  state.dirty = false;
}

function advanceShot(dt) {
  if (state.phase === 'rival') runTurn(dt);
  else if (state.phase === 'aim') {
    if (state.dirty) refreshAim();
    body.settle(dt);
  } else if (state.phase === 'grip') body.settle(dt, stroke.pull, 45); // smooths over a pointer slower than the screen
  else if (state.phase === 'charge') runCharge(dt);
  else if (state.phase === 'swing') {
    const w = state.swing;
    w.t += dt;
    if (w.t < 0) body.settle(dt, w.line.offsetAt(0));
    else body.setOffset(w.line.offsetAt(Math.min(w.t, w.line.contactAt)));
    if (w.t >= w.line.contactAt) contact(w.speed, false, (t) => w.line.offsetAt(w.line.contactAt + t));
  } else if (state.phase === 'run') {
    const k = state.struck;
    k.t += dt;
    body.setOffset(k.follow(k.t));
    body.watch(state.balls);
    if (state.turn) {
      figure.halt(dt);
      if (body.lifted || k.t > UP_AGAIN) figure.bend(figure.down - dt / BEND_DOWN);
    }
    runSimulation(dt);
  } else if (state.phase === 'replay') runReplay(dt);
}

const UP_AGAIN = 1.3; // s the computer stays down on its shot
const CUE_LINGER = 0.6; // s the cue stays in sight after contact when seen from outside
function cueShown() {
  if (state.replay) return !!state.replay.film && state.replay.film.t < CUE_LINGER;
  if (state.turn) return !body.lifted;
  if (drag?.kind === 'ball') return false; // the hand is on the ball
  if (state.view === 'cheek') return false; // the cue would pass through the eye
  if (state.view === 'player' && state.stance === 'walking') return false; // it goes along with the player
  if (state.view === 'player' && state.stance === 'standing' && body.carriesCue && state.phase === 'aim') return false; // likewise
  if (state.phase === 'run') return state.view === 'player' ? state.stance === 'down' : state.struck.t < CUE_LINGER;
  return state.phase === 'aim' || shotLocked();
}

const held = (code) => (keys.has(code) ? 1 : 0);
/** The sliders show where the head really is, which a steep cue may keep higher or further off than the player asked for. */
function syncHead() {
  const { crouch, reach } = settings;
  for (const [id, at] of [['eyeMini', Math.max(crouch, body.crouchLimit(reach))], ['step', distanceNow()]]) {
    const now = Number(at.toFixed(2));
    if (Number($(id).value) !== now) $(id).value = now;
  }
  const high = `${Math.round(body.eyeHeight(crouch, reach) * 100)} cm`;
  if ($('eyeMiniOut').textContent !== high) $('eyeMiniOut').textContent = high;
}

function moveCamera(dt) {
  if (state.phase === 'replay') return;
  if (state.phase === 'aim') {
    const rate = state.view === 'player' ? (state.stance === 'down' ? 0.12 : 0.9) : 0.35; // rad/s
    const turn = held('KeyA') - held('KeyD');
    if (turn && !(state.view === 'player' && state.stance === 'walking')) setAngle(state.shot.angle + turn * rate * dt);
  }
  if (state.watching && watchesTurn()) { body.look(dt, { stance: 'watching', still: reducedMotion.matches, crouch: settings.crouch, away: state.away, reach: settings.reach }); return; }
  const away = held('KeyS') - held('KeyW'); // W brings the eye closer in every view, S takes it away
  if (state.view === 'player') {
    if (state.stance === 'walking') body.roam.walk(dt, held('KeyD') - held('KeyA'), -away);
    else if (away) stepBy(away * dt, STEP_PACE);
    body.look(dt, { stance: state.stance, fov: settings.fov, pitch: state.pitch, crouch: settings.crouch, away: state.away, reach: settings.reach, frozen: drag?.kind === 'ball' && !drag.rising, still: reducedMotion.matches });
    syncHead();
    if (drag?.rising) { camera.updateMatrixWorld(); keepGrasp(); drag.rising = body.walking; }
  } else if (state.view === 'cheek') {
    if (drag?.kind === 'ball') return; // the eye would run after the ball it is moving
    const cc = state.cheekCam;
    cc.dist = Math.max(0.3, Math.min(1.4, cc.dist + away * dt * 0.4));
    updateCheekCamera(dt);
  } else {
    if (away) camera.position.sub(controls.target).multiplyScalar(1 + away * dt * 0.8).add(controls.target); // update() keeps it within reach
    controls.update();
    if (state.view === 'top') keepTableInSight();
  }
}

const _dir = new THREE.Vector3();
let last = null; // ms, the screen's own time of the last frame: steadier than reading a clock when the callback runs
let drawnAt = null; // the last frame that was really drawn
function tick(now) {
  requestAnimationFrame(tick);
  const elapsed = last === null ? 0 : Math.max(0, now - last);
  last = now;
  const draw = frame(Math.min(elapsed / 1000, 0.05), now);
  if (!draw) { drawnAt = null; return; }
  // Only frames that follow on a drawn one tell how long drawing takes; a hidden page is slowed down on purpose
  if (settings.quality === 'auto' && !document.hidden && drawnAt !== null) watchQuality(now - drawnAt);
  drawnAt = now;
}

const LINGER = 900; // ms the picture is kept up after the last thing that happened: hand, sleeve and camera ease out in that time
let awake = 0; // ms, until when to draw whatever happens
/** Something changed that may show. */
const wake = () => { awake = performance.now() + LINGER; };
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'keyup', 'input', 'change', 'click', 'resize', 'focus', 'pageshow']) addEventListener(type, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', wake);
renderer.domElement.addEventListener('webglcontextrestored', wake);
const _seen = new THREE.Matrix4();
/** A player who sits and thinks looks at a still picture: drawing it again 60 times a second only warms the phone. */
function showsNews(now) {
  const still = state.phase === 'aim' || state.phase === 'modal' || (state.replay?.film && !state.replay.film.playing);
  if (!still || state.dirty || drops.moving || drag || keys.size || body.walking || figureMoves()) wake();
  const moved = !_seen.equals(camera.matrixWorld);
  _seen.copy(camera.matrixWorld);
  return moved || now === undefined || now < awake;
}

/** One step of everything. @returns whether it was drawn; without the time it always is */
function frame(dt, now) {
  const news = showsNews(now);
  if (state.turn && settings.rivalFast) dt *= FAST;
  if (state.phase !== 'run' && state.phase !== 'replay' && drops.moving) { runDrops(dt); syncMeshes(dt); }
  advanceShot(dt);
  moveCamera(dt);
  body.draw(dt, { ownEyes: (state.view === 'player' && !state.turn && !state.replay) || (!!state.turn && !seenFromAbove() && figure.down > HAND_DOWN), cueShown: cueShown() });
  drawFigure(dt);
  table.update(drawn, cues);
  camera.getWorldDirection(_dir);
  audio.setListener(camera.position.x, -camera.position.z, _dir.x, -_dir.z);

  const g = state.game;
  const t = state.phase === 'aim' && !g?.isBreak && state.view !== 'cheek' && drag?.kind !== 'ball' ? targetBall() : null;
  targetRing.visible = !!t?.active;
  if (t) targetRing.position.set(t.x, 0.004, -t.y);
  showZone(state.phase === 'aim' && (!g || g.ballInHand) ? cueZone() : 'table');
  // The pendant lamp hangs between a high camera and the table: hide it then.
  const lampVisible = camera.position.y < room.lampY - 0.1;
  for (const m of room.lampParts) m.visible = lampVisible;
  updateCutLabel();
  camera.updateMatrixWorld();
  updateBallTags();
  if (!news && _seen.equals(camera.matrixWorld)) return false;
  renderer.render(scene, camera);
  return true;
}

addEventListener('resize', () => { resize(); drawTipPad(); });
setPanel(false);
syncSettings();
setPreset('cut30', 1);
resize();
setView('persp');
recallMenu();
syncMenu();
const query = new URLSearchParams(location.search);
if (query.has('rival')) { menuForm.elements.mode.value = 'rival'; syncMenu(); } // from the front page: the menu is open at the computer's levels
// Inside a lesson page the page owns navigation; the simulator hides its own menu and home link.
if (query.has('embed')) document.body.classList.add('embed');
let opened = true; // false: there is nothing to show behind the loading screen, which says why
let scenarioReady = null;
if (['s', 'lesson', 'drill'].some((k) => query.has(k))) scenarioReady = scenarioFromUrl(query).then((sc) => { if (sc) applyScenario(sc); else opened = query.has('s'); });
else if (Object.hasOwn(KINDS, query.get('match'))) startMatch({ kind: query.get('match'), race: 5, names: ['Người chơi 1', 'Người chơi 2'] });
if (!scenarioReady) setView('player');

// The loading screen stays until the table, the hand and the lesson are all there and the shaders are compiled (side by
// side where the browser can), so nothing half-built shows.
const atMost = (ms, work) => Promise.race([work, new Promise((done) => { setTimeout(done, ms); })]);
const ready = Promise.all([atMost(12000, handReady), scenarioReady])
  .then(() => atMost(6000, renderer.compileAsync(scene, camera).catch(() => {})));
ready.then(() => {
  if (!opened) return;
  wake();
  requestAnimationFrame(tick);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (window.__load?.done() === false) return;
    $('boot').remove();
    if (![...query.keys()].some((k) => ['s', 'lesson', 'drill', 'match', 'nomenu', 'embed'].includes(k)) && state.phase === 'aim') $('menu').showModal();
  }));
  // The first break would otherwise be the first time the contact code runs, and slow for that reason alone
  (globalThis.requestIdleCallback ?? setTimeout)(() => {
    const rack = buildRack('15', 1).map((b) => createBall(b.id, b.x, b.y));
    for (let i = 0; i < 2; i++) predict([createBall(0, BREAK_SPOT.x, 0), ...rack], { angle: 0, speed: 9, a: 0, b: 0 }, 0.6);
  });
});

// Full screen, where the browser has it (an iPhone does not: there it goes on the home screen instead)
if (document.fullscreenEnabled) {
  $('fullBtn').hidden = false;
  $('fullBtn').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
}

// Test / debugging hook.
window.__billiards = { frame, bend, startCharge, releaseCharge, cancelCharge, keys, settings, changeSetting, changeStance, startReplay, stopReplay, retakeShot, toggleTop, toggleReplayTop, body, recorder, audio, applyTier, renderer, scene, applyScenario, retryLesson, playDemo, openFilm, closeFilm, windFilm, toggleFilm, openDrill, shareTable, setShow, applyThickness, applyPocket, cheekAt, setCheek, state, setPreset, startMatch, startSolo, takeCue, shoot, setTip, setView, setLines, figure, thinker, camera, controls, POCKETS, RACK_KINDS, groupOf };

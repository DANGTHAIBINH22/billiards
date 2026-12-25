// The four bridges as recipes. Heights H are of the shaft's axis above the surface the hand rests on (cloth or rail top).
// `low` and `high` are the flattest and the most arched hand; the solver finds how far between them each H needs.
const rest = (splay, flex) => ({ splay, flex, rest: true });
const free = (splay, flex) => ({ splay, flex, rest: false });
const deg = Math.PI / 180;

export const RECIPES = {
  // Thumb and index knuckle make a V; index, middle, ring and little fingers fan out on the cloth.
  open: {
    heights: [0.027, 0.0295, 0.032, 0.034, 0.038, 0.043, 0.047, 0.054, 0.062], bind: 6, elevs: [2, 5, 9, 12, 14, 16, 25].map((e) => e * deg), bindElev: 0, tipDist: 0.21, slide: 0.010,
    // For heights under `flatBelow` the hand goes from here to `low`: pressed down, turned a little inwards, the shaft close
    // to the thumb. Found by searching for the lowest groove that still holds the shaft on both sides.
    flatBelow: 0.0325,
    flat: {
      yaw: -11, pitch: 3.4, roll: 2, wrist: [-0.085, 0.0734, 0.0257], arm: { yaw: -19, pitch: 8 },
      fingers: { index: rest(2, [10, 10, 6]), middle: rest(11, [10, 12, 7]), ring: rest(22, [10, 12, 7]), pinky: rest(36, [10, 10, 6]) },
      thumb: { rot: [-41.9, 13.8, 0], flex: [0, -9.2, -31.2], side: [0, 17.8, 5.4] },
    },
    low: {
      yaw: -4, pitch: 1, roll: -2, wrist: [-0.085, 0.040, 0.0185], arm: { yaw: -19, pitch: 8 },
      fingers: { index: rest(2, [10, 10, 6]), middle: rest(11, [10, 12, 7]), ring: rest(22, [10, 12, 7]), pinky: rest(36, [10, 10, 6]) },
      thumb: { rot: [-38, 4, 0], flex: [0, -10, -18], side: [0, 20, 12] },
    },
    high: {
      yaw: -4, pitch: 27, roll: -5, wrist: [-0.085, 0.040, 0.024], arm: { yaw: -19, pitch: 10 },
      fingers: { index: rest(-1, [40, 36, 16]), middle: rest(8, [40, 38, 18]), ring: rest(19, [40, 38, 18]), pinky: rest(33, [40, 30, 14]) },
      thumb: { rot: [-36, 16, 0], flex: [0, -14, -22], side: [0, 20, 12] },
    },
  },
  // The shaft lies on the middle finger and thumb; the index wraps over it.
  // How low it can hold the shaft changes quickly with the slope, hence the close rows: the cue is played as it lies.
  closed: {
    heights: [0.050, 0.052, 0.054, 0.056, 0.058, 0.066], bind: 1, elevs: [2, 4, 5, 6, 7, 9, 11, 14].map((e) => e * deg), bindElev: 0, tipDist: 0.20, slide: 0.008,
    loop: { pinch: true, strained: -22, lift: [-62, 30], curl: [[12, 6], [112, 84]] },
    low: {
      yaw: -42, pitch: 3, roll: 6, wrist: [-0.060, 0.098, 0.0185], arm: { yaw: -22, pitch: 8 },
      fingers: { index: free(-24, [0, 80, 60]), middle: rest(5, [10, 12, 8]), ring: rest(20, [10, 12, 8]), pinky: rest(34, [10, 10, 6]) },
      thumb: { rot: [-4, 4, 0], flex: [0, -4, 2], side: [0, 0, 0] },
    },
    high: {
      yaw: -42, pitch: 27, roll: 6, wrist: [-0.060, 0.098, 0.024], arm: { yaw: -22, pitch: 10 },
      fingers: { index: free(-24, [0, 80, 60]), middle: rest(5, [40, 40, 18]), ring: rest(20, [40, 38, 18]), pinky: rest(34, [40, 30, 14]) },
      thumb: { rot: [-4, 18, 0], flex: [0, -2, 6], side: [0, 0, 0] },
    },
  },
  // Hand flat on the rail, the shaft sliding on the wood between the tucked thumb and an index hooked over it.
  rail: {
    heights: [0.010, 0.014, 0.019, 0.025], bind: 1, elevs: [2 * deg, 6 * deg, 11 * deg, 18 * deg], bindElev: 1, tipDist: 0.17, slide: 0.006, side: 0.05,
    loop: { strained: -50, lift: [-62, 40], curl: [[12, 6], [112, 84]] },
    low: {
      yaw: -20, pitch: 2, roll: 2, wrist: [-0.090, 0.110, 0.0185], arm: { yaw: -20, pitch: 6 },
      fingers: { index: free(-22, [0, 70, 50]), middle: rest(12, [10, 14, 8]), ring: rest(20, [10, 14, 8]), pinky: rest(32, [10, 10, 6]) },
      thumb: { rot: [8, 3, 0], flex: [0, 0, 0], side: [0, 0, 0] },
    },
  },
  // Fingertips planted, wrist in the air: over an obstructing ball, close to a cushion, or with the butt raised.
  raised: {
    heights: [0.062, 0.071, 0.082, 0.094, 0.107, 0.120], bind: 1, elevs: [6 * deg, 16 * deg, 22 * deg, 28 * deg, 34 * deg, 40 * deg, 48 * deg, 56 * deg], bindElev: 1, lean: 0.75, tipDist: 0.15, slide: 0.003,
    low: {
      yaw: -6, pitch: 4, roll: -2, wrist: [-0.088, 0.036, 0.026], arm: { yaw: -19, pitch: 14 },
      fingers: { index: rest(-2, [60, 30, 14]), middle: rest(6, [60, 34, 16]), ring: rest(16, [60, 34, 16]), pinky: rest(28, [60, 24, 12]) },
      thumb: { rot: [-30, 8, 0], flex: [0, -14, -24], side: [0, 18, 8] },
    },
    high: {
      yaw: -6, pitch: 6, roll: -2, wrist: [-0.088, 0.036, 0.145], arm: { yaw: -19, pitch: 20 },
      fingers: { index: rest(-2, [80, 4, 2]), middle: rest(6, [80, 8, 4]), ring: rest(14, [80, 6, 3]), pinky: rest(22, [80, 2, 1]) },
      thumb: { rot: [-30, 6, 0], flex: [0, -14, -24], side: [0, 18, 8] },
    },
  },
};

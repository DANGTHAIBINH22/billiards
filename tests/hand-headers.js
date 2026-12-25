// What js/hand/hand.js reads from the baked files, without Three.js: enough to choose a bridge.
import { readFileSync } from 'node:fs';
import { chooseBridge } from '../js/hand/bridge.js';
import { cueElevation } from '../js/player/cue-pose.js';

export const headers = Object.fromEntries(['open', 'closed', 'rail', 'raised'].map((kind) => {
  const file = readFileSync(new URL(`../assets/hand/${kind}.bin`, import.meta.url));
  return [kind, JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString('utf8'))];
}));

/** The slopes the app may strike this shot with: before the hand has loaded, and with either bridge and either hand. */
export function slopes(balls, angle, { a: tipA = 0, b: tipB = 0 } = {}) {
  const elev = cueElevation(balls[0], angle, { tipA, tipB, balls });
  const all = [elev];
  for (const preferred of ['open', 'closed']) for (const lefty of [false, true]) {
    const place = chooseBridge(balls, angle, headers, { preferred, lefty, tipA, tipB, elev });
    if (place) all.push(place.elev);
  }
  return [...new Set(all)];
}

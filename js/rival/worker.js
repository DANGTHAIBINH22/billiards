// Runs think.js off the main thread. One message in, { id, what, ... }, and one out, { id, result }.
import { setClothSpeed } from '../physics.js';
import { drain, relay, think } from './think.js';

onmessage = ({ data: { id, what, ctx, patience, plan, shot } }) => {
  setClothSpeed(ctx.cloth); // the engine in here is a copy of its own
  const from = performance.now();
  const result = what === 'relay' ? relay(ctx, plan, shot) : drain(think(ctx, { late: (share) => performance.now() - from > share * patience }));
  postMessage({ id, result });
};

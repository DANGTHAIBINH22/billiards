// The computer's thinking, kept away from the picture: in a worker of its own, or, on a browser that cannot run one, in
// slices of a few milliseconds between the frames.
const PATIENCE = 2200; // ms it may look at one shot; it is walking round the table meanwhile
const SLICE = 5; // ms at a time without a worker
const SILENT = 9000; // ms after which a worker that says nothing is given up

export function createThinker({ makeWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }) } = {}) {
  let worker = null;
  let broken = typeof Worker === 'undefined';
  let count = 0;
  const waiting = new Map();

  function giveUp() {
    broken = true;
    worker?.terminate();
    worker = null;
    for (const { job, resolve, timer } of waiting.values()) {
      clearTimeout(timer);
      inSlices(job).then(resolve);
    }
    waiting.clear();
  }

  function start() {
    if (worker || broken) return;
    try {
      worker = makeWorker();
      worker.onmessage = ({ data: { id, result } }) => {
        const job = waiting.get(id);
        waiting.delete(id);
        clearTimeout(job?.timer);
        job?.resolve(result);
      };
      worker.onerror = giveUp;
    } catch { giveUp(); }
  }

  function ask(job) {
    start();
    if (broken) return inSlices(job);
    return new Promise((resolve) => {
      const id = ++count;
      waiting.set(id, { job, resolve, timer: setTimeout(giveUp, SILENT) });
      worker.postMessage({ id, ...job });
    });
  }

  return {
    start,
    /** @param ctx see think()  @returns a promise of the plan */
    think: (ctx, patience = PATIENCE) => ask({ what: 'think', ctx, patience }),
    /** The angle for a cue that lies a little differently than reckoned, see relay(). */
    relay: (ctx, plan, shot) => ask({ what: 'relay', ctx, plan, shot }),
  };
}

async function inSlices(job) {
  const { think, relay } = await import('./think.js');
  if (job.what === 'relay') return relay(job.ctx, job.plan, job.shot);
  let spent = 0;
  let from = performance.now();
  const it = think(job.ctx, { late: (share) => spent + performance.now() - from > share * job.patience });
  for (;;) {
    const { done, value } = it.next();
    if (done) return value;
    if (performance.now() - from > SLICE) {
      spent += performance.now() - from;
      await new Promise((r) => { setTimeout(r, 8); });
      from = performance.now();
    }
  }
}

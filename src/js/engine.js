// One worker, promises in and out. `latest` drops stale requests while one is running.
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
const waiting = new Map();
let next = 0, dead = false;
export const progress = { heard: () => {} };
worker.onmessage = ({ data: { id, ok, error, progress: bytes } }) => {
  if (bytes) return progress.heard(bytes);
  const w = waiting.get(id); waiting.delete(id);
  error ? w.reject(new Error(error)) : w.resolve(ok);
};
worker.onerror = () => { dead = true; for (const w of waiting.values()) w.reject(new Error("failed")); waiting.clear(); };

export const ask = (job, args) => new Promise((resolve, reject) => {
  if (dead) return reject(new Error("failed"));
  waiting.set(++next, { resolve, reject });
  worker.postMessage({ id: next, job, args });
});

export function latest(run) {
  let busy = false, queued = null;
  return async function go(...args) {
    if (busy) { queued = args; return; }
    busy = true;
    try { await run(...args); }
    finally { busy = false; if (queued) { const q = queued; queued = null; go(...q); } }
  };
}

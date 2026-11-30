// Runner releases the pool's per-dataset state when a job ends, never on pause.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const M = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/migration-runner.js')).href);
const { buildQueue, Runner } = M;
const REG = [
  { id: 'm002-planes', from: 1, to: 2, types: ['3d', 'live'] },
  { id: 'm003-future', from: 2, to: 3, types: ['3d', 'live'] },
];
const DATASETS = [{ id: '3d/a', type: '3d', formatVersion: 2, pending: ['m003-future'] }];
// ── fake server ──
function fakeServer(unitsPer) {
  const journals = new Map();   // `${ds}|${mig}` → { keys, done:Set, finalized }
  const calls = [];
  const key = (d, m) => `${d}|${m}`;
  const j = (d, m) => {
    if (!journals.has(key(d, m))) {
      const n = unitsPer[key(d, m)] ?? 5;
      journals.set(key(d, m), { keys: Array.from({ length: n }, (_, i) => `t0.z0.c0.y0.x${i}`), done: new Set(), puts: 0 });
    }
    return journals.get(key(d, m));
  };
  const ok = (data) => ({ ok: true, status: 200, data });
  const api = {
    calls, journals,
    unauthorized: false,
    async plan(d, m) {
      calls.push(['plan', d, m]);
      if (api.unauthorized) return { ok: false, status: 401, data: null };
      const jj = j(d, m);
      return ok({ total: jj.keys.length, empty: 0, done: jj.done.size, units: jj.keys.filter((k) => !jj.done.has(k)) });
    },
    put(d, m, unit) { const jj = j(d, m); jj.puts++; jj.done.add(unit); return { done: jj.done.size, total: jj.keys.length }; },
    async unitRun(d, m) {
      calls.push(['unit_run', d, m]);
      const jj = j(d, m);
      const todo = jj.keys.filter((k) => !jj.done.has(k)).slice(0, 2);
      todo.forEach((k) => jj.done.add(k));
      return ok({ processed: todo, done: jj.done.size, total: jj.keys.length, seconds: 1, bytesRead: 100 * todo.length });
    },
    async finalize(d, m) {
      calls.push(['finalize', d, m]);
      const jj = j(d, m);
      if (jj.done.size !== jj.keys.length) return { ok: false, status: 409, data: { error: 'incomplete' } };
      if (api.assemblySteps) {
        jj.asm = (jj.asm || 0) + 1;
        if (jj.asm < api.assemblySteps) return ok({ ok: true, complete: false, assembly: { planes: api.assemblySteps, written: jj.asm } });
      }
      jj.finalized = true;
      return ok({ ok: true, formatVersion: REG.find((r) => r.id === m).to });
    },
    async cancel(d, m) { calls.push(['cancel', d, m]); journals.delete(key(d, m)); return ok({ ok: true }); },
  };
  return api;
}

function fakePool(api, opts = {}) {
  const ran = [];
  return {
    ran, capacity: opts.capacity || 3, prepared: [],
    async prepare(d, m, base) { this.prepared.push([d, m, base]); },
    async runUnit(d, m, unit) {
      await new Promise((r) => setTimeout(r, 1));
      ran.push(`${d}|${m}|${unit}`);
      if (opts.fail && opts.fail(d, m, unit)) return { type: 'unit_failed', key: unit, error: 'boom', fatal: true, status: 422, ...(opts.failCode ? { code: opts.failCode } : {}) };
      opts.onRun?.(d, m, unit);
      const r = api.put(d, m, unit);
      return { type: 'unit_done', key: unit, ...r, bytesIn: 1000, bytesOut: 400, seconds: 0.01 };
    },
    forgot: [], forget(d, m) { this.forgot.push(`${d}|${m}`); }, abortAll() {}, refreshCsrf() {}, terminate() {},
  };
}

function makeRunner(api, pool, events) {
  return new Runner({ api, pool: () => pool, datasetBase: (id) => `http://h/DATA_WEB/${id}/`, onEvent: (e) => events.push(e), autoRetryDelaysMs: [] });
}
const until = async (fn) => { for (let i = 0; i < 2000 && !fn(); i++) await new Promise((r) => setTimeout(r, 1)); assert.ok(fn(), 'condition reached'); };


{
  const api = fakeServer({ '3d/a|m003-future': 3 });
  const pool = fakePool(api);
  const r = makeRunner(api, pool, []);
  r.enqueue(buildQueue(DATASETS, REG));
  await until(() => r.state === 'idle');
  assert.deepEqual(pool.forgot, ['3d/a|m003-future'], 'forgotten once the job is done');
}
{
  const api = fakeServer({ '3d/a|m003-future': 6 });
  let r;
  const pool = fakePool(api, { capacity: 1, onRun: () => { if (api.journals.get('3d/a|m003-future').done.size === 2) r.pause(); } });
  r = makeRunner(api, pool, []);
  r.enqueue(buildQueue(DATASETS, REG));
  await until(() => r.state === 'paused');
  assert.deepEqual(pool.forgot, [], 'a pause keeps the state for the resume');
  await r.cancelCurrent();
  assert.deepEqual(pool.forgot, ['3d/a|m003-future'], 'cancel forgets');
}
console.log('ok');

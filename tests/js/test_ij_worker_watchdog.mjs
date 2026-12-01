// The engine watchdog of the Advanced Studio page (ij-app.js, FINISH.md PE worker-watchdog): a worker that stops answering is noticed by its
// silence (a ping while the engine is up; any message resets it), the operator is ASKED to wait or restart (never killed unasked), Restart
// goes through the crash recovery (a new worker, then the offer to recover the last snapshot), and after an Abort an engine that says nothing
// within the grace period is offered the restart at once. The periods are shortened through the test hook (IJApp._test, test loaders only).
import assert from 'node:assert/strict';
import { boot, until, sleep } from './ij_harness.mjs';

const isWatchdog = (cfg) => !!cfg && Array.isArray(cfg.options) && cfg.options.some((o) => o.id === 'restart') && cfg.options.some((o) => o.id === 'wait');

async function test(name, fn) {
  try { await fn(); console.log('  ok  ' + name); }
  catch (err) { console.log('FAIL ' + name); console.error(err); process.exitCode = 1; }
}

await test('test hook: present only for a test loader, every period shortened', async () => {
  const t = await boot({ channels: 1 });
  assert.equal(typeof t.IJApp._test, 'object', 'the harness sets __IJ_MACRO_TEST__');
  const w = t.IJApp._test.watchdog({ pingMs: 40, hangMs: 250, hangLongMs: 700, abortGraceMs: 120 });
  assert.deepEqual(JSON.parse(JSON.stringify(w)), { pingMs: 40, hangMs: 250, hangLongMs: 700, abortGraceMs: 120 });
  t.IJApp._test.watchdog({ pingMs: 5000, hangMs: 20000, hangLongMs: 60000, abortGraceMs: 3000 });
  await t.close();
});

await test('a silent engine: asked (Wait / Restart engine); Wait = another full period; Restart = a new worker and the recovery offer', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  t.IJApp._test.watchdog({ pingMs: 30, hangMs: 250, hangLongMs: 2000, abortGraceMs: 120 });
  const first = t.worker;
  const nWorkers = t.workers.length;
  // nothing reaches the engine any more and nothing comes back: every request stays pending
  t.log.intercept = (m) => (m.cmd ? new Promise(() => {}) : undefined);
  t.script.nextAsk = 'wait';
  const t0 = Date.now();
  await until(() => t.script.asks.some(isWatchdog), 'the watchdog asks', 3000);
  const dt = Date.now() - t0;
  assert.ok(dt >= 200, 'not before the silence lasted hangMs (' + dt + ' ms)');
  const q = t.script.asks.find(isWatchdog);
  assert.equal(q.dismissId, 'wait', 'Escape = Wait');
  assert.equal(q.options.find((o) => o.id === 'wait').primary, true, 'Wait is the default');
  assert.equal(first.dead, false, 'never killed without the operator');
  assert.equal(t.workers.length, nWorkers, 'no new worker on Wait');
  // Wait: asked again only after another full period
  const nAsks = t.script.asks.filter(isWatchdog).length;
  t.script.nextAsk = 'restart';
  await sleep(120);
  assert.equal(t.script.asks.filter(isWatchdog).length, nAsks, 'Wait gives the engine another period');
  await until(() => t.workers.length > nWorkers, 'Restart engine starts a new worker', 3000);
  assert.equal(first.dead, true, 'the silent worker is terminated');
  // the crash recovery: the new engine, then its question (Recover / Not now)
  t.log.intercept = null;
  await until(() => t.script.asks.some((c) => c && Array.isArray(c.options) && c.options.some((o) => o.id === 'recover')), 'the recovery offer', 3000);
  await t.close();
});

await test('an engine that keeps talking (progress events) is never asked about', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  t.IJApp._test.watchdog({ pingMs: 30, hangMs: 200, hangLongMs: 2000, abortGraceMs: 120 });
  t.log.intercept = (m) => (m.cmd ? new Promise(() => {}) : undefined);
  const w = t.worker;
  const timer = setInterval(() => { if (w.onmessage) w.onmessage({ data: { event: 'budget', budgetBytes: 1 << 30, usedBytes: 0 } }); }, 50);
  await sleep(700);
  clearInterval(timer);
  assert.equal(t.script.asks.filter(isWatchdog).length, 0, 'messages reset the silence');
  t.log.intercept = null;
  await t.close();
});

await test('a long step waits hangLongMs; an Abort with no answer within the grace period is asked at once', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  t.IJApp._test.watchdog({ pingMs: 30, hangMs: 200, hangLongMs: 5000, abortGraceMs: 150 });
  const api = t.api('macro');
  // the run's request (long) never answers, nor does anything else
  t.log.intercept = (m) => (m.cmd ? new Promise(() => {}) : undefined);
  t.script.nextAsk = 'wait';
  const run = api.macro.start({ runId: 'wd1', source: 'while (true) {}' }).catch(() => {});
  await until(() => api.macro.running(), 'the lane', 2000);
  await sleep(600);
  assert.equal(t.script.asks.filter(isWatchdog).length, 0, 'a long step is not asked about before hangLongMs');
  const t0 = Date.now();
  api.macro.abort();
  await until(() => t.script.asks.some(isWatchdog), 'asked after the Abort', 3000);
  const dt = Date.now() - t0;
  assert.ok(dt >= 120 && dt < 2000, 'asked after the grace period, long before hangLongMs (' + dt + ' ms)');
  assert.equal(t.worker.dead, false, 'Wait keeps the worker');
  t.log.intercept = null;
  void run;
  await t.close();
});

// Fiji tools (ij-proc-fiji.js): the incremental cycle-cut search equals the restart-from-scratch one, the longest-shortest-path search is
// linear in the number of trees and cancellable, Fit > Apply yields and can be cancelled.
// Run: node tests/js/test_audit_f17_fiji_perf.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const ctx = vm.createContext({ console, setTimeout, clearTimeout });
for (const f of ['ij-core.js', 'ij-proc-shared.js', 'ij-proc-fiji.js']) vm.runInContext(readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
const SK = vm.runInContext('IJSkeleton', ctx);
const reg = vm.runInContext('IJOpRegistry', ctx);
const { END, JUNCTION, SLAB } = SK.TAGS;
const hooks = { check() {}, async tick() {} };

// a reproducible generator
let seed = 12345;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (n) => Math.floor(rnd() * n);

// A multigraph of junction groups 0..nG-1 (voxel k = group k), every edge a path of 1..3 slab voxels; rings are slab-only loops.
function makeGraph(nG, edgeList, rings) {
  const tag = [], grp = [], gFirst = [], pix = [], edges = [];
  for (let g = 0; g < nG; g++) { tag.push(JUNCTION); grp.push(g); gFirst.push(g); pix.push(g); }
  let N = nG;
  const slabs = (n) => { const r = []; for (let i = 0; i < n; i++) { tag.push(SLAB); grp.push(-1); pix.push(N); r.push(N++); } return r; };
  for (const [a, b] of edgeList) {
    const s = slabs(1 + ri(3));
    edges.push({ a, b, ring: false, path: [a, ...s, b], len: s.length + 1, tagB: JUNCTION, t: 0 });
  }
  for (let i = 0; i < rings; i++) { const s = slabs(3 + ri(3)); edges.push({ a: s[0], b: s[0], ring: true, path: s, len: s.length, tagB: SLAB, t: 0 }); }
  return { N, tag, grp, gFirst, pix, edges };
}

// the previous algorithm: a fresh search after every cut (shortest-branch rule)
function restartCuts(G, inRoi) {
  const nG = G.gFirst.length;
  const vid = (k) => (G.tag[k] === JUNCTION ? G.grp[k] : nG + k);
  const alive = G.edges.map(() => true), cuts = [];
  const order = [];
  for (let g = 0; g < nG; g++) order.push(g);
  const listOf = (e) => {
    const s = [];
    if (e.ring) for (let i = 0; i < e.path.length; i++) s.push(e.path[i]);
    else for (let i = 1; i < e.path.length - 1; i++) s.push(e.path[i]);
    return e.ring || vid(e.a) === vid(e.b) ? s.reverse() : s;
  };
  const pick = (cyc) => {
    const lists = cyc.map((ei) => listOf(G.edges[ei]));
    let best = -1, bestN = Infinity;
    lists.forEach((l, i) => { if (l.length >= 1 && l.length < bestN) { best = i; bestN = l.length; } });
    return best < 0 ? null : [lists[best][Math.floor(bestN / 2)], cyc[best]];
  };
  const adj = new Map();
  for (let ei = 0; ei < G.edges.length; ei++) {
    const e = G.edges[ei];
    if (e.ring) continue;
    const a = vid(e.a), b = vid(e.b);
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push([ei, b]);
    if (b !== a) { if (!adj.has(b)) adj.set(b, []); adj.get(b).push([ei, a]); }
  }
  for (const l of adj.values()) l.reverse();
  let ringPtr = 0;
  for (;;) {
    let cyc = null;
    while (ringPtr < G.edges.length && !(alive[ringPtr] && G.edges[ringPtr].ring)) ringPtr++;
    if (ringPtr < G.edges.length) cyc = [ringPtr];
    if (!cyc) {
      const seen = new Set();
      for (const s of order) {
        if (cyc) break;
        if (seen.has(s) || !adj.has(s)) continue;
        seen.add(s);
        const path = [s], pedges = [], onstack = new Map([[s, 0]]);
        const frames = [{ u: s, pe: -1, i: 0 }];
        while (frames.length && !cyc) {
          const f = frames[frames.length - 1];
          const list = adj.get(f.u);
          let advanced = false;
          while (f.i < list.length) {
            const [ei, v] = list[f.i++];
            if (!alive[ei] || ei === f.pe) continue;
            if (v === f.u) { cyc = [ei]; break; }
            if (onstack.has(v)) { cyc = pedges.slice(onstack.get(v)).concat([ei]); break; }
            if (!seen.has(v)) { seen.add(v); onstack.set(v, path.length); path.push(v); pedges.push(ei); frames.push({ u: v, pe: ei, i: 0 }); advanced = true; break; }
          }
          if (cyc) break;
          if (!advanced) { frames.pop(); onstack.delete(f.u); path.pop(); if (pedges.length) pedges.pop(); }
        }
      }
    }
    if (!cyc) break;
    const hit = pick(cyc);
    alive[hit ? hit[1] : cyc[0]] = false;
    if (hit && !(inRoi && inRoi(G.pix[hit[0]]))) cuts.push(hit[0]);
  }
  return cuts;
}

// 1. identical cut lists on random multigraphs (self-loops, parallel edges, rings, an excluded region)
for (let round = 0; round < 60; round++) {
  const nG = 2 + ri(25), nE = ri(nG * 2 + 4), el = [];
  for (let i = 0; i < nE; i++) el.push([ri(nG), ri(nG)]);
  const G = makeGraph(nG, el, ri(3));
  const roi = round % 3 === 0 ? (k) => k % 4 === 0 : null;
  const want = restartCuts(G, roi);
  const got = await SK.cycleCuts(G, 'shortest', new Uint8Array(G.N), roi, hooks);
  assert.deepEqual(Array.from(got), want, 'round ' + round);
}

// 2. a mesh of 150 x 150 junctions is cut in a bounded time
{
  const n = 150, el = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (x + 1 < n) el.push([y * n + x, y * n + x + 1]); if (y + 1 < n) el.push([y * n + x, (y + 1) * n + x]); }
  const G = makeGraph(n * n, el, 0);
  const t0 = Date.now();
  const cuts = await SK.cycleCuts(G, 'shortest', new Uint8Array(G.N), null, hooks);
  assert.equal(cuts.length, el.length - (n * n - 1));
  assert.ok(Date.now() - t0 < 10000, 'mesh took ' + (Date.now() - t0) + ' ms');
}

// 3. many small trees: the longest-shortest-path phase is fast and hears a cancel
{
  const w = 400, h = 400, a = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) a[y * w + x] = 255;
  const t0 = Date.now();
  const r = await SK.analyze(a, w, h, { prune: 'none', shortestPath: true }, hooks);
  assert.equal(r.rows.length, 200 * 200);
  assert.ok(Date.now() - t0 < 15000, 'trees took ' + (Date.now() - t0) + ' ms');
  let ticks = 0;
  const cancel = { check() { if (ticks > 3) throw Object.assign(new Error('c'), { code: 'IJ_CANCELLED' }); }, async tick() { ticks++; } };
  await assert.rejects(SK.analyze(a, w, h, { prune: 'none', shortestPath: true }, cancel), (e) => e.code === 'IJ_CANCELLED');
}

// 4. the longest shortest path (length and voxels) of a branched skeleton with equal branches is kept
{
  const w = 41, h = 41, a = new Uint8Array(w * h);
  for (let i = 2; i < 39; i++) { a[20 * w + i] = 255; a[i * w + 20] = 255; }
  const r = await SK.analyze(a, w, h, { prune: 'none', shortestPath: true, labeled: true }, hooks);
  assert.equal(r.sp.length, 1);
  assert.ok(r.sp[0].length > 0);
}

// 5. Fit > Apply yields every 32 rows and a cancel set during a tick rejects the run
{
  const op = reg.get('fitApply');
  const w = 4, h = 200;
  const mk = (io) => Object.assign({ channel: 0, check() {}, reserve() {}, async tick() {} }, io);
  const view = { width: w, height: h, name: 'x', active: 0, channels: [{ data: new Float32Array(w * h).fill(1), name: 'c', color: '#fff', display: {} }] };
  const p = { fitType: 0, params: [0, 1] };
  let posts = 0;
  await op.run(view, p, null, mk({ async tick() { posts++; } }));
  assert.ok(posts <= h / 32 + 2, 'posts ' + posts);
  let cancelled = false, n = 0;
  await assert.rejects(op.run(view, p, null, mk({
    check() { if (cancelled) throw Object.assign(new Error('c'), { code: 'IJ_CANCELLED' }); },
    async tick() { if (++n === 2) cancelled = true; }
  })), (e) => e.code === 'IJ_CANCELLED');
}
console.log('ok');

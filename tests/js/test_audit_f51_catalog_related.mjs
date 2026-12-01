// Catalog.hasRelated must agree with getRelated(id).length > 0.
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const sample = [
  { id: '3d/a', type: '3d', stage: 'E85', embryo: 'Em1', date: '2024-01-01' },
  { id: '3d/b', type: '3d', stage: 'E85', embryo: 'Em1', date: 'Unknown' },
  { id: '3d/c', type: '3d', stage: 'E95', embryo: 'Em1', date: 'Unknown' },
  { id: '3d/d', type: '3d', stage: 'E75', date: '2024-02-02' },
  { id: '3d/e', type: '3d', stage: 'E75', date: '2024-02-02' },
  { id: '3d/f', type: '3d', stage: 'E65', date: 'Unknown', relatedIds: ['3d/g'] },
  { id: '3d/g', type: '3d', stage: 'E55', date: 'Unknown' },
  { id: '3d/h', type: '3d', stage: 'E45', date: 'Unknown', relatedIds: ['3d/missing'] },
  { id: '3d/i', type: '3d', stage: 'E35', date: 'Unknown' },
];
const Catalog = loadModule('js/core/catalog.js', 'Catalog', {
  fetch: async () => ({ ok: true, status: 200, json: async () => sample }),
});
await Catalog.load();
for (const d of sample) {
  assert.equal(Catalog.hasRelated(d.id), Catalog.getRelated(d.id).length > 0, d.id);
}
assert.equal(Catalog.hasRelated('3d/g'), true, 'inbound relation');
assert.equal(Catalog.hasRelated('3d/c'), false);
assert.equal(Catalog.hasRelated('nope'), false);
console.log('ok');

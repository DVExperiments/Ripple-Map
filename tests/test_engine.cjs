const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const E = require('../assets/engine.js');
global.window = {}; require('../assets/aotearoa-lens.js'); const AO = window.RIPPLE_AOTEAROA;
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/content.json'), 'utf8'));
assert.equal(data.scenarios.length, 7);
let nodes = 0, links = 0, overlaps = 0, aoAdded = 0;
for (const s of data.scenarios) {
  // merge the Aotearoa lens the same way the app does
  for (const [key, ls] of AO.maps[s.id] || []) {
    assert(AO.nodes[key], 'lens node ' + key);
    s.nodes.push({id: 'ao-' + key, title: AO.nodes[key].title, category: 'aotearoa', description: AO.nodes[key].description}); aoAdded++;
    for (const [t, kind, why] of ls) { assert(s.nodes.some(n => n.id === t), `${s.id}: lens target ${t} exists`); assert(kind !== 'requires', 'lens never drives the ripple'); s.links.push({source: 'ao-' + key, target: t, kind, why}); }
  }
  const ids = new Set(s.nodes.map(n => n.id)); assert.equal(ids.size, s.nodes.length, s.id + ' unique ids');
  nodes += s.nodes.length; links += s.links.length;
  for (const l of s.links) assert(ids.has(l.source) && ids.has(l.target));
  // layout: every node placed, no overlapping boxes
  const L = E.layout(s.nodes, s.links), P = L.pos;
  for (const n of s.nodes) assert(isFinite(P[n.id].x) && isFinite(P[n.id].y));
  const arr = s.nodes.map(n => n.id);
  for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
    const a = P[arr[i]], b = P[arr[j]], w = (arr[i] === 'core' || arr[j] === 'core') ? (E.CORE_W + E.NODE_W) / 2 : E.NODE_W, h = (arr[i] === 'core' || arr[j] === 'core') ? (E.CORE_H + E.NODE_H) / 2 : E.NODE_H;
    if (Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h) overlaps++;
  }
  // ripples
  for (const i of s.incidents) { const r = E.impact(s.links, [i.node]); assert.equal(r.depth[i.node], 0); for (const x of r.ids) assert(ids.has(x)); }
  const w = E.weakSpots(s.nodes, s.links); assert(w.length === s.nodes.length - 1 && w[0].exposed >= w[w.length - 1].exposed);
  // a backup on the top weak spot's first dependant reduces or holds exposure
  const top = w[0], r0 = E.impact(s.links, [top.id]), first = Object.keys(r0.depth).find(k => r0.depth[k] === 1);
  if (first) assert(E.impact(s.links, [top.id], [first]).ids.length < r0.ids.length);
}
const chain = [{source: 'a', target: 'b', kind: 'requires'}, {source: 'b', target: 'c', kind: 'requires'}, {source: 'c', target: 'core', kind: 'requires'}, {source: 'c', target: 'x', kind: 'influences'}];
assert.equal(E.impact(chain, ['a']).depth.core, 3);
assert.deepEqual(E.impact(chain, ['a'], ['b']).ids, ['a']);
assert.deepEqual(E.impact(chain, ['a'], ['b']).held, ['b']);
assert.deepEqual(E.impact(chain, ['a']).touched, ['x']);
assert.deepEqual(E.impact(chain, ['b'], ['b']).ids, []);
const empty = {opened: {}, lenses: {}, reflections: {}, response: {}};
assert.equal(E.checklist(empty, 7).filter(x => x.done).length, 0);
assert(E.validateCustomNode('Water governance', 'aotearoa')); assert(!E.validateCustomNode('x', 'governance'));
assert.equal(overlaps, 0, overlaps + ' overlapping boxes');
console.log(`PASS: ${data.scenarios.length} maps, ${nodes} elements (${aoAdded} draft Aotearoa), ${links} connections, no overlapping boxes, ripple/backup/weak-spot logic OK`);

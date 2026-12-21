/* Ripple Map v2 engine: layout, ripple tracing, resilience and checklist.
   Deterministic, no libraries, no network requests. Works in the browser and in Node. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; root.RippleEngine = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  // Order around the circle. Neighbouring sectors are lenses that often connect.
  const CATS = ['infrastructure', 'technology', 'data', 'governance', 'aotearoa', 'people', 'ecology'];
  const DEFAULT_LENSES = {infrastructure: true, technology: true, data: false, people: false, governance: false, ecology: false, aotearoa: false};
  const NODE_W = 196, NODE_H = 64, CORE_W = 230, CORE_H = 80;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- Layout ----------
     The visible service sits in the centre. Each lens gets a slice of the circle,
     sized by how many elements it has. Distance from the centre = how many
     "requires" steps away from the service an element is, so rings mean something. */
  function stepsToCore(nodes, links) {
    const dist = {core: 0}, queue = ['core'];
    const req = links.filter(l => l.kind === 'requires');
    while (queue.length) {
      const cur = queue.shift();
      for (const l of req) if (l.target === cur && dist[l.source] === undefined) { dist[l.source] = dist[cur] + 1; queue.push(l.source); }
    }
    // Anything not on a required path: place it one ring beyond its nearest connected neighbour.
    let changed = true;
    while (changed) {
      changed = false;
      for (const l of links) {
        const a = dist[l.source], b = dist[l.target];
        if (a === undefined && b !== undefined) { dist[l.source] = b + 1; changed = true; }
        else if (b === undefined && a !== undefined) { dist[l.target] = a + 1; changed = true; }
      }
    }
    const max = Math.max(1, ...Object.values(dist));
    for (const n of nodes) if (dist[n.id] === undefined) dist[n.id] = max + 1;
    return dist;
  }

  function layout(nodes, links, fixed = {}) {
    const dist = stepsToCore(nodes, links);
    const present = CATS.filter(c => nodes.some(n => n.category === c));
    const counts = Object.fromEntries(present.map(c => [c, nodes.filter(n => n.category === c).length]));
    const total = present.reduce((s, c) => s + counts[c] + 1.2, 0);
    let angle = -Math.PI / 2 - Math.PI / present.length;
    const sectors = {};
    for (const c of present) { const span = 2 * Math.PI * (counts[c] + 1.2) / total; sectors[c] = {start: angle, span, mid: angle + span / 2}; angle += span; }
    const RING0 = 150, RING = 100, SX = 1.36, pos = {};
    for (const c of present) {
      const group = nodes.filter(n => n.category === c).sort((a, b) => dist[a.id] - dist[b.id] || a.title.localeCompare(b.title));
      const byRing = {};
      group.forEach(n => { const r = Math.min(dist[n.id], 4); (byRing[r] = byRing[r] || []).push(n); });
      for (const [r, list] of Object.entries(byRing)) {
        list.forEach((n, i) => {
          const t = (i + 1) / (list.length + 1), a = sectors[c].start + sectors[c].span * (.12 + .76 * t);
          const rad = RING0 + (Number(r) - 1) * RING + (i % 2) * 22;
          pos[n.id] = {x: Math.cos(a) * rad * SX, y: Math.sin(a) * rad};
        });
      }
    }
    pos.core = {x: 0, y: 0};
    for (const n of nodes) if (!pos[n.id]) pos[n.id] = {x: 0, y: 0};
    // Push overlapping boxes apart, with a gentle pull back towards each home position.
    const home = JSON.parse(JSON.stringify(pos)), ids = nodes.map(n => n.id), gap = 18;
    for (let it = 0; it < 220; it++) {
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const A = pos[ids[i]], B = pos[ids[j]];
        const wa = ids[i] === 'core' ? CORE_W : NODE_W, wb = ids[j] === 'core' ? CORE_W : NODE_W, ha = ids[i] === 'core' ? CORE_H : NODE_H, hb = ids[j] === 'core' ? CORE_H : NODE_H;
        const ox = (wa + wb) / 2 + gap - Math.abs(A.x - B.x), oy = (ha + hb) / 2 + gap - Math.abs(A.y - B.y);
        if (ox > 0 && oy > 0) {
          const pushX = ox < oy * 1.6, s = .5;
          if (pushX) { const d = (A.x < B.x ? -1 : 1) * ox * s; if (ids[i] !== 'core') A.x += d; if (ids[j] !== 'core') B.x -= d; }
          else { const d = (A.y < B.y ? -1 : 1) * oy * s; if (ids[i] !== 'core') A.y += d; if (ids[j] !== 'core') B.y -= d; }
        }
      }
      for (const id of ids) if (id !== 'core') { pos[id].x += (home[id].x - pos[id].x) * .015; pos[id].y += (home[id].y - pos[id].y) * .015; }
    }
    for (const [id, p] of Object.entries(fixed)) if (pos[id] && p && isFinite(p.x) && isFinite(p.y)) pos[id] = {x: p.x, y: p.y};
    // Lens labels sit just outside the outermost element of each slice.
    const labels = {};
    for (const c of present) {
      const members = nodes.filter(n => n.category === c).map(n => pos[n.id]);
      const far = members.reduce((m, p) => Math.max(m, Math.hypot(p.x / SX, p.y)), RING0);
      labels[c] = {x: Math.cos(sectors[c].mid) * (far + 62) * SX, y: Math.sin(sectors[c].mid) * (far + 52)};
    }
    return {pos, dist, sectors, labels, sx: SX, rings: [RING0, RING0 + RING, RING0 + 2 * RING, RING0 + 3 * RING]};
  }
  function bounds(pos, ids, labels = {}) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [c, p] of Object.entries(labels)) { const half = 5.2 * (c.length + 14); x0 = Math.min(x0, p.x - half); x1 = Math.max(x1, p.x + half); y0 = Math.min(y0, p.y - 14); y1 = Math.max(y1, p.y + 8); }
    for (const id of ids) { const p = pos[id]; if (!p) continue; const w = id === 'core' ? CORE_W : NODE_W, h = id === 'core' ? CORE_H : NODE_H; x0 = Math.min(x0, p.x - w / 2); x1 = Math.max(x1, p.x + w / 2); y0 = Math.min(y0, p.y - h / 2); y1 = Math.max(y1, p.y + h / 2); }
    if (!isFinite(x0)) return {x: -400, y: -300, w: 800, h: 600};
    const pad = 34; return {x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2};
  }

  /* ---------- Ripples ----------
     Breaking an element puts at risk everything that REQUIRES it, then everything
     that requires those, and so on. A backed-up element stays up (redundancy). */
  function impact(links, broken, backups = []) {
    const start = (Array.isArray(broken) ? broken : [broken]).filter(Boolean);
    const safe = new Set(backups), depth = {}, parent = {}, reasons = {}, queue = [];
    for (const b of start) { if (safe.has(b)) continue; depth[b] = 0; queue.push(b); }
    const req = links.filter(l => l.kind === 'requires');
    while (queue.length) {
      const cur = queue.shift();
      for (const e of req) {
        if (e.source !== cur || depth[e.target] !== undefined) continue;
        if (safe.has(e.target)) { reasons['held:' + e.target] = cur; continue; }
        depth[e.target] = depth[cur] + 1; parent[e.target] = cur; reasons[e.target] = e.why; queue.push(e.target);
      }
    }
    const ids = Object.keys(depth);
    const held = Object.keys(reasons).filter(k => k.startsWith('held:')).map(k => k.slice(5));
    // Softer, second-order effects: things influenced or affected by anything at risk.
    const atRisk = new Set(ids);
    const touched = [...new Set(links.filter(l => l.kind !== 'requires' && atRisk.has(l.source) && !atRisk.has(l.target)).map(l => l.target))];
    return {ids, depth, parent, reasons, held, touched, maxDepth: ids.length ? Math.max(...ids.map(i => depth[i])) : 0};
  }
  function pathToRoot(result, target) { if (result.depth[target] === undefined) return []; const p = [target]; while (result.parent[p[0]]) p.unshift(result.parent[p[0]]); return p; }
  // How much of the map each single element would take down with it.
  function weakSpots(nodes, links, backups = []) {
    return nodes.filter(n => n.id !== 'core').map(n => {
      const r = impact(links, [n.id], backups);
      return {id: n.id, exposed: Math.max(0, r.ids.length - 1), core: r.ids.includes('core') && n.id !== 'core'};
    }).sort((a, b) => b.exposed - a.exposed || Number(b.core) - Number(a.core));
  }
  function neighbourhood(links, id) { return {inbound: links.filter(l => l.target === id), outbound: links.filter(l => l.source === id)}; }

  /* ---------- What you've done (a checklist, not a score) ---------- */
  function checklist(activity, totalLenses) {
    const a = activity, r = a.reflections || {}, resp = a.response || {};
    const filled = s => String(s || '').trim().length >= 12;
    return [
      {stage: 'explore', label: 'Inspect five or more elements', done: Object.values(a.opened || {}).filter(Boolean).length >= 6},
      {stage: 'explore', label: 'Reveal every lens', done: Object.values(a.lenses || {}).filter(Boolean).length >= totalLenses},
      {stage: 'explore', label: 'Choose a critical element and say why', done: !!a.critical && filled(a.justification)},
      {stage: 'stress', label: 'Break something and watch the ripple', done: (a.broken || []).length > 0},
      {stage: 'stress', label: 'Try a backup to stop a ripple', done: (a.backups || []).length > 0},
      {stage: 'respond', label: 'Design a response and its trade-off', done: filled(resp.idea) && filled(resp.unintended)},
      {stage: 'reflect', label: 'Answer the four reflection prompts', done: ['boundary', 'people', 'unexpected', 'next'].every(k => filled(r[k]))},
      {stage: 'explore', label: 'Add something the map was missing', done: (a.customNodes || []).length > 0 || (a.customLinks || []).length > 0}
    ];
  }

  const tidy = s => String(s ?? '').trim().replace(/\s+/g, ' ');
  const validateCustomNode = (label, cat) => tidy(label).length >= 2 && tidy(label).length <= 62 && CATS.includes(cat);
  return {CATS, DEFAULT_LENSES, NODE_W, NODE_H, CORE_W, CORE_H, clamp, layout, bounds, stepsToCore, impact, pathToRoot, weakSpots, neighbourhood, checklist, tidy, validateCustomNode};
});

/* Ripple Map v2: client-side app. No API calls, libraries, login or server.
   Sections: data · storage · state · pages · studio · map · interactions · exports · start */
(() => {
  'use strict';
  const E = window.RippleEngine, app = document.getElementById('app'), modal = document.getElementById('modal-root'), toastEl = document.getElementById('toast');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STUDIO_CARD = 'https://dvexperiments.github.io/Studio-Card/';

  /* ---------- Data: curated maps plus the draft Aotearoa lens ---------- */
  const D = JSON.parse(JSON.stringify(window.RIPPLE_CONTENT));
  const AO = window.RIPPLE_AOTEAROA;
  if (AO) {
    D.categories.aotearoa = AO.category;
    for (const s of D.scenarios) {
      for (const [key, links] of AO.maps[s.id] || []) {
        const n = AO.nodes[key]; if (!n) continue;
        const id = 'ao-' + key;
        s.nodes.push({id, title: n.title, category: 'aotearoa', description: n.description, draft: true});
        for (const [target, kind, why] of links) if (s.nodes.some(x => x.id === target)) s.links.push({source: id, target, kind, why, draft: true});
      }
    }
  }
  const LENS_IDS = Object.keys(D.categories);
  const cat = c => D.categories[c] || {title: 'The visible service', color: '#70e1cb', hint: ''};

  /* ---------- Storage (v2, migrating v1 work) ---------- */
  const KEY = 'ripple-map-v2';
  let store = {drafts: {}, history: [], own: {}};
  function migrate(a) {
    if (!a || a.v === 2) return a;
    return {...a, v: 2, broken: a.incident ? [a.incident] : [], backups: [], response: {idea: a.intervention || '', intended: '', unintended: '', test: ''}, positions: {}, lenses: {...E.DEFAULT_LENSES, ...(a.lenses || {})}};
  }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null') || JSON.parse(localStorage.getItem('ripple-map-v1') || 'null');
    if (saved && typeof saved === 'object') {
      store.drafts = Object.fromEntries(Object.entries(saved.drafts || {}).map(([k, v]) => [k, migrate(v)]));
      store.history = (Array.isArray(saved.history) ? saved.history : []).map(migrate);
      store.own = saved.own || {};
    }
  } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (_) { notify('This browser won’t save your work. Export a backup to keep it.'); } }
  function saveDraft() { if (!activity) return; activity.updatedAt = new Date().toISOString(); store.drafts[activity.scenarioId] = activity; persist(); }
  let toastTimer;
  function notify(t) { toastEl.textContent = t; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3400); }

  /* ---------- State ---------- */
  let page = 'home', stage = 'explore', scenario = null, activity = null, selectedId = 'core';
  let loopOn = false, weakOn = false, connectFrom = null, connectMode = false;
  let cam = {zoom: 1, x: 0, y: 0}, drag = null, rippleKey = '', layoutCache = null;
  const STAGES = [['explore', 'Explore'], ['stress', 'Break it'], ['respond', 'Respond'], ['reflect', 'Reflect & save']];

  function newActivity(id) {
    return {v: 2, id: 'r' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), scenarioId: id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      lenses: {...E.DEFAULT_LENSES}, opened: {core: true}, critical: '', justification: '', broken: [], backups: [],
      response: {idea: '', intended: '', unintended: '', test: ''}, reflections: {boundary: '', people: '', unexpected: '', next: ''},
      customNodes: [], customLinks: [], positions: {}, completed: false};
  }
  function scenarioFor(id) {
    const s = D.scenarios.find(x => x.id === id); if (s) return s;
    const o = store.own[id]; if (!o) return null;
    return {id, own: true, title: o.title, icon: '✎', topic: 'Your own system', question: o.question || `What does ${o.core} depend on?`,
      intro: o.boundary ? `Inside your boundary: ${o.boundary}` : 'You are building this map from scratch. Start with what the service needs to work, then widen out.',
      focus: 'Add elements with ＋ Add element, then use Connect to show what needs what.', challenge: 'Which single element would cause the biggest ripple if it failed? Test your guess.',
      nodes: [{id: 'core', title: o.core, category: 'core', description: o.coreDescription || 'The visible service or outcome at the centre of your map.'}], links: [], incidents: [], loop: null};
  }
  const allNodes = () => [...scenario.nodes, ...(activity.customNodes || [])];
  const allLinks = () => [...scenario.links, ...(activity.customLinks || [])];
  const node = id => allNodes().find(n => n.id === id);
  const visible = n => n.category === 'core' || !!activity.lenses[n.category];
  const lensesPresent = () => LENS_IDS.filter(c => allNodes().some(n => n.category === c));
  const ripple = () => E.impact(allLinks(), activity.broken || [], activity.backups || []);
  const MAX_BACKUPS = 2;

  /* ---------- Navigation ---------- */
  function updateNav() {
    document.querySelectorAll('.nav-link').forEach(x => x.classList.toggle('active', x.dataset.action === (page === 'studio' ? 'home' : page)));
    document.getElementById('history-number').textContent = store.history.length;
  }
  function go(p) { page = p; scenario = null; activity = null; render(); window.scrollTo(0, 0); }
  function enter(id, fresh = false) {
    const sc = scenarioFor(id); if (!sc) { notify('That map could not be found.'); return; }
    scenario = sc; activity = !fresh && store.drafts[id] ? migrate(store.drafts[id]) : newActivity(id);
    if (sc.own) LENS_IDS.forEach(k => activity.lenses[k] = true);
    saveDraft(); page = 'studio'; stage = 'explore'; selectedId = 'core'; loopOn = weakOn = false; connectMode = false; connectFrom = null; layoutCache = null; rippleKey = '';
    resetCamera(); render(); window.scrollTo(0, 0);
  }
  function render() {
    updateNav();
    app.innerHTML = page === 'home' ? homeHTML() : page === 'history' ? historyHTML() : page === 'about' ? aboutHTML() : studioHTML();
    if (page === 'studio') initMap();
  }

  /* ---------- Pages ---------- */
  function homeHTML() {
    const own = Object.values(store.own);
    return `<section class="intro-page"><div class="hero"><div><span class="eyebrow">Systems lab / Think in systems</span><h1>A technology never works <em>alone.</em></h1>
      <p>Every tap, call and charge depends on people, materials, rules and hidden infrastructure. Reveal what sits behind a familiar service, break one part, and watch the ripple spread.</p>
      <div class="statstrip"><span>◎ ${D.scenarios.length} curated systems</span><span>◈ ${LENS_IDS.length} lenses</span><span>✎ Build your own</span><span>⌁ Private to this browser</span></div>
      <div class="btn-row"><button class="btn primary" data-action="start" data-id="${D.scenarios[0].id}">Start with ${esc(D.scenarios[0].title)} →</button><button class="btn" data-action="build">✎ Build your own map</button></div></div>
      <div class="hero-visual" aria-hidden="true">${heroSVG()}<div class="hero-badge">BREAK ONE PART. FOLLOW THE RIPPLE.</div></div></div>
      <div class="section-head"><div><span class="eyebrow">Choose a system to investigate</span><h2>What's behind the surface?</h2><p>Pick a familiar service. No specialist knowledge needed.</p></div></div>
      <div class="scenario-grid">${D.scenarios.map(sc => `<button class="scenario-card" data-action="start" data-id="${esc(sc.id)}"><span class="scenario-icon">${esc(sc.icon)}</span><strong>${esc(sc.title)}</strong><span class="topic">${esc(sc.topic)} · ${sc.nodes.length} elements</span><span class="description">${esc(sc.question)}</span><span class="card-foot">${store.drafts[sc.id] ? 'Carry on →' : 'Open the map →'}</span></button>`).join('')}
      <button class="scenario-card build-card" data-action="build"><span class="scenario-icon">✎</span><strong>Build your own map</strong><span class="topic">Any system you care about</span><span class="description">Start from a blank map, or from an example, and use the same tools: lenses, ripples, backups and weak spots.</span><span class="card-foot">Start building →</span></button>
      ${own.map(o => `<div class="scenario-card own-card"><button class="own-open" data-action="start" data-id="${esc(o.id)}"><span class="scenario-icon">✎</span><strong>${esc(o.title)}</strong><span class="topic">Your map · ${(store.drafts[o.id]?.customNodes || []).length + 1} elements</span><span class="description">${esc(o.question || '')}</span><span class="card-foot">Carry on →</span></button><button class="btn small warn own-del" data-action="delete-own" data-id="${esc(o.id)}" aria-label="Delete ${esc(o.title)}">Delete</button></div>`).join('')}</div>
      <div class="notice"><b>How it works:</b> Explore the layers → Break something → Respond with a design → Reflect and save. These maps are simplified teaching models for learning, not engineering diagrams or forecasts.</div></section>`;
  }
  function heroSVG() {
    const pts = [[103, 95, '#60a5fa'], [454, 75, '#f18db8'], [437, 278, '#a3d86e'], [116, 285, '#ffbb6c'], [289, 341, '#b5a6ff'], [310, 42, '#61d6cf']];
    return `<svg viewBox="0 0 550 380"><defs><radialGradient id="hg"><stop stop-color="#3bc4b8" stop-opacity=".25"/><stop offset="1" stop-color="#3bc4b8" stop-opacity="0"/></radialGradient></defs><circle cx="275" cy="191" r="200" fill="url(#hg)"/>
      ${[60, 110, 160].map((r, i) => `<circle class="hero-ring" style="animation-delay:${i * .8}s" cx="275" cy="191" r="${r}" fill="none" stroke="#fa8986" stroke-width="1.5"/>`).join('')}
      ${pts.map(p => `<line x1="275" y1="191" x2="${p[0]}" y2="${p[1]}" stroke="${p[2]}" stroke-width="2.3" opacity=".55"/>`).join('')}
      ${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="16" stroke="${p[2]}" stroke-width="3" fill="#102f40"/>`).join('')}
      <circle cx="275" cy="191" r="49" fill="#103b41" stroke="#6de0c9" stroke-width="4"/><text x="275" y="199" text-anchor="middle" font-size="19" font-weight="700" fill="#caffeb">◎</text></svg>`;
  }
  function historyHTML() {
    const list = store.history.slice().reverse();
    return `<section class="listing-page"><div class="list-page-head"><span class="eyebrow">Your learning journal</span><h1>My maps</h1><p>Investigations you saved in this browser. Open one again, download its notes, or back everything up.</p>
      <div class="btn-row"><button class="btn" data-action="backup">↓ Download backup</button><button class="btn" data-action="import">↑ Restore backup</button><button class="btn ghost" data-action="home">← All maps</button></div></div>
      <div class="history-list">${list.length ? list.map(it => {
        const sc = scenarioFor(it.scenarioId), done = sc ? E.checklist(it, LENS_IDS.length).filter(x => x.done).length : 0;
        return `<article class="history-card"><div class="history-icon">${esc(sc?.icon || '◎')}</div><div><h3>${esc(sc?.title || it.scenarioId)}</h3><p>Saved ${esc(date(it.completedAt || it.updatedAt))} · ${done} of 8 steps · ${(it.broken || []).length} broken, ${(it.backups || []).length} backed up · ${(it.customNodes || []).length} elements added</p></div>
          <div class="history-actions"><button class="btn small" data-action="open-history" data-id="${esc(it.id)}">Open</button><button class="btn small" data-action="export-history" data-id="${esc(it.id)}">↓ Notes</button><button class="btn small warn" data-action="delete-history" data-id="${esc(it.id)}">Delete</button></div></article>`;
      }).join('') : `<div class="empty-state"><h2>Nothing saved yet</h2><p>Explore a map, break something, and press “Save to My maps” in the last step.</p><button class="btn primary" data-action="home">Choose a map →</button></div>`}</div></section>`;
  }
  function aboutHTML() {
    return `<section class="about-page"><span class="eyebrow">A learning lab for systems thinking</span><h1>Learn to see connections.</h1>
      <p class="long">The goal isn't to memorise a diagram. It is to notice dependencies, choose a useful system boundary, think about who is affected, and see that one change can travel a long way.</p>
      <div class="about-grid">
        <article class="pane about-tile"><span class="eyebrow">01 / Explore</span><h2>Reveal the layers</h2><p>Start with technology and infrastructure, then switch on data, people, rules, ecology and the Te Tiriti & place lens. The rings show how many steps an element is from the service.</p></article>
        <article class="pane about-tile"><span class="eyebrow">02 / Break it</span><h2>Watch the ripple</h2><p>Break any element and the ripple travels along “needs” links. Add up to two backups to see where resilience helps most. Weak spots shows which single failure would do the most damage.</p></article>
        <article class="pane about-tile"><span class="eyebrow">03 / Respond & reflect</span><h2>Design, then question</h2><p>Propose a response, name what it might break in turn, and reflect on boundaries, power and evidence. Save your map, export notes, and take it to your Studio Card.</p></article></div>
      <div class="pane about-tile" style="margin-top:16px"><h2>Reading the map</h2>
        <p><b style="color:#a0f7e8">Solid arrow, A → B:</b> B needs A. <b style="color:#eeb5d0">Dashed arrow:</b> A influences or affects B, but B doesn't stop if A does.</p>
        <p><b>The ripple</b> follows “needs” links only. It shows exposure in a simplified model, not certain failure, severity or timing. Real systems have redundancy, workarounds and delays that a starter map leaves out.</p>
        <p><b>Backups</b> stand for redundancy: a second supplier, a battery, a manual process. A backed-up element stays up. Every real backup needs something too; the Respond step asks what.</p>
        <p><b>Weak spots</b> count how many elements each single failure would expose. It's a starting point for argument: a small number can still matter a lot.</p>
        <p><b>The Te Tiriti & place lens</b> is a draft. Its elements are questions to investigate, not statements about any iwi, hapū or organisation, and they are marked “draft”.</p>
        <p><b>Your progress</b> is a checklist of what you've tried. Nothing is scored or graded.</p></div>
      <div class="notice">Everything runs in your browser. There are no accounts or API keys, and your work stays in this browser: download a backup from My maps when you change computers.</div>
      <div class="btn-row" style="margin-top:18px"><button class="btn primary" data-action="home">Choose a map →</button></div></section>`;
  }
  const date = s => { try { return new Date(s).toLocaleString(undefined, {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}); } catch (_) { return s; } };

  /* ---------- Studio ---------- */
  function studioHTML() {
    const list = E.checklist(activity, lensesPresent().length), done = list.filter(x => x.done).length;
    const lensCount = lensesPresent().filter(c => activity.lenses[c]).length;
    return `<section class="studio"><div class="studio-title"><div><span class="eyebrow">Systems lab / ${esc(scenario.topic)}</span><h1>${esc(scenario.icon)} ${esc(scenario.title)}</h1><p>${esc(scenario.question)}</p></div>
      <div class="btn-row"><button class="btn small ghost" data-action="home">← All maps</button><button class="btn small" data-action="export">↓ Notes</button></div></div>
      <div class="stagebar" role="navigation" aria-label="Steps">${STAGES.map(([id, label], i) => `<button class="stagebutton ${stage === id ? 'active' : ''}" data-action="stage" data-stage="${id}" aria-current="${stage === id ? 'step' : 'false'}"><span class="number">${i + 1}</span>${label}</button>`).join('')}</div>
      <div class="studio-grid">
        <aside class="pane sidebar">
          <div><span class="eyebrow">The challenge</span><p style="margin-top:8px">${esc(scenario.intro)}</p><div class="step-intro">${esc(scenario.focus)}</div></div>
          <div class="section-divider"></div>
          <div class="lens-list"><div class="label-head"><h3 style="margin:0">Lenses</h3><span class="countpill">${lensCount}/${lensesPresent().length}</span></div>
            ${lensesPresent().map(id => { const v = cat(id), n = allNodes().filter(x => x.category === id).length; return `<button class="lens ${activity.lenses[id] ? 'on' : ''}" data-action="lens" data-id="${id}" aria-pressed="${!!activity.lenses[id]}" title="${esc(v.hint)}"><span><i class="indicator" style="background:${v.color}"></i>${esc(v.title)} <small class="lens-n">${n}</small>${id === 'aotearoa' ? ' <small class="draft-tag">draft</small>' : ''}</span><span class="switch" aria-hidden="true"></span></button>`; }).join('')}
            <div class="btn-row"><button class="btn small ghost" data-action="all-lenses">Show all</button><button class="btn small ghost" data-action="base-lenses">Start simple</button></div></div>
          <div class="section-divider"></div>
          <div><h3>Add to the map</h3><p>Spotted something missing? Add it as your own hypothesis.</p><div class="btn-row"><button class="btn small" data-action="add-element">＋ Add element</button><button class="btn small ghost ${connectMode ? 'selected' : ''}" data-action="connect">↗ Connect two</button></div></div>
          <div class="section-divider"></div>
          <div><div class="label-head"><h3 style="margin:0">What you've tried</h3><span class="countpill">${done}/${list.length}</span></div>
            <ul class="checklist">${list.map(x => `<li class="${x.done ? 'done' : ''}"><span aria-hidden="true">${x.done ? '✓' : '○'}</span>${esc(x.label)}</li>`).join('')}</ul>
            <p class="tiny">A record of what you've explored, not a score.</p></div>
        </aside>
        <section class="pane map-card" aria-label="Interactive system map">
          <div class="mapbar"><span class="caption">◎ SYSTEM MAP <span class="mapbar-hint">${connectMode ? (connectFrom ? `Now click what <b>${esc(node(connectFrom)?.title)}</b> connects to · Esc to cancel` : 'Click the first element to connect · Esc to cancel') : 'Click to inspect · drag to move · scroll to zoom'}</span></span>
            <div class="iconbuttons">
              ${scenario.loop ? `<button class="iconbtn wide ${loopOn ? 'on' : ''}" data-action="loop" aria-pressed="${loopOn}" title="Show a feedback loop">⟳ Loop</button>` : ''}
              <button class="iconbtn wide ${weakOn ? 'on' : ''}" data-action="weak" aria-pressed="${weakOn}" title="Show how much each single failure would expose">◆ Weak spots</button>
              <button class="iconbtn" data-action="zoom-out" aria-label="Zoom out">−</button><button class="iconbtn" data-action="zoom-in" aria-label="Zoom in">+</button><button class="iconbtn" data-action="fit" aria-label="Fit map to view" title="Fit to view">⤢</button></div></div>
          <div class="svg-frame ${connectMode ? 'connecting' : ''}"><svg id="system-svg" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="System map. Select an element to inspect it, or use the list in the panel."></svg></div>
          <div class="map-footer"><span class="legend"><i class="lg solid"></i>needs (B needs A) <i class="lg dash"></i>influences / affects <i class="lg risk"></i>at risk <i class="lg shield"></i>backed up</span><span>Rings: closer to the centre = fewer steps from the service</span></div>
        </section>
        <aside class="pane inspector" id="inspector">${inspectorHTML()}</aside>
      </div>
      <div class="notice">Autosaved to this browser. This is a simplified teaching model; elements you add are your hypotheses, and Te Tiriti & place elements are draft questions to investigate.</div></section>`;
  }
  function inspectorHTML() { return stage === 'explore' ? exploreInspector() : stage === 'stress' ? stressInspector() : stage === 'respond' ? respondInspector() : reflectInspector(); }
  function selectorHTML() {
    return `<label class="field"><span>Inspect an element</span><select id="inspect-select"><option value="">Choose an element…</option>${allNodes().filter(visible).map(n => `<option value="${esc(n.id)}" ${selectedId === n.id ? 'selected' : ''}>${esc(n.title)}</option>`).join('')}</select></label>`;
  }
  function relList(title, rels, forward) {
    if (!rels.length) return '';
    return `<div class="involvement">${title} (${rels.length})</div>${rels.map(r => { const other = node(forward ? r.target : r.source); if (!other) return ''; return `<button class="relation" data-action="select" data-id="${esc(other.id)}"><b><i class="dot" style="background:${cat(other.category).color}"></i>${esc(other.title)}${r.userCreated ? ' <small>(yours)</small>' : ''}</b><em>${esc(r.why)}</em></button>`; }).join('')}`;
  }
  function nodeCard(n, extra = '') {
    const rel = E.neighbourhood(allLinks(), n.id);
    const weak = n.id !== 'core' ? E.weakSpots([n], allLinks(), activity.backups)[0] : null;
    const needs = rel.inbound.filter(l => l.kind === 'requires'), supports = rel.outbound.filter(l => l.kind === 'requires');
    const soft = [...rel.inbound.filter(l => l.kind !== 'requires'), ...rel.outbound.filter(l => l.kind !== 'requires')];
    return `<div class="inspect-head"><span class="inspect-dot" style="background:${cat(n.category).color}"></span><span class="chip">${n.category === 'core' ? 'The visible service' : esc(cat(n.category).title)}</span>${n.draft ? '<span class="chip draft">Draft · check with your teaching team</span>' : ''}${n.userCreated ? '<span class="chip yours">Your hypothesis</span>' : ''}</div>
      <h2 class="inspect-title">${esc(n.title)}</h2><p>${esc(n.description)}</p>
      ${weak ? `<div class="inspect-info">If this breaks, <b>${weak.exposed}</b> other element${weak.exposed === 1 ? '' : 's'} ${weak.exposed === 1 ? 'is' : 'are'} at risk${weak.core ? ', <b>including the service itself</b>' : ''}.${activity.backups.includes(n.id) ? ' It has a backup.' : ''}</div>` : ''}
      ${extra}
      ${relList('Needs', needs, false)}${relList('Supports', supports, true)}${soft.map(r => r).length ? `<div class="involvement">Influences and effects (${soft.length})</div>${soft.map(r => { const other = node(r.source === n.id ? r.target : r.source); if (!other) return ''; return `<button class="relation soft" data-action="select" data-id="${esc(other.id)}"><b>${r.source === n.id ? '→' : '←'} ${esc(other.title)}</b><em>${esc(r.why)}</em></button>`; }).join('')}` : ''}
      ${!needs.length && !supports.length && !soft.length ? '<p class="tiny">No connections yet. Use “Connect two” to add one.</p>' : ''}`;
  }
  function exploreInspector() {
    const n = node(selectedId) || allNodes()[0];
    const crit = node(activity.critical);
    let compare = '';
    if (crit) {
      const ranks = E.weakSpots(allNodes(), allLinks(), activity.backups), mine = ranks.find(r => r.id === crit.id), top = ranks[0];
      compare = `<div class="prompt-card"><p><b>You chose ${esc(crit.title)}.</b> In this model, breaking it puts ${mine?.exposed ?? 0} element${mine?.exposed === 1 ? '' : 's'} at risk.${top && top.id !== crit.id ? ` The model's biggest single ripple comes from <b>${esc(node(top.id)?.title)}</b> (${top.exposed}).` : ' That is the biggest single ripple in this model.'}</p><p>Counting links isn't everything: trust, cost or who holds power can make something critical too. Does your reasoning still hold?</p></div>`;
    }
    const isCore = n.category === 'core';
    const actions = `<div class="btn-row">${isCore ? '' : `<button class="btn small ${activity.critical === n.id ? 'selected' : ''}" data-action="critical" data-id="${esc(n.id)}">${activity.critical === n.id ? '✓ Your critical element' : '☆ Mark as critical'}</button><button class="btn small" data-action="break-now" data-id="${esc(n.id)}">✕ Break it</button>`}<button class="btn small ghost" data-action="connect-from" data-id="${esc(n.id)}">↗ Connect</button>${n.userCreated ? `<button class="btn small warn" data-action="delete-element" data-id="${esc(n.id)}">Remove</button>` : ''}</div>`;
    return `<div><span class="eyebrow">1 · Explore</span>${selectorHTML()}${nodeCard(n, actions)}</div>
      <div><div class="section-divider"></div><h3>Which element is critical?</h3><p>${esc(scenario.challenge)} Mark one as critical, then explain why it matters.</p>${compare}
      <label class="field"><span>Your reasoning</span><textarea data-field="justification" placeholder="I think this is critical because…">${esc(activity.justification)}</textarea></label>
      <button class="btn primary" data-action="stage" data-stage="stress">Next: break it →</button></div>`;
  }
  function stressInspector() {
    const n = node(selectedId), r = ripple(), broken = activity.broken || [], backups = activity.backups || [];
    const visCount = allNodes().length - 1, coreDown = r.ids.includes('core');
    const sel = n && n.category !== 'core' ? `<div class="sel-card"><b>${esc(n.title)}</b><div class="btn-row"><button class="btn small ${broken.includes(n.id) ? 'warn' : ''}" data-action="toggle-break" data-id="${esc(n.id)}">${broken.includes(n.id) ? '↺ Repair it' : '✕ Break it'}</button><button class="btn small ${backups.includes(n.id) ? 'selected' : ''}" data-action="toggle-backup" data-id="${esc(n.id)}">${backups.includes(n.id) ? '⛨ Remove backup' : '⛨ Give it a backup'}</button></div></div>` : `<p class="tiny">Click any element on the map to break it or give it a backup.</p>`;
    const byDepth = {};
    r.ids.forEach(id => { if (r.depth[id] > 0) (byDepth[r.depth[id]] = byDepth[r.depth[id]] || []).push(id); });
    return `<div><span class="eyebrow">2 · Break it</span><h2 class="inspect-title">What if one part fails?</h2><p>Break an element and the ripple travels along “needs” arrows. Break more than one, or add up to ${MAX_BACKUPS} backups to stop the spread.</p>
      ${scenario.incidents?.length ? `<div class="involvement">Quick starts</div><div class="stress-list">${scenario.incidents.map(i => `<button class="stress-item ${broken.includes(i.node) ? 'active' : ''}" data-action="incident" data-id="${esc(i.node)}"><strong>${esc(i.title)}</strong><span>${esc(i.description)}</span></button>`).join('')}</div>` : ''}
      <div class="involvement">Selected element</div>${sel}
      <div class="budget">Backups used: <b>${backups.length} of ${MAX_BACKUPS}</b>${backups.length ? ` · ${backups.map(id => esc(node(id)?.title || id)).join(', ')}` : ''}</div>
      ${broken.length ? `<div class="impact-box ${coreDown ? 'down' : 'held'}"><strong>${coreDown ? `⚠ ${esc(scenario.nodes[0].title)} is at risk` : `✓ ${esc(scenario.nodes[0].title)} keeps working`}</strong>
        <p>Broken: ${broken.map(id => esc(node(id)?.title || id)).join(', ')}. ${Math.max(0, r.ids.length - broken.filter(b => !backups.includes(b)).length)} of ${visCount} elements are exposed further along.</p>
        ${Object.entries(byDepth).map(([d, ids]) => `<div class="wave-row"><span class="wave-n">${d}</span><div>${ids.map(id => `<button class="impact-path" data-action="select" data-id="${esc(id)}" title="${esc(r.reasons[id])}"><b>${esc(node(id)?.title || id)}</b><small>${esc(r.reasons[id])}</small></button>`).join('')}</div></div>`).join('')}
        ${r.held.length ? `<p class="held-line">⛨ Held by a backup: ${[...new Set(r.held)].map(id => esc(node(id)?.title)).join(', ')}</p>` : ''}
        ${r.touched.length ? `<p><b>Also worth investigating</b> (influenced, not necessarily stopped): ${r.touched.map(id => esc(node(id)?.title || id)).join(', ')}.</p>` : ''}
        <div class="btn-row"><button class="btn small" data-action="replay">▶ Replay the ripple</button><button class="btn small ghost" data-action="repair-all">↺ Repair everything</button></div>
        <p class="tiny">Possible exposure in a simple model, not a prediction. Real systems have workarounds and delays.</p></div>` : '<div class="inspect-info">Nothing is broken yet. Try a quick start, or select an element and break it.</div>'}
      <div class="section-divider"></div><p>Turn on <b>◆ Weak spots</b> to see which single failure would cause the biggest ripple. Where would your two backups do the most good?</p>
      <button class="btn primary" data-action="stage" data-stage="respond">Next: respond →</button></div>`;
  }
  function respondInspector() {
    const r = activity.response || {}, broken = (activity.broken || []).map(id => node(id)?.title).filter(Boolean);
    const f = (k, label, hint, ph) => `<label class="field"><span>${label}</span><p class="mini-caption">${hint}</p><textarea data-response="${k}" placeholder="${ph}">${esc(r[k] || '')}</textarea></label>`;
    return `<div class="reflection"><span class="eyebrow">3 · Respond</span><h2 class="inspect-title">Design a response.</h2>
      <p>${broken.length ? `You broke <b>${esc(broken.join(', '))}</b>. ` : ''}Propose a change that makes this system more resilient, fairer or kinder. Then think about what your change might break.</p>
      ${f('idea', 'Your response', 'A backup, a new process, a rule, a design change…', 'We could…')}
      ${f('intended', 'What should it improve?', 'For whom, and how would you notice?', 'It should help… because…')}
      ${f('unintended', 'What could it break, or who could it cost?', 'Every response creates new dependencies. Add them to the map if you like.', 'But it might…')}
      ${f('test', 'How could you test it cheaply?', 'A conversation, a sketch, a small trial…', 'We could try…')}
      <button class="btn primary" data-action="stage" data-stage="reflect">Next: reflect →</button></div>`;
  }
  function reflectInspector() {
    const fields = [['boundary', 'System boundary', 'What did you include, and what did you leave outside the map?'], ['people', 'People and power', 'Who benefits, who carries the risk, and who gets to decide?'], ['unexpected', 'Second-order effects', 'What indirect effect or feedback loop might appear over time?'], ['next', 'What would you check?', 'Which connection or assumption would you test with evidence or people?']];
    return `<div class="reflection"><span class="eyebrow">4 · Reflect & save</span><h2 class="inspect-title">What's the bigger picture?</h2><p>Connect the map to a real place, community or organisation. Keep assumptions labelled as assumptions.</p>
      ${fields.map(([k, t, q]) => `<label class="field"><span>${t}</span><p class="mini-caption">${q}</p><textarea data-reflect="${k}" placeholder="Think about relationships, not just technology…">${esc(activity.reflections[k] || '')}</textarea></label>`).join('')}
      <button class="btn primary" data-action="finish">${activity.completed ? '✓ Saved · save again' : 'Save to My maps'}</button>
      <div class="section-divider"></div><h3>Take it with you</h3>
      <div class="review-export"><button class="btn small" data-action="export">↓ Notes (Markdown)</button><button class="btn small" data-action="export-png">↓ Map (PNG)</button><button class="btn small" data-action="export-svg">↓ Map (SVG)</button></div>
      <p class="tiny">Then capture what you learned on your <a href="${STUDIO_CARD}" target="_blank" rel="noopener">Studio Card ↗</a>.</p>
      <div class="btn-row"><button class="btn small ghost" data-action="new-run">Start this map again</button><button class="btn small ghost" data-action="home">Explore another →</button></div></div>`;
  }

  /* ---------- Map ---------- */
  function getLayout() {
    const key = scenario.id + '|' + allNodes().length + '|' + allLinks().length;
    if (!layoutCache || layoutCache.key !== key) layoutCache = {key, ...E.layout(allNodes(), allLinks())};
    const pos = {...layoutCache.pos};
    for (const [id, p] of Object.entries(activity.positions || {})) if (pos[id]) pos[id] = p;
    return {...layoutCache, pos};
  }
  function resetCamera() { cam = {zoom: 1, x: 0, y: 0}; }
  function edgePoint(a, b, w, h) {
    const dx = b.x - a.x, dy = b.y - a.y; if (!dx && !dy) return {x: a.x, y: a.y};
    const s = Math.min(Math.abs((w / 2 + 6) / (dx || 1e-9)), Math.abs((h / 2 + 6) / (dy || 1e-9)));
    return {x: a.x + dx * s, y: a.y + dy * s};
  }
  function splitLabel(s, max) {
    const words = String(s).split(' '), lines = [''];
    words.forEach(w => { const i = lines.length - 1; if ((lines[i] + ' ' + w).trim().length > max && lines[i].length) lines.push(w); else lines[i] = (lines[i] + ' ' + w).trim(); });
    return lines.length > 2 ? [lines[0], lines.slice(1).join(' ').slice(0, max - 1) + '…'] : lines;
  }
  function renderMap(forExport) {
    const svg = document.getElementById('system-svg'); if (!svg && !forExport) return '';
    const L = getLayout(), pos = L.pos, nodes = allNodes(), links = allLinks();
    const vis = nodes.filter(visible), visIds = new Set(vis.map(n => n.id));
    const bb = E.bounds(pos, vis.map(n => n.id));
    const r = ripple(), risk = new Set(r.ids), broken = new Set(activity.broken || []), backups = new Set(activity.backups || []);
    const key = [...broken].sort().join(',') + '|' + [...backups].sort().join(',');
    const animate = !forExport && !reduceMotion && key !== rippleKey && broken.size > 0;
    if (!forExport) rippleKey = key;
    const loopIds = loopOn && scenario.loop ? scenario.loop.nodes : [];
    const weak = weakOn ? Object.fromEntries(E.weakSpots(nodes, links, [...backups]).map(w => [w.id, w])) : {};
    const maxWeak = Math.max(1, ...Object.values(weak).map(w => w.exposed));
    const focus = new Set(links.filter(l => l.source === selectedId || l.target === selectedId).flatMap(l => [l.source, l.target]));
    const kindColour = k => k === 'requires' ? '#69a2d0' : k === 'influences' ? '#d99db9' : '#b4ba80';
    const delay = id => (r.depth[id] || 0) * .45;
    let out = '';
    // Background rings and sector labels
    out += `<g class="rings" pointer-events="none">${L.rings.filter((_, i) => Object.values(L.dist).some(d => d === i + 1)).map((rad, i) => `<ellipse cx="0" cy="0" rx="${rad * L.sx}" ry="${rad}" fill="none" stroke="#3f6a7c" stroke-opacity="${(.34 - i * .07).toFixed(2)}" stroke-dasharray="3 9"/>`).join('')}</g>`;
    // Links
    let linkSvg = '';
    for (const l of links) {
      if (!visIds.has(l.source) || !visIds.has(l.target)) continue;
      const a = pos[l.source], b = pos[l.target]; if (!a || !b) continue;
      const wa = l.source === 'core' ? E.CORE_W : E.NODE_W, ha = l.source === 'core' ? E.CORE_H : E.NODE_H, wb = l.target === 'core' ? E.CORE_W : E.NODE_W, hb = l.target === 'core' ? E.CORE_H : E.NODE_H;
      const p1 = edgePoint(a, b, wa, ha), p2 = edgePoint(b, a, wb, hb);
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2, len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, bend = Math.min(40, len * .12);
      const cx = mx - (p2.y - p1.y) / len * bend, cy = my + (p2.x - p1.x) / len * bend;
      const isRisk = l.kind === 'requires' && risk.has(l.source) && risk.has(l.target);
      const isLoop = loopIds.includes(l.source) && loopIds.includes(l.target);
      const isFocus = l.source === selectedId || l.target === selectedId;
      const colour = isRisk ? '#fa8986' : isLoop ? '#f0c66a' : kindColour(l.kind);
      const strong = isRisk || isLoop || isFocus || connectMode;
      const mk = isRisk ? 'risk' : isLoop ? 'loop' : l.kind;
      linkSvg += `<path d="M${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${colour}" stroke-width="${strong ? 2.6 : 1.5}" opacity="${strong ? .95 : (broken.size ? .14 : .32)}" ${l.kind === 'requires' ? '' : 'stroke-dasharray="7 7"'} marker-end="url(#ar-${mk}${strong ? '' : '-dim'})" class="${isRisk && animate ? 'rip-edge' : ''}${isLoop ? ' loop-edge' : ''}" style="${isRisk && animate ? `animation-delay:${delay(l.target)}s` : ''}"><title>${esc(node(l.source)?.title)} → ${esc(node(l.target)?.title)}: ${esc(l.why)}</title></path>`;
    }
    out += `<g pointer-events="none">${linkSvg}</g>`;
    // Ripple waves from each broken element
    if (animate) for (const id of broken) { const p = pos[id]; if (p && !backups.has(id)) out += [0, .5, 1].map(d => `<ellipse class="ripwave" style="animation-delay:${d}s" cx="${p.x}" cy="${p.y}" rx="60" ry="40" fill="none" stroke="#fa8986" stroke-width="3" pointer-events="none"/>`).join(''); }
    // Nodes
    for (const n of vis) {
      const p = pos[n.id], isCore = n.category === 'core', w = isCore ? E.CORE_W : E.NODE_W, h = isCore ? E.CORE_H : E.NODE_H;
      const isRisk = risk.has(n.id), isBroken = broken.has(n.id) && !backups.has(n.id), isBackup = backups.has(n.id), isLoop = loopIds.includes(n.id);
      const sel = n.id === selectedId || n.id === connectFrom, dim = (broken.size && !isRisk && !isBackup && !isCore) || (selectedId && selectedId !== 'core' && !focus.has(n.id) && !broken.size && stage === 'explore' && !weakOn);
      const base = isCore ? '#6ee6cc' : cat(n.category).color;
      const col = isRisk ? '#fa8986' : isLoop ? '#f0c66a' : base;
      const fill = isBroken ? '#4a1f27' : isRisk ? '#3a2430' : isCore ? '#145050' : n.userCreated ? '#2b2a43' : n.draft ? '#2f2a22' : '#152b40';
      const label = splitLabel(n.title, isCore ? 20 : 19);
      const wk = weak[n.id];
      out += `<g data-node="${esc(n.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(n.title)}${isRisk ? ', at risk' : ''}${isBackup ? ', backed up' : ''}" class="mnode${isRisk && animate ? ' rip-node' : ''}" style="${isRisk && animate ? `animation-delay:${delay(n.id)}s;` : ''}cursor:${connectMode ? 'crosshair' : 'grab'}" opacity="${dim ? .38 : 1}">
        ${sel ? `<rect x="${-w / 2 - 6}" y="${-h / 2 - 6}" width="${w + 12}" height="${h + 12}" rx="15" fill="none" stroke="${col}" stroke-width="2" opacity=".7"/>` : ''}
        ${wk && wk.exposed ? `<rect x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="${h + 6}" rx="13" fill="#fa8986" opacity="${(.08 + .45 * wk.exposed / maxWeak).toFixed(2)}"/>` : ''}
        <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="11" fill="${fill}" stroke="${col}" stroke-width="${sel || isCore || isRisk ? 2.8 : 1.6}" ${n.userCreated || n.draft ? 'stroke-dasharray="6 4"' : ''}/>
        <rect x="${-w / 2}" y="${-h / 2}" width="6" height="${h}" rx="3" fill="${col}"/>
        ${label.map((s, i) => `<text x="0" y="${(label.length === 1 ? 6 : -4 + i * 19) + (isCore ? 1 : 0) - (n.userCreated || n.draft ? 6 : 0)}" text-anchor="middle" font-size="${isCore ? 19 : 16}" font-weight="${isCore ? 800 : 650}" fill="#eaf5f6" font-family="Inter,system-ui,sans-serif">${esc(s)}</text>`).join('')}
        ${isBroken ? `<text x="${w / 2 - 14}" y="${-h / 2 + 17}" text-anchor="middle" font-size="16" font-weight="900" fill="#ff9c9c">✕</text>` : ''}
        ${isBackup ? `<g transform="translate(${w / 2 - 2},${-h / 2 + 2})"><circle r="13" fill="#0f3b3b" stroke="#70e1cb" stroke-width="2"/><text y="5" text-anchor="middle" font-size="14" fill="#9ff6e4">⛨</text></g>` : ''}
        ${wk && wk.exposed ? `<g transform="translate(${-w / 2 + 2},${-h / 2 + 2})"><rect x="-14" y="-11" width="${wk.exposed > 9 ? 34 : 28}" height="22" rx="11" fill="#5a2430" stroke="#fa8986"/><text x="${wk.exposed > 9 ? 3 : 0}" y="5" text-anchor="middle" font-size="12" font-weight="800" fill="#ffd2d2">${wk.exposed}</text></g>` : ''}
        ${n.userCreated ? `<text x="0" y="${h / 2 - 6}" text-anchor="middle" font-size="9" fill="#ddc5ff" letter-spacing=".08em">YOUR HYPOTHESIS</text>` : n.draft ? `<text x="0" y="${h / 2 - 6}" text-anchor="middle" font-size="9" fill="#e6c79c" letter-spacing=".08em">DRAFT · TO INVESTIGATE</text>` : ''}
        <title>${esc(n.title)}: ${esc(n.description)}</title></g>`;
    }
    const defs = `<defs><pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1.1" fill="#466d80" opacity=".29"/></pattern>${[['requires', '#69a2d0'], ['influences', '#d99db9'], ['affects', '#b4ba80'], ['risk', '#fa8986'], ['loop', '#f0c66a']].map(([k, c]) => [`<marker id="ar-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`, `<marker id="ar-${k}-dim" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}" opacity=".5"/></marker>`].join('')).join('')}</defs>`;
    const vb = `${bb.x.toFixed(0)} ${bb.y.toFixed(0)} ${bb.w.toFixed(0)} ${bb.h.toFixed(0)}`;
    if (forExport) return {vb, bb, inner: `${defs}<rect x="${bb.x}" y="${bb.y}" width="${bb.w}" height="${bb.h}" fill="#0d2031"/><rect x="${bb.x}" y="${bb.y}" width="${bb.w}" height="${bb.h}" fill="url(#dots)"/>${out}`};
    svg.setAttribute('viewBox', vb);
    const cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
    svg.innerHTML = `${defs}<rect x="${bb.x - bb.w}" y="${bb.y - bb.h}" width="${bb.w * 3}" height="${bb.h * 3}" fill="url(#dots)" pointer-events="none"/><g id="viewport" transform="translate(${cam.x} ${cam.y}) translate(${cx} ${cy}) scale(${cam.zoom}) translate(${-cx} ${-cy})">${out}</g>`;
  }

  /* ---------- Map interactions ---------- */
  function initMap() {
    renderMap();
    const svg = document.getElementById('system-svg');
    svg.addEventListener('pointerdown', down); svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('keydown', e => { const g = e.target.closest('[data-node]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nodeClick(g.dataset.node); } });
    svg.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = E.clamp(cam.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), .45, 2.6); renderMap(); }, {passive: false});
  }
  function svgPoint(e) {
    const s = document.getElementById('system-svg'), r = s.getBoundingClientRect(), vb = s.viewBox.baseVal;
    const k = Math.max(vb.width / r.width, vb.height / r.height); // preserveAspectRatio: meet
    return {x: (e.clientX - r.left - r.width / 2) * k, y: (e.clientY - r.top - r.height / 2) * k};
  }
  function down(e) {
    if (e.button !== 0) return;
    const g = e.target.closest('[data-node]'), p = svgPoint(e);
    drag = {id: connectMode ? null : g?.dataset.node || null, pressed: g?.dataset.node || null, start: p, last: p, moved: false};
    e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('dragging');
  }
  function move(e) {
    if (!drag) return;
    const p = svgPoint(e), dx = p.x - drag.last.x, dy = p.y - drag.last.y;
    if (Math.abs(p.x - drag.start.x) + Math.abs(p.y - drag.start.y) > 6) drag.moved = true;
    if (drag.moved) {
      if (drag.id) { const cur = getLayout().pos[drag.id]; activity.positions[drag.id] = {x: cur.x + dx / cam.zoom, y: cur.y + dy / cam.zoom}; }
      else { cam.x += dx; cam.y += dy; }
      renderMap();
    }
    drag.last = p;
  }
  function up() {
    if (!drag) return;
    // Pointer capture sends the click to the whole map, so a tap on a node is handled here.
    const moved = drag.moved, id = drag.id, pressed = drag.pressed; drag = null;
    document.getElementById('system-svg')?.classList.remove('dragging');
    if (moved && id) saveDraft();
    if (!moved && pressed) nodeClick(pressed);
  }
  function nodeClick(id) {
    if (connectMode) {
      if (!connectFrom) { connectFrom = id; render(); return; }
      if (connectFrom === id) { connectFrom = null; render(); return; }
      const from = connectFrom; connectFrom = null; connectMode = false; linkModal(from, id); render(); return;
    }
    choose(id);
  }
  function choose(id) {
    const n = node(id); if (!n) return;
    if (n.category !== 'core' && !activity.lenses[n.category]) activity.lenses[n.category] = true;
    selectedId = id; activity.opened[id] = true; saveDraft(); render();
  }
  function toggleBreak(id) {
    const b = activity.broken || (activity.broken = []);
    if (b.includes(id)) activity.broken = b.filter(x => x !== id); else b.push(id);
    LENS_IDS.forEach(k => activity.lenses[k] = true);
    selectedId = id; activity.opened[id] = true; rippleKey = '_'; saveDraft(); render();
  }
  function toggleBackup(id) {
    const b = activity.backups || (activity.backups = []);
    if (b.includes(id)) activity.backups = b.filter(x => x !== id);
    else { if (b.length >= MAX_BACKUPS) { notify(`You have ${MAX_BACKUPS} backups. Remove one first: resilience costs something.`); return; } b.push(id); }
    rippleKey = '_'; saveDraft(); render();
  }

  /* ---------- Modals ---------- */
  function showModal(html) { modal.innerHTML = `<div class="modal-overlay" data-action="close-overlay"><section class="modal" role="dialog" aria-modal="true">${html}</section></div>`; modal.querySelector('input,textarea,select,button')?.focus(); }
  function closeModal() { modal.innerHTML = ''; }
  const catOptions = sel => LENS_IDS.map(id => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(cat(id).title)}</option>`).join('');
  function elementModal() {
    showModal(`<div class="modal-head"><h2>Add an element</h2><button class="close" data-action="close" aria-label="Close">×</button></div>
      <p>Add something the map is missing. It will be marked as your hypothesis.</p>
      <form id="new-element"><label class="field"><span>Name</span><input required maxlength="62" minlength="2" name="label" placeholder="e.g. Local language support"></label>
      <label class="field"><span>Lens</span><select name="category">${catOptions(scenario.own ? 'people' : 'people')}</select></label>
      <label class="field"><span>Why does it matter?</span><textarea name="description" required minlength="8" maxlength="320" placeholder="What role does it play?"></textarea></label>
      <label class="field"><span>Connect it to (optional)</span><select name="other"><option value="">No connection yet</option>${allNodes().map(n => `<option value="${esc(n.id)}" ${n.id === selectedId ? 'selected' : ''}>${esc(n.title)}</option>`).join('')}</select></label>
      <label class="field"><span>How?</span><select name="kind"><option value="requires">That element needs this one</option><option value="influences">This influences that element</option><option value="affects">This affects that element</option></select></label>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-action="close">Cancel</button><button class="btn primary" type="submit">Add to map</button></div></form>`);
  }
  function linkModal(source, target) {
    const a = node(source), b = node(target);
    showModal(`<div class="modal-head"><h2>Connect two elements</h2><button class="close" data-action="close" aria-label="Close">×</button></div>
      <form id="new-link"><input type="hidden" name="source" value="${esc(source)}"><input type="hidden" name="target" value="${esc(target)}">
      <p><b>${esc(a?.title)}</b> → <b>${esc(b?.title)}</b> <button type="button" class="btn small ghost" data-action="swap-link">⇄ Swap</button></p>
      <label class="field"><span>Type of connection</span><select name="kind"><option value="requires">${esc(b?.title)} needs ${esc(a?.title)} (the ripple will follow this)</option><option value="influences">${esc(a?.title)} influences ${esc(b?.title)}</option><option value="affects">${esc(a?.title)} affects ${esc(b?.title)}</option></select></label>
      <label class="field"><span>Why are they connected?</span><textarea name="why" minlength="8" maxlength="280" required placeholder="How does this relationship work? What evidence would you look for?"></textarea></label>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-action="close">Cancel</button><button class="btn primary">Add connection</button></div></form>`);
  }
  function buildModal() {
    showModal(`<div class="modal-head"><h2>Build your own map</h2><button class="close" data-action="close" aria-label="Close">×</button></div>
      <p>Choose a system you care about: a service, a place, a technology or a project. You'll add the elements yourself, then use the same tools to break it and test backups.</p>
      <form id="new-own"><label class="field"><span>What is the visible service or outcome?</span><input name="core" required minlength="2" maxlength="40" placeholder="e.g. Campus bus service"></label>
      <label class="field"><span>Your question</span><input name="question" maxlength="140" placeholder="e.g. What keeps the buses running on time?"></label>
      <label class="field"><span>What's inside your map, and what's outside?</span><textarea name="boundary" maxlength="400" placeholder="Inside: … Outside: …"></textarea></label>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-action="example-own">Start from an example</button><button class="btn primary" type="submit">Start building →</button></div></form>`);
  }
  function createOwn(core, question, boundary, example) {
    const id = 'own-' + Date.now().toString(36);
    store.own[id] = {id, title: core, core, question, boundary};
    const a = newActivity(id); LENS_IDS.forEach(k => a.lenses[k] = true);
    if (example) {
      const N = [['res', 'Residents', 'people', 'People who notice and report leaks.'], ['report', 'Leak reporting', 'data', 'How a leak gets from a resident to the people who fix it.'], ['crew', 'Maintenance team', 'people', 'The workers who find and repair leaks.'], ['pipes', 'Water network', 'infrastructure', 'Pipes, valves and meters across the neighbourhood.'], ['budget', 'Council budget', 'governance', 'Money for staff, tools and replacement pipes.'], ['loss', 'Water loss', 'ecology', 'Treated water wasted through leaks.'], ['ao-manawhenua', 'Mana whenua', 'aotearoa', AO ? AO.nodes.manawhenua.description : 'Iwi and hapū with authority in the area.']];
      a.customNodes = N.map(([nid, title, category, description]) => ({id: nid, title, category, description, userCreated: true}));
      a.customLinks = [['res', 'report', 'requires', 'Reports only exist if residents notice and send them.'], ['report', 'crew', 'requires', 'Crews need clear reports to know where to go.'], ['crew', 'core', 'requires', 'Leaks only get fixed if a crew does the work.'], ['pipes', 'core', 'requires', 'The network is what gets repaired.'], ['budget', 'crew', 'requires', 'Staff and tools need funding.'], ['pipes', 'loss', 'affects', 'Ageing pipes leak more.'], ['ao-manawhenua', 'loss', 'influences', 'Wasted water is drawn from someone’s rohe.']].map(([source, target, kind, why]) => ({source, target, kind, why, userCreated: true}));
      a.broken = []; a.opened = {core: true};
    }
    store.drafts[id] = a; persist(); closeModal(); enter(id);
    notify(example ? 'Example loaded. Change anything you like.' : 'Your map has started. Add the first element with ＋ Add element.');
  }
  function coach() {
    const sets = {
      explore: ['What has to happen just before the service works?', 'Which parts need electricity, data, materials, money or skilled people?', 'Turn on People, Ecology and Te Tiriti & place. Who sits outside the obvious boundary?', 'Pick an element and follow its “Needs” list backwards. What does that need?'],
      stress: ['Break the element you marked as critical. Was the ripple as big as you expected?', 'Turn on Weak spots. Are the biggest numbers where you thought they would be?', 'Try a backup on the element with the biggest number. What changes?', 'Break two things at once. Does the damage add up, or multiply?'],
      respond: ['Who would have to pay for or maintain your response?', 'Does your response create a new dependency? Add it to the map.', 'Could your response help one group and cost another?', 'What is the smallest test that would tell you if it works?'],
      reflect: ['Where did you draw the boundary, and why there?', 'Who has the power to change this system?', 'What is your own position in relation to it?', 'Which connection would you check with real people or evidence first?']
    };
    showModal(`<div class="modal-head"><h2>✳ A question to get unstuck</h2><button class="close" data-action="close" aria-label="Close">×</button></div><p>Systems thinking starts with curiosity, not the right diagram. Pick one:</p>${(sets[stage] || sets.explore).map(s => `<div class="hint-item">${esc(s)}</div>`).join('')}<div class="dialog-actions"><button class="btn primary" data-action="close">Back to the map →</button></div>`);
  }
  function loopModal() {
    const ids = scenario.loop.nodes.map(id => node(id)?.title || id);
    showModal(`<div class="modal-head"><h2>⟳ A reinforcing feedback loop</h2><button class="close" data-action="close" aria-label="Close">×</button></div><p><b>${esc(scenario.loop.title)}</b></p><div class="hint-item">${esc(ids.join(' → '))} → ${esc(ids[0])}</div><p>${esc(scenario.loop.insight)}</p><p class="tiny">A plausible loop, not proof that it happens everywhere. What evidence would strengthen or weaken it?</p><div class="dialog-actions"><button class="btn primary" data-action="close">See it on the map →</button></div>`);
  }

  /* ---------- Exports ---------- */
  function download(name, data, mime) { const blob = data instanceof Blob ? data : new Blob([data], {type: mime}), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
  const fileName = s => s.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  function notes(a) {
    const s = scenarioFor(a.scenarioId); if (!s) return '';
    const saveSc = scenario, saveAct = activity; scenario = s; activity = a;
    const nodes = allNodes(), links = allLinks(), name = id => nodes.find(n => n.id === id)?.title || id;
    const r = E.impact(links, a.broken || [], a.backups || []), weak = E.weakSpots(nodes, links, a.backups || []).slice(0, 3);
    const resp = a.response || {}, refl = a.reflections || {}, list = E.checklist(a, LENS_IDS.filter(c => nodes.some(n => n.category === c)).length);
    const md = `# Ripple Map: ${s.title}

Started ${date(a.createdAt)} · last changed ${date(a.updatedAt)}

## The question
${s.question}

## Elements by lens
${LENS_IDS.filter(c => nodes.some(n => n.category === c)).map(c => `### ${cat(c).title}${c === 'aotearoa' ? ' (draft lens: questions to investigate)' : ''}\n${nodes.filter(n => n.category === c).map(n => `- **${n.title}**${n.userCreated ? ' (my hypothesis)' : ''}: ${n.description}`).join('\n')}`).join('\n\n')}

## What I think is critical
**${name(a.critical) || 'Not chosen'}**

${a.justification || 'No reasoning recorded.'}

## Weak spots in this model
${weak.map(w => `- ${name(w.id)}: breaking it exposes ${w.exposed} element${w.exposed === 1 ? '' : 's'}${w.core ? ', including the service' : ''}`).join('\n')}

## What I broke
${(a.broken || []).length ? (a.broken || []).map(id => '- ' + name(id)).join('\n') : 'Nothing broken.'}
${(a.backups || []).length ? `\nBacked up: ${(a.backups || []).map(name).join(', ')}` : ''}

${r.ids.length ? `### The ripple\n${r.ids.filter(id => r.depth[id] > 0).map(id => `- ${'  '.repeat(r.depth[id] - 1)}${name(id)} (${r.depth[id]} step${r.depth[id] === 1 ? '' : 's'}): ${r.reasons[id]}`).join('\n') || '- No further elements exposed.'}\n${r.ids.includes('core') ? '\n**The service itself was exposed.**' : '\n**The service kept working in this model.**'}` : ''}

## My response
- **Idea:** ${resp.idea || 'Not recorded.'}
- **Should improve:** ${resp.intended || 'Not recorded.'}
- **Could break or cost:** ${resp.unintended || 'Not recorded.'}
- **Cheap test:** ${resp.test || 'Not recorded.'}

## Reflection
- **System boundary:** ${refl.boundary || 'Not recorded.'}
- **People and power:** ${refl.people || 'Not recorded.'}
- **Second-order effects:** ${refl.unexpected || 'Not recorded.'}
- **What I'd check next:** ${refl.next || 'Not recorded.'}

## Connections I proposed
${(a.customLinks || []).map(l => `- ${name(l.source)} → ${name(l.target)} (${l.kind === 'requires' ? 'needed by' : l.kind}): ${l.why}`).join('\n') || 'None.'}

## What I tried
${list.map(x => `- [${x.done ? 'x' : ' '}] ${x.label}`).join('\n')}

---
Ripple Map is a simplified teaching model, not an engineering assessment. Connections I added are hypotheses to test with evidence and with the people affected.
`;
    scenario = saveSc; activity = saveAct; return md;
  }
  function exportNotes(a = activity) { const s = scenarioFor(a.scenarioId); download(`Ripple_Map_${fileName(s.title)}.md`, notes(a), 'text/markdown;charset=utf-8'); notify('Notes downloaded.'); }
  function mapSVGString() {
    const {bb, inner} = renderMap(true), head = 70;
    const title = `<text x="${bb.x + 28}" y="${bb.y - head + 44}" font-size="28" font-weight="800" fill="#ecf6fa" font-family="Inter,system-ui,sans-serif">${esc(scenario.title)}</text><text x="${bb.x + bb.w - 28}" y="${bb.y - head + 44}" text-anchor="end" font-size="14" fill="#9db3c2" font-family="Inter,system-ui,sans-serif">Ripple Map · solid = needs · dashed = influences · red = at risk</text>`;
    return {w: bb.w, h: bb.h + head, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${bb.w.toFixed(0)}" height="${(bb.h + head).toFixed(0)}" viewBox="${bb.x} ${bb.y - head} ${bb.w} ${bb.h + head}"><rect x="${bb.x}" y="${bb.y - head}" width="${bb.w}" height="${head}" fill="#0b1929"/>${title}${inner}</svg>`};
  }
  function exportMap(kind) {
    const {w, h, svg} = mapSVGString(), name = 'Ripple_Map_' + fileName(scenario.title);
    if (kind === 'svg') { download(name + '.svg', svg, 'image/svg+xml'); notify('SVG map downloaded.'); return; }
    const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'})), img = new Image();
    img.onload = () => { const c = document.createElement('canvas'), k = Math.min(2, 4000 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.scale(k, k); x.drawImage(img, 0, 0, w, h); c.toBlob(b => { if (b) download(name + '.png', b); URL.revokeObjectURL(url); notify('PNG map downloaded.'); }, 'image/png'); };
    img.onerror = () => { URL.revokeObjectURL(url); notify('PNG export failed. Try SVG.'); };
    img.src = url;
  }
  function finish() {
    activity.completed = true; activity.completedAt = new Date().toISOString();
    const snap = JSON.parse(JSON.stringify(activity));
    store.history = store.history.filter(a => a.id !== snap.id); store.history.push(snap);
    saveDraft(); render(); notify('Saved to My maps.');
  }
  function openHistory(id) {
    const saved = store.history.find(a => a.id === id); if (!saved) return;
    const sc = scenarioFor(saved.scenarioId); if (!sc) { notify('The map for this entry no longer exists.'); return; }
    scenario = sc; activity = migrate(JSON.parse(JSON.stringify(saved))); store.drafts[sc.id] = activity; saveDraft();
    page = 'studio'; stage = 'reflect'; selectedId = 'core'; loopOn = weakOn = false; layoutCache = null; rippleKey = ''; resetCamera(); render(); window.scrollTo(0, 0);
  }

  /* ---------- Events ---------- */
  function act(el) {
    const a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'home': go('home'); break;
      case 'history': go('history'); break;
      case 'about': go('about'); break;
      case 'start': enter(id); break;
      case 'build': buildModal(); break;
      case 'example-own': createOwn('Fixing neighbourhood leaks', 'How does a leak get from noticed to fixed?', 'Inside: residents, reporting, the council crew and local pipes. Outside: national water policy.', true); break;
      case 'delete-own': if (confirm('Delete this map and its saved work from this browser?')) { delete store.own[id]; delete store.drafts[id]; store.history = store.history.filter(h => h.scenarioId !== id); persist(); render(); } break;
      case 'stage': stage = el.dataset.stage; connectMode = false; connectFrom = null; if (stage === 'stress') LENS_IDS.forEach(k => activity.lenses[k] = true); render(); break;
      case 'coach': if (page === 'studio') coach(); else notify('Open a map first, then press “I’m stuck” for a nudge.'); break;
      case 'close': case 'close-overlay': closeModal(); break;
      case 'lens': activity.lenses[id] = !activity.lenses[id]; saveDraft(); render(); break;
      case 'all-lenses': LENS_IDS.forEach(k => activity.lenses[k] = true); saveDraft(); render(); break;
      case 'base-lenses': activity.lenses = {...E.DEFAULT_LENSES}; saveDraft(); render(); break;
      case 'select': choose(id); break;
      case 'zoom-in': cam.zoom = Math.min(2.6, cam.zoom * 1.2); renderMap(); break;
      case 'zoom-out': cam.zoom = Math.max(.45, cam.zoom / 1.2); renderMap(); break;
      case 'fit': resetCamera(); renderMap(); break;
      case 'weak': weakOn = !weakOn; if (weakOn) notify('Numbers show how many elements each single failure would expose.'); render(); break;
      case 'loop': loopOn = !loopOn; if (loopOn) { scenario.loop.nodes.forEach(i => { const n = node(i); if (n) activity.lenses[n.category] = true; }); render(); loopModal(); } else render(); break;
      case 'critical': activity.critical = activity.critical === id ? '' : id; saveDraft(); render(); break;
      case 'break-now': stage = 'stress'; if (!(activity.broken || []).includes(id)) toggleBreak(id); else render(); break;
      case 'toggle-break': toggleBreak(id); break;
      case 'toggle-backup': toggleBackup(id); break;
      case 'incident': toggleBreak(id); break;
      case 'replay': rippleKey = '_'; renderMap(); break;
      case 'repair-all': activity.broken = []; activity.backups = []; saveDraft(); render(); break;
      case 'connect': connectMode = !connectMode; connectFrom = null; render(); break;
      case 'connect-from': connectMode = true; connectFrom = id; render(); break;
      case 'swap-link': { const f = el.closest('form'), s = f.source.value; linkModal(f.target.value, s); break; }
      case 'add-element': elementModal(); break;
      case 'delete-element': if (!confirm('Remove this element and its connections?')) break;
        activity.customNodes = activity.customNodes.filter(x => x.id !== id); activity.customLinks = activity.customLinks.filter(x => x.source !== id && x.target !== id);
        activity.broken = (activity.broken || []).filter(x => x !== id); activity.backups = (activity.backups || []).filter(x => x !== id);
        selectedId = 'core'; saveDraft(); render(); break;
      case 'finish': finish(); break;
      case 'export': exportNotes(); break;
      case 'export-svg': exportMap('svg'); break;
      case 'export-png': exportMap('png'); break;
      case 'new-run': if (confirm('Start this map again? Anything you saved stays in My maps.')) enter(scenario.id, true); break;
      case 'open-history': openHistory(id); break;
      case 'export-history': { const h = store.history.find(x => x.id === id); if (h) exportNotes(h); break; }
      case 'delete-history': if (confirm('Delete this saved map?')) { store.history = store.history.filter(x => x.id !== id); persist(); render(); } break;
      case 'backup': download('Ripple_Map_Backup_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({app: 'ripple-map', version: 2, exported: new Date().toISOString(), ...store}, null, 2), 'application/json'); notify('Backup downloaded.'); break;
      case 'import': {
        const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
        input.onchange = async () => {
          try {
            const d = JSON.parse(await input.files[0].text());
            if (d.app !== 'ripple-map' || !Array.isArray(d.history)) throw Error();
            store = {drafts: Object.fromEntries(Object.entries(d.drafts || {}).map(([k, v]) => [k, migrate(v)])), history: d.history.map(migrate), own: d.own || {}};
            persist(); render(); notify('Backup restored.');
          } catch (_) { notify('That file isn’t a Ripple Map backup.'); }
        };
        input.click(); break;
      }
    }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-action]'); if (!a) return;
    if (a.dataset.action === 'close-overlay' && e.target !== a) return;
    if (a.tagName === 'A') e.preventDefault();
    act(a);
  });
  document.addEventListener('change', e => { if (e.target.id === 'inspect-select' && e.target.value) choose(e.target.value); });
  document.addEventListener('input', e => {
    if (!activity) return;
    const t = e.target;
    if (t.dataset.field) activity[t.dataset.field] = t.value;
    else if (t.dataset.reflect) activity.reflections[t.dataset.reflect] = t.value;
    else if (t.dataset.response) { activity.response = activity.response || {}; activity.response[t.dataset.response] = t.value; }
    else return;
    saveDraft();
    // Update the checklist without re-rendering (keeps typing focus).
    const list = E.checklist(activity, lensesPresent().length), ul = document.querySelector('.checklist');
    if (ul) ul.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('done', list[i].done); li.firstChild.textContent = list[i].done ? '✓' : '○'; });
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'new-element') {
      e.preventDefault();
      const d = new FormData(f), label = E.tidy(d.get('label')), category = d.get('category'), description = E.tidy(d.get('description')), other = d.get('other'), kind = d.get('kind');
      if (!E.validateCustomNode(label, category) || description.length < 8) { notify('Give the element a name and a short reason.'); return; }
      const id = 'own-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      activity.customNodes.push({id, title: label, category, description, userCreated: true});
      if (other) activity.customLinks.push(kind === 'requires' ? {source: id, target: other, kind, why: description, userCreated: true} : {source: id, target: other, kind, why: description, userCreated: true});
      activity.lenses[category] = true; activity.opened[id] = true; selectedId = id; layoutCache = null;
      saveDraft(); closeModal(); render(); notify('Added to the map as your hypothesis.');
    } else if (f.id === 'new-link') {
      e.preventDefault();
      const d = new FormData(f), source = d.get('source'), target = d.get('target'), why = E.tidy(d.get('why')), kind = d.get('kind');
      if (source === target || !node(source) || !node(target) || why.length < 8) { notify('Describe how the two are connected.'); return; }
      activity.customLinks.push({source, target, kind, why, userCreated: true}); layoutCache = null;
      saveDraft(); closeModal(); render(); notify('Connection added.');
    } else if (f.id === 'new-own') {
      e.preventDefault();
      const d = new FormData(f), core = E.tidy(d.get('core'));
      if (core.length < 2) { notify('Name the service or outcome first.'); return; }
      createOwn(core, E.tidy(d.get('question')), E.tidy(d.get('boundary')), false);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (modal.innerHTML) closeModal(); else if (connectMode) { connectMode = false; connectFrom = null; render(); } }
  });
  window.addEventListener('resize', () => { if (page === 'studio') renderMap(); });

  /* ---------- Start ---------- */
  if (location.hash === '#build') { history.replaceState(null, '', location.pathname); render(); buildModal(); }
  else render();
  window.RippleApp = {notes: () => activity && notes(activity), state: () => ({page, stage, activity})};
})();

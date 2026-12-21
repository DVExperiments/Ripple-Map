# Ripple Map 2.0

**Everything is connected.** An interactive systems-thinking lab by DV Experiments, used on the Futures PlayLab Play page under *Think in systems*.

Students reveal the people, infrastructure, data, rules, ecology and Te Tiriti questions behind a familiar technology. Then they break one part, watch the ripple spread, test backups, design a response and reflect.

## Install on GitHub Pages
Replace the files in the `Ripple-Map` repository root with the files in this folder, keeping the same folder structure. The address stays `https://dvexperiments.github.io/Ripple-Map/`, so the Play page embed keeps working.
- `sw.js` has a new cache version, so returning visitors get the new files.
- The old `classroom.html` link now redirects to **Build your own map**.

## What changed in 2.0

### Readable map
- **New ring layout.** The visible service sits in the centre and each lens gets its own slice. An element's distance from the centre shows how many "needs" steps it is from the service.
- Elements never overlap (this is checked by the tests). Text is larger, and arrows show direction.
- You can drag to move elements or pan, scroll to zoom, and fit the map to the view.

### Break it (was Stress test)
- **Break any element, or several at once.** The three curated disruptions per map are kept as quick starts.
- **Animated ripple:** a wave spreads from the broken element, and at-risk elements light up step by step.
- **Results list:** at-risk elements grouped by step, each with the reason, plus softer effects worth investigating.
- **Backups:** give up to two elements a backup (redundancy) and see the ripple stop. The limit makes students choose.
- **Weak spots:** a toggle that shows how many elements each single failure would expose.
- When a student marks a critical element, the tool compares it with the model's biggest ripple, framed as a prompt to think, not as a mark.

### Respond (new step)
Students design a response, say what it should improve and what it could break or cost, and suggest a cheap test. This brings in the intervention design from the old Activity Mode.

### Build your own (Activity Mode merged in)
- Start a blank map for any system, or start from the neighbourhood leak-repair example.
- Add elements and use **Connect** to click two elements and say how they relate.
- Your own maps get every tool: lenses, ripples, backups, weak spots and exports.
- Your own maps appear on the home page and are saved in the browser.

### Te Tiriti & place lens (draft, for review)
- Adds 2–4 elements per map, chosen from: Te Tiriti obligations, Māori data sovereignty, mana whenua, te reo Māori, Māori health equity, cultural safety, and te reo Māori place names.
- Each element is written as a question to investigate, not a claim about any iwi, hapū or organisation. Each is labelled "draft" on the map.
- These elements only use "influences" or "affects" links, so they never drive the automatic ripple.
- **Please review it with the programme team and a cultural advisor.** Everything is in `assets/aotearoa-lens.js`. To remove the lens, delete its `<script>` line from `index.html`.

### Other changes
- **Progress is a checklist of what you've tried, not a 100-point score.** This matches the PlayLab "no progress judgements" approach.
- **Exports:**
  - Markdown notes now include weak spots, the ripple, backups, the response and the checklist.
  - SVG and PNG maps now have a title and a legend.
  - The JSON backup includes your own maps.
- **Saved work:** work saved in v1 carries over automatically (`ripple-map-v1` → `ripple-map-v2`).
- **Fixes:** fixed the Activity Mode error ("updateChecklist is not defined"). On phones, the map now comes first.

## Files
```
index.html               App entry
classroom.html           Redirect to Build your own (old link)
assets/app.js            Interface and interactions
assets/engine.js         Layout, ripple tracing, backups, weak spots, checklist
assets/content.js/.json  Curated maps (edit with tools/generate_content.py)
assets/aotearoa-lens.js  Draft Te Tiriti & place lens (edit or remove here)
assets/styles.css        Styles (v1 palette, plus a 2.0 section at the end)
sw.js                    Offline cache (v2.0.0)
tests/test_engine.cjs    `node tests/test_engine.cjs`
```

## Limits
Maps are simplified teaching models, not engineering assessments or forecasts. The ripple follows "needs" links only, and real systems have workarounds and delays. Work is stored in one browser; download a backup from My maps to move it.

MIT licence. DV Experiments, 2026.

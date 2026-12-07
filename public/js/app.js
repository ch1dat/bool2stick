(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const t = I18N.t;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const examples = [
    ['NAND', '!(A&B)'], ['NOR', '!(A+B)'], ['AOI22', '!(A&B+C&D)'], ['OAI21', '!(A&(B+C))'],
    ['AOI21', '!(A&B+C)'], ['OAI22', '!((A+B)&(C+D))'], ['ex.break', '!(A+B&C+D)'], ['AND-OR', 'A&B+C'], ['XOR', 'A^B'],
  ];
  const state = { res: null, sel: [], tab: 0, error: null };
  const files = {};

  const svgEl = (r, fluid) => fluid
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r.w} ${r.h}" width="100%" preserveAspectRatio="xMidYMid meet">${r.svg}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r.w} ${r.h}" width="${r.w}" height="${r.h}">${r.svg}</svg>`;

  function current(i) {
    const L = state.res.layouts[i];
    const o = L.options[state.sel[i]];
    return { stage: L.stage, mode: L.mode, order: o.order, nSlots: o.nSlots, pSlots: o.pSlots, m: o.m };
  }

  const node = n => `<b class="nd">${esc(n)}</b>`;

  // One table, one row per gate: shows that pMOS and nMOS walk through the same gate order.
  function stepTable(cur) {
    const cell = s => (s.brk ? `<span class="cut">${t('cut')}</span> ` : '') + `${node(s.from)} → ${node(s.to)}`;
    const rows = cur.order.map((g, i) =>
      `<tr data-step="${i + 1}"><td class="c">${i + 1}</td><td class="c g">${esc(g)}</td><td>${cell(cur.pSlots[i])}</td><td>${cell(cur.nSlots[i])}</td></tr>`).join('');
    return `<table class="steps"><thead><tr><th>${t('th.step')}</th><th>${t('th.gate')}</th><th>${t('th.p')}</th><th>${t('th.n')}</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function degreeText(name, info) {
    const degs = info.degrees.map(([n, d]) => `<span class="deg ${d % 2 ? 'odd' : ''}">${esc(n)}=${d}</span>`).join(' ');
    let concl;
    if (info.odd.length === 0) concl = `<span class="good">${t('deg.0')}</span>`;
    else if (info.odd.length === 2) concl = `<span class="good">${t('deg.2', { nodes: info.odd.map(esc).join(', ') })}</span>`;
    else concl = `<span class="warn">${t('deg.n', { k: info.odd.length })}</span>`;
    return `<li><b>${name}</b>: ${t('deg.label')} ${degs} → ${concl}.</li>`;
  }

  function optionLabel(L, i) {
    const o = L.options[i];
    const star = CMOS.cmp(o.m, L.options[0].m) === 0 ? ' ★' : '';
    return `${t('optShort', { k: i + 1 })}${star}: ${o.order.join(' → ')}`;
  }

  // ---------- render ----------
  function renderInfo() {
    const { syn, check } = state.res;
    const nT = syn.stages.reduce((s, st) => s + st.nEdges.length + st.pEdges.length, 0);
    $('info').innerHTML = `
      <div class="stat"><span>${t('stat.inputs')}</span><b>${syn.inputs.map(esc).join(', ')}</b></div>
      <div class="stat"><span>${t('stat.stages')}</span><b>${syn.stages.length}</b></div>
      <div class="stat"><span>${t('stat.tr')}</span><b>${nT}</b></div>
      <div class="stat ${check.ok ? 'ok' : 'bad'}"><span>${t('stat.check')}</span><b>${check.ok ? t('stat.ok') : '✘ ' + t('check.' + check.why)}</b></div>`;
    $('stages').innerHTML = syn.stages.map((s, i) =>
      `<li><b>${t('stage', { n: i + 1 })}</b>: <code>${esc(s.out)} = NOT(${esc(s.expr)})</code> — ${t('stageCount', { n: s.nEdges.length, p: s.pEdges.length })}</li>`).join('');
  }

  function renderSchematic() {
    const r = CMOSDraw.schematic(state.res.layouts, CMOS.dual);
    files.sch = svgEl(r);
    $('schematic').innerHTML = files.sch;
  }

  function renderEuler() {
    $('euler').innerHTML = state.res.layouts.map((L, i) => {
      const cur = current(i);
      const sel = L.options.length > 1
        ? `<label class="pick">${t('option')}: <select data-stage="${i}">${L.options.map((_, k) =>
            `<option value="${k}" ${k === state.sel[i] ? 'selected' : ''}>${esc(optionLabel(L, k))}</option>`).join('')}</select></label>` : '';
      const order = `<span class="order">${cur.order.map(g => `<span class="gate">${esc(g)}</span>`).join('<span class="arrow">→</span>')}</span>`;
      const result = L.mode === 'euler'
        ? `<p class="result">${t('res.euler', { order })}</p>`
        : `<p class="result">${t('res.break', { order, b: cur.m.breaks })}</p>`;
      const net = (title, edges, slots, top, bottom) =>
        `<div class="net"><h4>${title}</h4><div class="graph">${svgEl(CMOSDraw.graph(edges, slots, top, bottom), true)}</div></div>`;
      return `<section class="stage"><h3>${t('stage', { n: i + 1 })}: <code>${esc(L.stage.out)} = NOT(${esc(L.stage.expr)})</code></h3>
        ${result}${sel}
        ${stepTable(cur)}
        <p class="small">${t('hover')}</p>
        <div class="grid2">
          ${net(t('g.p'), L.stage.pEdges, cur.pSlots, 'VDD', L.stage.out)}
          ${net(t('g.n'), L.stage.nEdges, cur.nSlots, L.stage.out, 'GND')}
        </div>
        <details class="why"><summary>${t('why')}</summary>
          <p class="small">${t('why.deg')}</p>
          <ul>${degreeText('pMOS', L.p)}${degreeText('nMOS', L.n)}</ul>
          ${L.mode === 'euler' ? `<p class="small">${t('common', { n: L.commonCount })}</p>` : ''}
        </details></section>`;
    }).join('');
  }

  function renderStick() {
    const layouts = state.res.layouts;
    const multi = layouts.some(L => L.options.length > 1);
    $('tabs').innerHTML = layouts.length > 1 ? layouts.map((L, i) =>
      `<button type="button" class="tab ${i === state.tab ? 'on' : ''}" data-tab="${i}">${t('d.stage', { n: i + 1, out: esc(L.stage.out) })} <small>${t('tab.opts', { n: L.options.length })}</small></button>`).join('') : '';
    const L = layouts[state.tab];
    const best = L.options[0].m;
    const more = L.mode === 'euler' && L.commonCount > L.options.length
      ? t('optnote.more', { shown: L.options.length, total: L.commonCount }) : '';
    $('optnote').innerHTML = L.options.length > 1
      ? t('optnote.many', { s: state.tab + 1, n: L.options.length, more })
      : (multi ? t('optnote.oneStage', { s: state.tab + 1 }) : t('optnote.one'));
    $('gallery').innerHTML = L.options.map((o, k) => {
      const mini = CMOSDraw.stick([{ stage: L.stage, order: o.order, nSlots: o.nSlots, pSlots: o.pSlots }], { legend: false, header: false });
      const isBest = CMOS.cmp(o.m, best) === 0;
      return `<button type="button" class="opt ${k === state.sel[state.tab] ? 'on' : ''}" data-opt="${k}">
        <div class="opthead"><b>${t('opt.title', { k: k + 1 })}</b>${isBest ? `<span class="badge">${t('opt.best')}</span>` : ''}</div>
        <div class="optorder">${o.order.map(esc).join(' → ')}</div>
        <div class="mini">${svgEl(mini, true)}</div>
        <div class="metrics">
          <span title="${esc(t('m.breaksT'))}">✂ ${o.m.breaks}</span>
          <span title="${esc(t('m.colsT'))}">↔ ${t('m.cols', { n: o.m.cols })}</span>
          <span title="${esc(t('m.tracksT'))}">≡ ${t('m.tracks', { n: o.m.tracks })}</span>
          <span title="${esc(t('m.wireT'))}">⌇ ${o.m.wire}</span>
        </div></button>`;
    }).join('');
    const r = CMOSDraw.stick(layouts.map((_, i) => current(i)));
    files.stick = svgEl(r);
    $('stick').innerHTML = files.stick;
    $('chosen').textContent = layouts.map((_, i) => t('chosen', { s: i + 1, k: state.sel[i] + 1 })).join(' · ');
  }

  function renderError() {
    $('err').textContent = state.error ? '⚠ ' + t('err.' + state.error.key, state.error.params) : '';
  }

  function renderAll() {
    renderError();
    if (!state.res) return;
    renderInfo(); renderSchematic(); renderEuler(); renderStick();
  }

  function renderChips() {
    $('chips').innerHTML = examples.map(([n, e]) =>
      `<button class="chip" type="button" data-expr="${esc(e)}"><b>${esc(n.startsWith('ex.') ? t(n) : n)}</b> ${esc(e)}</button>`).join('');
  }

  function run() {
    state.error = null;
    let res;
    try { res = CMOS.build($('expr').value); } catch (e) {
      state.error = e.key ? e : { key: 'op', params: {} };
      state.res = null;
      $('out').hidden = true;
      renderError();
      return;
    }
    state.res = res;
    state.sel = res.layouts.map(() => 0);
    // open the tab of the stage with the most transistors (usually the main gate)
    let k = 0;
    res.layouts.forEach((L, i) => { if (L.stage.nEdges.length > res.layouts[k].stage.nEdges.length) k = i; });
    state.tab = k;
    renderAll();
    $('out').hidden = false;
  }

  function setLang(lang) {
    I18N.set(lang);
    I18N.apply(document);
    $('lang').value = I18N.get();
    renderChips();
    renderAll();
  }

  function download(name, svg) {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- events ----------
  $('lang').innerHTML = Object.entries(I18N.LANGS).map(([code, name]) => `<option value="${code}">${name}</option>`).join('');
  $('lang').addEventListener('change', e => setLang(e.target.value));
  $('go').addEventListener('click', run);
  $('expr').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  $('dl-sch').addEventListener('click', () => files.sch && download('cmos-schematic.svg', files.sch));
  $('dl-stick').addEventListener('click', () => files.stick && download('stick-diagram.svg', files.stick));
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (b) { $('expr').value = b.dataset.expr; run(); }
  });
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) { state.tab = +b.dataset.tab; renderStick(); }
  });
  $('gallery').addEventListener('click', e => {
    const b = e.target.closest('[data-opt]');
    if (b) { state.sel[state.tab] = +b.dataset.opt; renderEuler(); renderStick(); }
  });
  // Hovering a table row highlights the same step on both graphs.
  const highlight = (e, on) => {
    const tr = e.target.closest('tr[data-step]');
    if (!tr) return;
    tr.closest('.stage').querySelectorAll(`[data-step="${tr.dataset.step}"]`).forEach(el => el.classList.toggle('hl', on));
  };
  $('euler').addEventListener('mouseover', e => highlight(e, true));
  $('euler').addEventListener('mouseout', e => highlight(e, false));
  $('euler').addEventListener('change', e => {
    const s = e.target.closest('select[data-stage]');
    if (s) { state.sel[+s.dataset.stage] = +s.value; state.tab = +s.dataset.stage; renderEuler(); renderStick(); }
  });

  $('expr').value = examples[2][1];
  I18N.set(I18N.detect(), false);
  I18N.apply(document);
  $('lang').value = I18N.get();
  renderChips();
  run();
})();

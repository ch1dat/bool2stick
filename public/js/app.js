(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const examples = [
    ['NAND', '!(A&B)'], ['NOR', '!(A+B)'], ['AOI22', '!(A&B+C&D)'], ['OAI21', '!(A&(B+C))'],
    ['AOI21', '!(A&B+C)'], ['OAI22', '!((A+B)&(C+D))'], ['Cần break', '!(A+B&C+D)'], ['AND-OR', 'A&B+C'], ['XOR', 'A^B'],
  ];
  const state = { res: null, sel: [], tab: 0 };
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
    const cell = s => (s.brk ? '<span class="cut">✂ ngắt, nhảy sang</span> ' : '') + `${node(s.from)} → ${node(s.to)}`;
    const rows = cur.order.map((g, i) =>
      `<tr data-step="${i + 1}"><td class="c">${i + 1}</td><td class="c g">${esc(g)}</td><td>${cell(cur.pSlots[i])}</td><td>${cell(cur.nSlots[i])}</td></tr>`).join('');
    return `<table class="steps"><thead><tr><th>Bước</th><th>Cổng</th><th>pMOS: đi từ → đến</th><th>nMOS: đi từ → đến</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function degreeText(name, info) {
    const degs = info.degrees.map(([n, d]) => `<span class="deg ${d % 2 ? 'odd' : ''}">${esc(n)}=${d}</span>`).join(' ');
    let concl;
    if (info.odd.length === 0) concl = '<span class="good">không có đỉnh bậc lẻ → đi được hết các cạnh (bắt đầu ở đâu cũng được)</span>';
    else if (info.odd.length === 2) concl = `<span class="good">2 đỉnh bậc lẻ (${info.odd.map(esc).join(', ')}) → đi được hết các cạnh, nhưng phải bắt đầu từ một trong hai đỉnh này</span>`;
    else concl = `<span class="warn">${info.odd.length} đỉnh bậc lẻ → không thể đi hết các cạnh một mạch, phải ngắt diffusion</span>`;
    return `<li><b>${name}</b>: bậc đỉnh ${degs} → ${concl}.</li>`;
  }

  function optionLabel(L, i) {
    const o = L.options[i];
    const best = L.options[0].m;
    const star = CMOS.cmp(o.m, best) === 0 ? ' ★' : '';
    return `PA ${i + 1}${star}: ${o.order.join(' → ')}`;
  }

  // ---------- render ----------
  function renderInfo() {
    const { syn, check } = state.res;
    const nT = syn.stages.reduce((s, t) => s + t.nEdges.length + t.pEdges.length, 0);
    $('info').innerHTML = `
      <div class="stat"><span>Biến vào</span><b>${syn.inputs.map(esc).join(', ')}</b></div>
      <div class="stat"><span>Số tầng CMOS</span><b>${syn.stages.length}</b></div>
      <div class="stat"><span>Số transistor</span><b>${nT}</b></div>
      <div class="stat ${check.ok ? 'ok' : 'bad'}"><span>Kiểm tra bảng chân trị</span><b>${check.ok ? '✔ Đúng' : '✘ ' + esc(check.why)}</b></div>`;
    $('stages').innerHTML = syn.stages.map((s, i) =>
      `<li><b>Tầng ${i + 1}</b>: <code>${esc(s.out)} = NOT(${esc(s.expr)})</code> — ${s.nEdges.length} nMOS + ${s.pEdges.length} pMOS</li>`).join('');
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
        ? `<label class="pick">Phương án: <select data-stage="${i}">${L.options.map((_, k) =>
            `<option value="${k}" ${k === state.sel[i] ? 'selected' : ''}>${esc(optionLabel(L, k))}</option>`).join('')}</select></label>` : '';
      const order = cur.order.map(g => `<span class="gate">${esc(g)}</span>`).join('<span class="arrow">→</span>');
      const result = L.mode === 'euler'
        ? `<p class="result">Kết quả: thứ tự cổng <span class="order">${order}</span> <span class="good">✔ giống nhau ở pMOS và nMOS, không cần ngắt diffusion</span></p>`
        : `<p class="result">Kết quả: thứ tự cổng <span class="order">${order}</span> <span class="warn">⚠ không có thứ tự chung hoàn hảo, cần ${cur.m.breaks} chỗ ngắt diffusion (✂)</span></p>`;
      const net = (title, edges, slots, top, bottom) =>
        `<div class="net"><h4>${title}</h4><div class="graph">${svgEl(CMOSDraw.graph(edges, slots, top, bottom), true)}</div></div>`;
      return `<section class="stage"><h3>Tầng ${i + 1}: <code>${esc(L.stage.out)} = NOT(${esc(L.stage.expr)})</code></h3>
        ${result}${sel}
        ${stepTable(cur)}
        <p class="small">Rê chuột vào một dòng trong bảng để thấy cạnh tương ứng trên đồ thị.</p>
        <div class="grid2">
          ${net('Đồ thị pMOS (kéo lên)', L.stage.pEdges, cur.pSlots, 'VDD', L.stage.out)}
          ${net('Đồ thị nMOS (kéo xuống)', L.stage.nEdges, cur.nSlots, L.stage.out, 'GND')}
        </div>
        <details class="why"><summary>Vì sao tìm được đường đi này?</summary>
          <p class="small">Bậc của một đỉnh là số cạnh (transistor) nối vào đỉnh đó. Muốn đi hết mọi cạnh, mỗi cạnh đúng một lần, thì đồ thị phải có 0 hoặc 2 đỉnh bậc lẻ.</p>
          <ul>${degreeText('pMOS', L.p)}${degreeText('nMOS', L.n)}</ul>
          ${L.mode === 'euler' ? `<p class="small">Tầng này có ${L.commonCount} thứ tự cổng dùng được cho cả hai mạng (đã gộp các thứ tự đảo ngược). Chọn thứ tự khác ở ô "Phương án" hoặc ở phần 3.</p>` : ''}
        </details></section>`;
    }).join('');
  }

  function renderStick() {
    const layouts = state.res.layouts;
    const multi = layouts.filter(L => L.options.length > 1);
    // stage tabs
    $('tabs').innerHTML = layouts.length > 1 ? layouts.map((L, i) =>
      `<button type="button" class="tab ${i === state.tab ? 'on' : ''}" data-tab="${i}">Tầng ${i + 1} → ${esc(L.stage.out)} <small>${L.options.length} PA</small></button>`).join('') : '';
    const L = layouts[state.tab];
    const best = L.options[0].m;
    $('optnote').innerHTML = L.options.length > 1
      ? `Tầng ${state.tab + 1} có <b>${L.options.length}</b> phương án${L.mode === 'euler' && L.commonCount > L.options.length ? ` (hiện ${L.options.length}/${L.commonCount} tốt nhất)` : ''}. ★ = tối ưu nhất (có thể có nhiều phương án cùng tối ưu). Bấm vào một phương án để xem lớn ở dưới.`
      : (multi.length ? `Tầng ${state.tab + 1} chỉ có một cách sắp xếp.` : 'Mạch này chỉ có một cách sắp xếp.');
    $('gallery').innerHTML = L.options.map((o, k) => {
      const mini = CMOSDraw.stick([{ stage: L.stage, order: o.order, nSlots: o.nSlots, pSlots: o.pSlots }], { legend: false, header: false });
      const isBest = CMOS.cmp(o.m, best) === 0;
      return `<button type="button" class="opt ${k === state.sel[state.tab] ? 'on' : ''}" data-opt="${k}">
        <div class="opthead"><b>Phương án ${k + 1}</b>${isBest ? '<span class="badge">★ Tối ưu</span>' : ''}</div>
        <div class="optorder">${o.order.map(esc).join(' → ')}</div>
        <div class="mini">${svgEl(mini, true)}</div>
        <div class="metrics">
          <span title="Số diffusion break">✂ ${o.m.breaks}</span>
          <span title="Độ rộng tính theo số cột poly">↔ ${o.m.cols} cột</span>
          <span title="Số đường metal nối nội bộ">≡ ${o.m.tracks} track</span>
          <span title="Tổng chiều dài dây metal ngang (đơn vị: bước poly)">⌇ ${o.m.wire}</span>
        </div></button>`;
    }).join('');
    const r = CMOSDraw.stick(layouts.map((_, i) => current(i)));
    files.stick = svgEl(r);
    $('stick').innerHTML = files.stick;
    $('chosen').textContent = layouts.map((_, i) => `Tầng ${i + 1}: PA ${state.sel[i] + 1}`).join(' · ');
  }

  function renderAll() {
    renderInfo(); renderSchematic(); renderEuler(); renderStick();
  }

  function run() {
    const err = $('err');
    err.textContent = '';
    let res;
    try { res = CMOS.build($('expr').value); } catch (e) { err.textContent = '⚠ ' + e.message; $('out').hidden = true; return; }
    state.res = res;
    state.sel = res.layouts.map(() => 0);
    // open the tab of the stage with most choices (usually the main gate)
    let t = 0;
    res.layouts.forEach((L, i) => { if (L.stage.nEdges.length > res.layouts[t].stage.nEdges.length) t = i; });
    state.tab = t;
    renderAll();
    $('out').hidden = false;
  }

  function download(name, svg) {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- events ----------
  $('go').addEventListener('click', run);
  $('expr').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  $('dl-sch').addEventListener('click', () => files.sch && download('cmos-schematic.svg', files.sch));
  $('dl-stick').addEventListener('click', () => files.stick && download('stick-diagram.svg', files.stick));
  $('chips').innerHTML = examples.map(([n, e]) => `<button class="chip" type="button" data-expr="${esc(e)}"><b>${esc(n)}</b> ${esc(e)}</button>`).join('');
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
  run();
})();

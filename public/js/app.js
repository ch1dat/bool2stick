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

  const nodeCls = n => (n === 'VDD' || n === 'GND') ? 'nd rail' : (n === 'OUT' || /^n\d|^!/.test(n)) ? 'nd out' : 'nd';
  function chain(slots) {
    let h = `<span class="${nodeCls(slots[0].from)}">${esc(slots[0].from)}</span>`;
    slots.forEach((s, i) => {
      if (s.brk) h += `<span class="cut" title="Diffusion break">✂ ngắt</span><span class="${nodeCls(s.from)}">${esc(s.from)}</span>`;
      h += `<span class="ed"><b>${i + 1}</b>${esc(s.gate)}</span><span class="${nodeCls(s.to)}">${esc(s.to)}</span>`;
    });
    return `<div class="chain">${h}</div>`;
  }

  function degreeText(info) {
    const degs = info.degrees.map(([n, d]) => `<span class="deg ${d % 2 ? 'odd' : ''}">${esc(n)}: ${d}</span>`).join('');
    let concl;
    if (info.odd.length === 0) concl = '<span class="good">0 đỉnh bậc lẻ → có <b>chu trình Euler</b> (bắt đầu ở đâu cũng được, kết thúc tại chính đỉnh đó).</span>';
    else if (info.odd.length === 2) concl = `<span class="good">2 đỉnh bậc lẻ (${info.odd.map(esc).join(', ')}) → có <b>đường Euler</b>, bắt buộc bắt đầu ở một đỉnh lẻ và kết thúc ở đỉnh lẻ còn lại.</span>`;
    else concl = `<span class="warn">${info.odd.length} đỉnh bậc lẻ → <b>không có đường Euler</b>, buộc phải ngắt diffusion.</span>`;
    return `<div class="degs">Bậc của từng đỉnh: ${degs}</div><p class="concl">${concl}</p>`;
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
      const banner = L.mode === 'euler'
        ? `<div class="banner good"><div><div class="lbl">Thứ tự cổng chung cho nMOS và pMOS</div>
             <div class="order">${cur.order.map(g => `<span class="gate">${esc(g)}</span>`).join('<span class="arrow">→</span>')}</div>
             <div class="small">Có ${L.commonCount} thứ tự chung khác nhau (đã gộp các thứ tự đảo ngược). Không cần diffusion break.</div></div>${sel}</div>`
        : `<div class="banner warn"><div><div class="lbl">Không có thứ tự Euler chung — dùng thứ tự</div>
             <div class="order">${cur.order.map(g => `<span class="gate">${esc(g)}</span>`).join('<span class="arrow">→</span>')}</div>
             <div class="small">Cần ${cur.m.breaks} diffusion break (chỗ ✂). Đây là số break ít nhất tìm được.</div></div>${sel}</div>`;
      const net = (title, edges, slots, top, bottom, info) => {
        const g = CMOSDraw.graph(edges, slots, top, bottom);
        return `<div class="net"><h4>${title}</h4>
          <div class="graph">${svgEl(g, true)}</div>
          ${degreeText(info)}
          <div class="lbl">Đường đi (số tím = thứ tự đi qua transistor):</div>${chain(slots)}</div>`;
      };
      return `<section class="stage"><h3>Tầng ${i + 1} · <code>${esc(L.stage.out)} = NOT(${esc(L.stage.expr)})</code></h3>
        ${banner}
        <div class="grid2">
          ${net('Mạng kéo lên — pMOS', L.stage.pEdges, cur.pSlots, 'VDD', L.stage.out, L.p)}
          ${net('Mạng kéo xuống — nMOS', L.stage.nEdges, cur.nSlots, L.stage.out, 'GND', L.n)}
        </div></section>`;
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
  $('euler').addEventListener('change', e => {
    const s = e.target.closest('select[data-stage]');
    if (s) { state.sel[+s.dataset.stage] = +s.value; state.tab = +s.dataset.stage; renderEuler(); renderStick(); }
  });

  $('expr').value = examples[2][1];
  run();
})();

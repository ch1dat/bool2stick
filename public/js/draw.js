/* SVG drawing: CMOS schematic, Euler graph, stick diagram. Each returns { svg, w, h } (inner markup). */
(function (root) {
  'use strict';

  const C = {
    ink: '#1f2937', dim: '#6b7280', faint: '#cbd5e1',
    poly: '#dc2626', ndiff: '#16a34a', pdiff: '#f59e0b', metal: '#2563eb', step: '#7c3aed',
    start: '#16a34a', end: '#ea580c',
  };
  const T = (k, p) => (root.I18N ? root.I18N.t(k, p) : k);
  const FONT = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const ln = (x1, y1, x2, y2, col = C.ink, w = 1.6, extra = '') =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
  const dot = (x, y, col = C.ink, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`;
  const txt = (x, y, s, size = 12, anchor = 'start', col = C.ink, bold = false) =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${col}" font-family="${FONT}"${bold ? ' font-weight="700"' : ''}>${esc(s)}</text>`;
  const wrap = (w, h, body) => ({ w, h, svg: `<rect width="${w}" height="${h}" fill="#fff"/>` + body });
  // CJK characters are roughly twice as wide as Latin ones.
  const textW = (s, size) => [...String(s)].reduce((w, ch) => w + (/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1.05 : 0.62), 0) * size;

  // Legend laid out in rows so every swatch keeps its name, whatever the width.
  function legend(o, items, x0, y0, maxW) {
    let x = x0, y = y0;
    for (const it of items) {
      const w = 22 + textW(it.name, 11) + 18;
      if (x > x0 && x + w > x0 + maxW) { x = x0; y += 20; }
      o.push(it.swatch(x, y - 9));
      o.push(txt(x + 20, y, it.name, 11, 'start', C.ink));
      x += w;
    }
    return y - y0 + 20;
  }

  // ================= Schematic =================
  const TW = 76, TH = 70, TX = 60;

  function transistor(out, x, y, gate, type) {
    out.push(ln(x + TX, y, x + TX, y + 18), ln(x + 46, y + 18, x + TX, y + 18));
    out.push(ln(x + TX, y + TH, x + TX, y + 52), ln(x + 46, y + 52, x + TX, y + 52));
    out.push(ln(x + 46, y + 18, x + 46, y + 52, C.ink, 2.2));
    out.push(ln(x + 40, y + 18, x + 40, y + 52, C.ink, 2.2));
    if (type === 'n') out.push(ln(x + 22, y + 35, x + 40, y + 35));
    else {
      out.push(ln(x + 22, y + 35, x + 32, y + 35));
      out.push(`<circle cx="${x + 36}" cy="${y + 35}" r="4" fill="#fff" stroke="${C.ink}" stroke-width="1.6"/>`);
    }
    out.push(txt(x + 18, y + 39, gate, 12, 'end', C.poly, true));
  }

  function block(t, type) {
    if (t.t === 'v') return { w: TW, h: TH, tx: TX, draw: (o, x, y) => transistor(o, x, y, t.n, type) };
    const kids = t.k.map(c => block(c, type));
    if (t.t === 'and') {
      const GAP = 12;
      const maxTx = Math.max(...kids.map(k => k.tx));
      const w = Math.max(...kids.map(k => maxTx - k.tx + k.w));
      const h = kids.reduce((s, k) => s + k.h, 0) + GAP * (kids.length - 1);
      return {
        w, h, tx: maxTx,
        draw(o, x, y) {
          let cy = y;
          kids.forEach((k, i) => {
            k.draw(o, x + maxTx - k.tx, cy);
            cy += k.h;
            if (i < kids.length - 1) { o.push(ln(x + maxTx, cy, x + maxTx, cy + GAP)); cy += GAP; }
          });
        },
      };
    }
    const M = 14, SP = 10;
    const w = kids.reduce((s, k) => s + k.w, 0) + SP * (kids.length - 1);
    const h = Math.max(...kids.map(k => k.h)) + 2 * M;
    const cxs = []; let off = 0;
    kids.forEach(k => { cxs.push(off + k.tx); off += k.w + SP; });
    const tx = Math.round((cxs[0] + cxs[cxs.length - 1]) / 2);
    return {
      w, h, tx,
      draw(o, x, y) {
        let ox = 0;
        kids.forEach((k, i) => {
          k.draw(o, x + ox, y + M);
          const cx = x + cxs[i];
          o.push(ln(cx, y, cx, y + M), ln(cx, y + M + k.h, cx, y + h));
          if (i > 0 && i < kids.length - 1) o.push(dot(cx, y), dot(cx, y + h));
          ox += k.w + SP;
        });
        o.push(ln(x + cxs[0], y, x + cxs[cxs.length - 1], y), ln(x + cxs[0], y + h, x + cxs[cxs.length - 1], y + h));
        o.push(dot(x + tx, y), dot(x + tx, y + h));
      },
    };
  }

  function schematic(layouts, dualFn) {
    const parts = layouts.map(L => {
      const nb = block(L.stage.tree, 'n'), pb = block(dualFn(L.stage.tree), 'p');
      const tx = Math.max(nb.tx, pb.tx);
      const w = Math.max(tx - nb.tx + nb.w, tx - pb.tx + pb.w, 110) + 90;
      const h = 56 + pb.h + 32 + nb.h + 40;
      return { L, nb, pb, tx, w, h };
    });
    const H0 = Math.max(...parts.map(p => p.h)) + 10;
    let x = 20;
    const o = [];
    parts.forEach((p, idx) => {
      const y = 50, cx = x + p.tx;
      o.push(txt(x, 20, T('d.stage', { n: idx + 1, out: p.L.stage.out }), 12, 'start', C.ink, true));
            o.push(ln(cx - 18, y, cx + 18, y, C.ink, 2.4), ln(cx, y, cx, y + 20), txt(cx + 22, y + 4, 'VDD', 11, 'start', C.dim));
      const pTop = y + 20;
      p.pb.draw(o, x + p.tx - p.pb.tx, pTop);
      const outY = pTop + p.pb.h + 16;
      o.push(ln(cx, pTop + p.pb.h, cx, outY), ln(cx, outY, cx, outY + 16));
      const nTop = outY + 16;
      p.nb.draw(o, x + p.tx - p.nb.tx, nTop);
      const rx = x + Math.max(p.tx - p.pb.tx + p.pb.w, p.tx - p.nb.tx + p.nb.w) + 8;
      o.push(txt(rx, pTop + p.pb.h / 2 + 4, 'pMOS', 10, 'start', C.dim), txt(rx, nTop + p.nb.h / 2 + 4, 'nMOS', 10, 'start', C.dim));
      o.push(dot(cx, outY, C.ink, 3.5), ln(cx, outY, cx + 44, outY), txt(cx + 48, outY + 4, p.L.stage.out, 13, 'start', C.metal, true));
      const gY = nTop + p.nb.h;
            o.push(ln(cx, gY, cx, gY + 14), ln(cx - 18, gY + 14, cx + 18, gY + 14, C.ink, 2.4), ln(cx - 11, gY + 19, cx + 11, gY + 19), ln(cx - 5, gY + 24, cx + 5, gY + 24));
      o.push(txt(cx + 24, gY + 18, 'GND', 11, 'start', C.dim));
      x += p.w;
      if (idx < parts.length - 1) o.push(ln(x - 20, 10, x - 20, H0 - 10, C.faint, 1, 'stroke-dasharray="4 4"'));
    });
    const W = x + 10;
    const items = [
      { name: T('leg.in'), swatch: (a, b) => txt(a + 7, b + 9, 'A', 11, 'middle', C.poly, true) },
      { name: T('leg.out'), swatch: (a, b) => txt(a + 7, b + 9, 'Y', 11, 'middle', C.metal, true) },
      { name: T('leg.pmos'), swatch: (a, b) => `<circle cx="${a + 7}" cy="${b + 5}" r="4" fill="#fff" stroke="${C.ink}" stroke-width="1.6"/>` },
    ];
    const lo = [];
    const lh = legend(lo, items, 20, H0 + 12, W - 30);
    return wrap(W, H0 + lh + 10, o.join('') + lo.join(''));
  }

  // ================= Euler graph =================
  // Nodes = circuit nets, edges = transistors. Edge label = step number in the Euler trail + gate signal.
  function graph(edges, slots, top, bottom) {
    const nodes = [...new Set(edges.flatMap(e => [e.a, e.b]))];
    const adj = new Map(nodes.map(n => [n, []]));
    edges.forEach(e => { adj.get(e.a).push(e.b); adj.get(e.b).push(e.a); });
    const dist = new Map([[top, 0]]);
    const q = [top];
    while (q.length) {
      const v = q.shift();
      for (const w of adj.get(v)) if (!dist.has(w)) { dist.set(w, dist.get(v) + 1); q.push(w); }
    }
    let maxL = 0;
    nodes.forEach(n => { if (n !== bottom) maxL = Math.max(maxL, dist.get(n) || 0); });
    const groups = [];
    nodes.forEach(n => {
      const l = n === bottom ? maxL + 1 : (dist.get(n) || 0);
      (groups[l] = groups[l] || []).push(n);
    });
    const W = 340, LH = 100, TOP = 34;
    const pos = new Map();
    groups.forEach((g, l) => g.sort().forEach((n, i) => pos.set(n, { x: W * (i + 1) / (g.length + 1), y: TOP + l * LH })));
    const H = TOP * 2 + (groups.length - 1) * LH;

    const stepOf = new Map();
    slots.forEach((s, i) => stepOf.set(s.edge, i + 1));
    const pairs = new Map();
    edges.forEach(e => {
      const k = [e.a, e.b].sort().join('|');
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push(e);
    });
    const o = [], labels = [];
    for (const [k, es] of pairs) {
      const [na, nb] = k.split('|');
      const p1 = pos.get(na), p2 = pos.get(nb);
      const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      es.forEach((e, i) => {
        const off = (i - (es.length - 1) / 2) * 120;
        const cx = (p1.x + p2.x) / 2 + nx * off, cy = (p1.y + p2.y) / 2 + ny * off;
        const st = stepOf.get(e.id);
        o.push(`<path data-step="${st}" d="M${p1.x},${p1.y} Q${cx},${cy} ${p2.x},${p2.y}" fill="none" stroke="#94a3b8" stroke-width="2.2"/>`);
        const lx = (p1.x + p2.x) / 2 + nx * off / 2, ly = (p1.y + p2.y) / 2 + ny * off / 2;
        const gw = textW(e.gate, 12);
        labels.push(`<g data-step="${st}">`);
        labels.push(`<rect x="${lx - 13}" y="${ly - 11}" width="${gw + 32}" height="22" rx="11" fill="#fff" stroke="${C.faint}"/>`);
        labels.push(`<circle cx="${lx}" cy="${ly}" r="9" fill="${C.step}"/>`, txt(lx, ly + 4, st, 11, 'middle', '#fff', true));
        labels.push(txt(lx + 13, ly + 4, e.gate, 12, 'start', C.poly, true), '</g>');
      });
    }
    const start = slots[0].from, end = slots[slots.length - 1].to;
    const nodesSvg = nodes.map(n => {
      const p = pos.get(n);
      const rail = n === 'VDD' || n === 'GND';
      const fill = rail ? '#e5e7eb' : (n === top || n === bottom ? '#dbeafe' : '#fff');
      let s = `<circle cx="${p.x}" cy="${p.y}" r="18" fill="${fill}" stroke="${C.ink}" stroke-width="1.4"/>`;
      if (n === start) s += `<circle cx="${p.x}" cy="${p.y}" r="22" fill="none" stroke="${C.start}" stroke-width="3"/>`;
      if (n === end) s += `<circle cx="${p.x}" cy="${p.y}" r="${n === start ? 26 : 22}" fill="none" stroke="${C.end}" stroke-width="3" stroke-dasharray="${n === start ? '5 4' : ''}"/>`;
      return s + txt(p.x, p.y + 4, n, n.length > 3 ? 9 : 11, 'middle', C.ink, true);
    });
    return wrap(W, H, o.join('') + labels.join('') + nodesSvg.join(''));
  }

  // ================= Stick diagram =================
  function stick(layouts, opts = {}) {
    const showLegend = opts.legend !== false, showHeader = opts.header !== false;
    const G = root.CMOS.geometry;
    const consumed = new Set();
    layouts.forEach(L => L.order.forEach(g => consumed.add(g)));
    const LM = 64;
    let cx = LM;
    const tracks = new Map();
    const stagesD = [];
    let maxT = 1;

    for (const L of layouts) {
      const g = G(L.order, L.nSlots, L.pSlots);
      const shift = R => ({ contacts: R.contacts.map(c => ({ x: c.x + cx, node: c.node })), runs: R.runs.map(([a, b]) => [a + cx, b + cx]) });
      const gx = g.gx.map(x => x + cx), N = shift(g.N), P = shift(g.P);
      const nodeC = new Map();
      [['p', P], ['n', N]].forEach(([r, R]) => R.contacts.forEach(c => {
        if (c.node === 'VDD' || c.node === 'GND') return;
        if (!nodeC.has(c.node)) nodeC.set(c.node, []);
        nodeC.get(c.node).push({ x: c.x, row: r });
      }));
      // Track order: pMOS-only nets near the pMOS row, shared nets in the middle, nMOS-only nets near nMOS.
      const side = cs => (cs.every(c => c.row === 'p') ? 0 : cs.every(c => c.row === 'n') ? 2 : 1);
      const need = [...nodeC].filter(([node, cs]) => cs.length >= 2 || consumed.has(node))
        .sort((a, b) => (side(a[1]) - side(b[1])) || (Math.min(...a[1].map(c => c.x)) - Math.min(...b[1].map(c => c.x))));
      let idx = 0;
      for (const [node, cs] of need) {
        tracks.set(node, { idx: idx++, x0: Math.min(...cs.map(c => c.x)), x1: Math.max(...cs.map(c => c.x)), cs });
      }
      maxT = Math.max(maxT, idx);
      const taps = [];
      gx.forEach((x, i) => {
        const t = tracks.get(L.order[i]);
        if (t) { t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x); taps.push({ x, node: L.order[i] }); }
      });
      stagesD.push({ L, gx, N, P, taps, startX: cx, endX: cx + g.width });
      cx += g.width + 48;
    }

    const W = Math.max(cx - 20, 300);
    const vddY = showHeader ? 52 : 22, pY = vddY + 60, midTop = pY + 46, TS = 16;
    const nY = midTop + (maxT - 1) * TS + 46, gndY = nY + 78, polyTop = pY - 28, polyBot = nY + 28;
    const o = [];
    const ty = node => midTop + tracks.get(node).idx * TS;

    o.push(ln(LM - 28, vddY, W - 10, vddY, C.metal, 5), txt(6, vddY + 4, 'VDD', 11, 'start', C.metal, true));
    o.push(ln(LM - 28, gndY, W - 10, gndY, C.metal, 5), txt(6, gndY + 4, 'GND', 11, 'start', C.metal, true));
    o.push(txt(6, pY + 4, 'pMOS', 10, 'start', C.dim), txt(6, nY + 4, 'nMOS', 10, 'start', C.dim));

    stagesD.forEach((S, si) => {
      if (showHeader) o.push(txt(S.startX, 18, T('d.stage', { n: si + 1, out: S.L.stage.out }), 11, 'start', C.ink, true));
      if (si > 0) o.push(ln(S.startX - 24, 6, S.startX - 24, gndY + 16, C.faint, 1, 'stroke-dasharray="4 4"'));
      for (const [R, y, col] of [[S.P, pY, C.pdiff], [S.N, nY, C.ndiff]]) {
        R.runs.forEach(([a, b]) => o.push(`<rect x="${a}" y="${y - 12}" width="${b - a}" height="24" fill="${col}" fill-opacity=".5" stroke="${col}" stroke-width="1.5" rx="3"/>`));
      }
      S.gx.forEach((x, i) => {
        o.push(`<rect x="${x - 4}" y="${polyTop}" width="8" height="${polyBot - polyTop}" fill="${C.poly}" fill-opacity=".85" rx="1"/>`);
        o.push(txt(x, polyBot + 18, S.L.order[i], 13, 'middle', C.poly, true));
      });
      // mark diffusion breaks
      for (const [R, y] of [[S.P, pY], [S.N, nY]]) {
        for (let i = 1; i < R.runs.length; i++) {
          const mid = (R.runs[i - 1][1] + R.runs[i][0]) / 2;
          o.push(txt(mid, y + 4, '✂', 13, 'middle', C.dim));
        }
      }
    });

    stagesD.forEach(S => {
      S.P.contacts.forEach(c => { if (c.node === 'VDD') o.push(ln(c.x, vddY, c.x, pY, C.metal, 3)); });
      S.N.contacts.forEach(c => { if (c.node === 'GND') o.push(ln(c.x, nY, c.x, gndY, C.metal, 3)); });
    });
    for (const [node, t] of tracks) {
      const y = ty(node);
      o.push(ln(t.x0, y, t.x1, y, C.metal, 3));
      t.cs.forEach(c => o.push(ln(c.x, c.row === 'p' ? pY : nY, c.x, y, C.metal, 3), dot(c.x, y, C.metal, 3.2)));
      const lw = textW(node, 10) + 8;
      o.push(`<rect x="${t.x1 + 6}" y="${y - 8}" width="${lw}" height="15" rx="3" fill="#eff6ff" stroke="${C.metal}" stroke-width=".8"/>`, txt(t.x1 + 10, y + 3.5, node, 10, 'start', C.metal, true));
    }
    stagesD.forEach(S => S.taps.forEach(tp => {
      const y = ty(tp.node);
      o.push(`<rect x="${tp.x - 5}" y="${y - 5}" width="10" height="10" fill="#fff" stroke="${C.ink}" stroke-width="1.6"/>`, dot(tp.x, y, C.ink, 2));
    }));
    stagesD.forEach(S => {
      [[S.P, pY], [S.N, nY]].forEach(([R, y]) => R.contacts.forEach(c => {
        o.push(`<rect x="${c.x - 5}" y="${y - 5}" width="10" height="10" fill="${C.ink}"/>`);
        if (c.node !== 'VDD' && c.node !== 'GND' && !tracks.has(c.node)) o.push(txt(c.x, y - 16, c.node, 10, 'middle', C.dim));
      }));
    });

    let H = gndY + 20;
    if (showLegend) {
      const sw = (col, op = '.6') => (a, b) => `<rect x="${a}" y="${b}" width="14" height="10" rx="2" fill="${col}" fill-opacity="${op}" stroke="${col}"/>`;
      const items = [
        { name: T('leg.poly'), swatch: sw(C.poly, '.85') },
        { name: T('leg.pdiff'), swatch: sw(C.pdiff) },
        { name: T('leg.ndiff'), swatch: sw(C.ndiff) },
        { name: T('leg.metal'), swatch: sw(C.metal, '1') },
        { name: T('leg.cdm'), swatch: (a, b) => `<rect x="${a + 2}" y="${b}" width="10" height="10" fill="${C.ink}"/>` },
      ];
      if (stagesD.some(S => S.taps.length)) items.push({ name: T('leg.cpm'), swatch: (a, b) => `<rect x="${a + 2}" y="${b}" width="10" height="10" fill="#fff" stroke="${C.ink}" stroke-width="1.6"/>` });
      if (stagesD.some(S => S.P.runs.length > 1 || S.N.runs.length > 1)) items.push({ name: T('leg.brk'), swatch: (a, b) => txt(a + 7, b + 10, '✂', 12, 'middle', C.dim) });
      H += legend(o, items, 10, gndY + 40, W - 20) + 16;
    }
    return wrap(W, H, o.join(''));
  }

  root.CMOSDraw = { schematic, stick, graph, colors: C };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CMOSDraw;
})(typeof window !== 'undefined' ? window : globalThis);

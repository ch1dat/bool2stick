/* Logic: parser -> CMOS stages -> pull-up/pull-down graphs -> Euler trails -> layout options */
(function (root) {
  'use strict';

  // ================= Parser =================
  function tokenize(s) {
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[A-Za-z]/.test(c)) {
        let j = i + 1;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
        toks.push({ t: 'var', v: s.slice(i, j) });
        i = j; continue;
      }
      if ('!~¬'.includes(c)) { toks.push({ t: 'not' }); i++; continue; }
      if (c === "'" || c === '’') { toks.push({ t: 'post' }); i++; continue; }
      if ('&*·.∧'.includes(c)) { toks.push({ t: 'and' }); i++; continue; }
      if ('|+∨'.includes(c)) { toks.push({ t: 'or' }); i++; continue; }
      if ('^⊕'.includes(c)) { toks.push({ t: 'xor' }); i++; continue; }
      if (c === '(') { toks.push({ t: '(' }); i++; continue; }
      if (c === ')') { toks.push({ t: ')' }); i++; continue; }
      throw new Error('Ký tự không hợp lệ: "' + c + '"');
    }
    return toks;
  }

  function mk(type, l, r) {
    const k = [];
    for (const x of [l, r]) { if (x.t === type) k.push(...x.k); else k.push(x); }
    return { t: type, k };
  }

  function parse(src) {
    src = src.replace(/^\s*[A-Za-z_]\w*\s*=\s*/, '');
    const toks = tokenize(src);
    if (!toks.length) throw new Error('Biểu thức rỗng');
    let pos = 0;
    const peek = () => toks[pos];
    const next = () => toks[pos++];

    function parseOr() {
      let l = parseXor();
      while (peek() && peek().t === 'or') { next(); l = mk('or', l, parseXor()); }
      return l;
    }
    function parseXor() {
      let l = parseAnd();
      while (peek() && peek().t === 'xor') {
        next();
        const r = parseAnd();
        l = mk('or', mk('and', l, { t: 'not', a: r }), mk('and', { t: 'not', a: l }, r));
      }
      return l;
    }
    function parseAnd() {
      let l = parseUnary();
      for (;;) {
        const p = peek();
        if (!p) break;
        if (p.t === 'and') { next(); l = mk('and', l, parseUnary()); }
        else if (p.t === 'var' || p.t === 'not' || p.t === '(') l = mk('and', l, parseUnary());
        else break;
      }
      return l;
    }
    function parseUnary() {
      const p = peek();
      if (p && p.t === 'not') { next(); return { t: 'not', a: parseUnary() }; }
      return parsePostfix();
    }
    function parsePostfix() {
      let e = parsePrimary();
      while (peek() && peek().t === 'post') { next(); e = { t: 'not', a: e }; }
      return e;
    }
    function parsePrimary() {
      const p = next();
      if (!p) throw new Error('Biểu thức bị thiếu vế (kết thúc đột ngột)');
      if (p.t === 'var') return { t: 'var', n: p.v.toUpperCase() };
      if (p.t === '(') {
        const e = parseOr();
        const q = next();
        if (!q || q.t !== ')') throw new Error('Thiếu dấu ")"');
        return e;
      }
      if (p.t === ')') throw new Error('Thừa dấu ")" hoặc ngoặc rỗng');
      throw new Error('Cú pháp sai: toán tử đặt sai chỗ');
    }
    const e = parseOr();
    if (pos < toks.length) throw new Error('Thừa ký tự ở cuối biểu thức');
    return e;
  }

  function str(e) {
    if (e.t === 'var') return e.n;
    if (e.t === 'not') return '!' + (e.a.t === 'var' ? e.a.n : '(' + str(e.a) + ')');
    return '(' + e.k.map(str).join(e.t === 'and' ? '·' : '+') + ')';
  }

  function treeStr(t) {
    if (t.t === 'v') return t.n;
    if (t.t === 'and') return t.k.map(c => (c.t === 'or' ? '(' + treeStr(c) + ')' : treeStr(c))).join('·');
    return t.k.map(treeStr).join(' + ');
  }

  function evalExpr(e, v) {
    if (e.t === 'var') return !!v[e.n];
    if (e.t === 'not') return !evalExpr(e.a, v);
    if (e.t === 'and') return e.k.every(x => evalExpr(x, v));
    return e.k.some(x => evalExpr(x, v));
  }

  function varsOf(e, set = new Set()) {
    if (e.t === 'var') set.add(e.n);
    else if (e.t === 'not') varsOf(e.a, set);
    else e.k.forEach(x => varsOf(x, set));
    return set;
  }

  // ================= Synthesis =================
  function dual(t) {
    if (t.t === 'v') return t;
    return { t: t.t === 'and' ? 'or' : 'and', k: t.k.map(dual) };
  }

  function buildNetwork(tree, a, b, type, newNode) {
    const edges = [];
    (function rec(t, a, b) {
      if (t.t === 'v') { edges.push({ id: edges.length, gate: t.n, a, b, type }); return; }
      if (t.t === 'and') {
        let cur = a;
        t.k.forEach((c, i) => {
          const nxt = i === t.k.length - 1 ? b : newNode();
          rec(c, cur, nxt); cur = nxt;
        });
      } else t.k.forEach(c => rec(c, a, b));
    })(tree, a, b);
    return edges;
  }

  // Each stage = one static CMOS gate computing NOT(tree). Tree leaves are signals.
  function synthesize(expr) {
    if (expr.t === 'var') throw new Error('Biểu thức chỉ là một biến, không cần mạch.');
    const stages = [];
    const cache = new Map();
    let sc = 0;

    function toTree(e) {
      if (e.t === 'var') return { t: 'v', n: e.n };
      if (e.t === 'not') return { t: 'v', n: gateFor(e.a) };
      return { t: e.t, k: e.k.map(toTree) };
    }
    function gateFor(e) { // returns a signal carrying NOT(e)
      const key = str(e);
      if (cache.has(key)) return cache.get(key);
      const tree = toTree(e);
      const out = e.t === 'var' ? '!' + e.n : 'n' + (++sc);
      stages.push({ out, tree });
      cache.set(key, out);
      return out;
    }

    if (expr.t === 'not') gateFor(expr.a);
    else { const s = gateFor(expr); stages.push({ out: 'OUT', tree: { t: 'v', n: s } }); }
    stages[stages.length - 1].out = 'OUT';

    let xc = 0, yc = 0;
    for (const st of stages) {
      st.expr = treeStr(st.tree);
      st.nEdges = buildNetwork(st.tree, st.out, 'GND', 'n', () => 'x' + (++xc));
      st.pEdges = buildNetwork(dual(st.tree), 'VDD', st.out, 'p', () => 'y' + (++yc));
    }
    return { stages, inputs: [...varsOf(expr)].sort() };
  }

  // ================= Verification =================
  function connected(edges, a, b, sig, type) {
    const adj = new Map();
    for (const e of edges) {
      const on = type === 'n' ? !!sig[e.gate] : !sig[e.gate];
      if (!on) continue;
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b); adj.get(e.b).push(e.a);
    }
    const seen = new Set([a]); const q = [a];
    while (q.length) {
      const v = q.pop();
      if (v === b) return true;
      for (const w of adj.get(v) || []) if (!seen.has(w)) { seen.add(w); q.push(w); }
    }
    return false;
  }

  function verify(expr, syn) {
    const ins = syn.inputs;
    if (ins.length > 12) return { ok: true, skipped: true };
    for (let m = 0; m < (1 << ins.length); m++) {
      const sig = {};
      ins.forEach((n, i) => { sig[n] = (m >> i) & 1; });
      for (const st of syn.stages) {
        const pd = connected(st.nEdges, st.out, 'GND', sig, 'n');
        const pu = connected(st.pEdges, 'VDD', st.out, sig, 'p');
        if (pd === pu) return { ok: false, why: 'Pull-up/pull-down không bù nhau' };
        sig[st.out] = pu ? 1 : 0;
      }
      if (!!sig.OUT !== evalExpr(expr, sig)) return { ok: false, why: 'Sai bảng chân trị' };
    }
    return { ok: true };
  }

  // ================= Euler =================
  function degreeInfo(edges) {
    const deg = new Map();
    edges.forEach(e => { for (const v of [e.a, e.b]) deg.set(v, (deg.get(v) || 0) + 1); });
    const odd = [...deg].filter(([, d]) => d % 2).map(([k]) => k);
    return { degrees: [...deg], odd };
  }

  function eulerTrails(edges, opt = {}) {
    const limit = opt.limit || 20000, stepLimit = opt.steps || 3e6;
    const { odd, degrees } = degreeInfo(edges);
    if (odd.length !== 0 && odd.length !== 2) return [];
    const adj = new Map();
    edges.forEach((e, i) => {
      for (const v of [e.a, e.b]) { if (!adj.has(v)) adj.set(v, []); adj.get(v).push(i); }
    });
    const res = [], used = new Array(edges.length).fill(false), trail = [];
    let steps = 0;
    function dfs(v) {
      if (res.length >= limit || steps++ > stepLimit) return;
      if (trail.length === edges.length) { res.push(trail.slice()); return; }
      for (const i of adj.get(v)) {
        if (used[i]) continue;
        used[i] = true;
        const e = edges[i];
        const to = e.a === v ? e.b : e.a;
        trail.push({ edge: i, gate: e.gate, from: v, to, brk: false });
        dfs(to);
        trail.pop(); used[i] = false;
      }
    }
    const starts = odd.length === 2 ? odd : degrees.map(([k]) => k);
    for (const s of starts) dfs(s);
    return res;
  }

  const seqKey = slots => slots.map(s => s.gate).join(',');

  function groupBySeq(trails, cap) {
    const m = new Map();
    for (const t of trails) {
      const k = seqKey(t);
      if (!m.has(k)) m.set(k, []);
      const arr = m.get(k);
      if (arr.length < cap) arr.push(t);
    }
    return m;
  }

  function placeGreedy(edges, order) {
    const used = new Set(), slots = [];
    let end = null;
    for (const g of order) {
      const cand = edges.filter(e => e.gate === g && !used.has(e.id));
      let pick = null, from, to;
      for (const e of cand) {
        if (end !== null && e.a === end) { pick = e; from = e.a; to = e.b; break; }
        if (end !== null && e.b === end) { pick = e; from = e.b; to = e.a; break; }
      }
      let brk = false;
      if (!pick) { pick = cand[0]; from = pick.a; to = pick.b; brk = slots.length > 0; }
      used.add(pick.id);
      slots.push({ edge: pick.id, gate: g, from, to, brk });
      end = to;
    }
    return slots;
  }

  function* uniquePerms(arr) {
    const cnt = new Map();
    arr.forEach(x => cnt.set(x, (cnt.get(x) || 0) + 1));
    const keys = [...cnt.keys()], cur = [];
    function* rec() {
      if (cur.length === arr.length) { yield cur.slice(); return; }
      for (const k of keys) {
        if (cnt.get(k) > 0) {
          cnt.set(k, cnt.get(k) - 1); cur.push(k);
          yield* rec();
          cur.pop(); cnt.set(k, cnt.get(k) + 1);
        }
      }
    }
    yield* rec();
  }

  // ================= Geometry (shared with the drawing code) =================
  // Distances in px. Gate i sits at gx[i]; contacts sit between gates.
  const GEO = { G: 80, BG: 130, EDGE: 40, PAD: 12, BRK: 35 };

  function geometry(order, nSlots, pSlots) {
    const n = order.length, gx = [];
    for (let i = 0; i < n; i++) {
      gx.push(i === 0 ? GEO.EDGE + GEO.PAD : gx[i - 1] + ((nSlots[i].brk || pSlots[i].brk) ? GEO.BG : GEO.G));
    }
    const row = slots => {
      const contacts = [], runs = [];
      let start = 0;
      contacts.push({ x: gx[0] - GEO.EDGE, node: slots[0].from });
      for (let j = 1; j < n; j++) {
        if (slots[j].brk) {
          const lx = gx[j - 1] + GEO.BRK, rx = gx[j] - GEO.BRK;
          contacts.push({ x: lx, node: slots[j - 1].to }); runs.push([start, lx + GEO.PAD]);
          contacts.push({ x: rx, node: slots[j].from }); start = rx - GEO.PAD;
        } else contacts.push({ x: (gx[j - 1] + gx[j]) / 2, node: slots[j - 1].to });
      }
      contacts.push({ x: gx[n - 1] + GEO.EDGE, node: slots[n - 1].to });
      runs.push([start, gx[n - 1] + GEO.EDGE + GEO.PAD]);
      return { contacts, runs };
    };
    return { gx, N: row(nSlots), P: row(pSlots), width: gx[n - 1] + GEO.EDGE + GEO.PAD };
  }

  function metrics(order, ns, ps, geo) {
    const nodes = new Map();
    for (const R of [geo.P, geo.N]) {
      for (const c of R.contacts) {
        if (c.node === 'VDD' || c.node === 'GND') continue;
        if (!nodes.has(c.node)) nodes.set(c.node, []);
        nodes.get(c.node).push(c.x);
      }
    }
    let tracks = 0, wire = 0;
    for (const xs of nodes.values()) {
      if (xs.length >= 2) { tracks++; wire += (Math.max(...xs) - Math.min(...xs)) / GEO.G; }
    }
    const brkCols = order.filter((_, i) => ns[i].brk || ps[i].brk).length;
    return {
      breaks: ns.filter(s => s.brk).length + ps.filter(s => s.brk).length,
      cols: order.length + brkCols,
      tracks,
      wire: Math.round(wire * 10) / 10,
    };
  }

  // Lower is better: breaks, then width, then metal tracks, then wire length.
  function cmp(a, b) {
    return (a.breaks - b.breaks) || (a.cols - b.cols) || (a.tracks - b.tracks) || (a.wire - b.wire);
  }

  function makeOption(order, ns, ps) {
    const geo = geometry(order, ns, ps);
    return { order, nSlots: ns, pSlots: ps, m: metrics(order, ns, ps, geo) };
  }

  const MAX_OPTIONS = 12;

  function layoutStage(st) {
    const nT = eulerTrails(st.nEdges), pT = eulerTrails(st.pEdges);
    const nG = groupBySeq(nT, 12), pG = groupBySeq(pT, 12);
    const info = {
      stage: st,
      n: Object.assign(degreeInfo(st.nEdges), { trailCount: nT.length, seqCount: nG.size }),
      p: Object.assign(degreeInfo(st.pEdges), { trailCount: pT.length, seqCount: pG.size }),
    };

    const commonKeys = [...nG.keys()].filter(k => pG.has(k));
    if (commonKeys.length) {
      const seen = new Set(), opts = [];
      for (const k of commonKeys) {
        if (seen.has(k)) continue;
        seen.add(k); seen.add(k.split(',').reverse().join(','));
        if (opts.length >= 200) continue; // keep counting, stop evaluating
        let best = null;
        for (const a of nG.get(k)) {
          for (const b of pG.get(k)) {
            const o = makeOption(k.split(','), a, b);
            if (!best || cmp(o.m, best.m) < 0) best = o;
          }
        }
        opts.push(best);
      }
      opts.sort((a, b) => cmp(a.m, b.m));
      const distinct = commonKeys.filter(k => k <= k.split(',').reverse().join(',') || !commonKeys.includes(k.split(',').reverse().join(','))).length;
      return Object.assign(info, { mode: 'euler', commonCount: distinct, options: opts.slice(0, MAX_OPTIONS) });
    }

    // No common Euler order: search orders that minimise diffusion breaks.
    const gates = st.nEdges.map(e => e.gate);
    const cands = new Map();
    for (const k of [...nG.keys(), ...pG.keys()]) cands.set(k, k.split(','));
    if (gates.length <= 8) {
      let c = 0;
      for (const p of uniquePerms(gates)) { cands.set(p.join(','), p); if (++c > 50000) break; }
    } else cands.set(gates.join(','), gates);
    const list = [];
    for (const order of cands.values()) list.push(makeOption(order, placeGreedy(st.nEdges, order), placeGreedy(st.pEdges, order)));
    list.sort((a, b) => cmp(a.m, b.m));
    const seen = new Set(), opts = [];
    for (const o of list) {
      const k = o.order.join(',');
      if (seen.has(k)) continue;
      seen.add(k); seen.add([...o.order].reverse().join(','));
      opts.push(o);
      if (opts.length >= MAX_OPTIONS) break;
    }
    return Object.assign(info, { mode: 'breaks', commonCount: 0, options: opts });
  }

  function build(src) {
    const expr = parse(src);
    const syn = synthesize(expr);
    const check = verify(expr, syn);
    const layouts = syn.stages.map(layoutStage);
    return { expr, syn, check, layouts };
  }

  const api = { parse, str, treeStr, synthesize, verify, eulerTrails, degreeInfo, layoutStage, buildNetwork, dual, build, evalExpr, geometry, cmp, GEO };
  root.CMOS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

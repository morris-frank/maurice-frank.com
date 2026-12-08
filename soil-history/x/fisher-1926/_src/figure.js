// Pure part of the page: the simulation (identical to ../fisher-1926) and the figure as SVG strings,
// drawn with the soilytix-illustration kit (iso core + tokens, in scope as globals).
// Evaluated twice: by build.mjs in Node for the no-script first frame, and in the browser.
// Defines the global FIG.
const FIG = (() => {
  'use strict';
  const N = 4, NP = N * N;
  const designs = {
    sys: { name: 'Systematic ABBA', df: 14, t: 2.145 },
    crd: { name: 'Completely random', df: 14, t: 2.145 },
    rcb: { name: 'Randomized blocks', df: 11, t: 2.201 },
    lsq: { name: 'Latin square', df: 8, t: 2.306 },
  };
  const order = ['sys', 'crd', 'rcb', 'lsq'];

  // ---- simulation: unchanged from fisher-1926/_src/page.html ----
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  let rand = rng(1926);
  const normal = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const fr = rng(7);
  const fert = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const cx = c + 0.5, cy = r + 0.5;
    const g = 8 * (cx - 2) / 1.5;
    const p1 = 7 * Math.exp(-((cx - 3.2) ** 2 + (cy - 0.8) ** 2) / 1.2);
    const p2 = -6 * Math.exp(-((cx - 0.8) ** 2 + (cy - 3.2) ** 2) / 1.2);
    fert.push(100 + g + p1 + p2 + 2 * normal(fr));
  }
  const fmin = Math.min(...fert), fmax = Math.max(...fert);
  const PLOT_NOISE = 3;
  const idx = (r, c) => r * N + c;
  function combos(n, k) { const out = []; const rec = (s, acc) => { if (acc.length === k) { out.push(acc.slice()); return; } for (let i = s; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); } }; rec(0, []); return out; }
  const sets = {};
  sets.sys = [Array.from({ length: NP }, (_, i) => [0, 3].includes(i % N))];
  sets.crd = combos(NP, 8).map(cs => { const a = Array(NP).fill(false); cs.forEach(i => a[i] = true); return a; });
  const blocks = [0, 1, 2, 3].map(b => { const r0 = (b >> 1) * 2, c0 = (b & 1) * 2; return [idx(r0, c0), idx(r0, c0 + 1), idx(r0 + 1, c0), idx(r0 + 1, c0 + 1)]; });
  const pairs = combos(4, 2);
  sets.rcb = [];
  for (const a of pairs) for (const b of pairs) for (const c of pairs) for (const d of pairs) {
    const x = Array(NP).fill(false); [a, b, c, d].forEach((p, k) => p.forEach(j => x[blocks[k][j]] = true)); sets.rcb.push(x);
  }
  sets.lsq = [];
  for (const a of pairs) for (const b of pairs) for (const c of pairs) for (const d of pairs) {
    const rows = [a, b, c, d]; const colSum = [0, 0, 0, 0]; rows.forEach(p => p.forEach(j => colSum[j]++));
    if (colSum.every(s => s === 2)) { const x = Array(NP).fill(false); rows.forEach((p, r) => p.forEach(j => x[idx(r, j)] = true)); sets.lsq.push(x); }
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  function diff(y, x) { let sa = 0, sb = 0; for (let i = 0; i < NP; i++) x[i] ? sa += y[i] : sb += y[i]; return (sa - sb) / 8; }
  function ss(groups, y, gm) { let s = 0; for (const g of groups) { const m = mean(g.map(i => y[i])); s += g.length * (m - gm) ** 2; } return s; }
  function analyse(y, x, d) {
    const gm = mean(y), est = diff(y, x);
    const tot = y.reduce((s, v) => s + (v - gm) ** 2, 0);
    const trt = 16 * (est / 2) ** 2;
    let res = tot - trt;
    if (d === 'rcb') res -= ss(blocks, y, gm);
    if (d === 'lsq') {
      res -= ss([0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => idx(r, c))), y, gm);
      res -= ss([0, 1, 2, 3].map(c => [0, 1, 2, 3].map(r => idx(r, c))), y, gm);
    }
    const se = Math.sqrt(Math.max(res, 0) / designs[d].df * (1 / 8 + 1 / 8));
    return { est, se };
  }
  const S = { d: 'sys', effect: 5, x: sets.sys[0], y: null, last: null, hist: { sys: [], crd: [], rcb: [], lsq: [] }, grow: 1 };
  function harvestOnce(d) {
    const set = sets[d], x = set[Math.floor(rand() * set.length)];
    const y = fert.map((f, i) => f + (x[i] ? S.effect : 0) + PLOT_NOISE * normal(rand));
    const a = { ...analyse(y, x, d), truth: S.effect, t: designs[d].t };
    S.hist[d].push(a);
    return { x, y, a };
  }
  function prefill() { for (const d of order) { S.hist[d] = []; for (let k = 0; k < 100; k++) harvestOnce(d); } }
  function harvest(n = 1) { let last; for (let k = 0; k < n; k++) last = harvestOnce(S.d); S.x = last.x; S.y = last.y; S.last = last.a; }
  function stats(d) {
    const h = S.hist[d];
    return { rms: Math.sqrt(mean(h.map(o => (o.est - o.truth) ** 2))), se: Math.sqrt(mean(h.map(o => o.se ** 2))), cov: mean(h.map(o => Math.abs(o.est - o.truth) <= o.t * o.se ? 1 : 0)) };
  }

  // ---- the object: a map sheet with 16 soil beds, crop standing on each ----
  // World units: a bed is 10 × 10; alleys 2, the two central alleys 6 (room for the block hedgerows).
  const PS = 10, GAP = 2, MID = 6, M = 7, BED = 0.9, HMAX = 5.5;
  const at = k => k * (PS + GAP) + (k >= 2 ? MID - GAP : 0);
  const F = at(3) + PS, CL = at(2) - MID / 2; // field width, centre line of the central alleys
  const SHEET = { x: -M, y: -M, w: F + 2 * M, d: F + 2 * M, r: 3 };
  const W = 560, H = 330, MP = [408, 20]; // MP: where the measure sits, in the empty top-right corner
  const PJ = fitProjection([...boxCorners(SHEET, -1.6, 0), ...boxCorners({ x: 0, y: 0, w: F, d: F }, 0, BED + HMAX)], W, H, { pad: 10, azimuth: 40 });
  const fx = v => v.toFixed(1);
  const SOIL_POOR = '#EEE8DF', SOIL_RICH = '#9A7853';
  const mix = (a, b, f) => { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, '0')).join(''); };
  const ground = sheet(SHEET, PJ, { grid: 8 });
  const beds = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const i = idx(r, c), p = { x: at(c), y: at(r), w: PS, d: PS, r: 0.8 }, f = (fert[i] - fmin) / (fmax - fmin);
    const cp = { x: p.x + 1.5, y: p.y + 1.5, w: PS - 3, d: PS - 3, r: 0.4 };
    beds.push({ i, p, cp, depth: depthOf([p.x + PS / 2, p.y + PS / 2, 0], PJ), svg: solid(slabOf(p, 0, BED, PJ, 4), mix(SOIL_POOR, SOIL_RICH, f)) });
  }
  beds.sort((a, b) => a.depth - b.depth);
  const bedSvg = beds.map(b => b.svg).join('');
  // Hedgerows between the four blocks: one tree token on a fixed pitch down both central alleys.
  const hedge = [];
  for (let s = -3.5; s <= F + 4; s += 7) {
    hedge.push([CL, s]);
    if (Math.abs(s - CL) > 3) hedge.push([s, CL]);
  }
  const hedgeItems = hedge.map(([x, y]) => ({ depth: depthOf([x, y, 0], PJ), svg: tree([x, y], PJ) }));
  // Row and column pegs: an ink post with a small flag at both ends of every row and column.
  const pegItems = [];
  for (let k = 0; k < N; k++) {
    const m = at(k) + PS / 2;
    for (const [x, y] of [[-3.5, m], [F + 3.5, m], [m, -3.5], [m, F + 3.5]]) {
      const [a, b, c, d] = [[x, y, 0], [x, y, 6], [x + 2.4, y - 2.4, 5.1], [x, y, 4.2]].map(q => iso(q, PJ).map(fx).join(' '));
      pegItems.push({ depth: depthOf([x, y, 0], PJ), svg: `<path d="M${a}L${b}" stroke="${INK}" stroke-width="1.1"/><path d="M${b}L${c}L${d}Z" fill="${INK}"/>` });
    }
  }
  // Crop on one bed: the kit’s plot inset 1 unit so the bed’s fertility rim stays visible (lime edge and tufts for manured A, gold edge and muted tufts for unmanured B).
  // Tuft size is fixed; a higher-yielding plot stands denser. Cached per harvest: blue noise is costly per frame.
  const spacing = v => 2.3 - 1 * Math.max(0, Math.min(1, (v - 85) / 35));
  let cache = { y: undefined, svg: '' };
  function crops() {
    if (cache.y === S.y) return cache.svg;
    const items = beds.map(b => ({ depth: b.depth, svg: plot({ x: b.p.x + 1, y: b.p.y + 1, w: PS - 2, d: PS - 2 }, PJ, { role: S.x[b.i] ? 'subject' : 'comparison', z: BED, spacing: S.y ? spacing(S.y[b.i]) : 2.3, rnd: seeded(b.i * 31 + 7) }) }));
    if (S.d === 'rcb') items.push(...hedgeItems);
    if (S.d === 'lsq') items.push(...pegItems);
    items.sort((a, b) => a.depth - b.depth);
    cache = { y: S.y, svg: items.map(it => it.svg).join('') };
    return cache.svg;
  }
  // This harvest's estimate as the kit's measure: lime bar = its 95% interval, gold notch = the true effect.
  const LO = -8, HI = 18, frac = v => Math.max(0, Math.min(1, (v - LO) / (HI - LO)));
  function measureSvg() {
    const a = S.last; if (!a) return '';
    const w = a.t * a.se, v = (a.est >= 0 ? '+' : '−') + Math.abs(a.est).toFixed(1);
    const top = beds.reduce((m, b) => iso([b.p.x + PS / 2, b.p.y + PS / 2, BED], PJ)[1] < iso([m.p.x + PS / 2, m.p.y + PS / 2, BED], PJ)[1] ? b : m);
    return measure(iso([top.p.x + PS / 2, top.p.y + PS / 2, BED + 1], PJ), MP, { label: 'A − B, this harvest', value: v, unit: '± ' + w.toFixed(1), bar: [frac(a.est - w), frac(a.est + w)], notch: frac(a.truth), width: 130 });
  }
  function fieldSvg() {
    return ground + bedSvg + `<g opacity="${S.grow.toFixed(2)}">${crops()}</g>` + measureSvg();
  }

  // ---- companions: the estimate strip and the randomization distribution, flat, same roles ----
  const MONO = `font-family="IBM Plex Mono, ui-monospace, Menlo, monospace"`;
  const label = (x, y, s, { anchor = 'start', strong = false, fill } = {}) => `<text x="${fx(x)}" y="${fx(y)}" ${MONO} font-size="10.5" text-anchor="${anchor}" fill="${fill || (strong ? INK : '#6D7471')}"${strong ? ' font-weight="600"' : ''}>${s}</text>`;
  function stripSvg() {
    const h = S.hist[S.d].slice(-24), lo = -8, hi = 18;
    const Y = v => 8 + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * 100, X = k => 34 + k * 15;
    let o = `<path d="M28 ${fx(Y(0))}H396" stroke="#CED0CF"/>` + label(24, Y(0) + 4, '0', { anchor: 'end' });
    o += `<path d="M28 ${fx(Y(S.effect))}H396" stroke="${GOLD_DEEP}" stroke-width="1.4" stroke-dasharray="4 3"/>` + label(24, Y(S.effect) + 4, '+' + S.effect, { anchor: 'end', fill: GOLD_DEEP, strong: true });
    h.forEach((a, k) => {
      const w = a.t * a.se, miss = Math.abs(a.est - a.truth) > w, x = X(k);
      o += `<path d="M${x} ${fx(Y(a.est - w))}V${fx(Y(a.est + w))}M${x - 3} ${fx(Y(a.est - w))}h6M${x - 3} ${fx(Y(a.est + w))}h6" stroke="${miss ? '#D23628' : '#8A908D'}" stroke-width="${miss ? 1.6 : 1}" fill="none"/>`;
      o += miss ? `<circle cx="${x}" cy="${fx(Y(a.est))}" r="3" fill="#fff" stroke="#D23628" stroke-width="1.6"/>` : `<circle cx="${x}" cy="${fx(Y(a.est))}" r="3" fill="${LIME}" stroke="${LIME_DEEP}"/>`;
    });
    return o;
  }
  function permSvg() {
    if (!S.y) return { svg: '', title: '' };
    const obs = diff(S.y, S.x), set = sets[S.d], ds = set.map(x => diff(S.y, x));
    const p = mean(ds.map(v => Math.abs(v) >= Math.abs(obs) - 1e-9 ? 1 : 0));
    const lo = -16, hi = 16, nb = 40, bw = (hi - lo) / nb, X = v => 10 + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 380;
    const counts = Array(nb).fill(0); ds.forEach(v => counts[Math.min(nb - 1, Math.max(0, Math.floor((v - lo) / bw)))]++);
    const cmax = Math.max(...counts);
    let o = '';
    counts.forEach((n, k) => { if (!n) return; const hh = Math.max(1.5, n / cmax * 48); o += `<rect x="${fx(X(lo + k * bw) + 0.75)}" y="${fx(70 - hh)}" width="${fx(380 / nb - 1.5)}" height="${fx(hh)}" rx="1.2" fill="#CED0CF"/>`; });
    o += `<path d="M10 70H390" stroke="#8A908D"/><path d="M${fx(X(obs))} 10V72" stroke="${INK}" stroke-width="2"/><circle cx="${fx(X(obs))}" cy="9" r="3" fill="${LIME}" stroke="${LIME_DEEP}"/>`;
    const right = X(obs) > 260;
    o += label(X(obs) + (right ? -7 : 7), 18, 'observed ' + (obs >= 0 ? '+' : '') + obs.toFixed(1), { anchor: right ? 'end' : 'start', strong: true }) + label(X(0), 86, '0', { anchor: 'middle' });
    const title = set.length === 1 ? 'Only 1 possible arrangement: no reference distribution'
      : `All ${set.length.toLocaleString('en')} arrangements it could have drawn · p = ${p < 0.001 ? '<0.001' : p.toFixed(3)}`;
    return { svg: o, title };
  }
  function tableHtml() {
    return order.map(d => { const s = stats(d); return `<tr${d === S.d ? ' class="on"' : ''}><td>${designs[d].name}</td><td>${s.rms.toFixed(1)}</td><td>${s.se.toFixed(1)}</td><td>${Math.round(s.cov * 100)}%</td></tr>`; }).join('');
  }
  function readout() {
    const a = S.last; if (!a) return '';
    const sign = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
    return `A − B ${sign(a.est)} ± ${(a.t * a.se).toFixed(1)} · true ${sign(a.truth)}`;
  }
  return { S, order, designs, prefill, harvest, stats, fieldSvg, stripSvg, permSvg, tableHtml, readout, W, H };
})();

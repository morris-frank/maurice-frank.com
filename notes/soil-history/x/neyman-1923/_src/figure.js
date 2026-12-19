// Pure part of the page: the simulation (unchanged from the previous neyman-1923 page) and the figure as
// SVG strings, drawn with the illustration kit (iso core + tokens, in scope as globals).
// Evaluated twice: by build.mjs in Node for the no-script first frame, and in the browser. Defines FIG.
const FIG = (() => {
  'use strict';
  const M = 12, K = 6, COLS = 6;

  // ---- simulated potential yields: a fertility gradient plus plot noise; B adds an effect that varies by plot ----
  let seed = 1923;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); const v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const plots = [];
  for (let i = 0; i < M; i++) {
    const col = i % COLS, row = Math.floor(i / COLS);
    const fert = 5.2 + 0.9 * (col / (COLS - 1) - 0.5) + 0.35 * row + 0.45 * gauss();
    const A = fert + 0.25 * gauss();
    const B = fert + 0.6 + 0.55 * gauss();
    plots.push({ k: i, col, row, fert, A: +A.toFixed(4), B: +B.toFixed(4) });
  }
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const trueDiff = mean(plots.map(p => p.B - p.A));
  // Estimate for one assignment (bitmask of the plots given A): mean B − mean A.
  const est = setA => { let sa = 0, sb = 0; for (const p of plots) setA & (1 << p.k) ? (sa += p.A) : (sb += p.B); return sb / K - sa / K; };
  // All 924 ways to give 6 of the 12 plots variety A: the exact distribution of the estimate.
  const all = [];
  for (let s = 0; s < (1 << M); s++) { let c = 0; for (let t = s; t; t &= t - 1) c++; if (c === K) all.push(est(s)); }
  const exactMean = mean(all);
  const exactSD = Math.sqrt(mean(all.map(d => (d - exactMean) ** 2)));
  // Expected value of the usual variance estimate s_A²/K + s_B²/K (finite-population S², m−1 denominator).
  const S2 = xs => { const m = mean(xs); return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1); };
  const usualSD = Math.sqrt(S2(plots.map(p => p.A)) / K + S2(plots.map(p => p.B)) / K);
  const shuffleSet = r => { const idx = plots.map(p => p.k); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx.slice(0, K).reduce((s, k) => s | (1 << k), 0); };

  // One state. First frame: step 4, veil lifted, 60 seeded draws already taken (same seeds as before).
  const S = { step: 4, veil: true, draws: [], current: null };
  seed = 6;
  for (let i = 0; i < 60; i++) { S.current = shuffleSet(rnd); S.draws.push(est(S.current)); }
  const draw = (n = 1) => { for (let i = 0; i < n; i++) { S.current = shuffleSet(Math.random); S.draws.push(est(S.current)); } if (S.step === 1) S.step = 2; };
  const clear = () => { S.draws = []; S.current = null; };
  const setStep = st => { S.step = st; S.veil = st === 1 || st === 4; if (st >= 2 && S.current === null) draw(1); };
  const showTruth = () => S.veil && S.step !== 2;
  // Which crop a bed shows: grown, ghost (not planted, veil lifted) or cover (not planted, under the tarp).
  const bedState = (k, v) => {
    const planted = S.current === null || S.step === 1 ? true : ((S.current & (1 << k)) ? v === 'A' : v === 'B');
    return planted ? 'grown' : S.veil ? 'ghost' : 'cover';
  };

  // ---- the object: a map sheet with 12 soil plots; every plot carries a lime A bed and a gold B bed ----
  // World units: a plot is 14 × 14 on a 16 pitch; its two beds are 13 × 6.25, A behind, B in front.
  const PITCH = 16, PS = 14, SOIL = 0.9, MG = 6;
  const F = { x: 0, y: 0, w: COLS * PITCH - 2, d: 2 * PITCH - 2 };
  const SHEET = { x: -MG - 4, y: -MG, w: F.w + 2 * MG + 4, d: F.d + 2 * MG, r: 3 };
  const W = 560, H = 300, MP = [404, 16]; // MP: where the measure sits, in the empty top-right corner
  const PJ = fitProjection([...boxCorners(SHEET, -1.6, 0), ...boxCorners(F, 0, SOIL + 2)], W, H, { pad: 8, headroom: 56, azimuth: 62 });
  const fx = v => v.toFixed(1);
  const SOIL_POOR = '#EEE8DF', SOIL_RICH = '#9A7853';
  const mix = (a, b, f) => { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, '0')).join(''); };
  const fmin = Math.min(...plots.map(p => p.fert)), fmax = Math.max(...plots.map(p => p.fert));
  const ys = plots.flatMap(p => [p.A, p.B]), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const spacing = y => 2.5 - 1.25 * (y - ymin) / (ymax - ymin); // denser crop = higher potential yield
  const MONO = 'font-family="Atkinson Hyperlegible Next, system-ui, sans-serif"';
  const TARP = { paper: '#D9DCDA', 'shade-0': '#B9BDBB', 'shade-1': '#C5C9C7', 'shade-2': '#CED0CF', 'shade-3': '#D9DCDA', lo: '#8A908D', faint: '#B9BDBB' };

  const ground = sheet(SHEET, PJ, { grid: 8 });
  const soils = plots.map(p => {
    const plan = { x: p.col * PITCH, y: p.row * PITCH, w: PS, d: PS, r: 0.8 };
    return { depth: depthOf([plan.x + PS / 2, plan.y + PS / 2, 0], PJ), svg: solid(slabOf(plan, 0, SOIL, PJ, 4), mix(SOIL_POOR, SOIL_RICH, (p.fert - fmin) / (fmax - fmin))) };
  }).sort((a, b) => a.depth - b.depth).map(s => s.svg).join('');
  const beds = plots.flatMap(p => ['A', 'B'].map(v => {
    const plan = { x: p.col * PITCH + 0.5, y: p.row * PITCH + (v === 'A' ? 0.5 : 7.25), w: PS - 1, d: 6.25 };
    const role = v === 'A' ? 'subject' : 'comparison', deep = v === 'A' ? SUBJECT_DEEP : COMPARISON_DEEP;
    const grown = plot(plan, PJ, { role, z: SOIL, spacing: spacing(p[v]), rnd: seeded(p.k * 31 + (v === 'A' ? 7 : 19)) });
    const ring = `<path d="${onTop(ringOf({ r: 1, ...plan }, 4), SOIL + 0.06, PJ, true)}" fill="none" stroke="${deep}" stroke-width="1.3" stroke-dasharray="2.5 2"/>`;
    const tarp = { x: plan.x - 0.2, y: plan.y - 0.2, w: plan.w + 0.4, d: plan.d + 0.4, r: 0.8 };
    const [qx, qy] = iso([plan.x + plan.w / 2, plan.y + plan.d / 2, SOIL + 1], PJ);
    const cover = solid(slabOf(tarp, SOIL, 1, PJ, 4), '#EEF0EF', TARP) + `<text x="${fx(qx)}" y="${fx(qy + 3.5)}" ${MONO} font-size="10" font-weight="600" fill="#8A908D" text-anchor="middle">?</text>`;
    return { k: p.k, v, depth: depthOf([plan.x + plan.w / 2, plan.y + plan.d / 2, 0], PJ), grown, ring, cover };
  })).sort((a, b) => a.depth - b.depth);
  const label = (xyz, s, fill) => { const [x, y] = iso(xyz, PJ); return `<text x="${fx(x)}" y="${fx(y + 4)}" ${MONO} font-size="12" font-weight="600" fill="${fill}" text-anchor="middle">${s}</text>`; };
  const labels = label([-5.5, 3.6, 0], 'A', SUBJECT_DEEP) + label([-5.5, 10.4, 0], 'B', COMPARISON_DEEP);
  function bedsSvg() {
    return beds.map(b => `<g class="bed" data-k="${b.k}" data-v="${b.v}" data-s="${bedState(b.k, b.v)}"><g class="grown">${b.grown}</g><g class="ghost">${b.ring}</g><g class="cover">${b.cover}</g></g>`).join('');
  }

  // The measure: this draw's estimate as a dark bar from zero, the true difference as the grey notch (when seen).
  const LO = Math.min(0, ...all) - 0.1, HI = Math.max(...all) + 0.1, frac = v => Math.max(0, Math.min(1, (v - LO) / (HI - LO)));
  const fmt = d => (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2);
  const anchorBed = plots[4];
  function measureSvg() {
    const both = S.step === 1 || S.current === null, v = both ? trueDiff : est(S.current);
    const a = iso([anchorBed.col * PITCH + PS / 2, anchorBed.row * PITCH + 3.5, SOIL + 1.5], PJ);
    return measure(a, MP, { label: both ? 'B − A, both yields seen' : 'B − A, this draw', value: fmt(v), bar: [frac(Math.min(0, v)), frac(Math.max(0, v))], notch: showTruth() ? frac(trueDiff) : null, width: 140 });
  }
  function fieldSvg() { return ground + soils + labels + `<g id="beds">${bedsSvg()}</g><g id="measure">${measureSvg()}</g>`; }

  // ---- companion: every draw's estimate, flat, same roles ----
  const NB = 22, lo = Math.min(...all), hi = Math.max(...all), bw = (hi - lo) / NB;
  const HX0 = 16, HX1 = 392, HY0 = 112, HYT = 20;
  const xOf = d => HX0 + (d - lo) / (hi - lo) * (HX1 - HX0);
  const bin = d => Math.min(NB - 1, Math.floor((d - lo) / bw));
  const exactCounts = Array(NB).fill(0); all.forEach(d => exactCounts[bin(d)]++);
  const txt = (x, y, s, { anchor = 'start', fill = '#6D7471', strong = false } = {}) => `<text x="${fx(x)}" y="${fx(y)}" ${MONO} font-size="10.5" text-anchor="${anchor}" fill="${fill}"${strong ? ' font-weight="600"' : ''}>${s}</text>`;
  function histSvg() {
    const counts = Array(NB).fill(0); S.draws.forEach(d => counts[bin(d)]++);
    const n = S.draws.length, scaleN = Math.max(n, 30);
    const top = Math.max(...counts, Math.max(...exactCounts) / all.length * scaleN, 4), hOf = c => c / top * (HY0 - HYT), cw = (HX1 - HX0) / NB;
    let o = '';
    counts.forEach((c, i) => { if (!c) return; const h = Math.max(1.5, hOf(c)); o += `<rect x="${fx(HX0 + i * cw + 0.75)}" y="${fx(HY0 - h)}" width="${fx(cw - 1.5)}" height="${fx(h)}" rx="1.2" fill="#CED0CF"/>`; });
    if (showTruth()) {
      let d = `M${HX0} ${HY0}`;
      exactCounts.forEach((c, i) => { d += `V${fx(HY0 - hOf(c / all.length * scaleN))}H${fx(HX0 + (i + 1) * cw)}`; });
      o += `<path d="${d}V${HY0}" fill="none" stroke="#8A908D" stroke-width="1" stroke-dasharray="1 2"/>`;
    }
    o += `<path d="M${HX0} ${HY0}H${HX1}" stroke="#8A908D"/>`;
    const z = xOf(0); if (z > HX0 && z < HX1) o += `<path d="M${fx(z)} ${HY0}v4" stroke="#8A908D"/>` + txt(z, HY0 + 15, '0', { anchor: 'middle' });
    if (showTruth()) { const t = xOf(trueDiff); o += `<path d="M${fx(t)} ${HYT - 6}V${HY0}" stroke="${COMPARISON_DEEP}" stroke-width="1.4" stroke-dasharray="4 3"/>` + txt(t + 6, HYT - 2, 'true ' + fmt(trueDiff), { fill: COMPARISON_DEEP, strong: true }); }
    if (S.current !== null && S.step !== 1) o += `<circle cx="${fx(xOf(est(S.current)))}" cy="${HY0}" r="3.5" fill="${SUBJECT}"/>`;
    o += txt(HX0, 10, n ? `${n} draw${n > 1 ? 's' : ''}` : 'no draws yet') + txt(HX1, HY0 + 15, 'mean B − mean A', { anchor: 'end' });
    return o;
  }
  function readout() {
    const n = S.draws.length, parts = [];
    if (S.current !== null && S.step !== 1) parts.push(`draw ${fmt(est(S.current))}`);
    if (n) parts.push(`mean of ${n} ${fmt(mean(S.draws))}`);
    parts.push(S.veil ? `true ${fmt(trueDiff)}` : 'true hidden');
    return parts.join(' · ');
  }
  return { S, draw, clear, setStep, bedState, fieldSvg, measureSvg, histSvg, readout, trueDiff, exactSD, usualSD, W, H };
})();

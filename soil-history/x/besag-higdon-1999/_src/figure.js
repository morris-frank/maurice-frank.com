// Pure part of the page: the El Batán field as a two-layer stack (trend under, yield on top) and the
// flat rank chart, as SVG strings drawn with the soilytix-illustration kit (iso core + tokens, globals).
// Evaluated twice: by build.mjs in Node for the no-script first frame, and in the browser. Defines FIG.
const FIG = (() => {
  'use strict';
  const { Y, G, NC, NR, NV, N, naive } = BH;

  // ---- the object: two map sheets, one field. World units: a plot is PW along its strip, SD across.
  const PW = 2, SD = 5, SG = 1.6, ZS = 2, GAP = 24, BASE = 0.95;
  const yOf = c => c * (SD + SG), FL = NR * PW, FD = NC * SD + (NC - 1) * SG;
  const PLAN = { x: -2.5, y: -2.5, w: FL + 5, d: FD + 5 };
  const W = 560, LW = 92, AZ = 66, EL = 30;
  const box = [...boxCorners(PLAN, -GAP - 1.2, 0), ...boxCorners({ x: 0, y: 0, w: FL, d: FD }, 0, 5.2 * ZS)];
  const unit = fitProjection(box, 1000, 1000, { pad: 0, azimuth: AZ, elevation: EL });
  const ext = (() => { const s = box.map(p => iso(p, unit)); const xs = s.map(p => p[0]), ys = s.map(p => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; })();
  const PAD = 8, H = Math.ceil(ext[1] * (W - LW - 2 * PAD) / ext[0] + 2 * PAD);
  const PJ = fitProjection(box, W - LW, H, { pad: PAD, azimuth: AZ, elevation: EL });
  PJ.origin[0] += LW;
  const fx = v => v.toFixed(1);
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const centre = i => [(i % NR) * PW + PW / 2, yOf((i / NR) | 0) + SD / 2, 0];
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => depthOf(centre(a), PJ) - depthOf(centre(b), PJ));

  // Tones: straw wheat, lime for the selected variety, soil tops from poor to rich by fitted trend.
  const STRAW = { paper: '#E9D9A6', 'shade-0': '#B9A25E', 'shade-1': '#C7B275', 'shade-2': '#D6C285', 'shade-3': '#E0CE96', lo: '#A38D4E' };
  const LIMES = { paper: LIME, 'shade-0': LIME_DEEP, 'shade-1': '#6AAE2A', 'shade-2': '#77C22E', 'shade-3': '#83D034', lo: LIME_DEEP };
  const SOIL_POOR = '#EEE8DF', SOIL_RICH = '#9A7853';
  const mix = (a, b, f) => { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, f))).toString(16).padStart(2, '0')).join(''); };

  // v: { top[i] wheat height t/ha, soil[i] trend block height t/ha (0 = not yet known), sel, upper (top label) }
  function trendLayer(v, z) {
    let o = '';
    for (const i of order) {
      const r = i % NR, c = (i / NR) | 0, x0 = r * PW + 0.12, y0 = yOf(c) + 0.12, ring = rect(x0, y0, x0 + PW - 0.24, y0 + SD - 0.24);
      const h = Math.max(0.04, v.soil[i] * ZS), f = (v.soil[i] - BASE + 0.9) / 2.1;
      o += solid(extrude(ring, z, h, PJ), v.soil[i] > 0.02 ? mix(SOIL_POOR, SOIL_RICH, f) : SOIL_POOR);
      if (G[i] === v.sel) o += `<path d="${onTop(ring, z + h + 0.02, PJ, true)}" fill="none" stroke="${LIME_DEEP}" stroke-width="1.6"/>`;
    }
    return o;
  }
  function yieldLayer(v, z) {
    let o = '';
    for (const i of order) {
      const r = i % NR, c = (i / NR) | 0, x0 = r * PW + 0.3, y0 = yOf(c) + 0.6;
      const tones = G[i] === v.sel ? LIMES : STRAW;
      o += `<g class="p" data-v="${G[i]}">${solid(extrude(rect(x0, y0, x0 + PW - 0.6, y0 + SD - 1.2), z, Math.max(0.3, v.top[i] * ZS), PJ), tones.paper, tones)}</g>`;
    }
    return o;
  }
  // The selected variety's headline: its rank, lime bar = 90% interval of the levelled rank, gold notch = plain-mean rank.
  const rk = r => (r - 0.5) / NV;
  function measureSvg(v) {
    if (!v.m) return '';
    let best = null;
    for (let i = 0; i < N; i++) if (G[i] === v.sel) { const p = iso([...centre(i).slice(0, 2), v.top[i] * ZS + 0.6], PJ); if (!best || p[1] < best[1]) best = p; }
    return measure(best, [W - 150, 14], { label: v.m.label, value: v.m.value, unit: v.m.unit, bar: v.m.bar.map(rk), notch: rk(v.m.notch), width: 136 });
  }
  function fieldSvg(v) {
    return layerStack(PLAN, [
      { name: v.upper, draw: z => yieldLayer(v, z) },
      { name: 'Trend', draw: z => trendLayer(v, z) },
    ], PJ, { gap: GAP, labelWidth: 14 }) + measureSvg(v);
  }

  // ---- companion: the rank chart, flat, same roles (lime = selected variety's estimate, gold = its plain mean).
  const RW = 420, RH = 150, L = 52, R = RW - 4, T0 = 10, B0 = 112, LO = -1.3, HI = 1.45, SLOT = (R - L) / NV;
  const yv = e => B0 - ((Math.max(LO, Math.min(HI, e)) - LO) / (HI - LO)) * (B0 - T0);
  const MONO = `font-family="IBM Plex Mono, ui-monospace, Menlo, monospace"`;
  const label = (x, y, s, { anchor = 'start', fill = '#6D7471', weight = 400 } = {}) => `<text x="${fx(x)}" y="${fx(y)}" ${MONO} font-size="10.5" text-anchor="${anchor}" fill="${fill}" font-weight="${weight}">${s}</text>`;
  // r: { slot[v] (eased position 0..49), est[v] or null, ci[v] or null, sel, ranked }
  function rankSvg(r) {
    const X = v => L + (r.slot[v] + 0.5) * SLOT;
    let o = `<rect x="${fx(X(r.sel) - SLOT / 2 - 1)}" y="${T0 - 6}" width="${fx(SLOT + 2)}" height="${B0 - T0 + 12}" rx="3" fill="#EDFCDE"/>`;
    o += `<path d="M${L - 6} ${T0}V${B0}" stroke="#CED0CF"/><path d="M${L - 6} ${fx(yv(0))}H${R}" stroke="#CED0CF" stroke-dasharray="2 3"/>`;
    o += label(L - 10, T0 + 8, 'better', { anchor: 'end' }) + label(L - 10, yv(0) + 4, 'avg', { anchor: 'end' }) + label(L - 10, B0, 'worse', { anchor: 'end' });
    const mark = (v, on) => {
      const x = fx(X(v));
      let m = '';
      if (r.est) {
        const [a, b] = r.ci ? r.ci[v] : [r.est[v], r.est[v]];
        m += `<path d="M${x} ${fx(yv(b))}V${fx(yv(a))}" stroke="${on ? LIME_DEEP : '#CED0CF'}" stroke-width="${on ? 3 : 1.5}" stroke-linecap="round"/>`;
        m += on ? `<circle cx="${x}" cy="${fx(yv(r.est[v]))}" r="3.6" fill="${LIME}" stroke="${LIME_DEEP}" stroke-width="1.2"/>` : `<circle cx="${x}" cy="${fx(yv(r.est[v]))}" r="2" fill="#8A908D"/>`;
      }
      m += `<circle cx="${x}" cy="${fx(yv(naive[v]))}" r="${on ? 3.6 : 2.6}" fill="#fff" stroke="${on ? GOLD_DEEP : '#A5A9A7'}" stroke-width="${on ? 1.8 : 1}"/>`;
      return m;
    };
    for (let v = 0; v < NV; v++) if (v !== r.sel) o += mark(v, false);
    o += mark(r.sel, true);
    const name = 'G' + String(r.sel + 1).padStart(2, '0'), sx = Math.max(L + 10, Math.min(R - 12, X(r.sel)));
    o += label(sx, B0 + 18, name, { anchor: 'middle', fill: INK, weight: 600 });
    o += label(L - 6, B0 + 34, r.ranked ? '50 varieties, by levelled estimate →' : '50 varieties, by plain mean of 3 plots →');
    return o;
  }

  return { W, H, RW, RH, L, SLOT, fieldSvg, rankSvg, BASE };
})();

// Pure part of the page: Fisher's table, the analysis of variance and the figure as SVG strings,
// drawn with the soilytix-illustration kit (iso core + tokens, in scope as globals).
// Evaluated twice: by build.mjs in Node for the no-script first frame, and in the browser. Defines the global FIG.
const FIG = (() => {
  'use strict';
  const V = ["Ajax", "Arran Comrade", "British Queen", "Duke of York", "Epicure", "Great Scot", "Iron Duke", "K. of K.", "Kerr's Pink", "Nithsdale", "Tinwald Perfection", "Up-to-Date"];
  const SHORT = ["Ajax", "Arran", "Brit. Q", "Duke", "Epicure", "Gt Scot", "Iron D", "K of K", "Kerr's", "Nithsd.", "Tinwald", "UtD"];
  // Fisher 1925, Table 46: per variety, sulphate rows (patch I–III), chloride rows, basal rows; lb per plant.
  const T46 = [
    [3.20, 4.00, 3.86, 2.55, 3.04, 4.13, 2.82, 1.75, 4.71],
    [2.25, 2.56, 2.58, 1.96, 2.15, 2.10, 2.42, 2.17, 2.17],
    [3.21, 2.82, 3.82, 2.71, 2.68, 4.17, 2.75, 2.75, 3.32],
    [1.11, 1.25, 2.25, 1.57, 2.00, 1.75, 1.61, 2.00, 2.46],
    [2.36, 1.64, 2.29, 2.11, 1.93, 2.64, 1.43, 2.25, 2.79],
    [3.38, 3.07, 3.89, 2.79, 3.54, 4.14, 3.07, 3.25, 3.50],
    [3.43, 3.00, 3.96, 3.33, 3.08, 3.32, 3.50, 2.32, 3.29],
    [3.71, 4.07, 4.21, 3.39, 4.63, 4.21, 2.89, 4.20, 4.32],
    [3.04, 3.57, 3.82, 2.96, 3.18, 4.32, 2.00, 3.00, 3.88],
    [2.57, 2.21, 3.58, 2.04, 2.93, 3.71, 1.96, 2.86, 3.56],
    [3.46, 3.11, 2.50, 2.83, 2.96, 3.21, 2.55, 3.39, 3.36],
    [4.29, 2.93, 4.25, 3.39, 3.68, 4.07, 4.21, 3.64, 4.11],
  ];
  const M = ["Sulphate", "Chloride", "Basal"];
  const y = (v, m, p) => T46[v][m * 3 + p];
  const NV = 12, NM = 3, NP = 3;

  // ---- ANOVA (split by patch, as in Fisher's Tables 48–49): unchanged from the previous page ----
  function anova(f) {
    const z = [...Array(NV)].map((_, v) => [...Array(NM)].map((_, m) => [...Array(NP)].map((_, p) => f(y(v, m, p)))));
    const all = z.flat(2), n = all.length, g = all.reduce((a, b) => a + b) / n;
    const sq = a => a * a;
    const tot = all.reduce((s, x) => s + sq(x - g), 0);
    let patch = 0, vari = 0, cell = 0;
    const mm = [0, 0, 0];
    for (let v = 0; v < NV; v++) {
      let vs = 0;
      for (let p = 0; p < NP; p++) { let s = 0; for (let m = 0; m < NM; m++) s += z[v][m][p]; patch += NM * sq(s / NM - g); vs += s; }
      vari += NM * NP * sq(vs / (NM * NP) - g);
      for (let m = 0; m < NM; m++) { let s = 0; for (let p = 0; p < NP; p++) s += z[v][m][p]; cell += NP * sq(s / NP - g); mm[m] += s; }
    }
    const man = mm.reduce((s, x) => s + NV * NP * sq(x / (NV * NP) - g), 0);
    const vxm = cell - vari - man;
    const rows = [
      { k: "var", name: "Variety", df: 11, ss: vari },
      { k: "patch", name: "Patch, same variety", df: 24, ss: patch - vari },
      { k: "man", name: "Potash dressing", df: 2, ss: man },
      { k: "vxm", name: "Variety × dressing", df: 22, ss: vxm },
      { k: "res", name: "Row noise", df: 48, ss: tot - patch - man - vxm },
    ];
    rows.forEach(r => { r.share = r.ss / tot; r.ms = r.ss / r.df; });
    return { rows, tot, g: Object.fromEntries(rows.map(r => [r.k, r])) };
  }
  const RES = { sum: anova(x => x), product: anova(Math.log) };
  const cellMean = (v, m, f = x => x) => (f(y(v, m, 0)) + f(y(v, m, 1)) + f(y(v, m, 2))) / 3;
  const ALL = T46.flat(), GRAND = ALL.reduce((a, b) => a + b) / ALL.length;

  const S = { step: 0, model: "sum", sel: 7, grow: 1, cols: 12 };

  // ---- the object: a map sheet with 12 variety beds × 3 patches, each bed three earthed-up drill rows ----
  // World units: one drill row is 2 wide and 5 deep; varieties run along x, the patches along y toward the viewer.
  // On a phone the twelve varieties sit in two bands of six (patch positions are schematic anyway).
  const RW = 2, RG = 0.5, VW = 3 * RW + 2 * RG, VG = 2.2, PD = 5, PG = 2.2, BAND = 13, BED = 0.5, RIDGE = 0.45, ZS = 1.15, PAD = 2.6;
  const AZ = 74, EL = 38, TIERS = [1, 0.7, 0.4];
  const BD = NP * (PD + PG) - PG;
  const f1 = n => n.toFixed(1);
  const SOIL = "#EEE8DF", TILLED = "#E3CFAE";
  let L = null; // current layout: { cols, W, H, P, heapTop }

  function layout(cols) {
    const X0 = v => (v % cols) * (VW + VG), Y0 = (p, v = 0) => Math.floor(v / cols) * (BD + BAND) + p * (PD + PG);
    const W = cols === 12 ? 960 : 360;
    const FW = cols * (VW + VG) - VG, FD = Y0(NP - 1, NV - 1) + PD;
    const SH = { x: -PAD, y: -PAD, w: FW + 2 * PAD, d: FD + 2 * PAD + 1.6, r: 3 };
    const top = 4.8 * ZS + BED + RIDGE;
    const box = [...boxCorners(SH, -1.6, 0), [0, 0, top], [FW, 0, top]];
    // height follows the sheet's aspect; the phone keeps room above the sheet for the measure
    const unit = fitProjection(box, 1000, 1000, { pad: 0, azimuth: AZ, elevation: EL });
    const fl = box.map(q => iso(q, unit)), span = i => Math.max(...fl.map(q => q[i])) - Math.min(...fl.map(q => q[i]));
    const head = cols === 12 ? 0 : 66;
    const H = Math.round((W - 16) * span(1) / span(0) + 16 + head);
    const P = fitProjection(box, W, H, { pad: 8, headroom: head, azimuth: AZ, elevation: EL });
    return { cols, X0, Y0, W, H, P, SH };
  }

  function fieldSvg(cols = S.cols) {
    L = layout(cols);
    const { X0, Y0, P, SH } = L, out = [sheet(SH, P, { grid: 4 })];
    L.heapTop = {};
    for (let band = 0; band < NV / cols; band++) for (let p = 0; p < NP; p++) {
      const rows = [];
      for (let v = band * cols; v < (band + 1) * cols; v++) {
        out.push(solid(slabOf({ x: X0(v) - 0.5, y: Y0(p, v) - 0.5, w: VW + 1, d: PD + 1, r: 0.5 }, 0, BED, P, 2), SOIL));
        for (let m = 0; m < NM; m++) rows.push({ v, m, p, cx: X0(v) + m * (RW + RG) + RW / 2, cy: Y0(p, v) + PD / 2, y0: Y0(p, v) });
      }
      rows.sort((a, b) => depthOf([a.cx, a.cy, 0], P) - depthOf([b.cx, b.cy, 0], P));
      for (const r of rows) {
        out.push(solid(slabOf({ x: r.cx - RW / 2, y: r.y0, w: RW, d: PD, r: RW / 2 }, BED, RIDGE, P, 3), TILLED));
        out.push(`<path d="${lineOnTop([r.cx, r.y0 + 0.5], [r.cx, r.y0 + PD - 0.5], BED + RIDGE + 0.01, P)}" stroke="#B8956A" stroke-width=".6" stroke-dasharray="1 2.2" stroke-linecap="round" fill="none"/>`);
      }
      // potato heaps: four stacked tiers, height = the row's lb per plant
      for (const r of rows) {
        const z0 = BED + RIDGE, h = y(r.v, r.m, r.p) * ZS, th = h / TIERS.length;
        const tiers = TIERS.map((f, i) => {
          const w = RW * 0.96 * f, d = PD * 0.78 * f;
          return solidSvg(slabOf({ x: r.cx - w / 2, y: r.cy - d / 2, w, d, r: w / 2 }, z0 + i * th, th, P, 2), { tone: "lo", crease: "none" });
        }).join("");
        const [bx, by] = iso([r.cx, r.cy, z0], P);
        if (r.p === 0 && r.m === 1) L.heapTop[r.v] = iso([r.cx, r.cy, z0 + h], P);
        out.push(`<g class="heap ${heapClass(r.v, r.m)}" data-v="${r.v}" data-m="${r.m}" data-b="${f1(bx)} ${f1(by)}"><title>${V[r.v]}, patch ${["I", "II", "III"][r.p]}, ${M[r.m].toLowerCase()}: ${y(r.v, r.m, r.p).toFixed(2)} lb per plant</title>${tiers}</g>`);
      }
    }
    for (let band = 0; band < NV / cols; band++) for (let p = 0; p < NP; p++) {
      const [lx, ly] = iso([SH.x + 1, Y0(p, band * cols) + PD / 2, 0], P);
      out.push(`<text class="plab" x="${f1(lx - 2)}" y="${f1(ly + 3)}" text-anchor="end">${["I", "II", "III"][p]}</text>`);
    }
    V.forEach((_, v) => {
      const [lx, ly] = iso([X0(v) + VW / 2, Y0(NP - 1, v) + PD + 0.8, 0], P);
      out.push(`<text class="lbl${labelOn(v) ? " on" : ""}" data-v="${v}" x="${f1(lx)}" y="${f1(ly + 10)}" text-anchor="middle">${SHORT[v]}</text>`);
    });
    return out.join("");
  }

  // Roles: sulphate of potash is the subject (lime), chloride of potash the comparison (gold), basal (no potash) neutral grey.
  // Before the dressings are in focus the heaps are potatoes (straw); a selected variety stays straw, the rest fade.
  function heapClass(v, m) {
    if (S.step === 1) return v === S.sel ? "h-pot" : "h-pale";
    if (S.step === 2) return ["h-sul", "h-chl", "h-base"][m];
    if (S.step === 3) return v === S.sel ? ["h-sul", "h-chl", "h-base"][m] : "h-pale";
    return "h-pot";
  }
  const labelOn = v => v === S.sel && (S.step === 1 || S.step === 3);

  // The headline number of each step as the kit's measure, its leader on the selected variety's back heap.
  function measureSvg() {
    if (!L) return "";
    const R = RES[S.model].g, mp = L.cols === 12 ? [L.W - 196, 18] : [L.W - 186, 12];
    const anchor = L.heapTop[S.sel];
    const pct = r => (r.share * 100).toFixed(r.share < 0.1 ? 1 : 0) + "%";
    const m = [
      { label: "Mean row · bar = lightest to heaviest", value: GRAND.toFixed(2), unit: "lb", bar: [Math.min(...ALL) / 5, Math.max(...ALL) / 5] },
      { label: "Variety, share of variation", value: pct(R.var), bar: [0, R.var.share] },
      { label: "Potash, share of variation", value: pct(R.man), bar: [0, R.man.share] },
      { label: "Variety × dressing ÷ row noise", value: (R.vxm.ms / R.res.ms).toFixed(2), bar: [0, R.vxm.ms / R.res.ms / 2], notch: 0.5 },
    ][S.step];
    return measure(anchor, mp, { ...m, width: 150 });
  }

  // ---- companions: one line per variety across the dressings, and the variance table ----
  const CX = [70, 180, 290], CT = 14, CB = 150, lo = 1.4, hi = 4.4, ORDER = [2, 0, 1]; // Basal, Sulphate, Chloride
  const SW = { 0: LIME, 1: GOLD, 2: "#B9BDBB" }, SWE = { 0: LIME_DEEP, 1: GOLD_DEEP, 2: "#6D7471" };
  const scale = {
    sum: q => CB - (q - lo) / (hi - lo) * (CB - CT),
    product: q => CB - (q - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) * (CB - CT),
  };
  function target() {
    const f = S.model === "sum" ? (x => x) : Math.log, sc = scale[S.model];
    return V.map((_, v) => ORDER.map(m => sc(cellMean(v, m, f))));
  }
  const T = (x, yy, s, a = "middle", cls = "tick") => `<text class="${cls}" x="${x}" y="${f1(yy)}" text-anchor="${a}">${s}</text>`;
  function chartSvg(ys = target()) {
    const sc = scale[S.model], on = S.step === 1 || S.step === 3, dress = S.step >= 2;
    let o = "";
    CX.forEach((x, i) => {
      o += `<path d="M${x} ${CT - 4}V${CB + 4}" stroke="#E6E8E7"/>`;
      if (dress) o += `<rect x="${x - 34}" y="${CB + 10}" width="9" height="9" rx="2" fill="${SW[ORDER[i]]}" stroke="${SWE[ORDER[i]]}"/>`;
      o += T(dress ? x + 5 : x, CB + 18, M[ORDER[i]]);
    });
    [1.5, 2, 3, 4].forEach(q => { const yy = sc(S.model === "sum" ? q : Math.log(q)); o += `<path d="M40 ${f1(yy)}h6" stroke="#B9BDBB"/>` + T(36, yy + 3.5, q, "end"); });
    const line = (v, cls) => `<polyline class="${cls}" data-v="${v}" points="${ys[v].map((yy, i) => CX[i] + "," + f1(yy)).join(" ")}"/>`;
    V.forEach((_, v) => { if (!(on && v === S.sel)) o += line(v, "vline"); });
    if (on) {
      o += line(S.sel, "vline on");
      ys[S.sel].forEach((yy, i) => { const m = S.step === 3 ? ORDER[i] : 2; o += `<circle cx="${CX[i]}" cy="${f1(yy)}" r="3.8" fill="${S.step === 3 ? SW[m] : "#29332E"}" stroke="${S.step === 3 ? SWE[m] : "#fff"}" stroke-width="1.2"/>`; });
      o += T(338, 10, V[S.sel], "end", "tick strong");
    }
    return o;
  }
  const LIT = [[], ["var"], ["man"], ["vxm", "res"]];
  function tableHtml() {
    return RES[S.model].rows.map(r => `<tr${LIT[S.step].includes(r.k) ? ' class="on"' : ""}><td>${r.name}</td><td>${r.df}</td><td>${(r.share * 100).toFixed(1)}%</td><td class="bar"><span style="width:${Math.max(1, r.share * 100).toFixed(1)}%"></span></td><td>${r.ms < 0.01 ? r.ms.toFixed(4) : r.ms.toFixed(3)}</td></tr>`).join("");
  }
  function caption(step) {
    const g = RES[S.model].g, unit = S.model === "sum" ? "" : " (log scale)";
    return [
      `108 drill rows: 12 varieties × 3 patches × 3 dressings. Taller heap = more lb per plant.`,
      `<b>Variety</b> takes ${(g.var.share * 100).toFixed(0)}% of the variation${unit}: ${(g.var.ms / g.patch.ms).toFixed(1)}× the patch-to-patch spread per df.`,
      `<b>Potash</b> explains ${(g.man.share * 100).toFixed(1)}% of the variation${unit}: the basal rows already had enough.`,
      `<b>Differential response</b> ${g.vxm.ms.toFixed(3)} per df vs row noise ${g.res.ms.toFixed(3)}${unit}: ratio ${(g.vxm.ms / g.res.ms).toFixed(2)}, no sign of it.`,
    ][step];
  }
  function readout() {
    const v = S.sel;
    return `${V[v]} · S ${cellMean(v, 0).toFixed(2)} · C ${cellMean(v, 1).toFixed(2)} · B ${cellMean(v, 2).toFixed(2)} lb`;
  }
  return { S, V, NV, heapClass, labelOn, fieldSvg, measureSvg, chartSvg, target, tableHtml, caption, readout, get L() { return L; } };
})();

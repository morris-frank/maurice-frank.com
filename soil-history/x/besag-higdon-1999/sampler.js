// Gibbs sampler for the El Batán wheat trial: yield = column level + smooth trend + variety + noise.
// Data: besag.elbatan from the R package agridat (CRAN, v1.27), Besag & Higdon 1999 Table 1.
// Plots in column-major order: column 1 rows 1–50, column 2, column 3.
(function (root) {
  const Y = [3.37917,3.58748,4.32812,4.53642,2.59224,2.40708,2.63853,4.00409,4.35126,3.98094,2.7774,2.96256,2.26821,3.10143,2.49966,2.63853,3.19401,3.00885,2.63853,3.42546,1.8516,2.40708,1.80531,1.80531,1.8516,1.8516,1.80531,1.34241,1.75902,2.03676,2.22192,2.12934,1.8516,2.17563,2.03676,1.06467,2.26821,2.45337,2.82369,3.19401,3.56433,3.28659,2.03676,2.59224,1.57386,1.34241,1.71273,1.8516,1.80531,3.10143,3.4949,4.69844,3.28659,3.65691,2.82369,3.47175,4.49013,3.42546,2.86998,3.42546,2.45337,3.65691,2.68482,1.89789,2.7774,1.89789,2.26821,2.59224,2.96256,1.80531,1.8516,1.99047,2.96256,1.75902,2.03676,2.63853,2.45337,2.17563,1.66644,2.96256,2.91627,2.45337,1.80531,2.12934,1.62015,2.03676,2.82369,1.89789,1.11096,1.48128,2.26821,1.43499,2.08305,2.08305,2.59224,1.52757,2.17563,1.75902,1.34241,2.12934,3.00885,3.91151,2.3145,4.32812,3.14772,4.1661,3.63377,3.07829,4.92989,2.22192,2.68482,2.12934,2.36079,2.59224,3.42546,2.3145,1.89789,1.8516,3.14772,2.3145,2.17563,2.17563,2.36079,1.75902,1.66644,1.43499,2.45337,2.45337,3.19401,1.99047,1.43499,1.8516,1.71273,1.80531,1.80531,1.94418,1.75902,1.75902,2.40708,1.8516,1.80531,1.48128,1.57386,1.80531,1.59701,1.43499,2.49966,1.80531,1.99047,1.66644];
  const G = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,18,20,44,26,21,15,17,39,41,32,8,12,24,23,47,29,37,25,50,46,33,34,42,49,6,13,3,27,28,4,9,5,7,35,19,10,11,1,36,31,2,38,14,43,40,48,22,45,30,16,14,16,28,32,6,11,31,43,1,36,18,46,7,29,2,21,45,23,17,25,47,34,3,24,20,27,22,42,4,19,30,5,15,49,44,50,10,26,9,13,35,38,41,40,37,33,12,8,48,39].map((g) => g - 1);
  const NC = 3, NR = 50, NV = 50, N = 150;

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Plain means of each variety's three plots: what a blocked analysis without a trend ranks by.
  const naive = new Float64Array(NV);
  for (let i = 0; i < N; i++) naive[G[i]] += Y[i] / 3;
  let grand = 0;
  for (let i = 0; i < N; i++) grand += Y[i] / N;
  for (let v = 0; v < NV; v++) naive[v] -= grand;

  function chain(seed) {
    const u = rng(seed);
    let spare = null;
    const nrm = () => {
      if (spare !== null) { const s = spare; spare = null; return s; }
      let a, b, r;
      do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0);
      const f = Math.sqrt(-2 * Math.log(r) / r);
      spare = b * f;
      return a * f;
    };
    const gamma = (k) => { // Marsaglia–Tsang, k ≥ 1
      const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
      for (;;) {
        let x, v;
        do { x = nrm(); v = 1 + c * x; } while (v <= 0);
        v = v * v * v;
        const U = u();
        if (U < 1 - 0.0331 * x ** 4 || Math.log(U) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
      }
    };
    const phi = new Float64Array(N), tau = Float64Array.from(naive), mu = new Float64Array(NC);
    for (let c = 0; c < NC; c++) mu[c] = grand;
    let s2 = 0.3, k2 = 0.05;
    const A = 1, B = 0.01; // weak inverse-gamma priors on both variances

    function sweep() {
      for (let c = 0; c < NC; c++) { // trend: each plot leans on its two neighbours in the column
        const o = c * NR;
        for (let r = 0; r < NR; r++) {
          const i = o + r;
          let sn = 0, n = 0;
          if (r > 0) { sn += phi[i - 1]; n++; }
          if (r < NR - 1) { sn += phi[i + 1]; n++; }
          const prec = 1 / s2 + n / k2;
          phi[i] = ((Y[i] - mu[c] - tau[G[i]]) / s2 + sn / k2) / prec + nrm() / Math.sqrt(prec);
        }
        let m = 0;
        for (let r = 0; r < NR; r++) m += phi[o + r] / NR;
        for (let r = 0; r < NR; r++) phi[o + r] -= m;
      }
      const sr = new Float64Array(NV);
      for (let i = 0; i < N; i++) sr[G[i]] += Y[i] - mu[(i / NR) | 0] - phi[i];
      let t = 0;
      for (let v = 0; v < NV; v++) { tau[v] = sr[v] / 3 + nrm() * Math.sqrt(s2 / 3); t += tau[v] / NV; }
      for (let v = 0; v < NV; v++) tau[v] -= t;
      for (let c = 0; c < NC; c++) {
        let s = 0;
        for (let r = 0; r < NR; r++) { const i = c * NR + r; s += Y[i] - phi[i] - tau[G[i]]; }
        mu[c] = s / NR + nrm() * Math.sqrt(s2 / NR);
      }
      let ss = 0, sd = 0;
      for (let i = 0; i < N; i++) { const e = Y[i] - mu[(i / NR) | 0] - phi[i] - tau[G[i]]; ss += e * e; }
      for (let c = 0; c < NC; c++) for (let r = 1; r < NR; r++) { const d = phi[c * NR + r] - phi[c * NR + r - 1]; sd += d * d; }
      s2 = (B + ss / 2) / gamma(A + N / 2);
      k2 = (B + sd / 2) / gamma(A + (NC * (NR - 1)) / 2);
    }
    return { sweep, phi, tau, mu, get s2() { return s2; }, get k2() { return k2; } };
  }

  const api = { Y, G, NC, NR, NV, N, naive, grand, chain };
  if (typeof module !== "undefined") module.exports = api;
  else root.BH = api;
})(this);

// Browser part: the Gibbs chain, one view state eased toward its targets, steps, gestures, idle tour, embed height.
(() => {
  'use strict';
  const { Y, G, NR, NV, N, naive, grand, chain } = BH;
  const $ = id => document.getElementById(id);
  const field = $('field'), ranks = $('ranks'), steps = [...document.querySelectorAll('.step')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- sampler state (unchanged from the previous page) ----
  const TOTAL = 1500, BURN = 150;
  let ch, sweeps, kept, trendSum, tauSum, tauDraws, rankDraws, stats = null, seed = 7;
  function reset(s) {
    seed = s; ch = chain(seed); sweeps = 0; kept = 0; stats = null;
    trendSum = new Float64Array(N); tauSum = new Float64Array(NV);
    tauDraws = new Float32Array(TOTAL * NV); rankDraws = new Uint8Array(TOTAL * NV);
  }
  const idx = Array.from({ length: NV }, (_, v) => v);
  function sweepOnce() {
    ch.sweep(); sweeps++;
    if (sweeps <= BURN) return;
    for (let i = 0; i < N; i++) trendSum[i] += ch.mu[(i / NR) | 0] + ch.phi[i];
    const o = kept * NV;
    for (let v = 0; v < NV; v++) { tauSum[v] += ch.tau[v]; tauDraws[o + v] = ch.tau[v]; }
    idx.sort((a, b) => ch.tau[b] - ch.tau[a]);
    for (let k = 0; k < NV; k++) rankDraws[o + idx[k]] = k + 1;
    kept++;
  }
  const trendAt = i => kept ? trendSum[i] / kept : ch.mu[(i / NR) | 0] + ch.phi[i];
  const meanTau = v => kept ? tauSum[v] / kept : ch.tau[v];
  const q = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(p * (arr.length - 1) + 0.5))];
  function computeStats() {
    if (kept < 20) { stats = null; return; }
    stats = [];
    const buf = new Float32Array(kept);
    for (let v = 0; v < NV; v++) { for (let k = 0; k < kept; k++) buf[k] = tauDraws[k * NV + v]; buf.sort(); stats.push([q(buf, 0.05), q(buf, 0.95)]); }
  }
  function rankInterval(v) {
    const buf = new Uint8Array(kept);
    for (let k = 0; k < kept; k++) buf[k] = rankDraws[k * NV + v];
    buf.sort();
    return [q(buf, 0.05), q(buf, 0.95)];
  }
  const rankOf = vals => { const o = idx.slice().sort((a, b) => vals(b) - vals(a)); const r = new Array(NV); o.forEach((v, k) => (r[v] = k)); return r; };
  const naiveRank = rankOf(v => naive[v]);

  // ---- one view state, eased toward targets ----
  let step = 0, sel = 17, running = false;
  const topNow = Float64Array.from(Y), soilNow = new Float64Array(N), slotNow = Float64Array.from(naiveRank);
  const ranked = () => step === 2 && kept >= 20;
  function targets() {
    const top = new Float64Array(N), soil = new Float64Array(N), on = step >= 1 && sweeps > 0;
    for (let i = 0; i < N; i++) {
      const lift = on ? trendAt(i) - grand : 0;
      soil[i] = on ? FIG.BASE + lift : 0;
      top[i] = step === 2 && on ? Y[i] - lift : Y[i];
    }
    return { top, soil, slot: ranked() ? rankOf(meanTau) : naiveRank };
  }
  const name = () => 'G' + String(sel + 1).padStart(2, '0');
  function headline() {
    const pr = naiveRank[sel] + 1;
    if (!ranked()) return { m: { label: name() + ' rank, plain mean', value: '#' + pr, unit: 'of 50', bar: [pr - 0.5, pr + 0.5], notch: pr }, ro: `${name()} · plain mean #${pr}` };
    const mr = rankOf(meanTau)[sel] + 1, [a, b] = rankInterval(sel);
    return { m: { label: name() + ' rank, levelled', value: '#' + mr, unit: `90% #${a}–${b}`, bar: [a - 0.5, b + 0.5], notch: pr }, ro: `${name()} · plain #${pr} → levelled #${mr}` };
  }
  let lastText = '';
  function draw() {
    const h = headline();
    field.innerHTML = FIG.fieldSvg({ top: topNow, soil: soilNow, sel, upper: step === 2 ? 'Variety + noise' : 'Yield', m: h.m });
    const fit = step >= 1 && kept > 0;
    ranks.innerHTML = FIG.rankSvg({ slot: slotNow, est: fit ? Array.from({ length: NV }, (_, v) => meanTau(v)) : null, ci: fit ? stats : null, sel, ranked: ranked() });
    document.querySelector('[data-readout]').textContent = h.ro;
    $('sweep').textContent = sweeps ? `sweep ${Math.min(sweeps, TOTAL).toLocaleString('en')} / ${TOTAL.toLocaleString('en')}` : 'chain not run';
    const text = h.ro.replace(/#/g, 'rank ');
    if (text !== lastText) { lastText = text; ranks.setAttribute('aria-valuenow', String(naiveRank[sel] + 1)); ranks.setAttribute('aria-valuetext', text); }
  }

  function setStep(s) {
    step = s;
    steps.forEach((el, k) => { const b = el.querySelector('button'); el.classList.toggle('on', k === s); k === s ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
    $('stepno').textContent = `${s + 1} / 3`;
    if (s >= 1 && sweeps < TOTAL) setRunning(true);
    kick();
  }
  function setRunning(on) {
    running = on && sweeps < TOTAL;
    const b = $('run');
    b.textContent = running ? 'Pause' : sweeps >= TOTAL ? 'Done' : 'Run';
    b.disabled = sweeps >= TOTAL;
    if (still && running) { while (sweeps < TOTAL) sweepOnce(); computeStats(); running = false; b.textContent = 'Done'; b.disabled = true; }
    if (!on && sweeps >= TOTAL && !touring) say();
    kick();
  }
  function select(v) { sel = (v + NV) % NV; kick(); }
  // A gesture's result is announced once, politely (the plate readout is aria-hidden; #ranks speaks its own value).
  const say = () => { $('sr').textContent = headline().ro.replace(/#/g, 'rank '); };

  // ---- one clock: idle tour, sampler, easing; pauses offscreen and when settled ----
  let frame = 0, last = 0, visible = true, touring = !still, tourT = 0, doneAt = 0, frames = 0;
  function tour(dt) {
    tourT += dt;
    if (step === 0 && tourT > 2.6) setStep(1);
    else if (step === 1 && sweeps >= TOTAL) { doneAt ||= tourT; if (tourT - doneAt > 1.2) { setStep(2); touring = false; } }
  }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now; frames++;
    if (touring) tour(dt);
    if (running) {
      const k = sweeps < 60 ? 1 : sweeps < BURN ? 2 : 6;
      for (let j = 0; j < k && sweeps < TOTAL; j++) sweepOnce();
      if (frames % 8 === 0 || sweeps >= TOTAL) computeStats();
      if (sweeps >= TOTAL) setRunning(false);
    }
    const tg = targets(), e = still ? 1 : 1 - Math.exp(-dt / 0.35);
    let moving = false;
    for (let i = 0; i < N; i++) {
      const a = tg.top[i] - topNow[i], b = tg.soil[i] - soilNow[i];
      topNow[i] += a * e; soilNow[i] += b * e;
      if (Math.abs(a) > 2e-3 || Math.abs(b) > 2e-3) moving = true;
    }
    for (let v = 0; v < NV; v++) { const d = tg.slot[v] - slotNow[v]; slotNow[v] += d * e; if (Math.abs(d) > 2e-3) moving = true; }
    if (!running || frames % 2 === 0 || !moving) draw();
    frame = visible && (moving || running || touring) ? requestAnimationFrame(tick) : 0;
  }
  function kick() { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } }
  new IntersectionObserver(en => { visible = en[en.length - 1].isIntersecting; if (visible) kick(); }).observe(field);

  // ---- input; every gesture stops the tour ----
  const user = fn => e => { touring = false; fn(e); };
  steps.forEach((el, k) => el.querySelector('button').addEventListener('click', user(() => setStep(k))));
  $('prev').addEventListener('click', user(() => setStep((step + 2) % 3)));
  $('next').addEventListener('click', user(() => setStep((step + 1) % 3)));
  $('run').addEventListener('click', user(() => { if (step === 0) setStep(1); else setRunning(!running); }));
  $('rerun').addEventListener('click', user(() => { reset(seed + 1); if (step === 0) setStep(1); else setRunning(true); }));
  field.addEventListener('click', user(ev => { const g = ev.target.closest('.p'); if (g) { select(+g.dataset.v); say(); } }));
  const shown = () => ranked() ? rankOf(meanTau) : naiveRank;
  ranks.addEventListener('click', user(ev => {
    const pt = ranks.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const s = Math.floor((pt.matrixTransform(ranks.getScreenCTM().inverse()).x - FIG.L) / FIG.SLOT);
    if (s >= 0 && s < NV) select(shown().indexOf(s));
  }));
  ranks.addEventListener('keydown', ev => {
    const sh = shown(); let s = sh[sel];
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') s = Math.min(NV - 1, s + (ev.shiftKey ? 5 : 1));
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') s = Math.max(0, s - (ev.shiftKey ? 5 : 1));
    else if (ev.key === 'Home') s = 0;
    else if (ev.key === 'End') s = NV - 1;
    else return;
    ev.preventDefault(); touring = false; select(sh.indexOf(s));
  });

  // ---- embed contract: the content wrapper's height, not the document's ----
  const page = document.querySelector('.iso-page');
  function post() {
    if (parent === window) return;
    const cs = getComputedStyle(page);
    parent.postMessage({ type: 'explorable:height', slug: 'besag-higdon-1999', height: Math.ceil(page.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom)) }, '*');
  }
  new ResizeObserver(post).observe(page);
  addEventListener('load', post);

  reset(7);
  if (still) setStep(2); else setRunning(false);
  draw();
  kick();
})();

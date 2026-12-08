// Browser part: one state (FIG.S), one render, steps, gestures, idle tour, embed height.
(() => {
  'use strict';
  const { S, NV } = FIG, $ = id => document.getElementById(id);
  const page = document.querySelector('.iso-page'), svg = document.querySelector('.iso-plate svg'), field = $('field'), meas = $('measure');
  const steps = [...document.querySelectorAll('.step')], chart = $('chart');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let heaps = [], labels = [];

  function build() {
    const cols = document.querySelector('.iso-plate').clientWidth < 560 ? 6 : 12;
    if (cols === S.cols && heaps.length) return;
    S.cols = cols;
    field.innerHTML = FIG.fieldSvg(cols);
    svg.setAttribute('viewBox', `0 0 ${FIG.L.W} ${FIG.L.H}`);
    heaps = [...field.querySelectorAll('.heap')].map(el => ({ el, v: +el.dataset.v, m: +el.dataset.m, b: el.dataset.b }));
    labels = [...field.querySelectorAll('.lbl')];
    grow(); tone();
  }
  function grow() {
    const s = Math.max(0.001, S.grow);
    for (const h of heaps) h.el.setAttribute('transform', s >= 1 ? '' : `translate(${h.b}) scale(1 ${s.toFixed(3)}) translate(${h.b.split(' ').map(n => -n).join(' ')})`);
  }
  function tone() {
    for (const h of heaps) h.el.setAttribute('class', 'heap ' + FIG.heapClass(h.v, h.m));
    labels.forEach((t, v) => t.classList.toggle('on', FIG.labelOn(v)));
    meas.innerHTML = FIG.measureSvg();
  }

  // chart lines tween between steps and models
  let cur = null, tw = 0;
  function tweenChart() {
    const to = FIG.target();
    cancelAnimationFrame(tw);
    if (!cur || reduce) { cur = to; chart.innerHTML = FIG.chartSvg(cur); return; }
    const from = cur.map(r => r.slice()), t0 = performance.now();
    const f = now => {
      const k = Math.min(1, (now - t0) / 600), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cur = from.map((r, v) => r.map((a, i) => a + (to[v][i] - a) * e));
      chart.innerHTML = FIG.chartSvg(cur);
      if (k < 1) tw = requestAnimationFrame(f);
    };
    tw = requestAnimationFrame(f);
  }

  function render() {
    steps.forEach((s, i) => { const on = i === S.step; const b = s.querySelector('button'); s.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); s.querySelector('.cap').innerHTML = FIG.caption(i); });
    document.querySelectorAll('[data-model]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.model === S.model)));
    $('charttitle').textContent = S.model === 'sum' ? 'Mean per dressing, lb per plant' : 'Mean log yield per dressing';
    $('tbl').innerHTML = FIG.tableHtml();
    $('stepno').textContent = `${S.step + 1} / 4`;
    $('keys').dataset.step = S.step;
    document.querySelector('[data-readout]').textContent = FIG.readout();
    plate.setAttribute('aria-valuenow', S.sel + 1); plate.setAttribute('aria-valuetext', FIG.readout());
    tone(); tweenChart(); post();
  }

  // gestures: steps, prev/next, model, click a heap or a line, ← → on the field
  // Each gesture stops the tour and announces the new reading once, politely (the plate readout is aria-hidden);
  // arrow keys on the plate are quiet here because the slider's own value text already speaks.
  const plate = document.querySelector('.iso-plate'), tourBtn = $('tour'), stepList = document.querySelector('.steps');
  let touring = false, said = '';
  const stopTour = () => { touring = false; tourBtn.hidden = true; stepList.classList.remove('touring'); };
  const user = (fn, quiet) => e => { stopTour(); fn(e); render(); const r = FIG.readout(); if (!quiet && r !== said) $('sr').textContent = said = r; };
  const pick = v => { S.sel = v; if (S.step === 0 || S.step === 2) S.step = 1; };
  steps.forEach((s, i) => s.querySelector('button').addEventListener('click', user(() => { S.step = i; })));
  $('prev').addEventListener('click', user(() => { S.step = (S.step + 3) % 4; }));
  $('next').addEventListener('click', user(() => { S.step = (S.step + 1) % 4; }));
  document.querySelectorAll('[data-model]').forEach(b => b.addEventListener('click', user(() => { S.model = b.dataset.model; })));
  plate.addEventListener('click', e => { const t = e.target.closest('[data-v]'); if (t) user(() => pick(+t.dataset.v))(); });
  chart.addEventListener('click', e => { const t = e.target.closest('[data-v]'); if (t) user(() => { S.sel = +t.dataset.v; if (S.step === 0 || S.step === 2) S.step = 1; })(); });
  plate.addEventListener('keydown', e => {
    const to = { ArrowRight: (S.sel + 1) % NV, ArrowLeft: (S.sel + NV - 1) % NV, Home: 0, End: NV - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    user(() => pick(to), true)();
  });

  // clock: heaps grow on load, then an idle tour that yields to the first touch and pauses offscreen
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(plate);
  build();
  let rz = 0;
  new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(build); }).observe(plate);
  if (!reduce) {
    S.grow = 0; grow();
    const t0 = performance.now();
    const g = now => { const k = Math.min(1, (now - t0) / 1400); S.grow = 1 - Math.pow(1 - k, 3); grow(); if (k < 1) requestAnimationFrame(g); };
    requestAnimationFrame(g);
    // idle tour: a new step or variety every 3.8 s, held while "Pause tour" is hovered or focused;
    // a bar under the active step drains to the next move
    const tour = [[1, 7], [1, 3], [2, 3], [3, 7], [3, 0], [0, 0]], TICK = 3800;
    let ti = 0, t = 0, last = 0, held = false;
    const f = now => {
      if (!touring) return;
      if (last && visible && !held && !document.hidden) t += now - last;
      last = now;
      if (t >= TICK) { t -= TICK; [S.step, S.sel] = tour[ti++ % tour.length]; render(); }
      document.querySelector('.step.on').style.setProperty('--left', 1 - t / TICK);
      requestAnimationFrame(f);
    };
    touring = true; tourBtn.hidden = false; stepList.classList.add('touring'); requestAnimationFrame(f);
    ['mouseenter', 'focus'].forEach(ev => tourBtn.addEventListener(ev, () => { held = true; }));
    ['mouseleave', 'blur'].forEach(ev => tourBtn.addEventListener(ev, () => { held = false; }));
    tourBtn.addEventListener('click', () => { stopTour(); document.querySelector('.step.on button').focus(); });
  }
  render();

  // embed contract: height of the content wrapper, not the document (which never shrinks in an iframe)
  function post() {
    if (parent === window) return;
    const cs = getComputedStyle(page);
    parent.postMessage({ type: 'explorable:height', slug: 'fisher-mackenzie-1923', height: Math.ceil(page.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom)) }, '*');
  }
  new ResizeObserver(post).observe(page);
  addEventListener('load', post);
})();

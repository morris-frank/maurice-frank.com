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
    steps.forEach((s, i) => { const on = i === S.step; s.classList.toggle('on', on); s.querySelector('button').setAttribute('aria-pressed', String(on)); s.querySelector('.cap').innerHTML = FIG.caption(i); });
    document.querySelectorAll('[data-model]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.model === S.model)));
    $('charttitle').textContent = S.model === 'sum' ? 'Mean per dressing, lb per plant' : 'Mean log yield per dressing';
    $('tbl').innerHTML = FIG.tableHtml();
    $('stepno').textContent = `${S.step + 1} / 4`;
    $('keys').dataset.step = S.step;
    document.querySelector('[data-readout]').textContent = FIG.readout();
    tone(); tweenChart(); post();
  }

  // gestures: steps, prev/next, model, click a heap or a line, ← → on the field
  let touched = false;
  const user = fn => e => { touched = true; fn(e); render(); };
  const pick = v => { S.sel = v; if (S.step === 0 || S.step === 2) S.step = 1; };
  steps.forEach((s, i) => s.querySelector('button').addEventListener('click', user(() => { S.step = i; })));
  $('prev').addEventListener('click', user(() => { S.step = (S.step + 3) % 4; }));
  $('next').addEventListener('click', user(() => { S.step = (S.step + 1) % 4; }));
  document.querySelectorAll('[data-model]').forEach(b => b.addEventListener('click', user(() => { S.model = b.dataset.model; })));
  const plate = document.querySelector('.iso-plate');
  plate.addEventListener('click', e => { const t = e.target.closest('[data-v]'); if (t) user(() => pick(+t.dataset.v))(); });
  chart.addEventListener('click', e => { const t = e.target.closest('[data-v]'); if (t) user(() => { S.sel = +t.dataset.v; if (S.step === 0 || S.step === 2) S.step = 1; })(); });
  plate.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    user(() => pick((S.sel + (e.key === 'ArrowRight' ? 1 : NV - 1)) % NV))();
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
    const tour = [[1, 7], [1, 3], [2, 3], [3, 7], [3, 0], [0, 0]];
    let ti = 0;
    const iv = setInterval(() => {
      if (touched) { clearInterval(iv); return; }
      if (!visible || document.hidden) return;
      [S.step, S.sel] = tour[ti++ % tour.length]; render();
    }, 3800);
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

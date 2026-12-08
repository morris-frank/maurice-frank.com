// Browser part: one state (FIG.S), one render, steps, gesture, idle tour, embed height.
(() => {
  'use strict';
  const { S, order } = FIG, $ = id => document.getElementById(id);
  const field = $('field'), steps = [...document.querySelectorAll('.step')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function renderData() {
    $('strip').innerHTML = FIG.stripSvg();
    const p = FIG.permSvg(); $('perm').innerHTML = p.svg; $('permtitle').textContent = p.title;
    $('tbl').innerHTML = FIG.tableHtml();
    rollReadout(FIG.readout());
    steps.forEach(s => { const on = s.dataset.d === S.d, b = s.querySelector('button'); s.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
    $('stepno').textContent = `${order.indexOf(S.d) + 1} / 4`;
    post();
  }
  // Readout: when only its numbers change, they roll to the new values (400 ms, once); otherwise the text swaps.
  const ro = document.querySelector('[data-readout]'), NUM = /[+−]?\d+(?:\.\d+)?/g;
  const num = s => parseFloat(s.replace('−', '-'));
  const fmt = (v, tok) => { const d = (tok.split('.')[1] || '').length, a = Math.abs(v).toFixed(d); return /^[+−]/.test(tok) ? (v < 0 && +a ? '−' : '+') + a : a; };
  let roTo = '', roNow = [], roRaf = 0;
  function rollReadout(text) {
    if (text === roTo) return;
    cancelAnimationFrame(roRaf);
    const toks = text.match(NUM) || [], to = toks.map(num), from = roNow, same = roTo.replace(NUM, '#') === text.replace(NUM, '#');
    roTo = text;
    if (reduce || !same) { ro.textContent = text; roNow = to; return; }
    const t0 = performance.now();
    const f = now => {
      const u = Math.min(1, (now - t0) / 400), e = 1 - (1 - u) ** 4;
      roNow = to.map((v, i) => from[i] + (v - from[i]) * e);
      let i = 0; ro.textContent = text.replace(NUM, tok => fmt(roNow[i++], tok));
      if (u < 1) roRaf = requestAnimationFrame(f);
    };
    roRaf = requestAnimationFrame(f);
  }

  let anim = 0;
  function harvest(n = 1) {
    FIG.harvest(n);
    cancelAnimationFrame(anim);
    renderData();
    if (reduce) { S.grow = 1; field.innerHTML = FIG.fieldSvg(); return; }
    const t0 = performance.now(), dur = 1100;
    const tick = now => { const u = Math.min(1, (now - t0) / dur); S.grow = 0.15 + 0.85 * (1 - (1 - u) ** 3); field.innerHTML = FIG.fieldSvg(); if (u < 1) anim = requestAnimationFrame(tick); };
    anim = requestAnimationFrame(tick);
  }
  const setDesign = d => { S.d = d; harvest(1); };

  // Idle tour: a harvest every 2 s, the next layout every fourth; yields to the first touch or "Pause tour",
  // holds while that button is hovered or focused, pauses offscreen. A bar under the active step drains to the next.
  const TICK = 2000, PER = 4, tourBtn = $('tour'), stepList = document.querySelector('.steps');
  let touring = !reduce, held = false, visible = true, k = 0, t = 0, last = 0;
  function tourFrame(now) {
    if (!touring) return;
    if (last && visible && !held && !document.hidden) t += now - last;
    last = now;
    if (t >= TICK) { t -= TICK; if (++k % PER === 0) setDesign(order[(order.indexOf(S.d) + 1) % 4]); else harvest(1); }
    document.querySelector('.step.on').style.setProperty('--left', 1 - ((k % PER) * TICK + t) / (TICK * PER));
    requestAnimationFrame(tourFrame);
  }
  const stopTour = () => { touring = false; tourBtn.hidden = true; stepList.classList.remove('touring'); };
  if (touring) { tourBtn.hidden = false; stepList.classList.add('touring'); requestAnimationFrame(tourFrame); }
  ['mouseenter', 'focus'].forEach(ev => tourBtn.addEventListener(ev, () => { held = true; }));
  ['mouseleave', 'blur'].forEach(ev => tourBtn.addEventListener(ev, () => { held = false; }));
  tourBtn.addEventListener('click', () => { stopTour(); document.querySelector('.step.on button').focus(); });
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(field);
  // Gestures stop the tour; the new result is announced once, politely (the plate readout itself is aria-hidden).
  let said = '';
  const say = () => { const r = FIG.readout(); if (r !== said) $('sr').textContent = said = r; };
  const user = fn => e => { stopTour(); fn(e); say(); };

  steps.forEach(s => s.querySelector('button').addEventListener('click', user(() => setDesign(s.dataset.d))));
  const shift = dir => user(() => setDesign(order[(order.indexOf(S.d) + dir + 4) % 4]));
  $('prev').addEventListener('click', shift(-1));
  $('next').addEventListener('click', shift(1));
  const plate = document.querySelector('.iso-plate');
  plate.addEventListener('click', user(() => harvest(1)));
  plate.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); user(() => harvest(1))(); } });
  $('harvest').addEventListener('click', user(() => harvest(1)));
  $('harvest20').addEventListener('click', user(() => harvest(20)));
  $('effect').addEventListener('input', user(e => { S.effect = +e.target.value; $('effectv').textContent = '+' + S.effect; FIG.prefill(); harvest(1); }));

  // Embed contract.
  // Measure the content wrapper, not documentElement.scrollHeight, which never shrinks inside an iframe.
  const page = document.querySelector('.iso-page');
  function post() {
    if (parent === window) return;
    const cs = getComputedStyle(page);
    const height = Math.ceil(page.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
    parent.postMessage({ type: 'explorable:height', slug: 'fisher-1926', height }, '*');
  }
  new ResizeObserver(post).observe(page);
  addEventListener('load', post);

  FIG.prefill();
  setDesign('sys');
})();

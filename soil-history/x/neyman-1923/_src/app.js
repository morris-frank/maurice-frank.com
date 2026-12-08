// Browser part: one state (FIG.S), one render, steps, gesture, idle tour, embed height.
(() => {
  'use strict';
  const { S } = FIG, $ = id => document.getElementById(id);
  const beds = [...document.querySelectorAll('.bed')], steps = [...document.querySelectorAll('.step')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  function render() {
    beds.forEach(b => { b.dataset.s = FIG.bedState(+b.dataset.k, b.dataset.v); });
    $('measure').innerHTML = FIG.measureSvg();
    $('hist').innerHTML = FIG.histSvg();
    rollReadout(FIG.readout());
    steps.forEach(s => { const on = +s.dataset.n === S.step, b = s.querySelector('button'); s.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
    $('stepno').textContent = `${S.step} / 4`;
    $('veil').setAttribute('aria-pressed', String(S.veil));
  }
  const act = fn => (...a) => { fn(...a); render(); };
  const draw = act(n => FIG.draw(n)), setStep = act(st => FIG.setStep(st));

  // Idle tour: a draw every 2 s, the next step every fourth tick; yields to the first touch or "Pause tour",
  // holds while that button is hovered or focused, pauses offscreen. A bar under the active step drains to the next.
  const TICK = 2000, PER = 4, tourBtn = $('tour'), stepList = document.querySelector('.steps');
  let touring = !reduce, held = false, visible = true, k = 0, t = 0, last = 0;
  function tourFrame(now) {
    if (!touring) return;
    if (last && visible && !held && !document.hidden) t += now - last;
    last = now;
    if (t >= TICK) { t -= TICK; if (++k % PER === 0) setStep(S.step % 4 + 1); else if (S.step !== 1 && S.draws.length < 400) draw(1); }
    document.querySelector('.step.on').style.setProperty('--left', 1 - ((k % PER) * TICK + t) / (TICK * PER));
    requestAnimationFrame(tourFrame);
  }
  const stopTour = () => { touring = false; tourBtn.hidden = true; stepList.classList.remove('touring'); };
  if (touring) { tourBtn.hidden = false; stepList.classList.add('touring'); requestAnimationFrame(tourFrame); }
  ['mouseenter', 'focus'].forEach(ev => tourBtn.addEventListener(ev, () => { held = true; }));
  ['mouseleave', 'blur'].forEach(ev => tourBtn.addEventListener(ev, () => { held = false; }));
  tourBtn.addEventListener('click', () => { stopTour(); document.querySelector('.step.on button').focus(); });
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe($('field'));
  // Gestures stop the tour; the new result is announced once, politely (the plate readout itself is aria-hidden).
  let said = '';
  const say = () => { const r = FIG.readout(); if (r !== said) $('sr').textContent = said = r; };
  const user = fn => e => { stopTour(); fn(e); say(); };

  steps.forEach(s => s.querySelector('button').addEventListener('click', user(() => setStep(+s.dataset.n))));
  $('prev').addEventListener('click', user(() => setStep((S.step + 2) % 4 + 1)));
  $('next').addEventListener('click', user(() => setStep(S.step % 4 + 1)));
  const plate = document.querySelector('.iso-plate');
  plate.addEventListener('click', user(() => draw(1)));
  plate.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); user(() => draw(1))(); } });
  $('assign').addEventListener('click', user(() => draw(1)));
  $('many').addEventListener('click', user(() => draw(50)));
  $('veil').addEventListener('click', user(act(() => { S.veil = !S.veil; })));
  $('reset').addEventListener('click', user(act(() => FIG.clear())));

  // Embed contract: height of the content wrapper, not the document (which never shrinks inside an iframe).
  const page = document.querySelector('.iso-page');
  function post() {
    if (parent === window) return;
    const cs = getComputedStyle(page), height = Math.ceil(page.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
    parent.postMessage({ type: 'explorable:height', slug: 'neyman-1923', height }, '*');
  }
  new ResizeObserver(post).observe(page);
  addEventListener('load', post);
  render();
})();

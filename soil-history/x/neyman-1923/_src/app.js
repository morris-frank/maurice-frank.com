// Browser part: one state (FIG.S), one render, steps, gesture, idle tour, embed height.
(() => {
  'use strict';
  const { S } = FIG, $ = id => document.getElementById(id);
  const beds = [...document.querySelectorAll('.bed')], steps = [...document.querySelectorAll('.step')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function render() {
    beds.forEach(b => { b.dataset.s = FIG.bedState(+b.dataset.k, b.dataset.v); });
    $('measure').innerHTML = FIG.measureSvg();
    $('hist').innerHTML = FIG.histSvg();
    document.querySelector('[data-readout]').textContent = FIG.readout();
    steps.forEach(s => { const on = +s.dataset.n === S.step; s.classList.toggle('on', on); s.querySelector('button').setAttribute('aria-pressed', String(on)); });
    $('stepno').textContent = `${S.step} / 4`;
    $('veil').setAttribute('aria-pressed', String(S.veil));
    $('veil').textContent = S.veil ? 'Veil lifted' : 'Veil down';
  }
  const act = fn => (...a) => { fn(...a); render(); };
  const draw = act(n => FIG.draw(n)), setStep = act(st => FIG.setStep(st));

  // Idle tour: a draw every 2 s, the next step every fourth tick; yields to the first touch, pauses offscreen.
  let tour = null, visible = true, k = 0;
  const stopTour = () => { clearInterval(tour); tour = null; };
  if (!reduce) tour = setInterval(() => { if (!visible || document.hidden) return; if (++k % 4 === 0) setStep(S.step % 4 + 1); else if (S.step !== 1 && S.draws.length < 400) draw(1); }, 2000);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe($('field'));
  const user = fn => e => { stopTour(); fn(e); };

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

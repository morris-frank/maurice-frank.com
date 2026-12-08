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
    document.querySelector('[data-readout]').textContent = FIG.readout();
    steps.forEach(s => { const on = s.dataset.d === S.d; s.classList.toggle('on', on); s.querySelector('button').setAttribute('aria-pressed', String(on)); });
    $('stepno').textContent = `${order.indexOf(S.d) + 1} / 4`;
    post();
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

  // Idle tour: a harvest every 2 s, the next layout every fourth; yields to the first touch, pauses offscreen.
  let tour = null, visible = true, k = 0;
  const stopTour = () => { clearInterval(tour); tour = null; };
  if (!reduce) tour = setInterval(() => { if (!visible) return; if (++k % 4 === 0) setDesign(order[(order.indexOf(S.d) + 1) % 4]); else harvest(1); }, 2000);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(field);
  const user = fn => e => { stopTour(); fn(e); };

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

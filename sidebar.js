/* Desktop sidebars: the header keeps its full height in the flow and sticks with only a compact strip in
   view (--lift); once scrolled that far, .is-scrolled lays it out compact inside that strip, so nothing
   below it moves. A spacer at the foot (--room) gives a barely overflowing sidebar enough scroll to get
   there. The switch is animated: name and page fade out, the portrait glides and resizes, the text fades in. */
{
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)');
for (const bar of document.querySelectorAll('.site-sidebar')) {
  const head = bar.querySelector('.sidebar-header');
  const pic = head?.querySelector('.sidebar-portrait');
  if (!pic) continue;
  const words = () => [...head.children].filter((el) => !el.contains(pic));
  let lift = 0, busy = false;
  // A long page title steps its size down until it sits on one line, to no less than 0.95rem.
  const sub = head.querySelector('.site-subtitle');
  const fit = () => {
    if (!sub) return;
    for (let step = 0; step <= 7; step++) {
      sub.style.setProperty('--fit', `${1.3 - step * 0.05}rem`);
      if (sub.getClientRects().length && sub.offsetHeight <= parseFloat(getComputedStyle(sub).lineHeight) * 1.2) break;
    }
  };
  const measure = () => {
    const on = bar.classList.contains('is-scrolled');
    head.style.height = '';
    bar.classList.remove('is-scrolled');
    fit();
    const full = head.offsetHeight;
    bar.classList.add('is-scrolled');
    const compact = head.offsetHeight;
    bar.classList.toggle('is-scrolled', on);
    if (!wide.matches) { lift = 0; bar.style.removeProperty('--lift'); bar.style.removeProperty('--room'); return; }
    lift = full - compact;
    head.style.height = `${full}px`;
    bar.style.setProperty('--lift', `${lift}px`);
    const spare = bar.scrollHeight - parseFloat(bar.style.getPropertyValue('--room') || 0) - bar.clientHeight;
    bar.style.setProperty('--room', spare > 0 ? `${Math.max(0, lift - spare)}px` : '0px');
    update();
  };
  const update = async () => {
    const on = bar.classList.contains('is-scrolled');
    const want = lift > 0 && bar.scrollTop >= lift - (on ? 8 : 0);
    if (busy || on === want) return;
    if (still.matches) return void bar.classList.toggle('is-scrolled', want);
    busy = true;
    await Promise.all(words().map((el) => el.animate({ opacity: [1, 0] }, { duration: 120, easing: 'ease-in', fill: 'forwards' }).finished));
    const from = pic.getBoundingClientRect();
    bar.classList.toggle('is-scrolled', want);
    const to = pic.getBoundingClientRect();
    pic.animate({
      transformOrigin: ['0 0', '0 0'],
      transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, 'none'],
    }, { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    await Promise.all(words().map((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      return el.animate({ opacity: [0, 1] }, { duration: 160, delay: 60, easing: 'ease-out', fill: 'backwards' }).finished;
    }));
    busy = false;
    update(); // catch up with scrolling done meanwhile
  };
  bar.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  const ro = new ResizeObserver(() => { if (!busy) measure(); });
  for (const el of bar.children) if (el !== head) ro.observe(el);
  measure();
}
}

/* Long-form pages: mark the section in view in the sidebar's section list, as the homepage does. */
{
const links = [...document.querySelectorAll('.page-nav a[href^="#"]')];
const targets = links.map((a) => document.getElementById(a.hash.slice(1)));
const update = () => {
  const el = document.scrollingElement;
  let i = 0;
  if (el.scrollTop >= el.scrollHeight - innerHeight - 96) i = targets.length - 1;
  else targets.forEach((t, j) => { if (t && t.getBoundingClientRect().top <= innerHeight * 0.28) i = j; });
  links.forEach((a, j) => (j === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
};
if (links.length) {
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}
}

/* Marks a desktop sidebar .is-scrolled once its own content scrolls; sidebar.css then compacts its header in
   place, pinned on top. The height the header gives up stays as a spacer at the foot, so compacting can't
   shorten the scroll that caused it. The switch is animated: name and page fade out, the portrait glides and
   shrinks (or grows) into its new place, then the text fades back in. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
for (const bar of document.querySelectorAll('.site-sidebar')) {
  const head = bar.querySelector('.sidebar-header');
  const pic = head?.querySelector('.sidebar-portrait');
  if (!pic) continue;
  const words = () => [...head.children].filter((el) => !el.contains(pic));
  let busy = false;
  const toggle = (on) => {
    const before = head.offsetHeight;
    bar.style.setProperty('--shrink', `${before}px`); // never shorter than before, not even while measuring
    bar.classList.toggle('is-scrolled', !on);
    bar.style.setProperty('--shrink', on ? '0px' : `${before - head.offsetHeight}px`);
  };
  const update = async () => {
    const on = bar.classList.contains('is-scrolled');
    if (busy || on === bar.scrollTop > (on ? 4 : 24)) return;
    if (still.matches) return toggle(on);
    busy = true;
    await Promise.all(words().map((el) => el.animate({ opacity: [1, 0] }, { duration: 90, easing: 'ease-in', fill: 'forwards' }).finished));
    const from = pic.getBoundingClientRect();
    toggle(on);
    const to = pic.getBoundingClientRect();
    pic.animate({
      transformOrigin: ['0 0', '0 0'],
      transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, 'none'],
    }, { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    const fades = words().map((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      return el.animate({ opacity: [0, 1] }, { duration: 140, delay: 80, easing: 'ease-out', fill: 'backwards' }).finished;
    });
    await Promise.all(fades);
    busy = false;
    update(); // catch up with scrolling done meanwhile
  };
  bar.addEventListener('scroll', update, { passive: true });
}

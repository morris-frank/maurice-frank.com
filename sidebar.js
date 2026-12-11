/* Marks a desktop sidebar .is-scrolled once its own content scrolls; sidebar.css then compacts its header in
   place, pinned on top. The height the header gives up stays as a spacer at the foot, so compacting can't
   shorten the scroll that caused it. */
for (const bar of document.querySelectorAll('.site-sidebar')) {
  const head = bar.querySelector('.sidebar-header');
  if (!head) continue;
  bar.addEventListener('scroll', () => {
    const on = bar.classList.contains('is-scrolled');
    if (on === bar.scrollTop > (on ? 4 : 24)) return;
    const before = head.offsetHeight;
    bar.style.setProperty('--shrink', `${before}px`); // never shorter than before, not even while measuring
    bar.classList.toggle('is-scrolled', !on);
    bar.style.setProperty('--shrink', on ? '0px' : `${before - head.offsetHeight}px`);
  }, { passive: true });
}

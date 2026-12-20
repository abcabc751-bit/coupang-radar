/* Motion only. Cards, links and native disclosures work without this file. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;

  const running = new Set();
  const observer = new IntersectionObserver(entries => {
    const rows = new Map();
    for (const entry of entries) {
      if (!entry.isIntersecting || reduced.matches) continue;
      const node = entry.target;
      observer.unobserve(node);
      if (node.matches(':focus-within')) continue;

      // Match the stagger to the current row, even when the grid reflows.
      const row = Math.round(entry.boundingClientRect.top);
      const order = rows.get(row) || 0;
      rows.set(row, order + 1);
      const card = node.matches('.card, .hub-card');
      const motion = node.animate([
        { opacity: .05, transform: card ? 'translateY(36px) scale(.96)' : 'translateY(18px)' },
        { opacity: 1, transform: 'none' }
      ], {
        duration: card ? 580 : 420, delay: Math.min(order, 3) * 68,
        easing: 'cubic-bezier(.2,.85,.28,1)', fill: 'backwards'
      });
      running.add(motion);
      motion.onfinish = motion.oncancel = () => running.delete(motion);
    }
  });
  document.querySelectorAll('.grid .card, .hub-card, main h2, .table-wrap, .faq, .related, .guide .note')
    .forEach(node => observer.observe(node));

  function stop() {
    if (!reduced.matches) return;
    observer.disconnect();
    for (const motion of running) motion.cancel();
  }
  reduced.addEventListener?.('change', stop);
})();

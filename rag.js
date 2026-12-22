/* Calm right edges for running text, after the method of goodrag.design: choose all of a paragraph's line
   breaks together, then close what is left with letter and word spacing too small to see. The words stay as
   they are in the DOM, so copy, find and links work; without this script the page falls back to
   text-wrap: pretty. A paragraph is set again whenever its width changes.
   Loaded by every page with prose; it finds the running text itself and leaves anything laid out otherwise alone.
   In the console: rag(false) off, rag() on, rag({ limit: [10, 30], edge: 0.97 }) or rag({ limit: 20 }) to tune until reload. */
{
// Most spacing per line, ±: 1/1000 em between letters, % of a space between words. A narrow column has fewer
// words a line to even out, so it may use more: from the first in columns of 40em and up to the second at 20em.
let LIMIT = [10, 20];
let EDGE = 0.985; // the edge every paragraph aims for, as a share of the column
const NEVER = /^(a|an|the|this|these|those|every|each|no|dr\.|mr\.|mrs\.|st\.|pp?\.|fig\.|[$£€]?\d[\d.,]*)$/i;
const RARE = /^(of|to|in|on|at|by|for|with|from|into|onto|about|over|under|than|via|per|like|my|your|his|her|its|our|their)$/i;
const AVOID = /^(and|or|but|nor|as|if|so|such|i|we|you|he|she|it|they|is|are|was|were|be|been|not|very|more|most)$/i;

const limitFor = (width, em) => {
  const [wide, narrow] = [LIMIT].flat(), t = Math.min(1, Math.max(0, (40 - width / em) / 20));
  return wide + ((narrow ?? wide) - wide) * t;
};

// What it costs to end a line on this word.
const bond = (word, next) => {
  const w = word.replace(/^[^\p{L}\p{N}$£€]+/u, '');
  if (/^[–—·]/.test(next)) return 300;
  if (NEVER.test(w)) return 60;
  if (RARE.test(w)) return 12;
  if (AVOID.test(w)) return 3;
  return /^\p{Lu}/u.test(word) && /^\p{Lu}/u.test(next) && !/[.!?,;:]$/.test(word) ? 8 : 0;
};

// words: { text, at, chars, start, end }: characters up to the word's end, and its place in px on one endless line. Returns lines { a, b, u }, u in -1…1.
const plan = (words, width, em, space, limit) => {
  const n = words.length, edge = width * EDGE;
  const ends = Array.from({ length: n + 1 }, () => []);
  ends[0].push({ cost: 0, u: null });
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b <= n && ends[a].length; b++) {
      const last = b === n, gaps = b - a - 1;
      const length = words[b - 1].end - words[a].start;
      const give = (gaps * space * limit) / 100 + ((words[b - 1].chars - words[a].chars + words[a].text.length) * em * limit) / 1000;
      const u = last && length <= edge ? 0 : Math.min(1, (edge - length) / give);
      if (u < -1) break;
      const short = last ? 0 : (Math.max(0, edge - length - u * give) / width) * 100;
      let cost = short ** 2 + 8 * Math.max(0, short - 4) ** 2 + 16 * u * u;
      if (!last) cost += bond(words[b - 1].text, words[b].text);
      else if (a) cost += (gaps ? 0 : 9000) + (length < width / 4 ? 60 : 0);
      let best = null;
      for (const from of ends[a]) {
        const total = from.cost + cost + (from.u === null || last ? 0 : 20 * (from.u - u) ** 2);
        if (!best || total < best.cost) best = { cost: total, a, b, u, from };
      }
      ends[b].push(best);
    }
  }
  const lines = [];
  for (let x = ends[n].reduce((m, e) => (!m || e.cost < m.cost ? e : m), null); x?.from; x = x.from) lines.unshift(x);
  return lines;
};

const textNodes = (el) => {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  return nodes;
};

// On screen only: print wraps on its own.
const sheet = new CSSStyleSheet();
sheet.replaceSync('@media screen { .is-ragged { white-space: nowrap; } .rag-end::after { content: "\\A"; white-space: pre; } }');
document.adoptedStyleSheets.push(sheet);

const reset = (el) => {
  el.classList.remove('is-ragged');
  const spans = el.querySelectorAll('.rag');
  spans.forEach((s) => s.replaceWith(...s.childNodes));
  if (spans.length) el.normalize();
};

// Plain running text of two lines or more: left-aligned, wrapping, nothing inside but inline elements.
const isProse = (el, style) => el.offsetHeight >= parseFloat(style.lineHeight) * 1.5
  && /^(block|list-item|flow-root)$/.test(style.display) && /^(start|left)$/.test(style.textAlign)
  && style.whiteSpace === 'normal' && style.direction === 'ltr' && /^(none|)$/.test(style.webkitLineClamp ?? '')
  && !el.isContentEditable
  && [...el.querySelectorAll('*')].every((e) => e.tagName !== 'BR' && getComputedStyle(e).display === 'inline');

const measure = ({ el, style }) => {
  const nodes = textNodes(el), range = document.createRange();
  const text = nodes.map((t) => t.data).join('');
  let i = 0, base = 0, chars = -1;
  const spot = (at) => { while (at >= base + nodes[i].length) base += nodes[i++].length; return [nodes[i], at - base]; };
  const words = [...text.matchAll(/[^ \n\t]+/g)].map((m) => {
    range.setStart(...spot(m.index));
    const [node, at] = spot(m.index + m[0].length - 1);
    range.setEnd(node, at + 1);
    const box = range.getBoundingClientRect();
    chars += m[0].length + 1; // however the source is indented, one space apart
    return { text: m[0], at: m.index, chars, start: box.left, end: box.right };
  });
  if (words.length < 2) return null;
  const gaps = words.slice(1).map((w, k) => w.start - words[k].end).sort((a, b) => a - b);
  words[0].start = el.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft); // an indent counts
  return { nodes, words, length: text.length, space: gaps[gaps.length >> 1], em: parseFloat(style.fontSize), tracking: parseFloat(style.letterSpacing) || 0, spacing: parseFloat(style.wordSpacing) || 0 };
};

const wrap = ({ nodes, words, length, space, em, tracking, spacing }, lines, limit) => {
  let i = 0, from = 0;
  for (let node of nodes) {
    const stop = from + node.length;
    while (from < stop) {
      const { b, u } = lines[i], more = b < words.length, end = more ? words[b].at : length;
      const rest = end < stop ? node.splitText(end - from) : null;
      const span = document.createElement('span');
      span.className = 'rag';
      span.style.letterSpacing = `${(tracking + (u * limit * em) / 1000).toFixed(3)}px`;
      span.style.wordSpacing = `${(spacing + (u * limit * space) / 100).toFixed(3)}px`;
      node.replaceWith(span);
      span.append(node);
      from = Math.min(end, stop);
      if (more && from === end) { span.classList.add('rag-end'); i++; }
      node = rest;
    }
  }
};

const inner = (el, style) => el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);

// Reads and writes take turns over the whole batch, so a long page lays out a few times, not once per paragraph.
const set = (els) => {
  els.forEach(reset);
  const jobs = [];
  for (const el of els) {
    const style = getComputedStyle(el);
    if (isProse(el, style)) jobs.push({ el, style, width: inner(el, style) });
  }
  jobs.forEach(({ el }) => el.classList.add('is-ragged')); // nowrap: everything on one line, to measure
  jobs.forEach((job) => { job.text = measure(job); });
  for (const { el, width, text } of jobs) {
    const limit = text && limitFor(width, text.em);
    const lines = text ? plan(text.words, width, text.em, text.space, limit) : [];
    if (lines.length) wrap(text, lines, limit);
    else el.classList.remove('is-ragged'); // a word wider than the column
  }
  // A box sized by its own text would shrink to the set lines: leave those to the browser.
  jobs.filter(({ el, style, width }) => Math.abs(inner(el, style) - width) > 1).forEach(({ el }) => reset(el));
  changes.takeRecords();
};

const TEXT = ':is(p, li, dd, blockquote, figcaption):not(.site-subtitle, [data-rag="off"])';
const widths = new WeakMap();
const resized = new ResizeObserver((entries) => {
  const els = [];
  for (const { target, contentRect: { width } } of entries) {
    if (widths.get(target) === width) continue;
    widths.set(target, width);
    if (width) els.push(target);
  }
  if (els.length) set(els);
});
// Text that a page's own script writes or changes later.
const changes = new MutationObserver((records) => {
  const els = new Set();
  for (const { target, addedNodes } of records) {
    const own = (target.nodeType === 1 ? target : target.parentElement)?.closest(TEXT);
    if (own) els.add(own);
    for (const node of addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(TEXT)) els.add(node);
      node.querySelectorAll(TEXT).forEach((el) => els.add(el));
    }
  }
  els.forEach((el) => { if (el.isConnected) resized.observe(el); else els.delete(el); });
  if (els.size) set([...els]);
});

window.rag = (options = {}) => {
  resized.disconnect();
  changes.disconnect();
  const all = document.querySelectorAll(TEXT);
  all.forEach((el) => { reset(el); widths.delete(el); });
  if (options === false) return 'off';
  ({ limit: LIMIT = LIMIT, edge: EDGE = EDGE } = options);
  all.forEach((el) => resized.observe(el));
  changes.observe(document.body, { childList: true, characterData: true, subtree: true });
  return { limit: LIMIT, edge: EDGE };
};
document.fonts.ready.then(() => window.rag());
}

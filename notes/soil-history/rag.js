/* Calm right edges for running text, after the method of goodrag.design: choose all of a paragraph's line
   breaks together, then close what is left with letter and word spacing too small to see. The words stay as
   they are in the DOM, so copy, find and links work; without this script the page falls back to
   text-wrap: pretty. A paragraph is set again whenever its width changes.
   In the console: rag(false) off, rag() on, rag({ limit: 20, edge: 0.97 }) to tune until reload. */
{
let LIMIT = 10;   // most spacing per line, ±: 1/1000 em between letters, % of a space between words
let EDGE = 0.985; // the edge every paragraph aims for, as a share of the column
const NEVER = /^(a|an|the|this|these|those|every|each|no|dr\.|mr\.|mrs\.|st\.|pp?\.|fig\.|[$£€]?\d[\d.,]*)$/i;
const RARE = /^(of|to|in|on|at|by|for|with|from|into|onto|about|over|under|than|via|per|like|my|your|his|her|its|our|their)$/i;
const AVOID = /^(and|or|but|nor|as|if|so|such|i|we|you|he|she|it|they|is|are|was|were|be|been|not|very|more|most)$/i;

// What it costs to end a line on this word.
const bond = (word, next) => {
  const w = word.replace(/^[^\p{L}\p{N}$£€]+/u, '');
  if (/^[–—·]/.test(next) || NEVER.test(w)) return 60;
  if (RARE.test(w)) return 12;
  if (AVOID.test(w)) return 3;
  return /^\p{Lu}/u.test(word) && /^\p{Lu}/u.test(next) && !/[.!?,;:]$/.test(word) ? 8 : 0;
};

// words: { text, at, start, end }, start and end in px on one endless line. Returns lines { a, b, u }, u in -1…1.
const plan = (words, width, em, space) => {
  const n = words.length, edge = width * EDGE;
  const ends = Array.from({ length: n + 1 }, () => []);
  ends[0].push({ cost: 0, u: null });
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b <= n && ends[a].length; b++) {
      const last = b === n, gaps = b - a - 1;
      const length = words[b - 1].end - words[a].start;
      const give = (gaps * space * LIMIT) / 100 + ((words[b - 1].at + words[b - 1].text.length - words[a].at) * em * LIMIT) / 1000;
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

const reset = (el) => {
  el.classList.remove('is-ragged');
  el.querySelectorAll('.rag').forEach((s) => s.replaceWith(...s.childNodes));
  el.normalize();
};

const set = (el, width) => {
  reset(el);
  const style = getComputedStyle(el), em = parseFloat(style.fontSize);
  if (!width || el.offsetHeight < parseFloat(style.lineHeight) * 1.5) return;
  el.classList.add('is-ragged'); // nowrap: everything on one line, to measure
  const nodes = textNodes(el), range = document.createRange();
  const text = nodes.map((t) => t.data).join('');
  const spot = (at) => { let i = 0; while (at > nodes[i].length) at -= nodes[i++].length; return [nodes[i], at]; };
  const words = [...text.matchAll(/[^ \n\t]+/g)].map((m) => {
    range.setStart(...spot(m.index + 1));
    range.setStart(range.startContainer, range.startOffset - 1);
    range.setEnd(...spot(m.index + m[0].length));
    const box = range.getBoundingClientRect();
    return { text: m[0], at: m.index, start: box.left, end: box.right };
  });
  const gaps = words.slice(1).map((w, i) => w.start - words[i].end).sort((a, b) => a - b);
  const space = gaps[gaps.length >> 1];
  const lines = plan(words, width, em, space);
  if (!lines.length) return el.classList.remove('is-ragged'); // a word wider than the column
  let i = 0, from = 0;
  for (let node of nodes) {
    const stop = from + node.length;
    while (from < stop) {
      const line = lines[i], end = line.b < words.length ? words[line.b].at : text.length;
      const rest = end < stop ? node.splitText(end - from) : null;
      const span = document.createElement('span');
      span.className = 'rag';
      span.style.letterSpacing = `${((line.u * LIMIT) / 1000).toFixed(4)}em`;
      span.style.wordSpacing = `${((line.u * LIMIT * space) / 100).toFixed(3)}px`;
      node.replaceWith(span);
      span.append(node);
      from = Math.min(end, stop);
      if (from === end && line.b < words.length) { span.classList.add('rag-end'); i++; }
      node = rest;
    }
  }
};

const widths = new WeakMap();
const watch = new ResizeObserver((entries) => {
  for (const { target, contentRect: { width } } of entries) {
    if (widths.get(target) === width) continue;
    widths.set(target, width);
    set(target, width);
  }
});
const all = document.querySelectorAll('.site-main :is(p:not(.dates, .when, .sources), .legend li, .more li)');
window.rag = (options = {}) => {
  watch.disconnect();
  all.forEach((el) => { reset(el); widths.delete(el); });
  if (options === false) return 'off';
  ({ limit: LIMIT = LIMIT, edge: EDGE = EDGE } = options);
  all.forEach((el) => watch.observe(el));
  return { limit: LIMIT, edge: EDGE };
};
document.fonts.ready.then(() => window.rag());
}

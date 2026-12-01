/* Audio overviews: renders episodes.json (written by nblm to the media bucket) as the episode list,
   or one episode's transcript when the page has #turns. ?data=<base url> reads another copy. */
const CDN = 'https://cdn.maurice-frank.com/morris-media/podcast/';
const params = new URLSearchParams(location.search);
const base = (params.get('data') || CDN).replace(/\/?$/, '/');
const local = (u) => (u && u.startsWith(CDN) ? base + u.slice(CDN.length) : u);
// Pages serves transcript.html at /podcast/transcript; a local server only has the file.
const transcriptHref = (id) =>
  (params.has('data') ? `transcript.html?data=${encodeURIComponent(base)}&e=` : 'transcript?e=') + encodeURIComponent(id);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k != null));
  return el;
}

const clock = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const mm = String(Math.floor(s / 60) % 60), ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};
const hours = (s) => `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`;
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* The root page's audio player; one plays at a time. State classes and --audio-progress go on
   `root`, so the list can put the button and time in the row and the seek bar in the panel. */
let nowPlaying = null;
const svgIcon = (id, cls) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (cls) svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', id);
  svg.append(use);
  return svg;
};
function player(audioInfo, duration, name, root, meta = '') {
  const audio = h('audio', { preload: 'none', src: local(audioInfo.url) });
  const btn = h('button', { type: 'button', class: 'audio-player-play', 'aria-label': `Play ${name}` },
    svgIcon('#i-play', 'audio-icon-play'), svgIcon('#i-pause', 'audio-icon-pause'));
  const seek = h('input', { type: 'range', class: 'audio-player-seek', min: 0, max: 1000, value: 0, step: 1, 'aria-label': `Seek ${name}`, 'aria-valuetext': `0:00 of ${clock(duration)}` });
  const cur = h('span', {}, '0:00');
  const dur = h('span', {}, clock(duration));
  const time = h('span', { class: 'audio-player-time' }, cur, h('span', { class: 'audio-player-sep' }, '/'), dur);
  const el = root || h('div', { class: 'audio-player' }, audio, btn, seek, time);
  if (root) root.append(audio);
  let seeking = false;

  const pending = (on) => el.classList.toggle('is-pending', on);
  const progress = (r) => {
    r = Math.min(1, Math.max(0, r));
    el.style.setProperty('--audio-progress', `${r * 100}%`);
    seek.value = String(Math.round(r * 1000));
  };
  const total = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration);
  const sync = () => {
    cur.textContent = clock(audio.currentTime);
    dur.textContent = clock(total());
    if (!seeking && total()) progress(audio.currentTime / total());
    seek.setAttribute('aria-valuetext', `${cur.textContent} of ${dur.textContent}`);
  };
  const playing = (on) => {
    el.classList.toggle('is-playing', on);
    btn.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} ${name}`);
  };

  btn.addEventListener('click', () => {
    if (!audio.paused) return audio.pause();
    if (audio.readyState < 3) pending(true);
    audio.play().catch(() => pending(false));
  });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  seek.addEventListener('pointerup', () => { seeking = false; });
  seek.addEventListener('input', () => {
    const r = Number(seek.value) / 1000;
    el.style.setProperty('--audio-progress', `${r * 100}%`);
    if (total()) {
      audio.currentTime = r * total();
      cur.textContent = clock(audio.currentTime);
    }
  });
  audio.addEventListener('play', () => {
    if (nowPlaying && nowPlaying !== audio) nowPlaying.pause();
    nowPlaying = audio;
    bar?.show(audio, name, meta);
    el.classList.add('is-started');
    playing(true);
  });
  audio.addEventListener('waiting', () => pending(true));
  audio.addEventListener('playing', () => pending(false));
  audio.addEventListener('pause', () => { pending(false); playing(false); });
  audio.addEventListener('ended', () => { progress(0); audio.currentTime = 0; });
  audio.addEventListener('error', () => { pending(false); time.textContent = 'unavailable'; });
  audio.addEventListener('timeupdate', sync);
  audio.addEventListener('loadedmetadata', sync);
  return { el, btn, seek, time };
}

const mb = (bytes) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
// A download/open link styled as a button; the visible text starts the accessible name (WCAG 2.5.3).
const fileButton = (href, icon, label, detail, title, download) =>
  h('a', { class: 'file-btn', href, download: download ? '' : null, 'aria-label': `${label}${detail ? ` ${detail}` : ''}, ${title}` },
    svgIcon(icon), label, detail ? h('span', { class: 'file-btn-detail' }, detail) : null);
// Some feed entries carry a PDF where the audio should be (duration 0); those get no player.
const playable = (ep) => /^audio\//.test(ep.audio.type || '');
const ext = (url) => url.split('.').pop();
const announce = (msg) => {
  const el = document.getElementById('announce');
  if (el) el.textContent = msg;
};
const safe = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
// "2026-11-28 Title": the zip folder and file name stem of an episode.
const fileStem = (ep) => `${ep.date.slice(0, 10)} ${safe(ep.title)}`;

// The CDN is cross-origin, so a download attribute alone is ignored: fetch, then save the blob under a name.
function save(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
function mdButton(ep) {
  const a = fileButton(local(ep.transcript.md), '#i-file-md', 'Markdown', null, ep.title, true);
  a.addEventListener('click', async (ev) => {
    ev.preventDefault();
    try {
      const r = await fetch(a.href);
      if (!r.ok) throw new Error(r.status);
      save(await r.blob(), `${fileStem(ep)}.md`);
    } catch {
      location.href = a.href; // let the browser open it instead
    }
  });
  return a;
}

/* Copies the transcript Markdown. ClipboardItem with a pending blob keeps Safari's user gesture across the
   fetch; then writeText, then a hidden textarea; failing all, the Markdown opens to copy by hand. */
function copyButton(ep) {
  const url = local(ep.transcript.md);
  const label = h('span', {}, 'Copy');
  const btn = h('button', { type: 'button', class: 'file-btn', 'aria-label': `Copy Markdown transcript, ${ep.title}` },
    svgIcon('#i-copy', 'file-btn-copy'), svgIcon('#i-check', 'file-btn-done'), label);
  let timer;
  const done = (msg) => {
    btn.classList.add('is-done');
    label.textContent = msg;
    announce(`${msg}: transcript of ${ep.title}`);
    clearTimeout(timer);
    timer = setTimeout(() => { btn.classList.remove('is-done'); label.textContent = 'Copy'; }, 2000);
  };
  const text = () => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });
  btn.addEventListener('click', async () => {
    try {
      if (window.ClipboardItem && navigator.clipboard?.write) {
        const blob = text().then((t) => new Blob([t], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      } else await navigator.clipboard.writeText(await text());
      return done('Copied');
    } catch { /* fall through */ }
    try {
      const ta = h('textarea', { readonly: '', style: 'position:fixed;opacity:0' });
      ta.value = await text();
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) return done('Copied');
    } catch { /* fall through */ }
    window.open(url, '_blank', 'noopener');
    done('Opened');
  });
  return btn;
}

const files = (ep, withTranscriptPage = true) => h('p', { class: 'files' },
  playable(ep)
    ? fileButton(local(ep.audio.url), '#i-file-audio', 'Audio', `${ext(ep.audio.url)} · ${mb(ep.audio.size)}`, ep.title, true)
    : fileButton(local(ep.audio.url), '#i-file-pdf', 'PDF', mb(ep.audio.size), ep.title),
  ep.transcript && withTranscriptPage ? fileButton(transcriptHref(ep.id), '#i-read', 'Read transcript', null, ep.title) : null,
  ep.transcript?.md ? mdButton(ep) : null,
  ep.transcript ? fileButton(local(ep.transcript.pdf), '#i-file-pdf', 'Transcript PDF', null, ep.title) : null,
  ep.transcript?.md ? copyButton(ep) : null);

/* One row per episode; the toggle (stretched over the row) discloses summary, sources, seek bar and files. */
function episode(ep) {
  const n = ep.sources.length;
  const panelId = `${ep.id}-detail`;
  const row = h('div', { class: 'ep-row' });
  const article = h('article', { class: 'ep', id: ep.id }, row);
  const p = playable(ep) ? player(ep.audio, ep.duration, ep.title, article, day(ep.date)) : null;
  const check = h('input', { type: 'checkbox', class: 'ep-check', 'aria-label': `Select ${ep.title}` });
  const toggle = h('button', { type: 'button', class: 'ep-toggle', 'aria-expanded': 'false', 'aria-controls': panelId }, ep.title);
  const panel = h('div', { class: 'ep-panel', id: panelId, inert: '' }, h('div', { class: 'ep-panel-inner' },
    p ? h('div', { class: 'ep-seek' }, p.seek) : null,
    ep.summary.length ? h('div', { class: 'summary' }, ep.summary.map((x) => h('p', {}, x))) : null,
    n ? [h('p', { class: 'label' }, 'Sources'), h('ol', { class: 'sources' }, ep.sources.map((s) => h('li', {},
      h('span', {}, s.citation, s.url ? h('a', { href: s.url }, s.url.includes('zotero.org') ? 'Zotero' : 'link') : null))))] : null,
    files(ep)));
  row.append(
    check,
    h('time', { class: 'ep-date', datetime: ep.date.slice(0, 10) }, day(ep.date)),
    p ? p.btn : h('span', { class: 'ep-noplay' }),
    h('div', { class: 'ep-main' }, h('h2', {}, toggle),
      ep.notebook.title && ep.notebook.title !== ep.title ? h('p', { class: 'ep-notebook' }, ep.notebook.title) : null),
    h('span', { class: 'ep-detail' }, h('span', { class: 'ep-sources' }, plural(n, 'source')), p ? p.time : null),
    svgIcon('#i-chevron', 'ep-chevron'));
  article.append(panel);
  toggle.addEventListener('click', () => setOpen(article, toggle.getAttribute('aria-expanded') !== 'true'));
  selection.add(ep, check);
  return article;
}

function setOpen(article, open) {
  article.querySelector('.ep-toggle').setAttribute('aria-expanded', String(open));
  article.classList.toggle('is-open', open);
  article.querySelector('.ep-panel').inert = !open;
}

/* Selection: checkboxes show on hover or focus, and all of them once anything is selected; shift-click
   selects a range. The bar above the list downloads the selection as one zip built here (JSZip). */
const JSZIP = { src: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  integrity: 'sha512-XMVd28F1oH/O71fzwBnV7HucLxVwtxf26XV8P4wPk26EDxuGZ91N8bsOttmnomcCD3CS5ZMRL50H0GgOHvegtg==' };
let jszip;
const loadZip = () => (jszip ??= new Promise((resolve, reject) => {
  const s = h('script', { src: JSZIP.src, integrity: JSZIP.integrity, crossorigin: 'anonymous' });
  s.onload = () => resolve(window.JSZip);
  s.onerror = () => { jszip = null; s.remove(); reject(new Error('could not load JSZip')); };
  document.head.append(s);
}));

const selection = {
  rows: [],
  last: -1,
  add(ep, check) {
    const i = this.rows.push({ ep, check }) - 1;
    check.addEventListener('click', (ev) => {
      if (ev.shiftKey && this.last >= 0) {
        const [a, b] = [Math.min(this.last, i), Math.max(this.last, i)];
        for (let j = a; j <= b; j++) this.rows[j].check.checked = check.checked;
      }
      this.last = i;
      this.sync();
    });
  },
  picked() { return this.rows.filter((r) => r.check.checked).map((r) => r.ep); },
  sync() {
    const eps = this.picked(), n = eps.length, all = document.getElementById('sel-all');
    document.getElementById('episodes').classList.toggle('has-selection', n > 0);
    document.getElementById('sel-bar').classList.toggle('is-active', n > 0);
    all.checked = n > 0 && n === this.rows.length;
    all.indeterminate = n > 0 && n < this.rows.length;
    all.setAttribute('aria-label', n ? `${n} of ${this.rows.length} selected; select all` : 'Select all episodes');
    const bytes = eps.reduce((t, e) => t + e.audio.size, 0);
    document.getElementById('sel-count').textContent = n ? `${n} selected · ${mb(bytes)}` : 'Select all';
    if (!this.busy) document.getElementById('sel-actions').hidden = !n;
  },
  set(on) {
    this.rows.forEach((r) => { r.check.checked = on; });
    this.last = -1;
    this.sync();
  },
};

async function fetchBlob(url, signal, onBytes) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${r.status} for ${url.split('/').pop()}`);
  const reader = r.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts);
    parts.push(value);
    onBytes(value.length);
  }
}

async function downloadSelection() {
  const eps = selection.picked();
  if (!eps.length || selection.busy) return;
  const $ = (id) => document.getElementById(id);
  const ctl = new AbortController();
  const progress = (frac, text) => { $('sel-meter').value = frac; $('sel-progress-text').textContent = text; };
  selection.busy = ctl;
  $('sel-actions').hidden = true;
  $('sel-progress').hidden = false;
  $('sel-cancel').focus();
  const seen = new Map(); // the same date and title twice: "… (2)"
  const jobs = eps.flatMap((ep) => {
    const stem = fileStem(ep), k = (seen.get(stem) || 0) + 1;
    seen.set(stem, k);
    const dir = k > 1 ? `${stem} (${k})` : stem;
    return [
      [local(ep.audio.url), `${stem}.${ext(ep.audio.url)}`, ep.audio.size],
      ep.transcript?.pdf && [local(ep.transcript.pdf), `${stem} transcript.pdf`, 0],
      ep.transcript?.md && [local(ep.transcript.md), `${stem} transcript.md`, 0],
    ].filter(Boolean).map(([url, name, size]) => ({ url, name: `${dir}/${name}`, size }));
  });
  const total = jobs.reduce((t, j) => t + j.size, 0) || 1;
  let got = 0;
  try {
    progress(0, 'Starting…');
    const zip = new (await loadZip())();
    for (const [k, j] of jobs.entries()) {
      const blob = await fetchBlob(j.url, ctl.signal, (b) => {
        got += b;
        progress(Math.min(1, got / total), `${k + 1}/${jobs.length} files · ${mb(got)} of ${mb(total)}`);
      });
      zip.file(j.name, blob, { binary: true });
    }
    progress(1, 'Zipping…');
    const out = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    if (ctl.signal.aborted) throw new DOMException('cancelled', 'AbortError');
    save(out, `audio-overviews-${new Date().toISOString().slice(0, 10)}.zip`);
    announce(`Downloaded ${plural(eps.length, 'episode')} as a zip`);
  } catch (err) {
    announce(err.name === 'AbortError' ? 'Download cancelled' : `Download failed: ${err.message}`);
    if (err.name !== 'AbortError') {
      progress(0, `Failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 4000));
    }
  } finally {
    selection.busy = null;
    $('sel-progress').hidden = true;
    selection.sync();
    if (!$('sel-actions').hidden) $('sel-download').focus();
  }
}

function initSelection() {
  document.getElementById('sel-bar').hidden = false;
  document.getElementById('sel-all').addEventListener('change', (ev) => selection.set(ev.target.checked));
  document.getElementById('sel-clear').addEventListener('click', () => {
    selection.set(false);
    document.getElementById('sel-all').focus();
  });
  document.getElementById('sel-download').addEventListener('click', downloadSelection);
  document.getElementById('sel-cancel').addEventListener('click', () => selection.busy?.abort());
  selection.sync();
}

/* The root page's playback bar: what is playing, pause/resume, a scrubber, stop. */
const bar = (() => {
  const el = document.getElementById('playback-bar');
  if (!el) return null;
  const toggle = el.querySelector('[data-bar-toggle]'), seek = el.querySelector('[data-bar-seek]');
  const track = el.querySelector('.audio-player');
  let audio = null, seeking = false;
  const sync = () => {
    const on = Boolean(audio && !audio.paused);
    el.classList.toggle('is-playing', on);
    track.classList.toggle('is-playing', on);
    toggle.setAttribute('aria-label', on ? 'Pause' : 'Resume');
  };
  const progress = () => {
    const d = audio?.duration;
    if (seeking || !(d > 0)) return;
    const r = Math.min(1, audio.currentTime / d);
    track.style.setProperty('--audio-progress', `${r * 100}%`);
    seek.value = String(Math.round(r * 1000));
    seek.setAttribute('aria-valuetext', `${clock(audio.currentTime)} of ${clock(d)}`);
  };
  const tracked = new WeakSet();
  seek.addEventListener('pointerdown', () => { seeking = true; });
  seek.addEventListener('pointerup', () => { seeking = false; });
  seek.addEventListener('input', () => {
    const r = Number(seek.value) / 1000;
    track.style.setProperty('--audio-progress', `${r * 100}%`);
    if (audio?.duration > 0) audio.currentTime = r * audio.duration;
  });
  toggle.addEventListener('click', () => {
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });
  el.querySelector('[data-bar-stop]').addEventListener('click', () => {
    audio?.pause();
    audio = null;
    el.hidden = true;
  });
  return {
    show(a, title, meta) {
      audio = a;
      el.querySelector('.playback-bar-title').textContent = title;
      el.querySelector('.playback-bar-meta').textContent = meta;
      el.hidden = false;
      if (!tracked.has(a)) {
        tracked.add(a);
        a.addEventListener('pause', () => { if (a === audio) sync(); });
        a.addEventListener('play', () => { if (a === audio) sync(); });
        a.addEventListener('timeupdate', () => { if (a === audio) progress(); });
      }
      sync();
      progress();
    },
  };
})();

async function json(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return r.json();
}

async function main() {
  const status = document.getElementById('status');
  try {
    const data = await json(base + 'episodes.json');
    document.getElementById('note').textContent = document.getElementById('turns')
      ? `Transcript of an ${data.disclaimer.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} Machine transcription, speakers labelled A and B.`
      : `${data.disclaimer} Summaries and transcripts are machine-made.`;
    if (!document.getElementById('turns')) {
      document.getElementById('totals').textContent = `${plural(data.count, 'episode')} · ${hours(data.duration)}`;
      document.getElementById('episodes').append(...data.episodes.map(episode));
      initSelection();
      status.hidden = true;
      const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target?.classList.contains('ep')) {
        setOpen(target, true);
        target.scrollIntoView();
      }
      return;
    }
    const id = (params.get('e') || '').replace(/\.html$/, '');
    const ep = data.episodes.find((e) => e.id === id);
    if (!ep?.transcript) throw new Error('no transcript for this episode');
    document.title = `${ep.title} · transcript`;
    document.getElementById('title').textContent = ep.title;
    document.getElementById('back').href = `./${params.has('data') ? `?data=${encodeURIComponent(base)}` : ''}#${ep.id}`;
    document.getElementById('player').append(player(ep.audio, ep.duration, ep.title).el, files(ep, false));
    const t = await json(local(ep.transcript.json));
    document.getElementById('turns').append(...t.turns.map((x) =>
      h('div', { class: 'turn' }, h('span', { class: 'who' }, x.speaker), h('p', {}, x.text))));
    status.hidden = true;
  } catch (err) {
    status.textContent = `Could not load: ${err.message}`;
  }
}

main();

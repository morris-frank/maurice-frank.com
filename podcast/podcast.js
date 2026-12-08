/* Audio overviews: renders episodes.json (written by nblm to the media bucket) as an episode list with
   a detail column for the episode in the URL hash (#<id>). ?data=<base url> reads another copy. */
const CDN = 'https://cdn.maurice-frank.com/morris-media/podcast/';
const params = new URLSearchParams(location.search);
const base = (params.get('data') || CDN).replace(/\/?$/, '/');
/* ?edit=<local mirror path> (once, kept in this browser; ?edit= forgets it) adds an "Edit notes" link that
   opens the episode's notes file in Zed. Only my machine has the mirror, so the path is never in the page. */
if (params.has('edit')) params.get('edit') ? localStorage.setItem('podcast-edit', params.get('edit').replace(/\/$/, '')) : localStorage.removeItem('podcast-edit');
const EDIT = localStorage.getItem('podcast-edit');
const local = (u) => (u && u.startsWith(CDN) ? base + u.slice(CDN.length) : u);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k != null));
  return el;
}
const $ = (id) => document.getElementById(id);

const clock = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const mm = String(Math.floor(s / 60) % 60), ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};
const hours = (s) => `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`;
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const svgIcon = (id, cls) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (cls) svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', id);
  svg.append(use);
  return svg;
};

// The build's loudness bars, drawn twice: a hairline copy and an ink copy clipped to the progress.
function wave(peaks) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${peaks.length} 2`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = peaks.map((p, i) => `<rect x="${i + 0.2}" y="${1 - p}" width="0.6" height="${2 * p}"/>`).join('');
  return svg;
}

/* One player per episode, made when the episode is first opened and kept, so it survives switching the
   detail column to another episode. The <audio> lives in a hidden pool (a detached element would pause);
   one plays at a time. */
let nowPlaying = null;
const players = new Map();
function player(ep) {
  if (players.has(ep.id)) return players.get(ep.id);
  const name = ep.title, duration = ep.duration;
  const audio = h('audio', { preload: 'none', src: local(ep.audio.url) });
  $('audios').append(audio);
  const btn = h('button', { type: 'button', class: 'audio-player-play', 'aria-label': `Play ${name}` },
    svgIcon('#i-play', 'audio-icon-play'), svgIcon('#i-pause', 'audio-icon-pause'));
  const seek = h('input', { type: 'range', class: 'audio-player-seek', min: 0, max: 1000, value: 0, step: 1, 'aria-label': `Seek ${name}`, 'aria-valuetext': `0:00 of ${clock(duration)}` });
  const cur = h('span', {}, '0:00');
  const dur = h('span', {}, clock(duration));
  const time = h('span', { class: 'audio-player-time' }, cur, h('span', { class: 'audio-player-sep' }, '/'), dur);
  const el = h('div', { class: 'audio-player' }, btn, ep.peaks ? h('div', { class: 'audio-player-wave' }, wave(ep.peaks), wave(ep.peaks), seek) : seek, time);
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
    rows.get(ep.id)?.classList.toggle('is-playing', on);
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
    if (docked && docked !== p) undock();
    nowPlaying = audio;
    playing(true);
  });
  audio.addEventListener('waiting', () => pending(true));
  audio.addEventListener('playing', () => pending(false));
  audio.addEventListener('pause', () => { pending(false); playing(false); });
  audio.addEventListener('ended', () => { progress(0); audio.currentTime = 0; });
  audio.addEventListener('error', () => { pending(false); time.textContent = 'unavailable'; });
  audio.addEventListener('timeupdate', sync);
  audio.addEventListener('loadedmetadata', sync);
  const p = { el, btn, audio, ep };
  players.set(ep.id, p);
  return p;
}

/* Closing or leaving the playing episode moves its player into a card floating at the bottom of the
   window, gliding from where it sat, as on the home page. Its title reopens the episode, which takes the
   player back; × stops playback. */
let docked = null;
const dockTitle = h('a', { class: 'player-float-title' });
const dockClose = h('button', { type: 'button', class: 'player-float-close', 'aria-label': 'Stop playback' }, svgIcon('#i-x'));
const dockEl = h('div', { class: 'player-float', role: 'region', 'aria-label': 'Now playing' }, dockTitle, dockClose);
dockTitle.addEventListener('click', (ev) => {
  if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  go(docked.ep.id);
});
dockClose.addEventListener('click', () => { docked?.audio.pause(); undock(); });
function undock() {
  dockEl.remove();
  docked = null;
}
const playingPlayer = () => [...players.values()].find((p) => !p.audio.paused && p.ep.id !== openId);
function dock(p, from) {
  dockTitle.textContent = p.ep.title;
  dockTitle.href = hrefOf(p.ep.id);
  dockEl.insertBefore(p.el, dockClose);
  document.body.append(dockEl);
  docked = p;
  if (!from || still.matches) return;
  const to = dockEl.getBoundingClientRect();
  const top = Math.min(Math.max(from.top, 0), innerHeight - to.height);
  dockEl.animate({ translate: [`${from.left - to.left}px ${top - to.top}px`, '0 0'] },
    { duration: 400, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
}

const mb = (bytes) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
// Some feed entries carry a PDF where the audio should be (duration 0); those get no player.
const playable = (ep) => /^audio\//.test(ep.audio.type || '');
const ext = (url) => url.split('.').pop();
const announce = (msg) => { $('announce').textContent = msg; };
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
// A file action: icon and a short visible text; label (which starts with text) names it in full.
const fileLink = (href, icon, text, label, ep) =>
  h('a', { class: 'icon-btn file-btn', href, title: label, 'aria-label': `${label}, ${ep.title}` }, svgIcon(icon), text);
function downloadButton(url, icon, text, label, name, ep) {
  const a = fileLink(url, icon, text, label, ep);
  a.addEventListener('click', async (ev) => {
    ev.preventDefault();
    if (a.classList.contains('is-pending')) return;
    a.classList.add('is-pending');
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      save(await r.blob(), name);
    } catch {
      location.href = url; // let the browser open it instead
    } finally {
      a.classList.remove('is-pending');
    }
  });
  return a;
}

/* Copies the transcript Markdown. ClipboardItem with a pending blob keeps Safari's user gesture across the
   fetch; then writeText, then a hidden textarea; failing all, the Markdown opens to copy by hand. */
function copyButton(ep, cls = '') {
  const url = local(ep.transcript.md);
  const btn = h('button', { type: 'button', class: `icon-btn ${cls}`, title: 'Copy Markdown', 'aria-label': `Copy Markdown transcript, ${ep.title}` },
    svgIcon('#i-copy', 'icon-btn-copy'), svgIcon('#i-check', 'icon-btn-done'));
  let timer;
  const done = (msg) => {
    btn.classList.add('is-done');
    announce(`${msg}: transcript of ${ep.title}`);
    clearTimeout(timer);
    timer = setTimeout(() => btn.classList.remove('is-done'), 2000);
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

const actions = (ep) => h('p', { class: 'detail-actions' },
  playable(ep)
    ? downloadButton(local(ep.audio.url), '#i-download', 'Audio', `Audio download (${ext(ep.audio.url)}, ${mb(ep.audio.size)})`, `${fileStem(ep)}.${ext(ep.audio.url)}`, ep)
    : fileLink(local(ep.audio.url), '#i-file-pdf', 'Document', `Document PDF (${mb(ep.audio.size)})`, ep),
  ep.transcript?.pdf ? fileLink(local(ep.transcript.pdf), '#i-file-pdf', 'PDF', 'PDF transcript', ep) : null,
  ep.transcript?.md ? downloadButton(local(ep.transcript.md), '#i-file-md', 'Markdown', 'Markdown transcript download', `${fileStem(ep)}.md`, ep) : null);

/* The list: one row per episode, a link to #<id> stretched over the row; checkbox and copy sit above it. */
const rows = new Map();
const hrefOf = (id) => `#${encodeURIComponent(id)}`;
function episode(ep) {
  const n = ep.sources.length;
  const check = h('input', { type: 'checkbox', class: 'ep-check', 'aria-label': `Select ${ep.title}` });
  const link = h('a', { class: 'ep-link', href: hrefOf(ep.id) }, ep.title);
  link.addEventListener('click', (ev) => {
    if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    go(ep.id);
  });
  // A label forwards no shift key; pass the click on so shift-click on the cell selects a range too.
  const sel = h('label', { class: 'ep-sel' }, check);
  sel.addEventListener('mousedown', (ev) => { if (ev.shiftKey) ev.preventDefault(); });
  sel.addEventListener('click', (ev) => {
    if (ev.target === check) return;
    ev.preventDefault();
    check.focus({ preventScroll: true });
    check.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: ev.shiftKey }));
  });
  const row = h('article', { class: 'ep', 'data-id': ep.id },
    sel,
    h('div', { class: 'ep-main' },
      h('h2', {}, link),
      h('p', { class: 'ep-meta' },
        h('time', { datetime: ep.date.slice(0, 10) }, day(ep.date)), ' · ', plural(n, 'source'),
        ep.duration ? [' · ', h('span', { class: 'ep-dur' }, clock(ep.duration))] : null,
        ep.tags?.length ? [' · ', h('span', { class: 'ep-tags' }, ep.tags.join(', '))] : null)),
    ep.transcript?.md ? copyButton(ep, 'ep-copy') : h('span'));
  rows.set(ep.id, row);
  selection.add(ep, check);
  return row;
}

/* My listening notes: a leading m:ss or h:mm:ss becomes a button that plays the episode from there. */
function note(ep, x) {
  const m = x.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})\s+(.*)$/);
  if (!m || !playable(ep)) return h('li', {}, x);
  const t = (Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3]);
  const btn = h('button', { type: 'button', class: 'note-time', 'aria-label': `Play from ${clock(t)}` }, clock(t));
  btn.addEventListener('click', () => {
    const { audio, btn: play } = player(ep);
    audio.currentTime = t;
    if (audio.paused) play.click();
  });
  return h('li', {}, btn, ' ', m[4]);
}

/* The detail column: head, player and file actions, summary, notes and sources, then the transcript. */
const episodes = new Map();
const transcripts = new Map();
const TITLE = document.title;
const narrow = matchMedia('(max-width: 1099px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let openId = null, listScroll = 0;

function turnsOf(ep) {
  if (!transcripts.has(ep.id)) {
    const p = fetch(local(ep.transcript.json), { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(`${r.status} ${r.statusText}`); return r.json(); });
    p.catch(() => transcripts.delete(ep.id));
    transcripts.set(ep.id, p);
  }
  return transcripts.get(ep.id);
}

function detail(ep) {
  const n = ep.sources.length;
  const turns = h('div', { class: 'turns' });
  const status = h('p', { class: 'status', role: 'status' }, ep.transcript ? 'Loading transcript…' : 'No transcript for this episode.');
  const view = [
    h('div', { class: 'detail-head' },
      h('button', { type: 'button', class: 'detail-back', 'data-close': '' }, '← All episodes'),
      h('h2', { class: 'detail-title', tabindex: '-1' }, ep.title),
      h('p', { class: 'detail-meta' }, day(ep.date), ep.duration ? ` · ${clock(ep.duration)}` : null),
      ep.notebook.title && ep.notebook.title !== ep.title ? h('p', { class: 'detail-notebook' }, ep.notebook.title) : null,
      ep.tags?.length ? h('p', { class: 'detail-tags' }, ep.tags.join(' · ')) : null,
      EDIT && ep.audio.url.startsWith(CDN) ? h('p', { class: 'detail-tags' }, h('a', {
        href: encodeURI(`zed://file${EDIT}/${ep.audio.url.slice(CDN.length).split('/')[0]}/${ep.id}.notes.md`) }, 'Edit notes')) : null),
    h('div', { class: 'detail-controls' }, playable(ep) ? player(ep).el : null, actions(ep)),
    // Summary, sources and transcript share one scroller in the wide layout; the copy button sticks in its corner.
    h('div', { class: 'detail-scroll', tabindex: '0', role: 'region', 'aria-label': 'Summary, sources and transcript' },
      ep.summary.length ? h('div', { class: 'summary' }, ep.summary.map((x) => h('p', {}, x))) : null,
      ...(ep.notes?.length ? [h('p', { class: 'label' }, 'Notes'), h('ul', { class: 'notes', 'aria-label': 'Notes' }, ep.notes.map((x) => note(ep, x)))] : []),
      ...(n ? [h('p', { class: 'label' }, 'Sources'), h('ol', { class: 'sources', 'aria-label': 'Sources' }, ep.sources.map((s) => h('li', {},
        h('span', {}, s.citation, s.url ? h('a', { href: s.url }, s.url.includes('doi.org') ? 'DOI' : s.url.includes('zotero.org') ? 'Zotero' : 'link') : null))))] : []),
      h('section', { class: 'detail-transcript', 'aria-label': 'Transcript' },
        ep.transcript?.md ? copyButton(ep, 'transcript-copy') : null,
        h('p', { class: 'label transcript-head' }, 'Transcript',
          ep.transcript ? h('span', { class: 'label-note' }, 'machine transcription, speakers A and B') : null),
        h('div', { class: 'transcript-body' }, status, turns))),
  ];
  if (ep.transcript) {
    turnsOf(ep).then((t) => {
      let prev = null;
      turns.append(...t.turns.map((x) => {
        const same = x.speaker === prev;
        prev = x.speaker;
        return h('div', { class: `turn${x.speaker === 'B' ? ' turn-b' : ''}${same ? ' turn-cont' : ''}` },
          h('span', { class: 'who' }, h('span', { class: 'visually-hidden' }, 'Speaker '), x.speaker),
          h('p', {}, x.text));
      }));
      status.hidden = true;
    }, (err) => { status.textContent = `Could not load the transcript: ${err.message}`; });
  }
  return view;
}

function show(ep, focus) {
  if (openId === ep.id) return;
  if (!openId && narrow.matches) listScroll = scrollY;
  const switching = Boolean(openId);
  if (openId) rows.get(openId)?.querySelector('.ep-link').removeAttribute('aria-current');
  openId = ep.id;
  const row = rows.get(ep.id);
  row.querySelector('.ep-link').setAttribute('aria-current', 'page');
  const d = $('detail');
  const leaving = !docked && playingPlayer();
  const from = leaving?.el.getBoundingClientRect();
  d.replaceChildren(...detail(ep));
  if (docked?.ep.id === ep.id) undock();
  if (leaving) dock(leaving, from);
  d.scrollTop = 0;
  // Scrolling the detail folds date, notebook and file actions away; CSS springs between the two states (wide layout only).
  const sc = d.querySelector('.detail-scroll');
  sc.addEventListener('scroll', () => d.style.setProperty('--fold', sc.scrollTop > 24 ? 1 : 0), { passive: true });
  d.style.setProperty('--fold', 0);
  // The column slides in once (CSS, on first show); switching episodes only cross-fades its content.
  if (switching && !narrow.matches && !still.matches) for (const c of d.children) c.animate({ opacity: [0, 1] }, { duration: 150, easing: 'ease-out' });
  document.body.classList.add('is-detail');
  document.title = `${ep.title} · ${TITLE}`;
  if (narrow.matches) scrollTo(0, 0);
  else row.scrollIntoView({ block: 'nearest' });
  if (focus) d.querySelector('.detail-title').focus({ preventScroll: true });
}

function hide(focus, missing) {
  const was = openId;
  if (was) rows.get(was)?.querySelector('.ep-link').removeAttribute('aria-current');
  openId = null;
  const leaving = !docked && playingPlayer();
  const from = leaving?.el.getBoundingClientRect();
  $('detail').replaceChildren();
  if (leaving) dock(leaving, from);
  if (missing) announce('No episode at this link. Pick one from the list.');
  document.body.classList.remove('is-detail');
  document.title = TITLE;
  if (was && narrow.matches) scrollTo(0, listScroll);
  if (focus && was) rows.get(was)?.querySelector('.ep-link').focus({ preventScroll: !narrow.matches });
}

function route(focus) {
  const id = decodeURIComponent(location.hash.slice(1));
  const ep = episodes.get(id);
  if (ep) show(ep, focus);
  else hide(focus, Boolean(id));
}

const listUrl = () => location.pathname + location.search;
function go(id) {
  if (id === openId) return $('detail').querySelector('.detail-title').focus();
  history.pushState({ fromList: !openId }, '', hrefOf(id));
  route(true);
}
function close() {
  if (!openId) return;
  if (history.state?.fromList) return history.back();
  history.pushState(null, '', listUrl());
  route(true);
}

/* Selection: a checkbox shows on the hovered or focused row and stays on checked rows; shift-click
   selects a range. The bar over the list (shown while anything is selected) downloads one zip (JSZip). */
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
    const eps = this.picked(), n = eps.length, all = $('sel-all');
    const active = n > 0 || Boolean(this.busy);
    if (!active && $('sel-bar').contains(document.activeElement)) this.rows[Math.max(0, this.last)]?.check.focus();
    $('sel-bar').hidden = !active;
    all.checked = n > 0 && n === this.rows.length;
    all.indeterminate = n > 0 && n < this.rows.length;
    all.setAttribute('aria-label', `${n} of ${this.rows.length} selected; select all`);
    $('sel-count').textContent = `${n} selected · ${mb(eps.reduce((t, e) => t + e.audio.size, 0))}`;
    if (!this.busy) $('sel-actions').hidden = !n;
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
  $('sel-all').addEventListener('change', (ev) => selection.set(ev.target.checked));
  $('sel-clear').addEventListener('click', () => selection.set(false));
  $('sel-download').addEventListener('click', downloadSelection);
  $('sel-cancel').addEventListener('click', () => selection.busy?.abort());
  selection.sync();
}

async function main() {
  const status = $('status');
  try {
    const r = await fetch(base + 'episodes.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    const data = await r.json();
    $('note').textContent = `${data.disclaimer} Summaries and transcripts are machine-made.`;
    $('totals').textContent = `${plural(data.count, 'episode')} · ${hours(data.duration)}`;
    data.episodes.forEach((ep) => episodes.set(ep.id, ep));
    $('episodes').append(...data.episodes.map(episode));
    initSelection();
    status.hidden = true;
    route(false);
    addEventListener('popstate', () => route(true));
    $('detail').addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) close(); });
    addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && openId && !ev.defaultPrevented) close();
    });
  } catch (err) {
    status.textContent = `Could not load: ${err.message}`;
  }
}

main();

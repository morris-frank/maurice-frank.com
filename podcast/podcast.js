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
    const row = rows.get(ep.id);
    row?.classList.toggle('is-playing', on);
    row?.querySelector('.ep-playing')?.remove();
    if (on) row?.querySelector('.ep-link').append(h('span', { class: 'visually-hidden ep-playing' }, ' (playing)'));
  };

  btn.addEventListener('click', () => {
    if (!audio.paused) return audio.pause();
    // After an error, a press retries from where the stream dropped.
    if (el.classList.contains('is-error')) {
      el.classList.remove('is-error');
      time.replaceChildren(cur, h('span', { class: 'audio-player-sep' }, '/'), dur);
      retries = 0;
      audio.load();
      if (last) { const at = last; audio.addEventListener('loadedmetadata', () => { audio.currentTime = at; }, { once: true }); }
    }
    if (audio.readyState < 3) pending(true);
    audio.play().catch(() => pending(false));
  });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) seek.addEventListener(t, () => { seeking = false; });
  // Arrow keys step 5 s, Page keys 30 s; dragging keeps the fine 1/1000 resolution.
  seek.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key];
    if (!by || !total()) return;
    e.preventDefault();
    audio.currentTime = Math.min(total(), Math.max(0, audio.currentTime + by));
    sync();
  });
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
  /* B2 answers the browser's opening `Range: bytes=0-` with a 200, so Chrome takes the file as unresumable
     and errors when the stalled connection drops (~30 s in). Reloading at the last position asks for
     `bytes=N-`, which gets a proper 206; a few retries, then give up. */
  let last = 0, retries = 0;
  audio.addEventListener('timeupdate', () => { if (audio.currentTime > 0) last = audio.currentTime; });
  audio.addEventListener('error', () => {
    if (last && retries++ < 3) {
      const at = last;
      audio.load();
      audio.addEventListener('loadedmetadata', () => { audio.currentTime = at; audio.play().catch(() => {}); }, { once: true });
      return;
    }
    pending(false);
    playing(false);
    el.classList.add('is-error');
    time.replaceChildren('unavailable, press play to retry');
    announce(`${name}: audio unavailable`);
  });
  audio.addEventListener('playing', () => { retries = 0; });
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
dockClose.addEventListener('click', () => { docked?.audio.pause(); undock(!still.matches); });
// Leaving by ×, the card drops and fades, faster than it came; a new dock() cancels that.
let leavingAnim = null;
function undock(animate = false) {
  docked = null;
  if (!animate || !dockEl.isConnected) return dockEl.remove();
  const a = leavingAnim = dockEl.animate({ opacity: [1, 0], translate: ['0 0', '0 12px'] }, { duration: 200, easing: 'ease-in' });
  a.finished.then(() => { if (leavingAnim === a) { leavingAnim = null; dockEl.remove(); } }, () => {});
}
const playingPlayer = () => [...players.values()].find((p) => !p.audio.paused && p.ep.id !== openId);
function dock(p, from) {
  leavingAnim?.cancel();
  leavingAnim = null;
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
// "2026-11-28 Title": an episode's download file name stem.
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
    a.setAttribute('aria-busy', 'true');
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      save(await r.blob(), name);
    } catch {
      location.href = url; // let the browser open it instead
    } finally {
      a.classList.remove('is-pending');
      a.removeAttribute('aria-busy');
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
    ? downloadButton(local(ep.audio.url), '#i-file-audio', 'Audio', `Audio download (${ext(ep.audio.url)}, ${mb(ep.audio.size)})`, `${fileStem(ep)}.${ext(ep.audio.url)}`, ep)
    : fileLink(local(ep.audio.url), '#i-file-pdf', 'Document', `Document PDF (${mb(ep.audio.size)})`, ep),
  ep.transcript?.pdf ? fileLink(local(ep.transcript.pdf), '#i-file-pdf', 'PDF', 'PDF transcript', ep) : null,
  ep.transcript?.md ? downloadButton(local(ep.transcript.md), '#i-file-md', 'Markdown', 'Markdown transcript download', `${fileStem(ep)}.md`, ep) : null,
  EDIT && ep.audio.url.startsWith(CDN) ? fileLink(encodeURI(`zed://file${EDIT}/${ep.audio.url.slice(CDN.length).split('/')[0]}/${ep.id}.notes.md`), '#i-pencil', 'Notes', 'Edit notes', ep) : null);

/* The list: one row per episode, a link to #<id> stretched over the row; copy sits above it. */
const rows = new Map();
const hrefOf = (id) => `#${encodeURIComponent(id)}`;
function episode(ep) {
  const n = ep.sources.length;
  const link = h('a', { class: 'ep-link', href: hrefOf(ep.id) }, ep.title);
  link.addEventListener('click', (ev) => {
    if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    go(ep.id);
  });
  const row = h('article', { class: 'ep', 'data-id': ep.id },
    h('div', { class: 'ep-main' },
      h('h2', {}, link),
      h('p', { class: 'ep-meta' },
        h('time', { datetime: ep.date.slice(0, 10) }, day(ep.date)), ' · ', plural(n, 'source'),
        ep.duration ? [' · ', h('span', { class: 'ep-dur' }, clock(ep.duration))] : null,
        ep.notes?.length ? [' · ', h('span', { class: 'ep-notes' }, h('img', { src: '../favicon.jpg', alt: '' }), plural(ep.notes.length, 'note'))] : null)),
    ep.transcript?.md ? copyButton(ep, 'ep-copy') : h('span'));
  rows.set(ep.id, row);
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

/* With a revoicing, a tiny "orig"/"rev" mark on the play button's corner switches the voice: swaps the
   player's source in place, keeping the position (as a fraction) and play state, and the download with it. */
function withVoice(ep) {
  const p = player(ep);
  p.el.querySelector('.voice')?.remove();
  if (!(ep.voicings?.length > 1)) return p.el;
  const label = () => (/\.revoiced\./.test(ep.audio.url) ? 'rev' : 'orig');
  const b = h('button', { type: 'button', class: 'voice' }, label());
  const aria = () => b.setAttribute('aria-label', `Voice: ${label() === 'rev' ? 'revoiced' : 'original'}. Switch voice`);
  aria();
  b.addEventListener('click', () => {
    const v = ep.voicings.find((x) => x.url !== ep.audio.url);
    const { audio, btn } = p, r = audio.duration ? audio.currentTime / audio.duration : 0, was = !audio.paused;
    ep.audio = v;
    audio.src = local(v.url);
    audio.addEventListener('loadedmetadata', () => { audio.currentTime = r * audio.duration; }, { once: true });
    if (was) btn.click(); else audio.load();
    b.textContent = label();
    aria();
    $('detail').querySelector('.detail-actions')?.replaceWith(actions(ep));
  });
  p.el.append(b);
  return p.el;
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

/* Aligned turns follow the player: a speaker mark seeks to its turn (in the voice playing) and plays, the turn
   under the playhead gets a fill, and while playing it scrolls into view unless the reader scrolled in the last
   4 s. The listeners go with the transcript: the first event after it leaves the page drops them. */
function follow(ep, data, el) {
  if (!el.querySelector('[data-turn]')) return;
  const { audio, btn: play } = player(ep);
  const divs = [...el.children];
  const at = (i) => data[i]?.starts?.[/\.revoiced\./.test(audio.currentSrc || ep.audio.url) ? 'revoiced' : 'original'];
  const ac = new AbortController();
  const on = (t, evs, f) => evs.forEach((e) => t.addEventListener(e, f, { signal: ac.signal, passive: true }));
  const label = () => divs.forEach((d, i) => {
    const b = d.querySelector('[data-turn]'), s = at(i);
    if (!b) return;
    b.disabled = s == null;
    b.setAttribute('aria-label', s == null ? `Speaker ${data[i].speaker}` : `Play from ${clock(s)}`);
  });
  label();
  // The whole turn, mark and bubble, plays from its start; a click that ends a text selection doesn't.
  el.addEventListener('click', (e) => {
    if (!e.target.closest('[data-turn]') && String(getSelection())) return;
    const s = at(divs.indexOf(e.target.closest('.turn')));
    if (s == null) return;
    const go = () => { audio.currentTime = Math.max(0, s - 0.2); }; // a breath early, so the first syllable isn't clipped
    if (audio.readyState < 1) audio.addEventListener('loadedmetadata', go, { once: true }); else go();
    if (audio.paused) play.click();
  });
  let cur = -1, manual = 0;
  const sync = () => {
    if (!el.isConnected) return ac.abort();
    let i = -1;
    for (let k = 0; audio.currentTime > 0 && k < data.length; k++) {
      const s = at(k);
      if (s == null) continue;
      if (s > audio.currentTime + 0.25) break;
      i = k;
    }
    if (i === cur) return;
    divs[cur]?.classList.remove('is-current');
    cur = i;
    if (i < 0) return;
    divs[i].classList.add('is-current');
    if (!audio.paused && openId === ep.id && Date.now() - manual > 4000) divs[i].scrollIntoView({ block: 'center', behavior: still.matches ? 'instant' : 'smooth' });
  };
  on(audio, ['timeupdate', 'seeked', 'play'], sync);
  on(audio, ['loadstart'], () => { label(); sync(); }); // a voice switch loads the other file, with its own starts
  const scrolled = (e) => {
    if (!el.isConnected) return ac.abort();
    if (e.type !== 'keydown' || /^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) manual = Date.now();
  };
  on(window, ['wheel', 'touchmove', 'keydown'], scrolled);
  on(el.closest('.detail-scroll') ?? window, ['pointerdown'], (e) => { if (e.target === e.currentTarget) scrolled(e); }); // its scrollbar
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
      ep.tags?.length ? h('p', { class: 'detail-tags' }, ep.tags.join(' · ')) : null,
),
    h('div', { class: 'detail-controls' }, playable(ep) ? withVoice(ep) : null, actions(ep)),
    // Summary, sources and transcript share one scroller in the wide layout; the copy button sticks in its corner.
    h('div', { class: 'detail-scroll', tabindex: '0', role: 'region', 'aria-label': 'Summary, sources and transcript' },
      // My notes first, signed, apart from the machine-made summary below them.
      ep.notes?.length ? h('aside', { class: 'my-notes', 'aria-label': 'My notes' },
        h('p', { class: 'my-notes-by' }, h('img', { src: '../favicon.jpg', alt: '', width: 24, height: 24 }), h('span', {}, 'Maurice’s notes')),
        h('ul', { class: 'notes' }, ep.notes.map((x) => note(ep, x)))) : null,
      ep.summary.length ? h('div', { class: 'summary' },
        ep.notebook.title && ep.notebook.title !== ep.title ? h('h3', { class: 'summary-title' }, ep.notebook.title) : null,
        ep.summary.map((x) => h('p', {}, x))) : null,
      ...(n ? [h('p', { class: 'label' }, 'Sources'), h('ol', { class: 'sources', 'aria-label': 'Sources' }, ep.sources.map((s) => h('li', {},
        s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.citation) : h('span', {}, s.citation))))] : []),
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
        // An aligned turn's speaker mark plays from its start: x.starts is {voicing label: seconds}, per audio file.
        const who = x.starts && playable(ep)
          ? h('button', { type: 'button', class: 'who who-play', 'data-turn': '' }, x.speaker)
          : h('span', { class: 'who' }, h('span', { class: 'visually-hidden' }, 'Speaker '), x.speaker);
        return h('div', { class: `turn${x.speaker === 'B' ? ' turn-b' : ''}${same ? ' turn-cont' : ''}` }, who, h('p', {}, x.text));
      }));
      status.hidden = true;
      follow(ep, t.turns, turns);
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
  row?.querySelector('.ep-link').setAttribute('aria-current', 'page'); // unlisted episodes have no row
  const d = $('detail');
  const leaving = docked ? null : playingPlayer();
  const from = leaving?.el.getBoundingClientRect();
  const back = docked?.ep.id === ep.id ? docked.el.getBoundingClientRect() : null;
  d.replaceChildren(...detail(ep));
  if (back) {
    undock();
    // The docked player glides back into the detail, the dock's glide in reverse.
    const el = players.get(ep.id).el, to = el.getBoundingClientRect();
    if (!still.matches && !narrow.matches) el.animate({ translate: [`${back.left - to.left}px ${back.top - to.top}px`, '0 0'] }, { duration: 400, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }
  if (leaving) dock(leaving, from);
  d.scrollTop = 0;
  // Scrolling down folds date, notebook and file actions away, scrolling up 32px brings them back (headroom);
  // CSS springs between the two states (wide layout only). At the bottom, folding's own scroll clamp is ignored.
  const sc = d.querySelector('.detail-scroll');
  let last = 0, up = 0;
  sc.addEventListener('scroll', () => {
    const y = sc.scrollTop, dy = y - last, end = y + sc.clientHeight >= sc.scrollHeight - 2;
    last = y;
    up = dy < 0 && !end ? up - dy : 0;
    const fold = y <= 24 || up > 32 ? 0 : dy > 0 ? 1 : null;
    if (fold !== null) d.style.setProperty('--fold', fold);
  }, { passive: true });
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
  const leaving = docked ? null : playingPlayer();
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

/* Search (⌘K / Ctrl+K): every term must appear in the episode's title, summary, tags, notes, sources or
   transcript. Results show in an overlay; transcripts (search.json) load on first open; a transcript hit
   quotes its passage. Arrow keys pick a result, Enter opens it. */
let texts = null;
// The search handed to Claude or ChatGPT: where the episodes and transcripts are, and what to answer with.
const ask = (q) => `Search Maurice Frank's audio overviews (${location.origin}${location.pathname}) for: ${q}

The episode index, with titles, summaries, tags, notes and sources, is ${base}episodes.json. The full transcripts, as plain text keyed by episode id, are in ${base}search.json. Fetch both, find the episodes that match best, and for each give its title, its link (${location.origin}${location.pathname}#<id>) and the passage that matches, quoted.`;
function search(eps) {
  const dlg = $('search-dialog'), input = $('search'), list = $('search-results');
  const hay = (ep) => [ep.title, ...ep.summary, ...(ep.tags || []), ...(ep.notes || []), ...ep.sources.map((s) => s.citation), texts?.[ep.id] || ''].join(' ').toLowerCase();
  const passage = (t, term) => {
    const i = t.toLowerCase().indexOf(term);
    if (i < 0) return null;
    const a = Math.max(0, t.lastIndexOf(' ', i - 60) + 1), b = t.indexOf(' ', i + term.length + 80);
    return h('span', { class: 'search-hit' }, a ? '…' : '', t.slice(a, i), h('mark', {}, t.slice(i, i + term.length)),
      t.slice(i + term.length, b < 0 ? undefined : b), b < 0 ? '' : '…');
  };
  let sel = 0;
  const pick = (i) => {
    const items = [...list.children];
    if (!items.length) return;
    sel = (i + items.length) % items.length;
    items.forEach((x, k) => x.setAttribute('aria-selected', String(k === sel)));
    items[sel].scrollIntoView({ block: 'nearest' });
  };
  const open = (id) => { dlg.close(); go(id); };
  const run = () => {
    const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = terms.length ? eps.filter((ep) => terms.every((t) => hay(ep).includes(t))) : [];
    list.replaceChildren(...found.map((ep) => {
      const a = h('a', { class: 'search-result', href: hrefOf(ep.id), 'aria-selected': 'false' },
        h('span', { class: 'search-title' }, ep.title),
        h('span', { class: 'ep-meta' }, day(ep.date), ep.duration ? ` · ${clock(ep.duration)}` : null),
        passage(texts?.[ep.id] || '', terms[0]));
      a.addEventListener('click', (ev) => {
        if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        open(ep.id);
      });
      return a;
    }));
    $('search-count').textContent = !terms.length ? '' : texts instanceof Promise ? 'Loading transcripts…' : plural(found.length, 'episode');
    $('search-ask').hidden = !terms.length;
    if (terms.length) {
      const q = encodeURIComponent(ask(input.value.trim()));
      $('ask-claude').href = `https://claude.ai/new?q=${q}`;
      $('ask-chatgpt').href = `https://chatgpt.com/?q=${q}`;
    }
    pick(0);
  };
  const show = () => {
    if (dlg.open) return input.select();
    if (!texts) texts = fetch(base + 'search.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((x) => { texts = x; run(); });
    dlg.showModal();
    input.select();
  };
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  dlg.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') ev.stopPropagation(); // the dialog closes itself; don't also close the episode
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); pick(sel + (ev.key === 'ArrowDown' ? 1 : -1)); }
    else if (ev.key === 'Enter' && list.children[sel]) { ev.preventDefault(); list.children[sel].click(); }
  });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); }); // a click on the backdrop
  addEventListener('keydown', (ev) => {
    if (ev.key.toLowerCase() === 'k' && (ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey) { ev.preventDefault(); show(); }
  });
  $('search-open').addEventListener('click', show);
  if (!/Mac|iP/.test(navigator.platform)) $('search-open').querySelector('kbd').textContent = 'Ctrl';
  $('search-open').hidden = false;
}

/* What each topic means here, shown under its name when the list is filtered to it. */
const TOPIC_NOTES = {
  Agriculture: 'How food gets grown: fields, inputs, trials and the decisions farmers and the companies around them make.',
  AI: 'Models, agents and how to build with them; what they are good for and where they fail.',
  Biology: 'Life at the scale of cells and genes, the ground the rest stands on.',
  Ecology: 'How living things share a place, and what keeps a system alive.',
  Economics: 'Markets, money and incentives, and why things cost what they cost.',
  Microbiome: 'The microbes in soil and elsewhere, what we can read from their DNA and what we cannot.',
  Organisation: 'How teams and companies work: management, hiring, decisions, building one.',
  Philosophy: 'The older questions underneath the work: knowledge, mind, meaning.',
  Software: 'Writing, running and shipping code, and the tools for it.',
  Soil: 'The ground itself: its structure, chemistry and life, and how to measure it.',
  Statistics: 'Inference from noisy data: effects, uncertainty and how not to fool yourself.',
  Systems: 'Feedback, complexity and how parts become a whole.',
};

/* Topics: the episodes' tags as a filter in the sidebar; one at a time, pressing it again shows all. */
function topics(eps) {
  const intro = [$('intro-title').textContent, [...$('intro-text').childNodes]];
  const n = new Map();
  for (const ep of eps) for (const t of ep.tags || []) n.set(t, (n.get(t) || 0) + 1);
  if (!n.size) return;
  let on = null;
  const btns = [...n].sort((a, b) => a[0].localeCompare(b[0])).map(([t, k]) => {
    const b = h('button', { type: 'button', class: 'social-link tag-filter', 'aria-pressed': 'false' }, t, h('span', { class: 'tag-count' }, String(k)));
    b.addEventListener('click', () => {
      on = on === t ? null : t;
      for (const x of btns) x.setAttribute('aria-pressed', String(x === b && Boolean(on)));
      for (const ep of eps) rows.get(ep.id).hidden = Boolean(on) && !ep.tags?.includes(on);
      $('intro-title').textContent = on || intro[0];
      $('intro-text').replaceChildren(...(on ? [TOPIC_NOTES[on] || ''] : intro[1]));
      announce(on ? `${plural(k, 'episode')} on ${t}` : 'All episodes');
    });
    return b;
  });
  $('tags').append(...btns);
  $('tags').hidden = false;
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
    const listed = data.episodes.filter((ep) => !ep.unlisted);
    $('episodes').append(...listed.map(episode));
    search(listed);
    topics(listed);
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

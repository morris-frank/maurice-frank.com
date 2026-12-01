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
function player(audioInfo, duration, name, root) {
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
const files = (ep, withTranscriptPage = true) => h('p', { class: 'files' },
  playable(ep)
    ? fileButton(local(ep.audio.url), '#i-file-audio', 'Audio', `${ep.audio.url.split('.').pop()} · ${mb(ep.audio.size)}`, ep.title, true)
    : fileButton(local(ep.audio.url), '#i-file-pdf', 'PDF', mb(ep.audio.size), ep.title),
  ep.transcript && withTranscriptPage ? fileButton(transcriptHref(ep.id), '#i-file-text', 'Transcript', null, ep.title) : null,
  ep.transcript ? fileButton(local(ep.transcript.pdf), '#i-file-pdf', 'Transcript PDF', null, ep.title) : null);

/* One row per episode; the toggle (stretched over the row) discloses summary, sources, seek bar and files. */
function episode(ep) {
  const n = ep.sources.length;
  const panelId = `${ep.id}-detail`;
  const row = h('div', { class: 'ep-row' });
  const article = h('article', { class: 'ep', id: ep.id }, row);
  const p = playable(ep) ? player(ep.audio, ep.duration, ep.title, article) : null;
  const toggle = h('button', { type: 'button', class: 'ep-toggle', 'aria-expanded': 'false', 'aria-controls': panelId }, ep.title);
  const panel = h('div', { class: 'ep-panel', id: panelId, inert: '' }, h('div', { class: 'ep-panel-inner' },
    p ? h('div', { class: 'ep-seek' }, p.seek) : null,
    ep.summary.length ? h('div', { class: 'summary' }, ep.summary.map((x) => h('p', {}, x))) : null,
    n ? [h('p', { class: 'label' }, 'Sources'), h('ol', { class: 'sources' }, ep.sources.map((s) => h('li', {},
      h('span', {}, s.citation, s.url ? h('a', { href: s.url }, s.url.includes('zotero.org') ? 'Zotero' : 'link') : null))))] : null,
    files(ep)));
  row.append(
    h('time', { class: 'ep-date', datetime: ep.date.slice(0, 10) }, day(ep.date)),
    p ? p.btn : h('span', { class: 'ep-noplay' }),
    h('div', { class: 'ep-main' }, h('h2', {}, toggle),
      ep.notebook.title && ep.notebook.title !== ep.title ? h('p', { class: 'ep-notebook' }, ep.notebook.title) : null),
    h('span', { class: 'ep-detail' }, h('span', { class: 'ep-sources' }, plural(n, 'source')), p ? p.time : null),
    svgIcon('#i-chevron', 'ep-chevron'));
  article.append(panel);
  toggle.addEventListener('click', () => setOpen(article, toggle.getAttribute('aria-expanded') !== 'true'));
  return article;
}

function setOpen(article, open) {
  article.querySelector('.ep-toggle').setAttribute('aria-expanded', String(open));
  article.classList.toggle('is-open', open);
  article.querySelector('.ep-panel').inert = !open;
}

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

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

/* The root page's audio player; one plays at a time. */
let nowPlaying = null;
function player(audioInfo, duration, name) {
  const audio = h('audio', { preload: 'none', src: local(audioInfo.url) });
  const icon = (id, cls) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', id);
    svg.append(use);
    return svg;
  };
  const btn = h('button', { type: 'button', class: 'audio-player-play', 'aria-label': `Play ${name}` },
    icon('#i-play', 'audio-icon-play'), icon('#i-pause', 'audio-icon-pause'));
  const seek = h('input', { type: 'range', class: 'audio-player-seek', min: 0, max: 1000, value: 0, step: 1, 'aria-label': `Seek ${name}`, 'aria-valuetext': `0:00 of ${clock(duration)}` });
  const cur = h('span', {}, '0:00');
  const dur = h('span', {}, clock(duration));
  const time = h('span', { class: 'audio-player-time' }, cur, h('span', { class: 'audio-player-sep' }, '/'), dur);
  const el = h('div', { class: 'audio-player' }, audio, btn, seek, time);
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
    playing(true);
  });
  audio.addEventListener('waiting', () => pending(true));
  audio.addEventListener('playing', () => pending(false));
  audio.addEventListener('pause', () => { pending(false); playing(false); });
  audio.addEventListener('ended', () => { progress(0); audio.currentTime = 0; });
  audio.addEventListener('error', () => { pending(false); time.textContent = 'unavailable'; });
  audio.addEventListener('timeupdate', sync);
  audio.addEventListener('loadedmetadata', sync);
  return el;
}

function episode(ep) {
  const n = ep.sources.length;
  const links = [h('a', { href: local(ep.audio.url), download: '' },
    `Download ${ep.audio.url.split('.').pop()} · ${Math.round(ep.audio.size / 1e6)} MB`)];
  if (ep.transcript) {
    links.push(h('a', { href: transcriptHref(ep.id) }, 'Transcript'),
      h('a', { href: local(ep.transcript.pdf) }, 'PDF'));
  }
  return h('article', { class: 'episode', id: ep.id },
    h('p', { class: 'meta' }, h('time', { datetime: ep.date.slice(0, 10) }, day(ep.date)),
      ` · ${clock(ep.duration)} · ${plural(n, 'source')}`),
    h('h2', {}, ep.title),
    ep.notebook.title && ep.notebook.title !== ep.title ? h('p', { class: 'notebook' }, `Notebook: ${ep.notebook.title}`) : null,
    player(ep.audio, ep.duration, ep.title),
    ep.summary.length ? h('div', { class: 'summary' }, ep.summary.map((p) => h('p', {}, p))) : null,
    n ? [h('p', { class: 'label' }, 'Sources'), h('ol', { class: 'sources' }, ep.sources.map((s) => h('li', {},
      h('span', {}, s.citation, s.url ? h('a', { href: s.url }, s.url.includes('zotero.org') ? 'Zotero' : 'link') : null))))] : null,
    h('p', { class: 'links' }, links));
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
      : `${data.disclaimer} ${data.note}`;
    if (!document.getElementById('turns')) {
      document.getElementById('totals').textContent = `${plural(data.count, 'episode')} · ${hours(data.duration)}`;
      document.getElementById('episodes').append(...data.episodes.map(episode));
      status.hidden = true;
      if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
      return;
    }
    const id = (params.get('e') || '').replace(/\.html$/, '');
    const ep = data.episodes.find((e) => e.id === id);
    if (!ep?.transcript) throw new Error('no transcript for this episode');
    document.title = `${ep.title} · transcript`;
    document.getElementById('title').textContent = ep.title;
    document.getElementById('back').href = `./${params.has('data') ? `?data=${encodeURIComponent(base)}` : ''}#${ep.id}`;
    document.getElementById('note').append(' ', h('a', { href: local(ep.transcript.pdf) }, 'PDF'));
    document.getElementById('player').append(player(ep.audio, ep.duration, ep.title));
    const t = await json(local(ep.transcript.json));
    document.getElementById('turns').append(...t.turns.map((x) =>
      h('div', { class: 'turn' }, h('span', { class: 'who' }, x.speaker), h('p', {}, x.text))));
    status.hidden = true;
  } catch (err) {
    status.textContent = `Could not load: ${err.message}`;
  }
}

main();

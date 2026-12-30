'use strict';
/* Pi Player web client. Plain JS, no build step. Add ?mock=1 to run against the in-browser fake API (mock.js). */

const qs = new URLSearchParams(location.search);
const MOCK = qs.has('mock');
if (qs.get('token')) { try { localStorage.setItem('pp_token', qs.get('token')); } catch {} }
const TOKEN = (() => { try { return localStorage.getItem('pp_token'); } catch { return null; } })();

async function api(method, path, body) {
  if (MOCK) return window.mockApi(method, path, body);
  const r = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await r.json(); } catch {}
  if (!r.ok) {
    const d = data && (data.error || data.detail);
    throw new Error((Array.isArray(d) ? d.map((x) => x.msg).join('; ') : d) || r.statusText);
  }
  return data;
}

/* ---- helpers ------------------------------------------------------------------------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s) => {
  if (s == null || isNaN(s)) return '–:––';
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
// "5 min ago" from the server's UTC timestamp (SQLite: YYYY-MM-DD HH:MM:SS).
const ago = (utc) => {
  const s = (Date.now() - new Date(String(utc).replace(' ', 'T') + 'Z')) / 1000;
  if (isNaN(s)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
function parseTime(str) {
  const p = String(str).trim().split(':');
  if (!p.length || p.length > 3 || p.some((x) => !/^\d+(\.\d+)?$/.test(x))) return NaN;
  return p.reduce((acc, x) => acc * 60 + parseFloat(x), 0);
}
const hue = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

const P = {
  play: 'M8 5v14l11-7z', pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z', stop: 'M6 6h12v12H6z',
  next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
  star: 'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z',
  starf: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  queue: 'M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z',
  repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
  moon: 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z',
  speaker: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z',
  tv: 'M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z',
  jack: 'M12 1a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h3c1.66 0 3-1.34 3-3v-7a9 9 0 0 0-9-9z',
  bluetooth: 'M17.71 7.71L12 2h-1v7.59L6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 11 14.41V22h1l5.71-5.71-4.3-4.29 4.3-4.29zM13 5.83l1.88 1.88L13 9.59V5.83zm1.88 10.46L13 18.17v-3.76l1.88 1.88z',
  tag: 'M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  x: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  minus: 'M19 13H5v-2h14v2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z', up: 'M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z',
  more: 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  muted: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z',
  vol: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
};
const ic = (n, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const spkIcon = (type) => ({ bluetooth: 'bluetooth', hdmi: 'tv', wired: 'jack' }[type] || 'speaker');

let toastTimer;
function toast(msg, isErr) {
  const el = $('#toast');
  el.textContent = msg; el.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = ''), isErr ? 4000 : 2200);
}
// A "no such ..." error means this page is showing something that was deleted elsewhere (another device): reload the lists.
async function run(fn) {
  try { return await fn(); }
  catch (e) { toast(e.message || String(e), true); if (/no such|unknown/i.test(e.message || "")) refreshLists(); }
}
async function refreshLists() {
  try {
    await Promise.all([loadFavs(), loadPlaylists(), loadClips(), loadSchedules(), loadHistory(), loadFiles()]);
    if (S.tab !== "search" && S.tab !== "help") renderMain();
  } catch {}
}

/* ---- state --------------------------------------------------------------------------- */
const T = {}; // track metadata by id, filled as tracks are rendered
const S = {
  tab: 'search', libTab: 'tracks', np: null, npAt: 0, loading: null, tags: {},
  results: null, clips: [], clipsStale: true, history: [], files: [], fileDays: 7, favs: [], favMap: new Map(), playlists: [], schedules: [], speakers: [],
  choiceId: null, drag: null, npOpen: false, speakerPending: null,
};
const curTrack = () => (S.np && S.np.state !== 'idle' ? S.np.track : null);
const curPos = () => {
  const n = S.np; if (!n || n.state === 'idle' || n.position == null) return 0;
  const p = n.position + (n.state === 'playing' ? (performance.now() - S.npAt) / 1000 : 0);
  return Math.min(p, n.duration || p);
};

async function poll() {
  try {
    const prev = curTrack();
    S.np = await api('GET', '/now-playing'); S.npAt = performance.now();
    const cur = curTrack();
    if (cur && (!prev || prev.id !== cur.id)) { T[cur.id] = { ...T[cur.id], ...cur }; loadTags(cur.id); refreshHistory(); }
  } catch (e) { /* offline; keep last state */ }
  update();
}
// A new track started: it is now at the top of the history.
function refreshHistory() {
  Promise.all([loadHistory(), loadFiles()]).then(() => { if (S.tab === 'library' && ['recent', 'files'].includes(S.libTab)) renderMain(); }).catch(() => {});
}
async function loadFavs() { const d = await api('GET', '/favorites'); S.favs = d.favorites; S.favMap = new Map(S.favs.map((f) => [f.id, f])); S.favs.forEach((f) => (T[f.id] = { ...T[f.id], ...f })); }
async function loadPlaylists() { S.playlists = (await api('GET', '/playlists')).playlists; }
async function loadClips() {
  S.clips = (await api('GET', '/clips')).clips; S.clipsStale = false;
  S.clips.forEach((c) => (T[c.id] = { ...T[c.id], id: c.id, title: c.title, channel: c.channel, duration: c.duration, thumbnail: c.thumbnail }));
}
async function loadHistory() {
  S.history = (await api('GET', '/history')).history;
  S.history.forEach((t) => (T[t.id] = { ...T[t.id], ...t }));
}
async function loadFiles() {
  const d = await api('GET', '/files'); S.files = d.files; S.fileDays = d.days;
  S.files.forEach((t) => (T[t.id] = { ...T[t.id], ...t }));
}
async function loadSchedules() { S.schedules = (await api('GET', '/schedules')).schedules; }
async function loadSpeakers() { S.speakers = (await api('GET', '/speakers')).speakers; }
async function loadTags(id) { try { S.tags[id] = (await api('GET', `/tracks/${encodeURIComponent(id)}/tags`)).tags; update(true); } catch {} }

/* ---- rendering: main ----------------------------------------------------------------- */
const artHtml = (t, cls = '') =>
  `<div class="art ${cls}" style="--h:${hue(t.id)}">${t.thumbnail ? `<img src="${esc(t.thumbnail)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;

const untilDeleted = (at) => {
  const h = (at - Date.now() / 1000) / 3600;
  return h < 1 ? 'deleted soon' : h < 48 ? `deleted in ${Math.floor(h)} h` : `deleted in ${Math.floor(h / 24)} days`;
};
function trackRow(t, ctx) {
  T[t.id] = { ...T[t.id], ...t };
  const cur = curTrack();
  const isCur = cur && cur.id === t.id;
  const fav = S.favMap.get(t.id);
  const resume = ctx === 'fav' && fav && fav.saved_position > 5 ? ` · resume at ${fmt(fav.saved_position)}` : '';
  const when = ctx === 'recent' && t.played_at ? ` · ${ago(t.played_at)}` : '';
  const left = ctx === 'file' ? ` · ${untilDeleted(t.expires_at)}` : '';
  const choice = ctx === 'fav' && S.choiceId === t.id && fav && fav.saved_position > 5
    ? `<div class="choice"><button class="btn primary sm" data-a="resume" data-id="${esc(t.id)}">Resume at ${fmt(fav.saved_position)}</button>
       <button class="btn sm" data-a="restart" data-id="${esc(t.id)}">Start over</button></div>` : '';
  return `<div class="row${isCur ? ' current' : ''}" data-id="${esc(t.id)}" data-ctx="${ctx}" style="--h:${hue(t.id)}">
    ${artHtml(t)}<div class="meta"><div class="t">${esc(t.title)}</div>
    <div class="s">${esc(t.channel)}${t.duration ? ' · ' + fmt(t.duration) : ''}${resume}${when}${left}</div></div>
    <button class="iconbtn sm ${fav ? 'on' : ''}" data-star="${esc(t.id)}" aria-label="${fav ? 'Remove favorite' : 'Add favorite'}">${ic(fav ? 'starf' : 'star')}</button></div>${choice}`;
}

function renderMain() {
  const m = $('#main');
  if (S.tab === 'search') {
    const r = S.results;
    if (S.searching) m.innerHTML = `<div class="empty"><div class="spin" style="margin:0 auto 12px"></div>Searching…</div>`;
    else if (!r) m.innerHTML = `<div class="empty">Search YouTube, or paste a video or playlist link.</div>`;
    else if (!r.results.length) m.innerHTML = `<div class="empty">No results.</div>`;
    else m.innerHTML = (r.kind === 'playlist'
      ? `<div class="banner"><div><b>${esc(r.title)}</b><small>Playlist · ${r.results.length} tracks</small></div>
         <button class="btn primary sm" data-a="import">Import</button></div>` : '') + r.results.map((t) => trackRow(t, 'search')).join('');
  } else if (S.tab === 'library') {
    const seg = `<div class="seg"><button data-lib="tracks" class="${S.libTab === 'tracks' ? 'on' : ''}">Tracks</button><button data-lib="clips" class="${S.libTab === 'clips' ? 'on' : ''}">Clips</button><button data-lib="playlists" class="${S.libTab === 'playlists' ? 'on' : ''}">Playlists</button><button data-lib="recent" class="${S.libTab === 'recent' ? 'on' : ''}">Recent</button><button data-lib="files" class="${S.libTab === 'files' ? 'on' : ''}">Files</button></div>`;
    if (S.libTab === 'tracks') {
      m.innerHTML = seg + (S.favs.length ? S.favs.map((t) => trackRow(t, 'fav')).join('') : `<div class="empty">Star a track to keep it here.<br>Long-press any track for more options.</div>`);
    } else if (S.libTab === 'clips') {
      m.innerHTML = seg + (S.clips.length ? S.clips.map(clipRow).join('')
        : `<div class="empty">Clips are portions of a track.<br>Add a tag with an end time (Tags → End) to make one.</div>`);
    } else if (S.libTab === 'recent') {
      m.innerHTML = seg + (S.history.length
        ? `<button class="btn sm" data-a="clearhistory" style="margin:2px 0 10px">Clear history</button>` + S.history.map((t) => trackRow(t, 'recent')).join('')
        : `<div class="empty">Tracks you play show up here, newest first.<br>Each track is listed once.</div>`);
    } else if (S.libTab === 'files') {
      m.innerHTML = seg + (S.files.length
        ? S.files.map((t) => trackRow(t, 'file')).join('') + `<div class="empty">Files are deleted ${S.fileDays} days after they arrive.</div>`
        : `<div class="empty">Audio files you send from your phone show up here.<br><button class="btn sm" data-goto="help" style="margin-top:12px">How to send from iPhone</button></div>`);
    } else {
      m.innerHTML = seg + `<button class="btn sm" data-a="newplaylist" style="margin:2px 0 10px">${ic('plus', 18)}&nbsp;New playlist</button>` +
        (S.playlists.length ? S.playlists.map((p) => `<div class="row" data-pl="${p.id}"><div class="art" style="--h:${hue('pl' + p.id)}"></div>
          <div class="meta"><div class="t">${esc(p.name)}</div><div class="s">${p.track_count} track${p.track_count === 1 ? '' : 's'}</div></div>
          <button class="iconbtn sm" data-a="plmenu" data-pl="${p.id}" aria-label="Playlist options">${ic('more')}</button></div>`).join('')
          : `<div class="empty">No playlists yet. Save the queue as a playlist, or paste a YouTube playlist link.</div>`);
    }
  } else if (S.tab === 'help') {
    m.innerHTML = renderHelp();
  } else {
    m.innerHTML = `<button class="btn primary sm" data-a="newsched" style="margin:2px 0 12px">${ic('plus', 18)}&nbsp;New schedule</button>` +
      (S.schedules.length ? [...S.schedules].sort((a, b) => a.time.localeCompare(b.time)).map(schedRow).join('') : `<div class="empty">Schedules play things automatically, like the news at 7:30 on weekdays.</div>`);
  }
}

// A clip is a tag with an end time, plus its track's metadata (`id` is the track id, `tag_id` the tag).
const clipTrack = (c) => ({ id: c.id, title: c.title, channel: c.channel, duration: c.duration, thumbnail: c.thumbnail, start: c.start, end: c.end });
function clipRow(c) {
  return `<div class="row" data-clip="${c.tag_id}" style="--h:${hue(c.id)}">${artHtml(c)}
    <div class="meta"><div class="t">${esc(c.description || c.title)}</div>
    <div class="s">${c.description ? esc(c.title) + ' · ' : ''}${rangeLabel(c.start, c.end)} · ${fmt(c.end - c.start)}</div></div>
    <button class="iconbtn sm" data-a="clipmenu" data-clip="${c.tag_id}" aria-label="Clip options">${ic('more')}</button></div>`;
}
function clipMenu(c) {
  const playing = () => playFrom(clipTrack(c), c.start, c.end);
  menuSheet(`${artHtml(c)}<div class="meta"><div class="t">${esc(c.description || c.title)}</div><div class="s">${esc(c.title)} · ${rangeLabel(c.start, c.end)}</div></div>`, [
    { icon: 'play', label: 'Play clip', fn: playing },
    { icon: 'next', label: 'Play next', fn: () => queueAdd(clipTrack(c), true) },
    { icon: 'queue', label: 'Add to queue', fn: () => queueAdd(clipTrack(c), false) },
    { icon: 'list', label: 'Add to playlist…', fn: () => addToPlaylistSheet(clipTrack(c)) },
    { icon: 'tag', label: 'Edit tags for this track…', fn: () => tagsSheet(c) },
    { icon: 'x', label: 'Delete clip', danger: true, fn: async () => {
      if (await confirmSheet('Delete this clip?')) run(async () => { await api('DELETE', `/tags/${c.tag_id}`); await loadClips(); renderMain(); }); } },
  ]);
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS = [0, 1, 2, 3, 4], WEEKEND = [5, 6], EVERYDAY = [0, 1, 2, 3, 4, 5, 6];
function daysLabel(d) {
  const s = [...d].sort().join();
  return s === EVERYDAY.join() ? 'Every day' : s === WEEKDAYS.join() ? 'Weekdays' : s === WEEKEND.join() ? 'Weekends' : [...d].sort().map((i) => DAYS[i]).join(' ');
}
const destName = (id) => (S.speakers.find((s) => s.id === id) || {}).name;
const trackTitle = (id) => ((T[id] || {}).title) || 'Track';
// What an item is, e.g. "🔍 morning news", and what it does with its track, e.g. "clip 0:10–0:25" or "from 0:30".
function itemLabel(it) {
  if (it.type === 'search') return `🔍 ${it.searchQuery}`;
  if (it.type === 'playlist') return '☰ ' + ((S.playlists.find((p) => String(p.id) === String(it.targetId)) || {}).name || 'Playlist');
  return (it.end != null ? '✂ ' : '★ ') + trackTitle(it.targetId);
}
function itemSub(it) {
  const range = it.end != null ? `clip ${fmt(it.start || 0)}–${fmt(it.end)}` : it.start ? `starts at ${fmt(it.start)}` : '';
  if (it.type === 'search') return ['searched fresh each run, top result', range].filter(Boolean).join(' · ');
  if (it.type === 'playlist') return 'all tracks, in order';
  return range || 'whole track';
}
function endTime(time, mins) {
  const [h, m] = String(time || '0:0').split(':').map(Number);
  const t = (h || 0) * 60 + (m || 0) + (mins || 0), next = t >= 1440, x = t % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}${next ? ' (+1 day)' : ''}`;
}
// Uses this device's clock and days; the Pi's own clock is what actually fires the schedule.
function nextRunText(s) {
  if (!s.enabled) return 'Off';
  const now = new Date(), [h, m] = s.time.split(':').map(Number);
  for (let add = 0; add < 8; add++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m, 0);
    const wd = (d.getDay() + 6) % 7;
    if (d <= now || !s.days.includes(wd)) continue;
    return `Next: ${add === 0 ? 'Today' : add === 1 ? 'Tomorrow' : DAYS[wd]} ${s.time}`;
  }
  return 'No day selected';
}
function schedRow(s) {
  const chips = s.items.slice(0, 3).map((it) => `<span class="ichip">${esc(itemLabel(it))}</span>`).join('') +
    (s.items.length > 3 ? `<span class="ichip">+${s.items.length - 3}</span>` : '');
  return `<div class="sched${s.enabled ? '' : ' off'}" data-sch="${s.id}">
    <div class="timecol"><div class="time">${esc(s.time)}</div><div class="until">to ${esc(endTime(s.time, s.duration_min))}</div></div>
    <div class="meta"><div class="ttl">${esc(s.name || 'Schedule')}</div>
      <div class="s">${daysLabel(s.days)} · ${s.duration_min} min${s.volume != null ? " · vol " + s.volume + "%" : ""}${destName(s.destination_id) ? ' · ' + esc(destName(s.destination_id)) : ''}</div>
      <div class="s nxt">${esc(nextRunText(s))}</div>
      <div class="ichips">${chips}</div></div>
    <button class="switch${s.enabled ? ' on' : ''}" data-a="schtoggle" data-sch="${s.id}" role="switch" aria-checked="${s.enabled}" aria-label="Enabled"></button></div>`;
}

/* ---- rendering: mini player + now playing -------------------------------------------- */
let miniSig = '', npSig = '';
function renderMini() {
  const cur = curTrack(), loading = S.loading ? T[S.loading] : null;
  const t = loading || cur;
  const qn = S.np ? S.np.queue_length : 0;
  const idleQueue = !t && qn > 0; // tracks are queued but nothing is playing: still give the queue a home
  const mini = $('#mini');
  mini.hidden = (!t && !idleQueue) || S.npOpen;
  if (!t && !idleQueue) { miniSig = ''; return; }
  const playing = S.np && S.np.state === 'playing';
  const sig = [t ? t.id : 'queue', !!loading, playing, qn].join('|');
  mini.style.setProperty('--h', t ? hue(t.id) : 265);
  if (sig === miniSig) return;
  miniSig = sig;
  if (idleQueue) {
    mini.innerHTML = `<div class="card" data-a="queue" style="--h:265"><div class="art qart" style="--h:265">${ic('queue', 26)}</div>
      <div class="meta"><div class="t">Up next · ${qn} track${qn === 1 ? '' : 's'}</div><div class="s">Tap to see or edit the queue</div></div>
      <button class="iconbtn" data-a="playqueue" aria-label="Play the queue">${ic('play', 28)}</button></div>`;
    return;
  }
  mini.innerHTML = `<div class="card" data-a="opennp" style="--h:${hue(t.id)}">${artHtml(t)}
    <div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${loading ? 'Loading…' : esc(t.channel)}</div></div>
    <button class="iconbtn" data-a="queue" aria-label="Queue (${qn})">${ic('queue', 24)}${qn ? `<span class="badge">${qn}</span>` : ''}</button>
    ${loading ? '<div class="iconbtn"><div class="spin"></div></div>'
      : `<button class="iconbtn" data-a="toggle" aria-label="${playing ? 'Pause' : 'Play'}">${ic(playing ? 'pause' : 'play', 28)}</button>`}
    <div class="bar" id="miniBar"></div></div>`;
}

function renderNP() {
  const el = $('#np'), t = curTrack();
  if (!t) { if (S.npOpen) closeNP(); return; }
  const n = S.np, playing = n.state === 'playing';
  el.classList.toggle('playing', playing);
  el.style.setProperty('--h', hue(t.id));
  const tags = S.tags[t.id] || [];
  const fav = S.favMap.has(t.id);
  const spk = S.speakers.find((s) => s.id === n.speaker);
  const sig = [t.id, n.state, n.repeat, n.queue_length, n.muted, n.speaker, fav, tags.map((x) => x.id).join(), !!n.sleep_remaining, spk && spk.name, n.clip && n.clip.start + '-' + n.clip.end].join('|');
  if (sig === npSig) return;
  npSig = sig;
  const bgimg = t.thumbnail ? `style="background-image:url('${esc(t.thumbnail)}')"` : 'hidden';
  $('#npBgImg').outerHTML = `<div class="bgimg" id="npBgImg" ${bgimg}></div>`;
  $('#npWrap').innerHTML = `
    <div class="top"><button class="iconbtn" data-a="closenp" aria-label="Close">${ic('down', 30)}</button>
      <span class="lbl">Now playing</span>
      <button class="iconbtn" data-a="speakers" aria-label="Output">${ic(spkIcon(spk && spk.type))}</button></div>
    <div class="bigart">${t.thumbnail ? `<img src="${esc(t.thumbnail)}" alt="" onerror="this.remove()">` : ''}</div>
    <div class="titlerow"><div class="tt"><div class="title">${esc(t.title)}</div><div class="chan">${esc(t.channel)}</div></div>
      <button class="iconbtn ${fav ? 'on' : ''}" data-star="${esc(t.id)}" aria-label="Favorite">${ic(fav ? 'starf' : 'star', 26)}</button></div>
    ${n.clip ? `<div class="clipnote"><span>Clip <b>${fmt(n.clip.start)}–${fmt(n.clip.end)}</b></span><button class="btn sm" data-a="fulltrack">Play full track</button></div>` : ''}
    ${tags.length ? `<div class="tagrow">${tags.map((g) => `<button class="tagchip" data-a="gotag" data-pos="${g.position}"${g.end_position != null ? ` data-end="${g.end_position}"` : ''}><b>${rangeLabel(g.position, g.end_position)}</b>${esc(g.description)}</button>`).join('')}</div>` : ''}
    <div class="scrub"><div class="track" id="scrub"><div class="fill" id="fill"></div>
      ${tags.map((g) => scrubMark(g.position, g.end_position, n.duration || t.duration || 1, false)).join('')}
      ${n.clip ? scrubMark(n.clip.start, n.clip.end, n.duration || t.duration || 1, true) : ''}
      <div class="knob" id="knob"></div></div>
      <div class="times"><span id="tcur">0:00</span><span id="tdur">${fmt(n.duration || t.duration)}</span></div></div>
    <div class="transport">
      <button class="iconbtn" data-a="stop" aria-label="Stop">${ic('stop', 26)}</button>
      <button class="iconbtn txt10" data-a="seekrel" data-d="-10" aria-label="Back 10 seconds">−10</button>
      <button class="iconbtn play" data-a="toggle" aria-label="${playing ? 'Pause' : 'Play'}">${ic(playing ? 'pause' : 'play', 38)}</button>
      <button class="iconbtn txt10" data-a="seekrel" data-d="10" aria-label="Forward 10 seconds">+10</button>
      <button class="iconbtn" data-a="next" aria-label="Next">${ic('next', 26)}</button></div>
    <div class="tools">
      <button class="iconbtn ${n.repeat !== 'off' ? 'on' : ''}" data-a="repeat" aria-label="Repeat">${ic('repeat')}<span class="sub">${n.repeat === 'one' ? 'one' : n.repeat === 'queue' ? 'queue' : ''}</span></button>
      <button class="iconbtn" data-a="queue" aria-label="Queue">${ic('queue')}${n.queue_length ? `<span class="badge">${n.queue_length}</span>` : ''}</button>
      <button class="iconbtn" data-a="tags" aria-label="Tags">${ic('tag')}${tags.length ? `<span class="badge">${tags.length}</span>` : ''}</button>
      <button class="iconbtn ${n.sleep_remaining ? 'on' : ''}" data-a="sleep" aria-label="Sleep timer">${ic('moon')}<span class="sub" id="sleepSub"></span></button>
      <button class="iconbtn" data-a="speakers" aria-label="Output">${ic('speaker')}</button></div>
    <div class="vol"><button class="iconbtn sm" data-a="mute" aria-label="Mute">${ic(n.muted ? 'muted' : 'vol', 22)}</button>
      <input type="range" id="volume" min="0" max="100" value="${n.volume}" aria-label="Volume"></div>`;
  tickProgress(true);
}

const clipSuffix = (t) => (t.end != null ? ` · clip ${rangeLabel(t.start || 0, t.end)}` : '');
const rangeLabel = (a, b) => (b != null ? `${fmt(a)}–${fmt(b)}` : fmt(a));
// A point tag is a thin tick on the progress bar; a range tag or the playing clip is a wider band.
function scrubMark(a, b, dur, isClip) {
  const pct = (x) => Math.min(100, Math.max(0, (x / dur) * 100));
  if (b == null) return `<div class="tick" style="left:${pct(a)}%"></div>`;
  return `<div class="band${isClip ? ' clip' : ''}" style="left:${pct(a)}%;width:${Math.max(0.8, pct(b) - pct(a))}%"></div>`;
}

function tickProgress(force) {
  const n = S.np, t = curTrack();
  if (!t) return;
  const dur = n.duration || t.duration || 0;
  const frac = S.drag != null ? S.drag : dur ? Math.min(1, curPos() / dur) : 0;
  const pct = (frac * 100).toFixed(2) + '%';
  const mb = $('#miniBar'); if (mb) mb.style.width = pct;
  if (S.npOpen) {
    const f = $('#fill'), k = $('#knob'); if (!f) return;
    f.style.width = pct; k.style.left = pct;
    $('#tcur').textContent = fmt(frac * dur);
    const sub = $('#sleepSub'); if (sub) sub.textContent = n.sleep_remaining ? Math.ceil(Math.max(0, n.sleep_remaining - (performance.now() - S.npAt) / 1000) / 60) + 'm' : '';
    const v = $('#volume'); if (v && document.activeElement !== v && force !== 'skipvol') v.value = n.volume;
  }
}

let mainSig = '';
function update(forceNP) {
  const cur = curTrack();
  const ms = [S.tab, cur && cur.id, S.np && S.np.state].join('|');
  if (ms !== mainSig) { mainSig = ms; if (S.tab === 'search' || S.tab === 'library') renderMain(); }
  renderMini();
  if (S.npOpen) { if (forceNP) npSig = ''; renderNP(); }
  const spk = S.speakers.find((s) => S.np && s.id === S.np.speaker);
  $('#speakerLbl').textContent = spk ? spk.name : 'Output';
  $('#speakerChip svg').innerHTML = `<path d="${P[spkIcon(spk && spk.type)]}"/>`;
  syncVolUI();
  tickProgress();
}
function refreshAll() { mainSig = ''; npSig = ''; miniSig = ''; update(); }

/* ---- navigation ---------------------------------------------------------------------- */
function setTab(tab) {
  S.tab = tab; S.choiceId = null;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#searchbox').hidden = tab !== 'search';
  $('#pageTitle').hidden = tab === 'search';
  $('#pageTitle').textContent = { library: 'Favorites', schedules: 'Schedules', help: 'Help' }[tab] || '';
  window.scrollTo(0, 0);
  mainSig = ''; update(); renderMain();
  if (tab === 'library') run(async () => { await Promise.all([loadFavs(), loadPlaylists(), loadClips()]); renderMain(); });
  if (tab === 'schedules') run(async () => { await Promise.all([loadSchedules(), loadPlaylists(), loadSpeakers(), loadFavs(), loadClips()]); renderMain(); });
}
function openNP() { if (!curTrack()) return; S.npOpen = true; $('#np').classList.add('open'); $('#mini').hidden = true; npSig = ''; renderNP(); tickProgress(); }
function closeNP() { S.npOpen = false; $('#np').classList.remove('open'); miniSig = ''; update(); }

/* ---- actions ------------------------------------------------------------------------- */
const enc = encodeURIComponent;
async function playTrack(t, start = 0, end = null) {
  const { start: _s, end: _e, ...meta } = t; // a clip's range must not leak into the shared track record
  T[t.id] = { ...T[t.id], ...meta };
  S.loading = t.id; update();
  try { await api('POST', `/play/${enc(t.id)}?start=${Math.floor(start)}${end != null ? `&end=${Math.ceil(end)}` : ''}`); await poll(); }
  catch (e) { toast(e.message, true); }
  finally { S.loading = null; refreshAll(); }
}
async function toggleFav(t) {
  if (!t) return;
  await run(async () => {
    if (S.favMap.has(t.id)) await api('DELETE', `/favorites/${enc(t.id)}`);
    else await api('PUT', `/favorites/${enc(t.id)}`, { track: slim(t) });
    await loadFavs(); refreshAll();
    if (S.tab === 'library') renderMain();
  });
}
const slim = (t) => ({ id: t.id, title: t.title || '', channel: t.channel || '', duration: t.duration ?? null, thumbnail: t.thumbnail ?? null, start: t.start ?? null, end: t.end ?? null });

async function transport(a, d) {
  await run(async () => {
    if (a === 'toggle') { const playing = S.np && S.np.state === 'playing'; await api('POST', playing ? '/pause' : '/resume'); }
    else if (a === 'stop') await api('POST', '/stop');
    else if (a === 'next') await api('POST', '/next');
    else if (a === 'seekrel') await api('POST', `/seek-relative/${d}`);
    else if (a === 'repeat') { const next = { off: 'one', one: 'queue', queue: 'off' }[S.np.repeat]; await api('POST', '/repeat', { mode: next }); toast('Repeat: ' + next); }
    else if (a === 'mute') await api('POST', '/mute', {});
    await poll();
  });
}

function rowTap(id, ctx) {
  const t = T[id]; if (!t) return;
  if (ctx === 'fav') {
    const f = S.favMap.get(id);
    if (f && f.saved_position > 5) { S.choiceId = S.choiceId === id ? null : id; renderMain(); return; }
  }
  playTrack(t);
}

/* ---- sheets -------------------------------------------------------------------------- */
const sheetRoot = $('#sheetRoot');
function openSheet(html, mount) {
  sheetRoot.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  sheetRoot.classList.add('open');
  $('.scrim', sheetRoot).onclick = closeSheet;
  const sh = $('.sheet', sheetRoot);
  if (mount) mount(sh);
  return sh;
}
function closeSheet() { sheetRoot.classList.remove('open'); sheetRoot.innerHTML = ''; }
function delegate(el, sel, fn) { el.addEventListener('click', (e) => { const t = e.target.closest(sel); if (t && el.contains(t)) fn(t, e); }); }

function promptSheet(title, label, value = '', okText = 'Save') {
  return new Promise((res) => {
    openSheet(`<h3>${esc(title)}</h3><input class="field" id="pv" value="${esc(value)}" placeholder="${esc(label)}" maxlength="120" autocomplete="off">
      <div class="btnrow"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">${esc(okText)}</button></div>`, (sh) => {
      const i = $('#pv', sh); i.focus(); i.select();
      const done = (v) => { closeSheet(); res(v); };
      $('[data-x=cancel]', sh).onclick = () => done(null);
      $('[data-x=ok]', sh).onclick = () => done(i.value.trim() || null);
      i.onkeydown = (e) => { if (e.key === 'Enter') done(i.value.trim() || null); };
      $('.scrim', sheetRoot).onclick = () => done(null);
    });
  });
}
function confirmSheet(title, okText = 'Delete') {
  return new Promise((res) => {
    openSheet(`<h3>${esc(title)}</h3><div class="btnrow split"><button class="btn" data-x="cancel">Cancel</button><button class="btn danger" data-x="ok">${esc(okText)}</button></div>`, (sh) => {
      $('[data-x=cancel]', sh).onclick = () => { closeSheet(); res(false); };
      $('[data-x=ok]', sh).onclick = () => { closeSheet(); res(true); };
      $('.scrim', sheetRoot).onclick = () => { closeSheet(); res(false); };
    });
  });
}
function menuSheet(headerHtml, items) {
  openSheet(`${headerHtml ? `<div class="hdr">${headerHtml}</div>` : ''}${items.map((it, i) =>
    `<button class="menuitem${it.danger ? ' danger' : ''}${it.on ? ' on' : ''}" data-i="${i}">${it.icon ? ic(it.icon, 22) : ''}<span class="grow">${esc(it.label)}</span>${it.note ? `<small>${esc(it.note)}</small>` : ''}</button>`).join('')}`,
  (sh) => delegate(sh, '.menuitem', (b) => { const it = items[+b.dataset.i]; closeSheet(); it.fn && it.fn(); }));
}
const trackHeader = (t) => `${artHtml(t)}<div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.channel)}${clipSuffix(t)}</div></div>`;

function trackMenu(t, ctx) {
  const fav = S.favMap.has(t.id);
  menuSheet(trackHeader(t), [
    { icon: 'play', label: 'Play now', fn: () => playTrack(t) },
    { icon: 'next', label: 'Play next', fn: () => queueAdd(t, true) },
    { icon: 'queue', label: 'Add to queue', fn: () => queueAdd(t, false) },
    { icon: 'list', label: 'Add to playlist…', fn: () => addToPlaylistSheet(t) },
    { icon: 'tag', label: 'Tags…', fn: () => tagsSheet(t) },
    { icon: fav ? 'starf' : 'star', label: fav ? 'Remove favorite' : 'Add favorite', danger: fav && ctx === 'fav', fn: () => toggleFav(t) },
    ...(t.id.startsWith('file_') ? [{ icon: 'x', label: 'Delete file', danger: true, fn: async () => {
      if (await confirmSheet(`Delete “${t.title}”?`)) run(async () => { await api('DELETE', `/files/${enc(t.id)}`); await refreshLists(); await poll(); });
    } }] : []),
  ]);
}
const queueAdd = (t, next) => run(async () => { await api('POST', '/queue', { track: slim(t), next }); toast(next ? 'Playing next' : 'Added to queue'); await poll(); });

async function addToPlaylistSheet(t) {
  await run(loadPlaylists);
  menuSheet(trackHeader(t), [
    ...S.playlists.map((p) => ({ icon: 'list', label: p.name, note: `${p.track_count}`, fn: () => run(async () => { await api('POST', `/playlists/${p.id}/tracks`, slim(t)); toast('Added to ' + p.name); await loadPlaylists(); }) })),
    { icon: 'plus', label: 'New playlist…', fn: async () => { const name = await promptSheet('New playlist', 'Name'); if (name) run(async () => { await api('POST', '/playlists', { name, tracks: [slim(t)] }); toast('Created ' + name); await loadPlaylists(); }); } },
  ]);
}

/* tags and clips ----------------------------------------------------------------------- */
// A tag is a bookmark (start only) or, with an end time, a clip: a portion that plays start→end.
async function tagsSheet(t) {
  await run(async () => { S.tags[t.id] = (await api('GET', `/tracks/${enc(t.id)}/tags`)).tags; });
  const isCur = () => curTrack() && curTrack().id === t.id;
  const draw = (keep = {}) => {
    const tags = S.tags[t.id] || [];
    const sh = openSheet(`<div class="hdr">${trackHeader(t)}</div>
      ${tags.length ? tags.map((g) => `<div class="qrow"><div class="meta" data-go="${g.position}" ${g.end_position != null ? `data-end="${g.end_position}"` : ''} style="cursor:pointer"><div class="t"><span style="color:var(--accent)">${rangeLabel(g.position, g.end_position)}</span>&nbsp; ${esc(g.description)}</div>${g.end_position != null ? `<div class="s">Clip · ${fmt(g.end_position - g.position)} long</div>` : ''}</div>
        <button class="iconbtn sm" data-del="${g.id}" aria-label="Delete">${ic('x', 20)}</button></div>`).join('') : '<div class="sub" style="margin:8px 0">No tags yet.</div>'}
      <label class="lbl" for="tgt">Start (m:ss)</label>
      <div class="inrow"><input class="field" id="tgt" inputmode="text" placeholder="1:23" value="${esc(keep.start ?? (isCur() ? fmt(curPos()) : ''))}" autocomplete="off">${isCur() ? '<button class="btn sm" data-now="tgt">Now</button>' : ''}</div>
      <label class="lbl" for="tge">End (optional — makes it a clip that plays only this portion)</label>
      <div class="inrow"><input class="field" id="tge" inputmode="text" placeholder="2:30" value="${esc(keep.end ?? '')}" autocomplete="off">${isCur() ? '<button class="btn sm" data-now="tge">Now</button>' : ''}</div>
      <div class="lens">${[['15 s', 15], ['30 s', 30], ['1 min', 60], ['5 min', 300]].map(([l, s]) => `<button class="hchip" data-len="${s}">+${l}</button>`).join('')}<span class="s">from start</span></div>
      <label class="lbl" for="tgd">Description</label><input class="field" id="tgd" maxlength="300" placeholder="The guitar solo" value="${esc(keep.desc ?? '')}" autocomplete="off">
      <div class="btnrow"><button class="btn" data-x="close">Done</button><button class="btn primary" data-x="add">Add</button></div>`);
    const vals = () => ({ start: $('#tgt', sh).value, end: $('#tge', sh).value, desc: $('#tgd', sh).value });
    $('[data-x=close]', sh).onclick = closeSheet;
    delegate(sh, '[data-now]', (b) => { $('#' + b.dataset.now, sh).value = fmt(curPos()); });
    delegate(sh, '[data-len]', (b) => {
      const s = parseTime($('#tgt', sh).value);
      if (isNaN(s)) return toast('Enter a start time first', true);
      $('#tge', sh).value = fmt(s + +b.dataset.len);
    });
    $('[data-x=add]', sh).onclick = () => run(async () => {
      const v = vals(), start = parseTime(v.start), end = v.end.trim() ? parseTime(v.end) : null;
      if (isNaN(start)) throw new Error('Enter a start time like 1:23');
      if (end !== null && isNaN(end)) throw new Error('Enter the end time like 2:30, or leave it empty');
      if (end !== null && end <= start) throw new Error('The end must be after the start');
      await api('POST', `/tracks/${enc(t.id)}/tags`, { position: start, end_position: end, description: v.desc.trim() });
      S.tags[t.id] = (await api('GET', `/tracks/${enc(t.id)}/tags`)).tags; S.clipsStale = true; draw(); update(true);
    });
    delegate(sh, '[data-del]', (b) => run(async () => { await api('DELETE', `/tags/${b.dataset.del}`); S.tags[t.id] = (await api('GET', `/tracks/${enc(t.id)}/tags`)).tags; S.clipsStale = true; draw(vals()); update(true); }));
    delegate(sh, '[data-go]', (b) => { closeSheet(); playFrom(t, +b.dataset.go, b.dataset.end != null ? +b.dataset.end : null); });
  };
  draw();
}

// Play a track from a position: seek if it's already loaded, else load it first (tags work while idle too).
function playFrom(t, pos, end = null) {
  if (end != null) return playTrack(t, pos, end); // a clip: reload so the end time applies
  const cur = curTrack();
  if (cur && cur.id === t.id) run(async () => { await api('POST', `/seek/${pos}`); if (S.np.state === 'paused') await api('POST', '/resume'); await poll(); });
  else playTrack(t, pos);
}

/* queue -------------------------------------------------------------------------------- */
async function queueSheet() {
  const draw = async () => {
    const q = (await api('GET', '/queue')).queue;
    const sh = openSheet(`<h3>Up next</h3>${q.length ? q.map((t, i) => `<div class="qrow" style="--h:${hue(t.id)}">${artHtml(t)}
        <div class="meta" data-play="${i}" style="cursor:pointer"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.channel)}${clipSuffix(t)}</div></div>
        <button class="iconbtn sm" data-mv="${i}" data-to="${i - 1}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Move up">${ic('up', 20)}</button>
        <button class="iconbtn sm" data-mv="${i}" data-to="${i + 1}" ${i === q.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Move down">${ic('down', 20)}</button>
        <button class="iconbtn sm" data-rm="${i}" aria-label="Remove">${ic('x', 20)}</button></div>`).join('')
      : '<div class="sub">The queue is empty. Long-press a track to add it.</div>'}
      <div class="btnrow split"><button class="btn" data-x="clear" ${q.length ? '' : 'disabled'}>Clear</button><button class="btn primary" data-x="save" ${q.length ? '' : 'disabled'}>Save as playlist</button></div>`);
    delegate(sh, '[data-play]', (b) => run(async () => { closeSheet(); S.loading = q[+b.dataset.play].id; T[S.loading] = q[+b.dataset.play]; update(); try { await api('POST', `/queue/play/${b.dataset.play}`); } finally { S.loading = null; } await poll(); refreshAll(); }));
    delegate(sh, '[data-mv]', (b) => run(async () => { await api('POST', '/queue/move', { from_index: +b.dataset.mv, to_index: +b.dataset.to }); await draw(); }));
    delegate(sh, '[data-rm]', (b) => run(async () => { await api('DELETE', `/queue/${b.dataset.rm}`); await draw(); await poll(); }));
    $('[data-x=clear]', sh).onclick = () => run(async () => { await api('POST', '/queue/clear'); await draw(); await poll(); });
    $('[data-x=save]', sh).onclick = async () => {
      const name = await promptSheet('Save queue as playlist', 'Playlist name');
      if (name) run(async () => { await api('POST', '/queue/save-as-playlist', { name, include_current: !!curTrack() }); toast('Saved “' + name + '”'); await loadPlaylists(); });
    };
  };
  await run(draw);
}

/* speakers, sleep ---------------------------------------------------------------------- */
async function speakersSheet() {
  await run(loadSpeakers);
  const draw = () => {
    const sh = openSheet(`<h3>Play on</h3>${S.speakers.map((s) => {
      const pending = S.speakerPending === s.id;
      const status = pending ? (s.type === 'hdmi' ? 'Waking TV…' : 'Connecting…') : s.active ? 'Connected' : s.available ? '' : 'Not available';
      return `<button class="menuitem${s.active ? ' on' : ''}" data-spk="${s.id}">${ic(spkIcon(s.type), 22)}<span class="grow">${esc(s.name)}</span><small>${status}</small>${pending ? '<div class="spin"></div>' : ''}</button>`;
    }).join('') || '<div class="sub">No speakers configured. Add some to speakers.json on the Pi.</div>'}`);
    delegate(sh, '[data-spk]', async (b) => {
      if (S.speakerPending) return;
      S.speakerPending = b.dataset.spk; draw();
      try { await api('POST', `/speakers/${enc(b.dataset.spk)}`); toast('Switched output'); }
      catch (e) { toast(e.message, true); }
      S.speakerPending = null; await loadSpeakers(); await poll(); if (sheetRoot.classList.contains('open')) draw();
    });
  };
  draw();
}
/* volume ------------------------------------------------------------------------------- */
let volTimer2;
function syncVolUI() {
  const n = S.np; if (!n) return;
  const sl = $('#volsl'), num = $('#volnum');
  const dragging = sl && document.activeElement === sl;
  if (sl && !dragging) sl.value = n.volume;
  if (num) num.textContent = dragging ? sl.value : n.volume;
  const mb = $('[data-x=vmute]'); if (mb) mb.textContent = n.muted ? 'Unmute' : 'Mute';
  const nv = $('#volume'); if (nv && document.activeElement !== nv) nv.value = n.volume;
  const vb = $('#volBtn');
  vb.querySelector('svg').innerHTML = `<path d="${P[n.muted || n.volume === 0 ? 'muted' : 'vol']}"/>`;
  vb.classList.toggle('off', !!n.muted);
  vb.setAttribute('aria-label', n.muted ? 'Volume (muted)' : `Volume ${n.volume}%`);
}
function setVolume(level) {
  level = Math.max(0, Math.min(100, Math.round(level)));
  if (S.np) S.np.volume = level;
  syncVolUI();
  clearTimeout(volTimer2);
  volTimer2 = setTimeout(() => run(async () => {
    const r = await api('POST', '/volume', { level });
    if (S.np) { S.np.volume = r.level; S.np.muted = r.muted; }
    syncVolUI();
  }), 100);
}
async function volumeSheet() {
  await poll(); // pick up changes made outside the app
  const n = S.np || { volume: 0, muted: false };
  openSheet(`<h3>Volume</h3>
    <div class="volbig"><span id="volnum">${n.volume}</span><small>%</small></div>
    <div class="volrow"><button class="iconbtn" data-step="-5" aria-label="Down 5">${ic('minus', 24)}</button>
      <input type="range" id="volsl" min="0" max="100" value="${n.volume}" aria-label="Volume">
      <button class="iconbtn" data-step="5" aria-label="Up 5">${ic('plus', 24)}</button></div>
    <div class="presets">${[10, 25, 50, 75, 100].map((p) => `<button class="btn sm" data-p="${p}">${p}</button>`).join('')}</div>
    <div class="sub" style="margin:8px 0 0">Sets the Pi's output volume for whichever speaker is active.</div>
    <div class="btnrow split"><button class="btn" data-x="vmute">${n.muted ? 'Unmute' : 'Mute'}</button><button class="btn primary" data-x="vdone">Done</button></div>`, (sh) => {
    $('#volsl', sh).addEventListener('input', (e) => setVolume(+e.target.value));
    delegate(sh, '[data-step]', (b) => setVolume((S.np ? S.np.volume : 0) + +b.dataset.step));
    delegate(sh, '[data-p]', (b) => setVolume(+b.dataset.p));
    $('[data-x=vdone]', sh).onclick = closeSheet;
    $('[data-x=vmute]', sh).onclick = () => run(async () => { await api('POST', '/mute', {}); await poll(); syncVolUI(); });
  });
}
function sleepSheet() {
  const active = S.np && S.np.sleep_remaining;
  menuSheet(null, [
    ...[15, 30, 45, 60, 90].map((m) => ({ icon: 'moon', label: `${m} minutes`, fn: () => run(async () => { await api('POST', '/sleep', { minutes: m }); toast(`Stopping in ${m} min`); await poll(); }) })),
    ...(active ? [{ icon: 'x', label: 'Cancel timer', danger: true, fn: () => run(async () => { await api('DELETE', '/sleep'); await poll(); }) }] : []),
  ]);
}

/* playlists ---------------------------------------------------------------------------- */
function playlistMenu(id) {
  const p = S.playlists.find((x) => x.id === +id); if (!p) return;
  menuSheet(`<div class="meta"><div class="t">${esc(p.name)}</div><div class="s">${p.track_count} tracks</div></div>`, [
    { icon: 'play', label: 'Play', fn: () => playPlaylist(p) },
    { icon: 'list', label: 'Edit tracks', fn: () => playlistEditor(p.id) },
    { icon: 'tag', label: 'Rename', fn: async () => { const n = await promptSheet('Rename playlist', 'Name', p.name); if (n) run(async () => { await api('PATCH', `/playlists/${p.id}`, { name: n }); await loadPlaylists(); renderMain(); }); } },
    { icon: 'x', label: 'Delete', danger: true, fn: async () => { if (await confirmSheet(`Delete “${p.name}”?`)) run(async () => { await api('DELETE', `/playlists/${p.id}`); await loadPlaylists(); renderMain(); }); } },
  ]);
}
async function playPlaylist(p) {
  S.loading = '__pl'; T.__pl = { id: '__pl', title: p.name, channel: 'Playlist' }; update();
  try { await api('POST', `/playlists/${p.id}/play`); await poll(); }
  catch (e) { toast(e.message, true); if (/no such/i.test(e.message)) refreshLists(); }
  finally { S.loading = null; refreshAll(); }
}
async function playlistEditor(id) {
  let pl = await run(() => api('GET', `/playlists/${id}`)); if (!pl) return;
  const draw = () => {
    const sh = openSheet(`<h3>${esc(pl.name)}</h3>${pl.tracks.length ? pl.tracks.map((t, i) => `<div class="qrow" style="--h:${hue(t.id)}">${artHtml(t)}
        <div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.channel)}${clipSuffix(t)}</div></div>
        <button class="iconbtn sm" data-mv="${i}" data-to="${i - 1}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Move up">${ic('up', 20)}</button>
        <button class="iconbtn sm" data-mv="${i}" data-to="${i + 1}" ${i === pl.tracks.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Move down">${ic('down', 20)}</button>
        <button class="iconbtn sm" data-rm="${i}" aria-label="Remove">${ic('x', 20)}</button></div>`).join('') : '<div class="sub">Empty. Long-press tracks elsewhere and choose “Add to playlist…”.</div>'}
      <div class="btnrow"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="save">Save</button></div>`);
    delegate(sh, '[data-mv]', (b) => { const a = +b.dataset.mv, to = +b.dataset.to; pl.tracks.splice(to, 0, pl.tracks.splice(a, 1)[0]); draw(); });
    delegate(sh, '[data-rm]', (b) => { pl.tracks.splice(+b.dataset.rm, 1); draw(); });
    $('[data-x=cancel]', sh).onclick = closeSheet;
    $('[data-x=save]', sh).onclick = () => run(async () => { await api('PUT', `/playlists/${id}/tracks`, { tracks: pl.tracks.map(slim) }); await loadPlaylists(); closeSheet(); renderMain(); toast('Saved'); });
  };
  draw();
}

/* schedules ---------------------------------------------------------------------------- */
// A schedule: when (time + days), how long, where (output), and an ordered list of items. An item is a search
// (fresh each run), a favorite or clip (a track with an optional start/end), or a playlist.
const parseOpt = (s) => (String(s || '').trim() ? parseTime(s) : null); // empty -> null, bad -> NaN

function scheduleSheet(existing, duplicate) {
  const src = existing || duplicate;
  const draft = src ? JSON.parse(JSON.stringify(src))
    : { name: '', enabled: true, time: '07:00', days: [...WEEKDAYS], duration_min: 30, destination_id: null, volume: null, items: [] };
  if (duplicate) { delete draft.id; draft.name = (draft.name || 'Schedule') + ' (copy)'; draft.enabled = false; }
  let adding = null; // the item editor: { index (null = new), type, query, targetId, start, end }

  const clipLabel = (c) => `${c.description || c.title} · ${rangeLabel(c.start, c.end)}`;
  const draw = () => {
    const sh = openSheet(`<h3>${existing ? 'Edit schedule' : duplicate ? 'Duplicate schedule' : 'New schedule'}</h3>
      <input class="field" id="sn" value="${esc(draft.name)}" placeholder="Name, e.g. Morning news" maxlength="60" autocomplete="off" aria-label="Name">

      <div class="schsec"><h4>When</h4>
        <input class="field timebig" id="st" type="time" step="60" value="${esc(draft.time)}" aria-label="Start time">
        <div class="chipsrow">${[['Every day', EVERYDAY], ['Weekdays', WEEKDAYS], ['Weekends', WEEKEND]].map(([l, d]) =>
          `<button class="hchip${[...draft.days].sort().join() === d.join() ? ' on' : ''}" data-dayset="${d.join()}">${l}</button>`).join('')}</div>
        <div class="days">${DAYS.map((d, i) => `<button data-day="${i}" class="${draft.days.includes(i) ? 'on' : ''}" aria-pressed="${draft.days.includes(i)}" aria-label="${d}">${d[0]}</button>`).join('')}</div>
      </div>

      <div class="schsec"><h4>How long</h4>
        <div class="chipsrow">${[15, 30, 45, 60, 90].map((m) => `<button class="hchip${draft.duration_min === m ? ' on' : ''}" data-dur="${m}">${m} min</button>`).join('')}</div>
        <div class="inrow"><input class="field" id="sd" type="number" min="1" max="1440" inputmode="numeric" value="${draft.duration_min || ''}" aria-label="Minutes" style="max-width:110px"><span class="s" id="endlbl"></span></div>
        <div class="sub" style="margin:6px 0 0">Everything stops after this, even mid-track.</div>
      </div>

      <div class="schsec"><h4>Play through</h4>
        <div class="pills">
          <button class="pill${!draft.destination_id ? ' on' : ''}" data-dest="">Current output</button>
          ${S.speakers.map((s) => `<button class="pill${s.id === draft.destination_id ? ' on' : ''}" data-dest="${esc(s.id)}">${ic(spkIcon(s.type), 18)}${esc(s.name)}</button>`).join('')}
        </div>
      </div>

      <div class="schsec"><h4>Volume</h4>
        <div class="pills">
          <button class="pill${draft.volume == null ? ' on' : ''}" data-volmode="keep">Keep current</button>
          <button class="pill${draft.volume != null ? ' on' : ''}" data-volmode="set">Set a level</button>
        </div>
        ${draft.volume != null ? `<div class="volrow" style="margin-top:14px"><input type="range" id="sv" min="0" max="100" value="${draft.volume}" aria-label="Schedule volume"><span class="svn" id="svn">${draft.volume}%</span></div>
          <div class="chipsrow">${[10, 25, 40, 60, 80].map((v) => `<button class="hchip${draft.volume === v ? ' on' : ''}" data-volpreset="${v}">${v}%</button>`).join('')}</div>
          <div class="sub" style="margin:0">Set before the first track plays (and unmuted). It returns to the earlier level when the schedule's time is up, unless you changed it meanwhile.</div>`
          : '<div class="sub" style="margin:8px 0 0">Plays at whatever volume the Pi is at.</div>'}
      </div>

      <div class="schsec"><h4>Plays in order</h4>
        ${draft.items.length ? draft.items.map((it, i) => `<div class="itemcard"><span class="itemnum">${i + 1}</span>
          <div class="meta">${esc(itemLabel(it))}<small>${esc(itemSub(it))}</small></div>
          <button class="iconbtn sm" data-mv="${i}" data-to="${i - 1}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Move up">${ic('up', 18)}</button>
          <button class="iconbtn sm" data-mv="${i}" data-to="${i + 1}" ${i === draft.items.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Move down">${ic('down', 18)}</button>
          <button class="iconbtn sm" data-edit="${i}" aria-label="Edit item">${ic('edit', 18)}</button>
          <button class="iconbtn sm" data-rm="${i}" aria-label="Remove item">${ic('x', 18)}</button></div>`).join('')
          : '<div class="sub">Nothing yet. Add what should play.</div>'}
        ${adding ? addItemHtml() : `<button class="btn sm" data-x="additem" style="margin-top:6px">${ic('plus', 18)} Add item</button>`}
      </div>

      <div class="btnrow split" style="margin-top:20px">
        ${existing ? '<button class="btn" data-x="run">Run now</button><button class="btn" data-x="dup">Duplicate</button>' : ''}
      </div>
      <div class="btnrow split">${existing ? '<button class="btn danger" data-x="delete">Delete</button>' : '<button class="btn" data-x="cancel">Cancel</button>'}<button class="btn primary" data-x="save">Save</button></div>`);

    const endLbl = () => { const t = $('#st', sh).value, m = parseInt($('#sd', sh).value, 10) || 0; $('#endlbl', sh).textContent = t && m ? `Ends at ${endTime(t, m)}` : ''; };
    const sync = () => { draft.name = $('#sn', sh).value; draft.time = $('#st', sh).value; draft.duration_min = parseInt($('#sd', sh).value, 10) || 0; };
    endLbl();
    $('#st', sh).addEventListener('input', endLbl); $('#sd', sh).addEventListener('input', endLbl);
    delegate(sh, '[data-dayset]', (b) => { sync(); draft.days = b.dataset.dayset.split(',').map(Number); draw(); });
    delegate(sh, '[data-day]', (b) => { sync(); const d = +b.dataset.day; draft.days = draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d]; draw(); });
    delegate(sh, '[data-dur]', (b) => { sync(); draft.duration_min = +b.dataset.dur; draw(); });
    delegate(sh, '[data-dest]', (b) => { sync(); draft.destination_id = b.dataset.dest || null; draw(); });
    delegate(sh, '[data-volmode]', (b) => { sync(); draft.volume = b.dataset.volmode === 'keep' ? null : (draft.volume ?? 30); draw(); });
    delegate(sh, '[data-volpreset]', (b) => { sync(); draft.volume = +b.dataset.volpreset; draw(); });
    const sv = $('#sv', sh);
    if (sv) sv.addEventListener('input', () => { draft.volume = +sv.value; $('#svn', sh).textContent = sv.value + '%'; });
    delegate(sh, '[data-mv]', (b) => { sync(); const a = +b.dataset.mv, to = +b.dataset.to; draft.items.splice(to, 0, draft.items.splice(a, 1)[0]); draw(); });
    delegate(sh, '[data-rm]', (b) => { sync(); draft.items.splice(+b.dataset.rm, 1); adding = null; draw(); });
    delegate(sh, '[data-edit]', (b) => {
      sync(); const i = +b.dataset.edit, it = draft.items[i];
      adding = { index: i, type: it.type, query: it.searchQuery || '', targetId: it.targetId || '', start: it.start != null ? fmt(it.start) : '', end: it.end != null ? fmt(it.end) : '' };
      draw();
    });
    const add = $('[data-x=additem]', sh); if (add) add.onclick = () => { sync(); adding = { index: null, type: 'search', query: '', targetId: '', start: '', end: '' }; draw(); };
    if (adding) bindAddItem(sh, sync);

    $('[data-x=save]', sh).onclick = () => run(async () => {
      sync();
      if (!draft.time) throw new Error('Pick a start time');
      if (!draft.days.length) throw new Error('Pick at least one day');
      if (draft.duration_min < 1) throw new Error('Enter how many minutes it should run');
      if (!draft.items.length) throw new Error('Add at least one item to play');
      const body = { name: draft.name.trim(), enabled: draft.enabled, time: draft.time, days: draft.days, duration_min: draft.duration_min, destination_id: draft.destination_id, volume: draft.volume ?? null, items: draft.items };
      if (existing) await api('PUT', `/schedules/${existing.id}`, body); else await api('POST', '/schedules', body);
      await loadSchedules(); closeSheet(); mainSig = ''; renderMain(); toast('Schedule saved');
    });
    const cancel = $('[data-x=cancel]', sh); if (cancel) cancel.onclick = closeSheet;
    const del = $('[data-x=delete]', sh);
    if (del) del.onclick = async () => { if (await confirmSheet('Delete this schedule?')) run(async () => { await api('DELETE', `/schedules/${existing.id}`); await loadSchedules(); renderMain(); }); };
    const dup = $('[data-x=dup]', sh); if (dup) dup.onclick = () => scheduleSheet(null, existing);
    const rn = $('[data-x=run]', sh);
    if (rn) rn.onclick = () => run(async () => {
      rn.disabled = true; rn.textContent = 'Starting…';
      try { await api('POST', `/schedules/${existing.id}/run`); closeSheet(); toast('Schedule started'); await poll(); }
      finally { rn.disabled = false; rn.textContent = 'Run now'; }
    });
  };

  const addItemHtml = () => {
    const a = adding, ranged = a.type !== 'playlist';
    const target = a.type === 'search'
      ? `<input class="field" id="aq" placeholder="morning news briefing" value="${esc(a.query)}" autocomplete="off"><div class="sub" style="margin:6px 0 0">Searched again every run; the top result plays.</div>`
      : a.type === 'track'
        ? `<select class="field" id="at"><option value="">Choose a favorite…</option>${a.targetId && !S.favs.some((f) => f.id === a.targetId) ? `<option value="${esc(a.targetId)}" selected>${esc(trackTitle(a.targetId))}</option>` : ''}${S.favs.map((f) => `<option value="${esc(f.id)}" ${f.id === a.targetId ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}</select>`
        : a.type === 'clip'
          ? `<select class="field" id="at"><option value="">Choose a clip…</option>${S.clips.map((c) => `<option value="${c.tag_id}" ${String(c.tag_id) === String(a.targetId) ? 'selected' : ''}>${esc(clipLabel(c))}</option>`).join('')}</select>${S.clips.length ? '' : '<div class="sub" style="margin:6px 0 0">No clips yet. Add a tag with an end time to make one.</div>'}`
          : `<select class="field" id="at"><option value="">Choose a playlist…</option>${S.playlists.map((p) => `<option value="${p.id}" ${String(p.id) === String(a.targetId) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><div class="sub" style="margin:6px 0 0">Entries use their own clip ranges.</div>`;
    return `<div class="itemcard addpanel">
      <div class="seg" style="margin-top:0">${[['search', 'Search'], ['track', 'Favorite'], ['clip', 'Clip'], ['playlist', 'Playlist']].map(([k, l]) => `<button data-kind="${k}" class="${a.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${target}
      ${ranged ? `<div class="inrow rng"><label>Start<input class="field" id="as" placeholder="0:00" value="${esc(a.start)}" inputmode="text" autocomplete="off"></label>
        <label>End<input class="field" id="ae" placeholder="whole track" value="${esc(a.end)}" inputmode="text" autocomplete="off"></label></div>
        <div class="sub" style="margin:4px 0 0">Optional. A start skips an intro; a start and end plays just that portion.</div>` : ''}
      <div class="btnrow"><button class="btn sm" data-x="canceladd">Cancel</button><button class="btn primary sm" data-x="confirmadd">${a.index == null ? 'Add to sequence' : 'Update item'}</button></div></div>`;
  };

  const bindAddItem = (sh, sync) => {
    const grab = () => { // keep what was typed when the panel redraws
      adding.query = $('#aq', sh) ? $('#aq', sh).value : adding.query;
      if ($('#at', sh)) adding.targetId = $('#at', sh).value;
      if ($('#as', sh)) { adding.start = $('#as', sh).value; adding.end = $('#ae', sh).value; }
    };
    delegate(sh, '[data-kind]', (b) => { sync(); grab(); adding.type = b.dataset.kind; adding.targetId = ''; if (adding.type === 'playlist') adding.start = adding.end = ''; draw(); });
    const at = $('#at', sh);
    if (at && adding.type === 'clip') at.addEventListener('change', () => { // choosing a clip fills in its range
      const c = S.clips.find((x) => String(x.tag_id) === at.value);
      if (c) { $('#as', sh).value = fmt(c.start); $('#ae', sh).value = fmt(c.end); }
    });
    $('[data-x=canceladd]', sh).onclick = () => { sync(); adding = null; draw(); };
    $('[data-x=confirmadd]', sh).onclick = () => {
      sync(); grab();
      let item;
      if (adding.type === 'search') {
        if (!adding.query.trim()) return toast('Type what to search for', true);
        item = { type: 'search', targetId: null, searchQuery: adding.query.trim() };
      } else if (adding.type === 'clip') {
        const c = S.clips.find((x) => String(x.tag_id) === String(adding.targetId));
        if (!c) return toast('Choose a clip', true);
        item = { type: 'track', targetId: c.id, searchQuery: null };
      } else {
        if (!adding.targetId) return toast('Choose one', true);
        item = { type: adding.type, targetId: adding.targetId, searchQuery: null };
      }
      if (item.type !== 'playlist') {
        const s = parseOpt(adding.start), e = parseOpt(adding.end);
        if (Number.isNaN(s) || Number.isNaN(e)) return toast('Times look like 1:23 (or leave empty)', true);
        if (e != null && e <= (s || 0)) return toast('The end must be after the start', true);
        if (s != null) item.start = s;
        if (e != null) item.end = e;
      }
      if (adding.index == null) draft.items.push(item); else draft.items[adding.index] = item;
      adding = null; draw();
    };
  };
  Promise.all([loadSpeakers(), loadPlaylists(), loadFavs(), loadClips()]).catch(() => {}).then(draw);
}

/* ---- events -------------------------------------------------------------------------- */
let lpTimer = null, lpFired = false, lpStart = null;
const mainEl = $('#main');
mainEl.addEventListener('pointerdown', (e) => {
  lpFired = false;
  const row = e.target.closest('.row[data-id],.row[data-pl],.row[data-clip]');
  if (!row || e.target.closest('button')) return;
  lpStart = { x: e.clientX, y: e.clientY };
  lpTimer = setTimeout(() => { lpFired = true; try { navigator.vibrate && navigator.vibrate(15); } catch {} rowMenu(row); }, 450);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => mainEl.addEventListener(ev, () => clearTimeout(lpTimer)));
mainEl.addEventListener('pointermove', (e) => { if (lpStart && Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 10) clearTimeout(lpTimer); });
mainEl.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('.row[data-id],.row[data-pl],.row[data-clip]');
  if (row) { e.preventDefault(); clearTimeout(lpTimer); rowMenu(row); }
});
const findClip = (id) => S.clips.find((c) => c.tag_id === +id);
function rowMenu(row) {
  if (row.dataset.clip) return clipMenu(findClip(row.dataset.clip));
  if (row.dataset.pl) return playlistMenu(row.dataset.pl);
  trackMenu(T[row.dataset.id], row.dataset.ctx);
}

mainEl.addEventListener('click', (e) => {
  if (lpFired) { lpFired = false; return; }
  const star = e.target.closest('[data-star]'); if (star) return toggleFav(T[star.dataset.star]);
  const lib = e.target.closest('[data-lib]');
  if (lib) {
    S.libTab = lib.dataset.lib; renderMain();
    if (S.libTab === 'clips' && S.clipsStale) run(async () => { await loadClips(); renderMain(); });
    if (S.libTab === 'recent') run(async () => { await loadHistory(); renderMain(); });
    if (S.libTab === 'files') run(async () => { await loadFiles(); renderMain(); });
    return;
  }
  const jump = e.target.closest('[data-jump]');
  if (jump) { const el = document.getElementById('h-' + jump.dataset.jump); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (e.target.closest('[data-demo]')) return;
  const go = e.target.closest('[data-goto]'); if (go) return setTab(go.dataset.goto);
  const tour = e.target.closest('[data-a=mockhelp]'); if (tour) { location.search = '?mock=1'; return; }
  const a = e.target.closest('[data-a]');
  if (a) {
    const act = a.dataset.a;
    if (act === 'resume' || act === 'restart') { const f = S.favMap.get(a.dataset.id); S.choiceId = null; renderMain(); return playTrack(T[a.dataset.id], act === 'resume' ? f.saved_position : 0); }
    if (act === 'import') return importPlaylist();
    if (act === 'newplaylist') return promptSheet('New playlist', 'Name').then((name) => name && run(async () => { await api('POST', '/playlists', { name, tracks: [] }); await loadPlaylists(); renderMain(); }));
    if (act === 'clearhistory') return confirmSheet('Clear play history?', 'Clear').then((ok) => ok && run(async () => { await api('DELETE', '/history'); S.history = []; renderMain(); }));
    if (act === 'plmenu') return playlistMenu(a.dataset.pl);
    if (act === 'clipmenu') return clipMenu(findClip(a.dataset.clip));
    if (act === 'newsched') return scheduleSheet(null);
    if (act === 'schtoggle') {
      const s = S.schedules.find((x) => x.id === +a.dataset.sch);
      return run(async () => { await api('PUT', `/schedules/${s.id}`, { ...s, enabled: !s.enabled }); await loadSchedules(); renderMain(); });
    }
  }
  const sch = e.target.closest('.sched[data-sch]'); if (sch) return scheduleSheet(S.schedules.find((x) => x.id === +sch.dataset.sch));
  const cl = e.target.closest('.row[data-clip]'); if (cl) { const c = findClip(cl.dataset.clip); return c && playFrom(clipTrack(c), c.start, c.end); }
  const pl = e.target.closest('.row[data-pl]'); if (pl) return playPlaylist(S.playlists.find((x) => x.id === +pl.dataset.pl));
  const row = e.target.closest('.row[data-id]'); if (row) rowTap(row.dataset.id, row.dataset.ctx);
});

async function importPlaylist() {
  const r = S.results; if (!r || r.kind !== 'playlist') return;
  const name = await promptSheet('Import playlist', 'Playlist name', r.title, 'Import');
  if (!name) return;
  await run(async () => { toast('Importing…'); await api('POST', '/playlists/import', { url: r.url, name }); await loadPlaylists(); S.libTab = 'playlists'; setTab('library'); toast(`Imported “${name}”`); });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('#mini [data-a], #np [data-a], #top [data-a]'); if (!a) { const star = e.target.closest('#np [data-star]'); if (star) toggleFav(T[star.dataset.star]); return; }
  e.stopPropagation();
  const act = a.dataset.a;
  if (act === 'opennp') return openNP();
  if (act === 'closenp') return closeNP();
  if (['toggle', 'stop', 'next', 'seekrel', 'repeat', 'mute'].includes(act)) return transport(act, a.dataset.d);
  if (act === 'queue') return queueSheet();
  if (act === 'playqueue') return run(async () => { await api('POST', '/next'); await poll(); });
  if (act === 'sleep') return sleepSheet();
  if (act === 'speakers') return speakersSheet();
  if (act === 'tags') return tagsSheet(curTrack());
  if (act === 'gotag') return playFrom(curTrack(), +a.dataset.pos, a.dataset.end != null ? +a.dataset.end : null);
  if (act === 'fulltrack') return playTrack(curTrack(), curPos());
}, true);

document.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
$('#speakerChip').onclick = speakersSheet;
$('#volBtn').onclick = volumeSheet;

$('#q').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const q = e.target.value.trim(); if (!q) return;
  e.target.blur();
  S.searching = true; S.results = null; renderMain();
  try { S.results = await api('GET', `/search?q=${enc(q)}&limit=12`); }
  catch (err) { toast(err.message, true); S.results = { kind: 'search', results: [] }; }
  S.searching = false; renderMain();
});

/* scrubbing (tap or drag) + volume slider */
const npEl = $('#np');
npEl.addEventListener('pointerdown', (e) => {
  const track = e.target.closest('#scrub'); if (!track) return;
  const frac = (ev) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); };
  track.setPointerCapture(e.pointerId);
  S.drag = frac(e); tickProgress();
  const move = (ev) => { S.drag = frac(ev); tickProgress(); };
  const up = async (ev) => {
    track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up);
    const dur = (S.np && S.np.duration) || 0, f = frac(ev);
    S.np.position = f * dur; S.npAt = performance.now(); S.drag = null; tickProgress();
    await run(async () => { await api('POST', `/seek/${(f * dur).toFixed(1)}`); await poll(); });
  };
  track.addEventListener('pointermove', move); track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up);
});
let volTimer;
npEl.addEventListener('input', (e) => {
  if (e.target.id !== 'volume') return;
  const level = +e.target.value; clearTimeout(volTimer);
  volTimer = setTimeout(() => run(() => api('POST', '/volume', { level })), 120);
});

/* ---- boot ---------------------------------------------------------------------------- */
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLists(); }); // pick up changes made from another device
if (MOCK) $('#mockBadge').hidden = false;
(async function init() {
  setTab('search');
  try { if (!localStorage.getItem('pp_seen')) { localStorage.setItem('pp_seen', '1'); setTimeout(() => toast('New here? Open the Help tab for a visual guide'), 1200); } } catch {}
  await Promise.all([poll(), run(loadFavs), run(loadPlaylists), run(loadSpeakers), run(loadSchedules)]);
  refreshAll();
  setInterval(poll, 2000);
  setInterval(() => tickProgress(), 250);
})();

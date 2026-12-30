/* In-browser fake of the Pi Player API, used when the page is opened with ?mock=1.
   Same routes and shapes as backend/pi_player/api.py, so the UI can be exercised with no Pi, no sound. */
(function () {
  const CATALOG = [
    ['mk000000001', 'Morning News Briefing – Top Stories', 'Daily Wire Radio', 600],
    ['mk000000002', 'Lofi Hip Hop Radio – Beats to Relax/Study To', 'Lofi Girl', 7200],
    ['mk000000003', 'Stock Market Today: Futures, Earnings, Fed', 'Market Minute', 480],
    ['mk000000004', 'Weather Report – Seven Day Forecast', 'Weather Desk', 195],
    ['mk000000005', 'Short test clip (15 seconds)', 'Test Channel', 15],
    ['mk000000006', 'Jazz for Sunday Mornings', 'Blue Note Cafe', 3300],
    ['mk000000007', 'Acoustic Guitar Covers – Top Hits', 'Strings & Things', 2400],
    ['mk000000008', 'Deep Focus – Ambient Piano', 'Calm Collective', 5400],
    ['mk000000009', 'A Very Long Title That Should Wrap onto Two Lines to Test the Layout Properly', 'Long Name Channel With Many Words', 254],
    ['mk000000010', 'Podcast: How Raspberry Pi Changed Hobby Computing', 'Maker Talk', 3720],
  ].map(([id, title, channel, duration]) => ({ id, title, channel, duration, thumbnail: null }));
  const FILES = [
    { id: 'file_aa01', title: 'Weekend podcast episode 12', channel: 'Sent from phone', duration: 2710, age: 3 },
    { id: 'file_aa02', title: 'AUDIO-2026-12-24-09-15-02', channel: 'Sent from phone', duration: 95, age: 150 },
  ].map(({ age, ...f }) => ({ ...f, thumbnail: null, size: 4e6, received_at: Date.now() / 1000 - age * 3600, expires_at: Date.now() / 1000 - age * 3600 + 7 * 86400 }));
  const byId = (id) => [...CATALOG, ...FILES].find((t) => t.id === id) || { id, title: 'Track ' + id, channel: '', duration: 200, thumbnail: null };

  const st = {
    current: null, clip: null, offset: 0, startedAt: 0, paused: false,
    queue: [], repeat: 'off', volume: 60, muted: false, sleepAt: null, speaker: 'bt1',
    favs: [{ ...CATALOG[5], saved_position: 754 }, { ...CATALOG[7], saved_position: null }],
    tags: [{ id: 1, track_id: 'mk000000006', position: 125, end_position: 190, description: 'The sax solo' }, { id: 2, track_id: 'mk000000006', position: 600, end_position: null, description: 'Skip to here' }],
    playlists: [{ id: 1, name: 'Sunday Mornings', tracks: [CATALOG[5], CATALOG[6], CATALOG[7]] }],
    schedules: [{ id: 1, name: 'Morning news', enabled: true, time: '07:30', days: [0, 1, 2, 3, 4], duration_min: 20,
      destination_id: 'bt1', items: [{ type: 'search', targetId: null, searchQuery: 'morning news briefing' },
        { type: 'search', targetId: null, searchQuery: 'AAPL stock today' }, { type: 'playlist', targetId: '1', searchQuery: null }] }],
    seq: { tag: 3, pl: 2, sch: 2 },
  };
  const SPEAKERS = [
    { id: 'bt1', name: 'Kitchen', type: 'bluetooth', available: true },
    { id: 'bt2', name: 'Living Room', type: 'bluetooth', available: true },
    { id: 'tv', name: 'Living Room TV', type: 'hdmi', available: true },
    { id: 'jack', name: 'Wired (3.5mm)', type: 'wired', available: false },
  ];
  let waking = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fail = (status, error) => { const e = new Error(error); e.status = status; throw e; };
  const pos = () => (st.current ? (st.paused ? st.offset : st.offset + (Date.now() - st.startedAt) / 1000) : null);

  // Same rules as the Pi: each track once, newest first, last 20 kept.
  const utc = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString().slice(0, 19).replace('T', ' ');
  function addHistory(meta) {
    st.history = [{ ...meta, played_at: utc() }, ...st.history.filter((h) => h.id !== meta.id)].slice(0, 20);
  }
  st.history = [CATALOG[3], CATALOG[0], CATALOG[1]].map((t, i) => ({ ...t, played_at: utc((i + 1) * 40 * 60000) }));
  function startTrack(t, start = 0, end = null) {
    const { start: _s, end: _e, ...meta } = t;
    st.current = meta; st.clip = end != null ? { start, end } : null;
    st.offset = start; st.startedAt = Date.now(); st.paused = false;
    addHistory(meta);
  }
  const itemRange = (t) => [t.start || 0, t.end ?? null];
  const asItem = () => (st.clip ? { ...st.current, start: st.clip.start, end: st.clip.end } : st.current);
  function advance(skipped) {
    const cur = st.current;
    if (!skipped && st.repeat === 'one' && cur) return startTrack(cur, ...itemRange(asItem()));
    if (st.repeat === 'queue' && cur && !skipped) st.queue.push(asItem());
    const nxt = st.queue.shift();
    if (nxt) startTrack(nxt, ...itemRange(nxt)); else { st.current = null; st.clip = null; }
  }
  function tick() {
    if (st.sleepAt && Date.now() >= st.sleepAt) { st.sleepAt = null; st.queue = []; st.current = null; }
    if (st.current && !st.paused && pos() >= (st.clip ? st.clip.end : st.current.duration)) advance(false);
  }
  function nowPlaying() {
    tick();
    const cur = st.current;
    return {
      state: !cur ? 'idle' : st.paused ? 'paused' : 'playing',
      track: cur ? { ...cur, favorite: st.favs.some((f) => f.id === cur.id) } : null,
      position: cur ? pos() : null, duration: cur ? cur.duration : null, clip: st.clip,
      volume: st.volume, muted: st.muted, repeat: st.repeat, queue_length: st.queue.length,
      sleep_remaining: st.sleepAt ? Math.max(0, Math.round((st.sleepAt - Date.now()) / 1000)) : null,
      speaker: st.speaker, mpv_connected: true,
    };
  }
  const plSummary = (p) => ({ id: p.id, name: p.name, track_count: p.tracks.length });
  const favSave = (t) => { const f = st.favs.find((x) => x.id === t.id); if (!f) st.favs.unshift({ ...t, saved_position: null }); };

  const routes = [];
  const R = (method, pattern, fn) => routes.push([method, new RegExp('^' + pattern + '$'), fn]);

  R('GET', '/search', async (m, b, q) => {
    await sleep(500);
    const text = (q.get('q') || '').trim();
    const mv = text.match(/(?:youtu\.be\/|v=)([\w-]{6,})/);
    if (/list=/.test(text) && !/v=/.test(text)) return { kind: 'playlist', title: 'Imported mix', url: text, results: CATALOG.slice(0, 5) };
    if (mv) return { kind: 'video', results: [byId(mv[1])] };
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    let res = CATALOG.filter((t) => words.some((w) => (t.title + t.channel).toLowerCase().includes(w)));
    if (!res.length) res = CATALOG.slice(0, 6);
    return { kind: 'search', results: res };
  });
  R('POST', '/play/([\\w-]+)', async (m, b, q) => { await sleep(700); startTrack(byId(m[1]), parseFloat(q.get('start') || 0), q.get('end') != null ? parseFloat(q.get('end')) : null); return st.current; });
  R('POST', '/pause', () => { if (st.current && !st.paused) { st.offset = pos(); st.paused = true; } return nowPlaying(); });
  R('POST', '/resume', () => { if (!st.current) fail(409, 'nothing is loaded'); if (st.paused) { st.startedAt = Date.now(); st.paused = false; } return nowPlaying(); });
  R('POST', '/stop', () => { st.current = null; st.clip = null; return nowPlaying(); });
  R('POST', '/next', () => { if (st.queue.length || st.repeat === 'queue') advance(true); else st.current = null; return nowPlaying(); });
  R('POST', '/seek/(-?[\\d.]+)', (m) => { if (!st.current) fail(409, 'nothing is playing'); st.offset = Math.max(0, +m[1]); st.startedAt = Date.now(); return nowPlaying(); });
  R('POST', '/seek-relative/(-?[\\d.]+)', (m) => { if (!st.current) fail(409, 'nothing is playing'); st.offset = Math.max(0, pos() + +m[1]); st.startedAt = Date.now(); return nowPlaying(); });
  R('GET', '/now-playing', () => nowPlaying());

  R('GET', '/queue', () => ({ queue: st.queue, repeat: st.repeat }));
  R('POST', '/queue', (m, b) => { b.next ? st.queue.unshift(b.track) : st.queue.push(b.track); return { queue: st.queue }; });
  R('POST', '/queue/move', (m, b) => { st.queue.splice(b.to_index, 0, st.queue.splice(b.from_index, 1)[0]); return { queue: st.queue }; });
  R('POST', '/queue/clear', () => { st.queue = []; return { queue: [] }; });
  R('POST', '/queue/play/(\\d+)', async (m) => { const i = +m[1]; const t = st.queue[i]; if (!t) fail(404, 'no such item'); st.queue.splice(0, i + 1); startTrack(t, ...itemRange(t)); return nowPlaying(); });
  R('DELETE', '/queue/(\\d+)', (m) => { st.queue.splice(+m[1], 1); return { queue: st.queue }; });
  R('POST', '/queue/save-as-playlist', (m, b) => {
    const tracks = [...(b.include_current && st.current ? [asItem()] : []), ...st.queue];
    if (!tracks.length) fail(400, 'the queue is empty');
    const p = { id: st.seq.pl++, name: b.name, tracks }; st.playlists.push(p); return p;
  });

  R('POST', '/repeat', (m, b) => { st.repeat = b.mode; return { repeat: st.repeat }; });
  R('GET', '/volume', () => ({ level: st.volume, muted: st.muted }));
  R('POST', '/volume', (m, b) => { st.volume = b.level; return { level: st.volume, muted: st.muted }; });
  R('POST', '/mute', (m, b) => { st.muted = b && b.muted != null ? b.muted : !st.muted; return { level: st.volume, muted: st.muted }; });
  R('POST', '/sleep', (m, b) => { st.sleepAt = Date.now() + b.minutes * 60000; return { sleep_remaining: b.minutes * 60 }; });
  R('DELETE', '/sleep', () => { st.sleepAt = null; return { sleep_remaining: null }; });

  R('GET', '/speakers', () => ({ speakers: SPEAKERS.map((s) => ({ ...s, active: s.id === st.speaker, waking: s.id === waking })), active: st.speaker }));
  R('POST', '/speakers/([\\w-]+)', async (m) => {
    const s = SPEAKERS.find((x) => x.id === m[1]); if (!s) fail(404, `unknown speaker '${m[1]}'`);
    if (s.type === 'hdmi') { waking = s.id; await sleep(2500); waking = null; }
    else await sleep(500);
    if (!s.available) fail(409, `sink for '${s.name}' is not available`);
    st.speaker = s.id; return { id: s.id, name: s.name, type: s.type };
  });

  R('GET', '/favorites', () => ({ favorites: st.favs }));
  R('PUT', '/favorites/([\\w-]+)', (m, b) => { favSave(b.track); if (st.current && st.current.id === m[1]) st.favs.find((f) => f.id === m[1]).saved_position = pos(); return { ok: true }; });
  R('DELETE', '/favorites/([\\w-]+)', (m) => { st.favs = st.favs.filter((f) => f.id !== m[1]); return { ok: true }; });
  R('POST', '/favorites/([\\w-]+)/position', (m, b) => { const f = st.favs.find((x) => x.id === m[1]); if (f) f.saved_position = b.position; return { ok: true }; });
  R('GET', '/tracks/([\\w-]+)/tags', (m) => ({ tags: st.tags.filter((t) => t.track_id === m[1]).sort((a, b) => a.position - b.position) }));
  R('POST', '/tracks/([\\w-]+)/tags', (m, b) => {
    const t = byId(m[1]); const end = b.end_position ?? null;
    if (end !== null && end <= b.position) fail(422, 'end must be after start');
    if (b.position > t.duration || (end || 0) > t.duration) fail(400, `time is past the end of the track (${Math.round(t.duration)}s)`);
    const tag = { id: st.seq.tag++, track_id: m[1], position: b.position, end_position: end, description: b.description || '' }; st.tags.push(tag); return tag;
  });
  R('GET', '/history', () => ({ history: st.history }));
  R('DELETE', '/history', () => { st.history = []; return { ok: true }; });
  R('GET', '/files', () => ({ files: FILES, days: 7 }));
  R('DELETE', '/files/([\\w-]+)', (m) => {
    const i = FILES.findIndex((f) => f.id === m[1]); if (i < 0) fail(404, 'no such file any more: it was deleted');
    FILES.splice(i, 1); st.history = st.history.filter((h) => h.id !== m[1]); st.favs = st.favs.filter((f) => f.id !== m[1]); st.queue = st.queue.filter((t) => t.id !== m[1]);
    if (st.current && st.current.id === m[1]) st.current = null;
    return { ok: true };
  });
  R('GET', '/clips', () => ({ clips: st.tags.filter((g) => g.end_position != null).map((g) => ({ tag_id: g.id, start: g.position, end: g.end_position, description: g.description, ...byId(g.track_id) })) }));
  R('DELETE', '/tags/(\\d+)', (m) => { st.tags = st.tags.filter((t) => t.id !== +m[1]); return { ok: true }; });

  R('GET', '/playlists', () => ({ playlists: st.playlists.map(plSummary) }));
  R('POST', '/playlists', (m, b) => { const p = { id: st.seq.pl++, name: b.name, tracks: b.tracks || [] }; st.playlists.push(p); return p; });
  R('POST', '/playlists/import', async (m, b) => { await sleep(800); const p = { id: st.seq.pl++, name: b.name || 'Imported mix', tracks: CATALOG.slice(0, 5) }; st.playlists.push(p); return p; });
  R('GET', '/playlists/(\\d+)', (m) => st.playlists.find((p) => p.id === +m[1]) || fail(404, 'no such playlist'));
  R('PATCH', '/playlists/(\\d+)', (m, b) => { const p = st.playlists.find((x) => x.id === +m[1]) || fail(404, 'no such playlist'); p.name = b.name; return p; });
  R('DELETE', '/playlists/(\\d+)', (m) => { st.playlists = st.playlists.filter((p) => p.id !== +m[1]); return { ok: true }; });
  R('PUT', '/playlists/(\\d+)/tracks', (m, b) => { const p = st.playlists.find((x) => x.id === +m[1]) || fail(404, 'no such playlist'); p.tracks = b.tracks; return p; });
  R('POST', '/playlists/(\\d+)/tracks', (m, b) => { const p = st.playlists.find((x) => x.id === +m[1]) || fail(404, 'no such playlist'); p.tracks.push(b); return p; });
  R('POST', '/playlists/(\\d+)/play', async (m) => {
    const p = st.playlists.find((x) => x.id === +m[1]) || fail(404, 'no such playlist');
    if (!p.tracks.length) fail(400, 'nothing to play');
    await sleep(700); st.queue = p.tracks.slice(1); startTrack(p.tracks[0], ...itemRange(p.tracks[0])); return nowPlaying();
  });

  R('GET', '/schedules', () => ({ schedules: st.schedules }));
  R('POST', '/schedules', (m, b) => { const s = { ...b, id: st.seq.sch++ }; st.schedules.push(s); return s; });
  R('PUT', '/schedules/(\\d+)', (m, b) => { const i = st.schedules.findIndex((s) => s.id === +m[1]); if (i < 0) fail(404, 'no such schedule'); st.schedules[i] = { ...b, id: +m[1] }; return st.schedules[i]; });
  R('DELETE', '/schedules/(\\d+)', (m) => { st.schedules = st.schedules.filter((s) => s.id !== +m[1]); return { ok: true }; });
  R('POST', '/schedules/(\\d+)/run', async (m) => {
    const s = st.schedules.find((x) => x.id === +m[1]) || fail(404, 'no such schedule');
    await sleep(600);
    const first = s.items[0];
    if (!first) fail(400, 'nothing to play: every item failed or found no result');
    if (first.type === 'playlist' && !st.playlists.some((p) => String(p.id) === String(first.targetId))) fail(400, 'nothing to play: every item failed or found no result');
    if (s.volume != null) { st.volume = s.volume; st.muted = false; } // a schedule's target volume is applied first
    // a track/search item honors its optional start/end; searches resolve to the first catalog entry here
    startTrack(first.type === 'track' ? byId(first.targetId) : CATALOG[0], first.start || 0, first.end ?? null);
    return nowPlaying();
  });

  window.mockApi = async function (method, fullPath, body) {
    const [path, qs] = fullPath.split('?');
    for (const [mth, re, fn] of routes) {
      const m = mth === method && path.match(re);
      if (m) { await sleep(60); return JSON.parse(JSON.stringify(await fn(m, body, new URLSearchParams(qs || '')) ?? null)); }
    }
    fail(404, `mock: no route for ${method} ${path}`);
  };
})();

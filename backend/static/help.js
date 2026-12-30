'use strict';
/* Help tab: a visual guide built from the same icons and styles as the real UI. Nothing here is interactive
   except the jump chips and the demo link, so demos carry no data-id/data-star attributes. */

function renderHelp() {
  const art = (h) => `<div class="art" style="--h:${h}"></div>`;
  const sampleRow = (title, sub, h, star, extra = '') =>
    `<div class="row dm" style="--h:${h}">${art(h)}<div class="meta"><div class="t">${title}</div><div class="s">${sub}</div></div>
     <span class="iconbtn sm ${star ? 'on' : ''}">${ic(star ? 'starf' : 'star')}</span>${extra}</div>`;
  const mk = (n) => `<i class="mk">${n}</i>`;
  const mkw = (n, inner, cls = '') => `<span class="mkw ${cls}">${inner}${mk(n)}</span>`;
  const sec = (id, title, body) => `<section class="hcard" id="h-${id}"><h2>${title}</h2>${body}</section>`;
  const step = (n, title, text, visual) => `<div class="step"><span class="num">${n}</span><div><b>${title}</b><p>${text}</p>${visual || ''}</div></div>`;

  const chips = [['start', 'Quick start'], ['gestures', 'Gestures'], ['np', 'Now Playing'], ['fav', 'Favorites & tags'], ['clips', 'Clips'], ['queue', 'Queue & repeat'],
    ['send', 'Send from iPhone'], ['out', 'Outputs'], ['sched', 'Schedules'], ['icons', 'Icons'], ['tips', 'Troubleshooting']]
    .map(([k, l]) => `<button class="hchip" data-jump="${k}">${l}</button>`).join('');

  const start = sec('start', 'Quick start', `
    ${step(1, 'Find something', 'Type in the search box and press Enter. You can also paste a YouTube link.',
      `<div class="demo" data-demo><div class="searchbox" style="margin-top:6px"><span style="color:var(--muted)">${ic('search', 20)}</span><span style="color:var(--muted)">lofi hip hop</span></div></div>`)}
    ${step(2, 'Tap a result to play', 'It plays on the speaker shown at the top right. The mini-player appears at the bottom.',
      `<div class="demo" data-demo>${sampleRow('Lofi Hip Hop Radio', 'Lofi Girl · 2:00:00', 150, false)}</div>`)}
    ${step(3, 'Tap the mini-player for full controls', 'Pause with the button on the right, or tap anywhere else on it to open Now Playing.',
      `<div class="demo" data-demo><div class="minidemo" style="--h:150"><div class="art" style="--h:150;width:44px;height:44px"></div>
        <div class="meta"><div class="t">Lofi Hip Hop Radio</div><div class="s">Lofi Girl</div></div><span class="iconbtn">${ic('pause', 28)}</span><div class="bar"></div></div></div>`)}`);

  const gestures = sec('gestures', 'Gestures', `
    <p class="lead">Touch a track in a list in different ways:</p>
    <div class="gtable">
      <div><span class="gi tap"></span><b>Tap</b><span>Play it. On a favorite with a saved position, choose Resume or Start over.</span></div>
      <div><span class="gi hold"></span><b>Hold ½ s</b><span>Open the menu: play next, queue, playlist, tags, favorite. (Right-click on a computer.)</span></div>
      <div><span class="gi star">${ic('star', 20)}</span><b>Tap ★</b><span>Add or remove a favorite.</span></div>
      <div><span class="gi drag"></span><b>Drag the progress bar</b><span>Jump anywhere in the track. A simple tap works too.</span></div>
    </div>
    <p class="lead" style="margin-top:14px">What holding a track looks like:</p>
    <div class="demo press" data-demo>${sampleRow('Jazz for Sunday Mornings', 'Blue Note Cafe · 55:00', 40, true)}<span class="finger"></span></div>
    <div class="arrowdown" aria-hidden="true">${ic('down', 28)}</div>
    <div class="mockmenu" data-demo>
      <div class="hdr">${art(40)}<div class="meta"><div class="t">Jazz for Sunday Mornings</div><div class="s">Blue Note Cafe</div></div></div>
      ${[['play', 'Play now'], ['next', 'Play next'], ['queue', 'Add to queue'], ['list', 'Add to playlist…'], ['tag', 'Tags…'], ['starf', 'Remove favorite']]
        .map(([i, l]) => `<div class="menuitem">${ic(i, 22)}<span class="grow">${l}</span></div>`).join('')}
    </div>`);

  const np = sec('np', 'Now Playing', `
    <p class="lead">Tap the mini-player to open this screen. The numbers match the list below.</p>
    <div class="npmap" data-demo style="--h:265">
      <div class="m-top">${mkw(1, `<span class="iconbtn sm">${ic('down', 26)}</span>`)}<span class="lbl">Now playing</span>${mkw(2, `<span class="iconbtn sm">${ic('bluetooth', 22)}</span>`)}</div>
      <div class="m-art"></div>
      <div class="m-title"><div><b>Track title</b><div class="s">Channel</div></div>${mkw(3, `<span class="iconbtn sm on">${ic('starf', 24)}</span>`)}</div>
      <div class="m-scrub">${mkw(4, '<div class="m-track"><div class="m-fill"></div><div class="m-knob"></div><div class="m-tick" style="left:62%"></div></div>', 'wide')}
        <div class="s m-times"><span>1:12</span><span>3:40</span></div></div>
      <div class="m-trans">${mkw(5, `<span class="iconbtn sm">${ic('stop', 22)}</span>`)}${mkw(6, '<span class="iconbtn sm txt10">−10</span>')}
        ${mkw(7, `<span class="iconbtn play">${ic('pause', 28)}</span>`)}${mkw(6, '<span class="iconbtn sm txt10">+10</span>')}${mkw(8, `<span class="iconbtn sm">${ic('next', 22)}</span>`)}</div>
      <div class="m-tools">${mkw(9, `<span class="iconbtn sm">${ic('repeat', 22)}</span>`)}${mkw(10, `<span class="iconbtn sm">${ic('queue', 22)}</span>`)}
        ${mkw(11, `<span class="iconbtn sm">${ic('tag', 22)}</span>`)}${mkw(12, `<span class="iconbtn sm">${ic('moon', 22)}</span>`)}${mkw(2, `<span class="iconbtn sm">${ic('speaker', 22)}</span>`)}</div>
      <div class="m-vol"><span class="iconbtn sm">${ic('vol', 20)}</span>${mkw(13, '<div class="m-track" style="width:100%"><div class="m-fill" style="width:55%"></div><div class="m-knob" style="left:55%"></div></div>', 'wide')}</div>
    </div>
    <ol class="legend">
      <li>${mk(1)}<b>Close</b> Back to the lists. Music keeps playing.</li>
      <li>${mk(2)}<b>Output</b> Choose the speaker or TV. The icon shows what is active.</li>
      <li>${mk(3)}<b>Favorite</b> Star the track. Its position is remembered so you can resume it later.</li>
      <li>${mk(4)}<b>Progress</b> Tap or drag to jump. A white tick marks each of your tags.</li>
      <li>${mk(5)}<b>Stop</b> Ends playback and closes this screen.</li>
      <li>${mk(6)}<b>−10 / +10</b> Skip back or forward ten seconds.</li>
      <li>${mk(7)}<b>Play / Pause</b></li>
      <li>${mk(8)}<b>Next</b> Plays the next track in the queue.</li>
      <li>${mk(9)}<b>Repeat</b> Tap to cycle: off → repeat one → repeat queue.</li>
      <li>${mk(10)}<b>Queue</b> See, reorder or clear what plays next. The badge counts waiting tracks.</li>
      <li>${mk(11)}<b>Tags</b> Bookmark moments in this track.</li>
      <li>${mk(12)}<b>Sleep timer</b> Stop after 15 to 90 minutes. Shows the minutes left.</li>
      <li>${mk(13)}<b>Volume</b> Sets the Pi’s output volume. Tap the speaker to mute. The speaker button at the top of every screen opens a bigger volume panel with presets.</li>
    </ol>`);

  const fav = sec('fav', 'Favorites, tags & playlists', `
    <p class="lead"><b>Favorites tab → Tracks.</b> A favorite remembers where you stopped. Tapping it offers a choice:</p>
    <div class="demo" data-demo>${sampleRow('Jazz for Sunday Mornings', 'Blue Note Cafe · 55:00 · resume at 12:34', 40, true)}
      <div class="choice" style="padding-left:72px"><span class="btn primary sm">Resume at 12:34</span><span class="btn sm">Start over</span></div></div>
    <p class="lead" style="margin-top:14px"><b>Tags</b> are bookmarks inside a track, such as “the guitar solo”. Add one from Now Playing (tag icon) or by holding a favorite and choosing <i>Tags…</i>.
      You can type the time yourself (like <code>1:23</code>), so the track doesn’t need to be playing. Add an <b>End</b> time and the tag becomes a <b>clip</b>: it plays only that portion, then stops or moves on. Clips are listed under <i>Favorites → Clips</i>.</p>
    <div class="tagrow" data-demo><span class="tagchip"><b>2:05</b>The sax solo</span><span class="tagchip"><b>12:34</b>Skip to here</span><span class="tagchip"><b>41:10</b>Best part</span></div>
    <p class="lead" style="margin-top:14px"><b>Playlists</b> are named, ordered lists. Create one from the queue (<i>Save as playlist</i>), from a track’s menu (<i>Add to playlist…</i>),
      or by pasting a YouTube playlist link in Search. Tap a playlist to play it from the start. Use <span class="iconbtn sm" style="display:inline-grid;vertical-align:middle">${ic('more', 20)}</span> to edit, rename or delete.</p>
    <p class="lead" style="margin-top:14px"><b>Recent</b> (Favorites → Recent) lists the last 20 tracks you played, newest first. A track you play again moves to the top instead of appearing twice. Tap one to play it, star it to keep it, or <i>Clear history</i> to empty the list.</p>`);

  const clipTrackBar = (extra = '') => `<div class="cliptl" data-demo><div class="cliptl-bar">
      <div class="m-tick" style="left:14%"></div><div class="cband" style="left:38%;width:12%"><span>Clip</span></div>${extra}</div>
      <div class="cliptl-ends"><span>0:00</span><span class="cl-a">2:05</span><span class="cl-b">3:10</span><span>55:00</span></div></div>`;
  const fakeField = (label, value, now) => `<div class="fk"><span class="fk-l">${label}</span><div class="inrow"><span class="field fk-f">${value}</span>${now ? '<span class="btn sm">Now</span>' : ''}</div></div>`;
  const clips = sec('clips', 'Clips (play just part of a track)', `
    <p class="lead">A <b>clip</b> is a portion of a track, such as the best 5 minutes of a long podcast. It plays from its start to its end, then stops or moves to the next queued item.</p>
    ${clipTrackBar()}
    <p class="lead" style="margin-top:2px"><span style="color:rgba(255,255,255,.7)">▮</span> a bookmark &nbsp;·&nbsp; <span style="color:var(--accent)">▬</span> a clip (the part that plays)</p>

    <h3 class="hsub">Make a clip</h3>
    ${step(1, 'Open Tags', 'While a track plays, tap the bookmark icon in Now Playing. Or hold any track and choose <b>Tags…</b> (works even when it isn’t playing).',
      `<div class="demo" data-demo><div class="tools" style="margin:0"><span class="iconbtn on">${ic('tag')}</span><span class="s" style="align-self:center;color:var(--muted)">← the Tags button</span></div></div>`)}
    ${step(2, 'Set a start and an end', 'Type times like <code>2:05</code>, or tap <b>Now</b> while it plays to grab the current time. The <b>+30 s</b>-style buttons set the end from the start.',
      `<div class="demo" data-demo>${fakeField('Start (m:ss)', '2:05', true)}${fakeField('End (optional — makes it a clip)', '3:10', true)}
        <div class="lens"><span class="hchip">+15 s</span><span class="hchip">+30 s</span><span class="hchip">+1 min</span><span class="hchip">+5 min</span></div></div>`)}
    ${step(3, 'Add it', 'Give it a name if you like, then tap <b>Add</b>. Leave the end empty and it’s just a bookmark.')}

    <h3 class="hsub">Play and manage clips</h3>
    <p class="lead">Open <b>Favorites → Clips</b>. Tap a clip to play it; tap <span class="iconbtn sm" style="display:inline-grid;vertical-align:middle">${ic('more', 20)}</span> or hold it for more.</p>
    <div class="demo" data-demo>
      <div class="row dm" style="--h:40">${art(40)}<div class="meta"><div class="t">The sax solo</div><div class="s">Jazz for Sunday Mornings · 2:05–3:10 · 1:05</div></div><span class="iconbtn sm">${ic('more')}</span></div>
      <div class="row dm" style="--h:200">${art(200)}<div class="meta"><div class="t">Skip to the good part</div><div class="s">Deep Focus – Ambient Piano · 41:10–46:10 · 5:00</div></div><span class="iconbtn sm">${ic('more')}</span></div>
    </div>
    <div class="mockmenu" data-demo>${[['play', 'Play clip'], ['next', 'Play next'], ['queue', 'Add to queue'], ['list', 'Add to playlist…'], ['tag', 'Edit tags for this track…'], ['x', 'Delete clip']]
      .map(([i, l]) => `<div class="menuitem${i === 'x' ? ' danger' : ''}">${ic(i, 22)}<span class="grow">${l}</span></div>`).join('')}</div>
    <p class="lead">While a clip plays, Now Playing shows a note and a band on the progress bar. <b>Play full track</b> switches to the whole track from where you are.</p>
    <div class="npmap" data-demo style="--h:40;padding-bottom:10px"><div class="clipnote" style="margin-top:0"><span>Clip <b>2:05–3:10</b></span><span class="btn sm">Play full track</span></div>
      <div class="m-scrub"><div class="m-track" style="margin-top:22px"><div class="m-fill" style="width:5%"></div><div class="band clip" style="left:38%;width:12%;top:-2px;height:8px;position:absolute;border-radius:3px;background:var(--accent);opacity:.55"></div><div class="m-knob" style="left:5%"></div></div>
        <div class="s m-times"><span>2:12</span><span>55:00</span></div></div></div>

    <h3 class="hsub">Use clips elsewhere</h3>
    <ul class="bul">
      <li><b>Queue</b> — clip menu → <i>Add to queue</i> or <i>Play next</i>. Queue rows show the range, and the next item starts when the clip ends.</li>
      <li><b>Playlists</b> — clip menu → <i>Add to playlist…</i>. A playlist can hold many clips, even several from the same track. <i>Save as playlist</i> from the queue keeps clip ranges.</li>
      <li><b>Schedules</b> — add a <i>Clip</i> item (its range is filled in), or give a Search/Favorite item a <b>Start</b> to skip an intro or an <b>End</b> to stop early. For example, the news from 0:40.</li>
    </ul>
    <h3 class="hsub">Good to know</h3>
    <ul class="bul">
      <li>A clip always starts at its start. Resume positions are only remembered for full tracks.</li>
      <li>Times can be a second or so off, because streams don’t seek frame-exactly.</li>
      <li>Live streams have no length, so they can’t have an end time.</li>
      <li>The end must be after the start, and not past the end of the track.</li>
    </ul>`);

  const queue = sec('queue', 'Queue & repeat', `
    <div class="demo" data-demo>
      <div class="qrow">${art(200)}<div class="meta"><div class="t">Deep Focus – Ambient Piano</div><div class="s">Calm Collective</div></div>
        <span class="iconbtn sm">${ic('up', 20)}</span><span class="iconbtn sm">${ic('down', 20)}</span><span class="iconbtn sm">${ic('x', 20)}</span></div>
      <div class="qrow">${art(300)}<div class="meta"><div class="t">Acoustic Guitar Covers</div><div class="s">Strings &amp; Things</div></div>
        <span class="iconbtn sm">${ic('up', 20)}</span><span class="iconbtn sm">${ic('down', 20)}</span><span class="iconbtn sm">${ic('x', 20)}</span></div>
    </div>
    <ul class="bul">
      <li><b>Add to queue</b> puts a track at the end. <b>Play next</b> puts it at the front. The current track is never interrupted.</li>
      <li><b>Where is the queue?</b> Tap the queue button ${ic("queue", 18)} on the mini-player (it shows how many tracks are waiting) or in Now Playing. If you queue something while nothing is playing, an <b>Up next</b> bar appears at the bottom: tap it to see the queue, or tap ▶ to start playing it.</li>
      <li>Tap a queued track to jump to it. Use the arrows to reorder, ✕ to remove.</li>
      <li>When a track ends, the next queued one starts by itself.</li>
    </ul>
    <div class="modes" data-demo>
      <span class="mode"><span class="iconbtn sm">${ic('repeat', 22)}</span>Off</span><span class="mode on"><span class="iconbtn sm on">${ic('repeat', 22)}</span>One</span><span class="mode on"><span class="iconbtn sm on">${ic('repeat', 22)}</span>Queue</span>
    </div>
    <p class="lead">Repeat <b>one</b> loops the current track. Repeat <b>queue</b> keeps cycling through the whole queue.</p>`);

  const send = sec('send', 'Send a file from iPhone', `
    <p class="lead">Play an audio file from WhatsApp (or Files, Voice Memos, Mail…) on the Pi from the iPhone’s <b>Share</b> menu. Set it up once in Apple’s <b>Shortcuts</b> app:</p>
    ${step(1, 'New shortcut', 'Open Shortcuts, tap <b>+</b>, and name it <b>Send to Pi</b>. Open its details (the <b>ⓘ</b> button) and turn on <b>Show in Share Sheet</b>.')}
    ${step(2, 'Choose what it accepts', 'At the top of the shortcut, tap the list of input types. Clear it, then select <b>Files</b> and <b>Media</b>.')}
    ${step(3, 'Add “Get Contents of URL”', `Set the URL to<br><code style="user-select:all;-webkit-user-select:all;word-break:break-all">${esc(location.origin)}/api/files</code><br>Show its options, set <b>Method</b> to POST and <b>Request Body</b> to Form. Add a field of type <b>File</b>, with the key <code>file</code> and the value <b>Shortcut Input</b>.`)}
    ${step(4, 'Show the answer', 'Add <b>Get Dictionary Value</b> and set its key to <code>message</code>. Then add <b>Show Notification</b> with that value.')}
    <p class="lead"><b>To use it:</b> in WhatsApp, hold the audio, then <i>Forward</i> → the share icon → <b>Send to Pi</b>. The first time, allow the shortcut to use your local network. Your iPhone must be on the same Wi-Fi as the Pi.</p>
    <ul class="bul">
      <li>It plays right away on the current output. To queue it instead, add <code>?play=last</code> to the end of the URL.</li>
      <li>Files are listed under <b>Favorites → Files</b>. Each one is deleted ${S.fileDays} days after it arrives, even if you starred it. To delete one sooner, hold it and choose <i>Delete file</i>.</li>
    </ul>`);

  const out = sec('out', 'Outputs (speakers & TV)', `
    <p class="lead">Tap the speaker chip at the top (or the speaker icon in Now Playing) to choose where sound goes. Only one output is active at a time, and playing audio moves over without restarting.</p>
    <div class="demo" data-demo>
      <div class="menuitem on">${ic('bluetooth', 22)}<span class="grow">Kitchen</span><small>Connected</small></div>
      <div class="menuitem">${ic('tv', 22)}<span class="grow">Living Room TV</span><small>Waking TV…</small><div class="spin"></div></div>
      <div class="menuitem">${ic('jack', 22)}<span class="grow">Wired (3.5mm)</span><small>Not available</small></div>
    </div>
    <ul class="bul">
      <li><b>Bluetooth</b> speakers are connected for you. Make sure the speaker is on and in range.</li>
      <li><b>TV (HDMI)</b> takes a few seconds: the Pi tries to switch the TV on and select its input first. If the TV stays dark, turn it on yourself.</li>
      <li><b>Wired</b> is the 3.5&nbsp;mm jack or a USB sound card.</li>
    </ul>`);

  const sched = sec('sched', 'Schedules', `
    <p class="lead">A schedule plays things for you at a set time, even when this page is closed. Example: the news every weekday at 7:30.</p>
    <div class="sched" data-demo><div class="time">07:30</div><div class="meta"><div style="font-weight:600">Morning news</div>
      <div class="s">Weekdays · 20 min · Kitchen</div><div class="s">🔍 “morning news briefing” +2 more</div></div><span class="switch on"></span></div>
    <div class="timeline" data-demo>
      <div class="tl-bar"><span class="seg1">News search</span><span class="seg2">Stock search</span><span class="seg3">Playlist</span></div>
      <div class="tl-ends"><span>07:30 starts</span><span class="stopflag">07:50 hard stop</span></div>
    </div>
    <p class="lead">Each schedule plays its <b>items in order</b>. An item can be:</p>
    <ul class="bul">
      <li><b>Search</b> 🔍 — searches YouTube fresh every time and plays the top result. Best for news and daily updates. A specific channel name in the query gives steadier results.</li>
      <li><b>Favorite / Clip</b> ★ — a specific saved track, or just a portion of it. Any search, favorite or clip item can also have a <b>start</b> (skip an intro) and <b>end</b>.</li>
      <li><b>Playlist</b> ☰ — all tracks of a playlist, in order.</li>
    </ul>
    <p class="lead">The <b>duration</b> is the total time for the whole sequence: playback stops exactly then, even mid-track. Use <i>Run now</i> inside a schedule to test it. Turn the switch off to pause a schedule without deleting it.</p>
    <p class="lead"><b>Volume:</b> a schedule can set its own level, such as the news at 30%. It is set before the first track and restored when the schedule's time is up (unless you changed it yourself).</p>
    <p class="lead">If something is already playing when a schedule starts, the schedule takes over.</p>`);

  const legend = [['star', 'Favorite (outline = not saved)'], ['starf', 'Favorite (filled = saved)'], ['queue', 'Queue'], ['repeat', 'Repeat'], ['moon', 'Sleep timer'],
    ['tag', 'Tags'], ['bluetooth', 'Bluetooth speaker'], ['tv', 'TV (HDMI)'], ['jack', 'Wired output'], ['more', 'More options'], ['up', 'Move up'], ['x', 'Remove']];
  const icons = sec('icons', 'Icon guide', `<div class="iconlegend">${legend.map(([i, l]) => `<div><span class="iconbtn sm" style="--accent:inherit">${ic(i, 22)}</span><span>${l}</span></div>`).join('')}</div>
    <p class="lead" style="margin-top:12px">The highlight color changes with each track. A colored icon means that option is on.</p>`);

  const tips = sec('tips', 'Troubleshooting', `
    <ul class="bul">
      <li><b>Nothing plays / “mpv is not running”</b> — the audio engine on the Pi is down. On the Pi: <code>systemctl --user restart mpv-idle pi-player</code>.</li>
      <li><b>Plays, but no sound</b> — check the output chip (top right) shows the speaker you expect and that it says Connected. Check the volume, and the mute icon in Now Playing.</li>
      <li><b>Search fails or gets slow</b> — YouTube changes often. On the Pi: <code>pip install -U yt-dlp</code> in the backend’s venv, then restart <code>pi-player</code>.</li>
      <li><b>Speaker “Not available”</b> — turn it on and bring it near the Pi, then tap it again.</li>
      <li><b>Schedule didn’t run</b> — check the switch is on, the day is selected, the Pi’s clock and timezone are right, and the output was reachable.</li>
    </ul>
    <p class="lead">${MOCK ? 'You are in <b>demo mode</b>: everything is fake and nothing makes sound. <a href="./" style="color:var(--accent)">Leave demo mode</a>.'
      : 'Want to practice without sound or changing anything? <button class="btn sm" data-a="mockhelp" style="margin-left:4px">Open demo mode</button>'}</p>`);

  return `<div class="help"><div class="hchips">${chips}</div>${start}${gestures}${np}${fav}${clips}${queue}${send}${out}${sched}${icons}${tips}</div>`;
}

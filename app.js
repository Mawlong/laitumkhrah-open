(function () {
  'use strict';

  /* =====================================================================
     The Uncs Pub Crawl 2026 — one night, seven bars, teams, points.
     Backend: Supabase (rooms, teams, entries) plus the photos bucket.
     Rooms are an append-only event log: every action is one row, so two
     phones can never overwrite each other.
     ===================================================================== */

  const SUPA = {
    url: "https://vdlttfzczvhmanbnllst.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZkbHR0ZnpjenZobWFuYm5sbHN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzQ2MDMsImV4cCI6MjExMjgxMDYwM30.NGLLYpEgalnV-ZmfQW-OkmpMWAMWOJlLNr-9Grr5nzo"
  };

  /* ---- the seven bars, in walking order. Shot bars serve everyone the same. ---- */
  /* Ryan's Bar is a house, not a venue: it opens and closes the loop, scores
     like any stop, and its drink is whatever the player picks. */
  const RYANS = { name: "Ryan's Bar", choice: true };
  const BARS = [
    RYANS,
    { name: "The Pitch", drink: ["Bottled beer", "Cider", "Gin and tonic", "Rum and coke", "Whiskey sour"] },
    { name: "Poinisuk", drink: ["Whiskey", "Vodka", "Rum", "Gin", "Tequila"] },
    { name: "Rooftop Bar", drink: ["Craft beer", "Pale ale", "Stout", "Lager", "Wheat beer", "IPA"] },
    { name: "Fusion Bar", shot: true, drink: ["One shot of tequila"] },
    { name: "Stairway 61", drink: ["Rum and coke", "Whiskey and coke", "Vodka cranberry", "Gin and tonic", "Lager"] },
    { name: "Roma", shot: true, drink: ["One shot of whiskey"] },
    RYANS
  ];
  /* the one value that sets the length of the night: every count reads this */
  const STOPS = BARS.length; /* the night reads this */

  const SCORE = { bar: 2, shot: 3, hand: 1, phrase: 1, letter: 2 };

  /* one colour per team, so a player can see whose phone they are holding.
     No gold (the lit stop owns that), and no red/green pair: blue, pink, violet, teal. */
  const TEAM_COLOURS = ["#56B4E9", "#CC79A7", "#8C7BFF", "#2BB3A3"];

  function drinkEmoji(drink) {
    const d = String(drink || "").toLowerCase();
    if (/shot of/.test(d)) return "🥃";
    if (/beer|cider|ale|stout|lager|wheat|ipa/.test(d)) return "🍺";
    if (/gin and tonic|vodka cranberry|cocktail/.test(d)) return "🍸";
    if (/whiskey|vodka|rum|gin|brandy|tequila/.test(d)) return "🥃";
    return "🥂";
  }

  function teamColour(team) {
    if (!team) return TEAM_COLOURS[0];
    if (team.colour) return team.colour;
    const i = (D.teams || []).findIndex((x) => x.id === team.id);
    return TEAM_COLOURS[(i < 0 ? 0 : i) % TEAM_COLOURS.length];
  }

  const NICKNAMES = [
    "Chalamet's Understudy", "Budget Tom Cruise", "Walmart Hemsworth", "Diet Bond",
    "Extra #3 from Titanic", "Stunt Double Depp", "Nic Cage's Cousin", "Gosling Cutout",
    "Low-Budget Leo", "Assistant to The Rock", "Pitt's Stand-In", "Keanu's Stunt Knee",
    "B-List Batman", "Rami Malek's Twin", "Spare Hemsworth", "Cage Rage Double",
    "De Niro's Barista", "Pacino's Voice Coach", "Travolta's Wig", "Stallone's Chef",
    "Clooney's Espresso Guy", "DiCaprio's Tux", "Brad's Body Double", "Denzel's Understudy",
    "Zendaya's Stylist", "The Other Chris", "Spare Captain America", "Generic Ryan",
    "Tom Hardy's Mumble", "Benedict's Coat", "Gyllenhaal's Beard", "Margot's Skate Double",
    "Anya's Chess Partner", "Pedro's Moustache", "Willem's Scream", "Nicole's Sunhat",
    "Cillian's Cheekbones", "Austin's Elvis", "Meryl's Understudy", "Spare McConaughey",
    "Keanu's Whisper", "Dwayne's Protein Shake", "Denzel's Trainer", "Geri's Double"
  ];

  const TEAM_NAMES = [
    "The Mistletoes", "Santa's Spares", "Rudolph's Rejects", "The Naughty List",
    "Frosty's Finest", "Tinsel Titans", "Grinch's Guests", "Jingle Bell Ends"
  ];

  const PHRASES = ["Besht", "Facts", "Ya"];

  /* ---------------- tiny helpers ---------------- */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const app = document.getElementById("app");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const round1 = (n) => Math.round(n * 10) / 10;
  const fmt = (n) => String(Math.round(n));

  function uuid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function makeCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 5; i++) out += A[Math.floor(Math.random() * A.length)];
    return out;
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* the unlock letters for one team at one bar: same on every phone, never sent */
  function lettersFor(room, teamId, bar, n) {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let seed = hashStr(room + "|" + teamId + "|" + bar);
    const out = [];
    for (let i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; out.push(A[seed % A.length]); }
    return out;
  }

  /* ---------------- the backend ---------------- */

  async function api(path, opts) {
    const o = opts || {};
    const headers = {
      apikey: SUPA.key,
      Authorization: "Bearer " + SUPA.key,
      "Content-Type": "application/json"
    };
    if (o.headers) Object.keys(o.headers).forEach((k) => { headers[k] = o.headers[k]; });
    const res = await fetch(SUPA.url + "/rest/v1/" + path, {
      method: o.method || "GET",
      headers: headers,
      body: o.body ? JSON.stringify(o.body) : undefined,
      cache: "no-store"
    });
    if (!res.ok) throw new Error("Supabase said " + res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function createRoom() {
    let code = makeCode();
    for (let tries = 0; tries < 5; tries++) {
      const found = await api("rooms?code=eq." + encodeURIComponent(code) + "&select=id");
      if (!found || !found.length) break;
      code = makeCode();
    }
    const rows = await api("rooms", { method: "POST", headers: { Prefer: "return=representation" }, body: [{ code: code, name: "The Uncs Pub Crawl 2026" }] });
    const roomId = rows[0].id;
    const log = await api("teams", { method: "POST", headers: { Prefer: "return=representation" }, body: [{ room_id: roomId, name: "__log", colour: "#0B1F16" }] });
    return { code: code, roomId: roomId, logTeam: log[0].id };
  }

  async function findRoom(code) {
    const rows = await api("rooms?code=eq." + encodeURIComponent(code) + "&select=id,code");
    return rows && rows.length ? rows[0] : null;
  }

  async function logTeamFor(roomId) {
    const rows = await api("teams?room_id=eq." + roomId + "&name=eq.__log&select=id");
    if (rows && rows.length) return rows[0].id;
    const made = await api("teams", { method: "POST", headers: { Prefer: "return=representation" }, body: [{ room_id: roomId, name: "__log", colour: "#0B1F16" }] });
    return made[0].id;
  }

  async function push(event) {
    const row = {
      room_id: S.roomId,
      team_id: S.logTeam,
      pub_index: typeof event.bar === "number" ? event.bar : 0,
      kind: "round",
      points: 0,
      photo_url: "json:" + JSON.stringify(event)
    };
    try {
      await api("entries", { method: "POST", body: [row] });
    } catch (err) {
      /* hold the exact event so the retry sends the same thing again */
      S.lastEvent = event;
      throw err;
    }
    S.lastEvent = null;
    await pull();
  }

  async function pull() {
    const rows = await api("entries?room_id=eq." + S.roomId + "&select=id,photo_url,created_at&order=created_at.asc,id.asc&limit=2000");
    S.rows = rows || [];
    paint();
  }

  async function uploadPhoto(blob) {
    const path = S.room + "/" + uuid() + ".jpg";
    const res = await fetch(SUPA.url + "/storage/v1/object/photos/" + path, {
      method: "POST",
      headers: { apikey: SUPA.key, Authorization: "Bearer " + SUPA.key, "Content-Type": "image/jpeg", "x-upsert": "true" },
      body: blob
    });
    if (!res.ok) throw new Error("Upload failed (" + res.status + ")");
    return SUPA.url + "/storage/v1/object/public/photos/" + path;
  }

  /* ---------------- state ---------------- */

  const LS = "uncs-pub-crawl-2026";
  const MUTE = "uncs-mute";
  const S = {
    view: "land",
    room: null,
    roomId: null,
    logTeam: null,
    me: null,
    rows: [],
    joinCode: "",
    nameDraft: "",
    nameMode: "create",
    travel: null,
    savedView: null,
    beatTarget: null,
    seenBar: null,       // the bar this phone last knew the team to be on
    beating: false,      // a beat is playing, so a poll must not start a second one
    nick: null,
    busy: false,
    error: "",
    started: false,
    myTeam: null,
    pending: null,       // {bar, kind} waiting on the camera
    sizeDraft: 2,
    rules: null,         // null = not decided yet, true = showing
    extraTeam: null,
    unlockDraft: "",
    panel: null,         // 'penalty' | 'bonus'
    penaltyKind: "hand",
    phrase: "Besht",
    targetTeam: null,
    muted: false,
    tuneOff: false,
    tuneWasPlaying: false
  };

  /* ---- the carol: starts on the first tap, runs until the game does ---- */
  const tune = document.getElementById("tune");
  function tuneOn() {
    if (!tune || S.muted || S.tuneOff || D.started) return;
    const p = tune.play();
    if (p && p.catch) p.catch(function () {});
  }
  function tunePause() { if (tune) { try { tune.pause(); } catch (e) {} } }
  function muteBtn(top) {
    return '<button class="mute' + (top ? " mute-top" : "") + '" data-act="mute" aria-label="' +
      (S.muted ? "Unmute the music" : "Mute the music") + '">' + (S.muted ? "🔇" : "🔊") + '</button>';
  }

  function saveIdentity() {
    try {
      localStorage.setItem(LS, JSON.stringify({ room: S.room, roomId: S.roomId, logTeam: S.logTeam, me: S.me, view: S.view, draft: S.unlockDraft }));
    } catch (e) {}
  }
  function loadIdentity() {
    try {
      const raw = localStorage.getItem(LS);
      if (!raw) return false;
      const it = JSON.parse(raw);
      if (!it || !it.room || !it.me) return false;
      S.room = it.room; S.roomId = it.roomId; S.logTeam = it.logTeam; S.me = it.me;
      S.savedView = it.view || null;
      S.unlockDraft = it.draft || "";
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- folding the log ---------------- */

  function parseRow(row) {
    const raw = row.photo_url || "";
    if (raw.indexOf("json:") === 0) {
      try { return JSON.parse(raw.slice(5)); } catch (e) { return null; }
    }
    return null;
  }

  function derive() {
    const d = {
      players: [], size: 2, started: false, teams: [], unlocks: {}, skips: {}, exits: [], shots: [],
      penalties: [], bonuses: [], extras: [], reveals: [], host: null, ended: false, gone: {}
    };
    const seen = {};
    S.rows.forEach((row) => {
      const ev = parseRow(row);
      if (!ev || !ev.e) return;
      if (ev.e === "room") { if (ev.host) d.host = ev.host; }
      if (ev.e === "host" && ev.p) d.host = ev.p;
      if (ev.e === "end") d.ended = true;
      if (ev.e === "player") {
        if (!seen[ev.p]) { seen[ev.p] = true; d.players.push({ p: ev.p, n: ev.n, nick: ev.nick || null }); }
      }
      if (ev.e === "leave" && ev.p) { d.gone[ev.p] = true; }
      if (ev.e === "settings") d.size = ev.size;
      if (ev.e === "start") { d.started = true; d.teams = ev.teams; }
      if (ev.e === "unlock") d.unlocks[ev.team + ":" + ev.bar] = true;
      if (ev.e === "exit") d.exits.push(ev);
      if (ev.e === "shot") d.shots.push(ev);
      if (ev.e === "photo") d.extras.push(ev);
      if (ev.e === "shot_skip") d.skips[ev.team + ":" + ev.bar] = true;
      if (ev.e === "penalty") d.penalties.push(ev);
      if (ev.e === "penalty_off") d.penalties.forEach((p) => { if (p.id === ev.id) p.removed = true; });
      if (ev.e === "bonus") d.bonuses.push(ev);
      if (ev.e === "bonus_off") d.bonuses.forEach((b) => { if (b.id === ev.id) b.removed = true; });
      if (ev.e === "reveal") d.reveals.push(ev);
    });
    d.players = d.players.filter((p) => !d.gone[p.p]);
    if (d.host && d.gone[d.host]) d.host = d.players.length ? d.players[0].p : null;
    d.penalties = d.penalties.filter((p) => !p.removed);
    d.bonuses = d.bonuses.filter((b) => !b.removed);
    return d;
  }

  function teamOf(d, pid) {
    return d.teams.filter((t) => t.members.indexOf(pid) >= 0)[0] || null;
  }
  function playerName(d, pid) {
    const p = d.players.filter((x) => x.p === pid)[0];
    return p ? p.n : "Someone";
  }
  function teamPoints(d, teamId) {
    let pts = 0;
    d.exits.forEach((e) => { if (e.team === teamId) pts += SCORE.bar; });
    d.shots.forEach((s) => { if (s.team === teamId) pts += SCORE.shot; });
    d.penalties.forEach((x) => {
      if (x.against === teamId) pts -= SCORE[x.kind] || SCORE.hand;
    });
    d.bonuses.forEach((b) => { if (b.to === teamId) pts += Number(b.points) || 0; });
    d.reveals.forEach((x) => { if (x.team === teamId) pts -= SCORE.letter; });
    return round1(pts);
  }
  function barsDone(d, teamId) { return d.exits.filter((e) => e.team === teamId).length; }

  /* the bar a team is on: a shot bar stays open until the shot is logged or skipped */
  function barIndexFor(d, teamId) {
    for (let k = 0; k < STOPS; k++) {
      const exited = d.exits.some((e) => e.team === teamId && e.bar === k);
      /* a shot bar holds the team until the shot is logged or skipped,
         even after the selfie, so the shot can never be walked past */
      if (BARS[k].shot) {
        const shot = d.shots.some((x) => x.team === teamId && x.bar === k);
        if (!shot && !d.skips[teamId + ":" + k]) return k;
      }
      if (!exited) return k;
    }
    return STOPS;
  }
  function drinkFor(teamId, bar) {
    const b = BARS[bar];
    if (!b) return "";
    if (b.choice) return "A drink of your choice";
    const d = D;
    const idx = Math.max(0, d.teams.map((t) => t.id).indexOf(teamId));
    return b.drink[idx % b.drink.length];
  }

  let D = { players: [], size: 2, started: false, teams: [], unlocks: {}, skips: {}, exits: [], shots: [], penalties: [], bonuses: [], extras: [], reveals: [], host: null, ended: false, gone: {} };

  /* ---------------- photo frame ---------------- */

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture could not be read.")); };
      img.src = url;
    });
  }

  async function framePhoto(file, meta) {
    const img = await loadImage(file);
    const W = 1080, H = 1920, band = 288, edge = 18, top = H - band;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    const face = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    /* the picture fills the story: cover crop, never letterboxed */
    const scale = Math.max(W / img.width, H / img.height);
    const dw = img.width * scale, dh = img.height * scale;
    x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    /* pine edges and the band at the bottom */
    x.fillStyle = "#0B1F16";
    x.fillRect(0, 0, W, edge);
    x.fillRect(0, 0, edge, top);
    x.fillRect(W - edge, 0, edge, top);
    x.fillRect(0, top, W, band);
    x.fillStyle = "#C93B2E";
    x.fillRect(0, top, W, 10);
    /* a pine treeline with snow on the tips, along the bottom edge */
    const tw = 70, th = 76;
    for (let i = 0, px = -24; px < W + 24; px += tw - 8, i++) {
      const h = (i % 2 ? 0.6 : 1) * th;
      x.fillStyle = "#1A402D";
      x.beginPath();
      x.moveTo(px, H);
      x.lineTo(px + tw, H);
      x.lineTo(px + tw / 2, H - h);
      x.closePath();
      x.fill();
      x.fillStyle = "#F3F7F4";
      x.beginPath();
      x.arc(px + tw / 2, H - h, 5, 0, Math.PI * 2);
      x.fill();
    }
    /* the words: the crawl, the bar, the stop */
    x.textBaseline = "alphabetic";
    /* the stop count sits on the right, so the crawl name and the year get the rest */
    x.textAlign = "right";
    x.fillStyle = "#E85C4A";
    x.font = "700 36px " + face;
    const stopTxt = "STOP " + meta.stop + "/" + meta.total;
    x.fillText(stopTxt, W - 52, top + 82);
    const stopW = x.measureText(stopTxt).width;
    const words = "THE UNCS PUB CRAWL 2026";
    const room = W - 52 - 52 - stopW - 28;
    let crawl = 42;
    for (;;) {
      x.font = "700 " + crawl + "px " + face;
      let w = 0;
      for (let i = 0; i < words.length; i++) w += x.measureText(words[i]).width + 4;
      if (w <= room || crawl <= 26) break;
      crawl -= 2;
    }
    x.textAlign = "left";
    x.fillStyle = "#E2ECE6";
    let px = 52;
    for (let i = 0; i < words.length; i++) { x.fillText(words[i], px, top + 82); px += x.measureText(words[i]).width + 4; }
    x.fillStyle = "#F3F7F4";
    let size = 96;
    do {
      x.font = "700 " + size + "px " + face;
      size -= 2;
    } while (size > 52 && x.measureText(meta.bar).width > W - 104);
    x.fillText(meta.bar, 50, top + 176);
    return await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.9));
  }

  /* ---------------- screens ---------------- */

  function nav(active) {
    return '<div class="nav">' +
      ['map', 'board', 'album'].map((v) =>
        '<button class="' + (active === v ? 'on' : '') + '" data-act="tab" data-view="' + v + '">' +
        (v === 'map' ? 'Route' : v === 'board' ? 'Board' : 'Photos') + '</button>'
      ).join('') + '</div>';
  }

  function viewLand() {
    return '<div class="screen land">' +
      '<div class="land-photo" role="img" aria-label="The Uncs in the car, Santa hats on"></div>' +
      '<div class="land-scrim"></div>' +
      '<div class="land-body">' +
      '<h1>The Uncs Pub Crawl 2026\u00a0🎄</h1>' +
      '<p class="land-line">Eight stops and an unforgettable night.</p>' +
      '<div class="land-actions">' +
      '<button class="primary" data-act="create">Create a room</button>' +
      '<button data-act="goJoin">Join a room</button>' +
      '</div>' +
      '</div>' + muteBtn() +
      '</div>';
  }

  function viewName() {
    return '<div class="screen midcol">' +
      '<div class="top"><h2>Your name</h2></div>' +
      '<p class="dim">This is how the rest of the room sees you.</p>' +
      '<input id="nameInput" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="18" placeholder="e.g. Dara" value="' + esc(S.nameDraft) + '">' +
      '<button class="primary' + (S.busy ? " busy" : "") + '" data-act="doCreate"' + (S.busy ? " disabled" : "") + '>' + (S.busy ? "Making the room…" : "Create the room") + '</button>' +
      '<button class="quiet" data-act="back">Back</button>' +
      '</div>';
  }

  function viewJoin() {
    return '<div class="screen">' +
      '<div class="top"><h2>Join a room</h2></div>' +
      '<p class="dim">Type the code the host read out, and your name.</p>' +
      '<input id="codeInput" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="5" placeholder="5-letter code" value="' + esc(S.joinCode) + '">' +
      '<input id="nameInput" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="18" placeholder="Your name" value="' + esc(S.nameDraft) + '">' +
      '<button class="primary" data-act="join">Join the room</button>' +
      '<button class="quiet" data-act="back">Back</button>' +
      '</div>';
  }

  function viewLobby() {
    const isHost = D.host && S.me && D.host === S.me.p;
    const players = D.players;
    const rows = players.map((p) =>
      '<div class="row"><span class="name">' + esc(p.n) + (p.p === S.me.p ? ' <span class="label">you</span>' : '') +
      (p.p === D.host ? ' <span class="pill">host</span>' : '') + '</span></div>'
    ).join("");
    const sizeBtns = [2, 3, 4, 5].map((n) =>
      '<button class="' + (S.sizeDraft === n ? 'on' : '') + '" data-act="size" data-n="' + n + '">' + n + '</button>'
    ).join("");
    const nTeams = Math.max(1, Math.floor(players.length / S.sizeDraft));
    const remainder = players.length % S.sizeDraft;

    let hostBlock = "";
    if (isHost) {
      hostBlock =
        '<div class="card">' +
        '<div class="label">Players in a team</div>' +
        '<div class="seg" style="margin-top:8px">' + sizeBtns + '</div>' +
        '<p class="small" style="margin-top:10px">' + (players.length < 4
          ? "You need at least 4 players to draw teams."
          : nTeams + ' team' + (nTeams === 1 ? '' : 's') + (remainder ? ', one extra player to place' : '') + '.') + '</p>' +
        '</div>' +
        (S.panel === "extra" ? viewExtraChooser() : "") +
        '<button class="primary" data-act="start" ' + (players.length < 4 ? 'disabled' : '') + '>Start the game</button>';
    } else {
      hostBlock = '<p class="dim">Waiting for the host to start the game.</p>' +
        '<button class="quiet" data-act="takeHost">Take over as host</button>';
    }

    return '<div class="screen">' +
      '<div class="top"><h2>Lobby 🎅</h2><span class="spacer"></span><span class="pill">Room <b style="margin-left:4px">' + esc(S.room) + '</b></span></div>' +
      '<div class="card players"><div class="label">In the room (' + players.length + ')</div><div class="rows">' + rows + '</div></div>' +
      hostBlock +
      '<button class="quiet" data-act="leave">Leave this room</button>' +
      '</div>';
  }

  function viewExtraChooser() {
    const n = D.players.length, size = S.sizeDraft;
    const count = Math.max(1, Math.floor(n / size));
    let btns = "";
    for (let i = 0; i < count; i++) {
      btns += '<button class="' + (S.extraTeam === i ? 'on' : '') + '" data-act="extra" data-i="' + i + '">Team ' + (i + 1) + '</button>';
    }
    return '<div class="card"><div class="label">The extra player joins</div>' +
      '<div class="seg" style="margin-top:8px">' + btns + '</div>' +
      '<p class="small" style="margin-top:8px">' + (S.extraTeam == null ? "Pick a team for the odd player out." : "Team " + (S.extraTeam + 1) + " takes the extra player.") + '</p></div>';
  }

  /* the code, whether the player typed the whole thing or only the others */
  function codeFromDraft(draft, letters, idx) {
    const d = (draft || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (d.length === letters.length) return d;
    if (d.length === letters.length - 1) {
      const out = letters.slice();
      let k = 0;
      for (let i = 0; i < letters.length; i++) if (i !== idx) out[i] = d[k++];
      return out.join("");
    }
    return d;
  }

  function paintSlots() {
    const t = S.myTeam;
    if (!t) return;
    const bar = barIndexFor(D, t.id);
    const idx = t.members.indexOf(S.me.p);
    const draft = (S.unlockDraft || "").toUpperCase().replace(/[^A-Z]/g, "");
    const els = document.querySelectorAll(".slots .slot");
    const shown = D.reveals.filter((x) => x.team === t.id && x.bar === bar).map((x) => x.i);
    let k = 0, waiting = [];
    for (let i = 0; i < els.length; i++) {
      if (i === idx) continue;
      const c = draft[k++] || "";
      els[i].textContent = c || "·";
      els[i].className = "slot" + (c ? "" : " empty");
      if (!c && shown.indexOf(i) < 0) waiting.push(playerName(D, t.members[i]));
    }
    const wl = document.getElementById("waitline");
    if (wl) wl.textContent = waiting.length ? "Waiting on " + waiting.join(" and ") : "";
  }

  function viewBeat() {
    const b = S.beat;
    const done = '<div class="card in">' +
      '<div class="label pine">Done</div>' +
      '<p class="barname">' + esc(b.name) + '</p>' +
      '<p class="drink">' + b.line + '</p>' +
      '</div>';
    if (b.phase === 1) {
      /* hold: the stop you just closed, then three dots while it builds */
      return '<div class="screen beat">' + done +
        '<div class="holddots"><i></i><i></i><i></i></div>' +
        nav("map") +
        '</div>';
    }
    const landed = b.end
      ? '<p class="nextkicker">That was the last one</p><p class="nextname">The night is over 🎄</p>'
      : '<p class="nextkicker">' + (b.same ? 'Still to come' : 'Next stop') + '</p><p class="nextname">' + esc(b.next) + '</p>';
    return '<div class="screen beat">' + done + '<div class="nextland">' + landed + '</div>' + nav("map") + '</div>';
  }

  function viewBar() {
    const t = S.myTeam;
    if (S.beat) return viewBeat();
    const bar = barIndexFor(D, t.id);
    const names = t.members.map((p) => playerName(D, p)).join(", ");
    const head =
      '<button class="backlink" data-act="tab" data-view="map">‹ The route</button>' +
      '<p class="small" style="margin:0;letter-spacing:0.08em;text-transform:uppercase">Stop ' + Math.min(bar + 1, STOPS) + ' of ' + STOPS + '</p>' +
      '<div class="top" style="margin-top:-12px"><h2>' + (bar < STOPS ? esc(BARS[bar].name) : "The route is done 🎄") + '</h2></div>' +
      '<p class="small" style="margin:-8px 0 0"><i class="tdot" style="--tc:' + teamColour(t) + '"></i>' +
      '<b style="color:' + teamColour(t) + '">' + esc(t.name) + '</b> · ' + esc(names) +
      ' · <b style="color:' + teamColour(t) + '">' + fmt(teamPoints(D, t.id)) + ' pts</b></p>';

    if (bar >= STOPS) {
      return '<div class="screen">' + head +
        '<div class="card"><p style="margin:0;font-weight:700">Every bar done 🎄</p>' +
        '<p class="small" style="margin-top:6px">See where the points landed.</p></div>' +
        nav("map") +
        '</div>';
    }

    const b = BARS[bar];
    const teamId = t.id;
    const unlocked = !!D.unlocks[teamId + ":" + bar];
    const exit = D.exits.filter((e) => e.team === teamId && e.bar === bar)[0];
    const shot = D.shots.filter((s) => s.team === teamId && s.bar === bar)[0];
    const skipped = !!D.skips[teamId + ":" + bar];
    const letters = lettersFor(S.room, teamId, bar, t.members.length);
    const idx = t.members.indexOf(S.me.p);

    let body = "";
    if (!unlocked) {
      const draft = (S.unlockDraft || "").toUpperCase().replace(/[^A-Z]/g, "");
      let slots = "", k = 0;
      const shown = D.reveals.filter((x) => x.team === teamId && x.bar === bar).map((x) => x.i);
      for (let i = 0; i < letters.length; i++) {
        if (i === idx) {
          slots += '<span class="slot mine">' + esc(letters[i]) + '</span>';
        } else {
          const c = draft[k++] || "";
          const hint = !c && shown.indexOf(i) >= 0 ? '<i class="hint">' + esc(letters[i]) + '</i>' : "·";
          slots += '<span class="slot' + (c ? "" : " empty") + (shown.indexOf(i) >= 0 ? " shown" : "") + '">' + (c || hint) + '</span>';
        }
      }
      const full = draft.length >= letters.length - 1;
      /* name the phones the code is still waiting on */
      let kk = 0, waiting = [];
      for (let i = 0; i < letters.length; i++) {
        if (i === idx) continue;
        const c = draft[kk++] || "";
        if (!c && shown.indexOf(i) < 0) waiting.push(playerName(D, t.members[i]));
      }
      const waitLine = '<p class="waitline" id="waitline">' +
        (waiting.length ? 'Waiting on ' + esc(waiting.join(" and ")) : "") + '</p>';
      body =
        '<p class="unlockline">To start at this bar, unlock it. Ask your teammates for their letter.</p>' +
        '<div class="slots' + (full ? " full" : "") + '" data-act="codeArea" style="--tc:' + teamColour(t) + '">' + slots +
        '<input id="unlockInput" inputmode="text" enterkeyhint="done" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="' + letters.length + '" value="' + esc(draft) + '" aria-label="The team code">' +
        '</div>' +
        waitLine +
        '<button class="primary' + (full ? " ready" : "") + '" data-act="unlock">Unlock ' + esc(b.name) + '</button>';
    } else if (!exit) {
      /* the drink had its moment in the reveal; this screen is the selfie step */
      body =
        '<div class="card">' +
        '<div class="label">Exit</div>' +
        '<p class="small" style="margin-top:2px">The team selfie is your exit. It moves you on and scores +' + SCORE.bar + '.</p>' +
        '<button class="primary" data-act="photo" data-kind="exit" style="margin-top:10px">Take the team selfie</button>' +
        '</div>';
    } else if (b.shot && !shot && !skipped) {
      body =
        '<div class="card in">' +
        '<div class="label pine">Shot bar</div>' +
        '<div class="drinkline"><span class="emoji">' + drinkEmoji(b.drink[0]) + '</span>' +
        '<span class="drink">' + esc(b.drink[0]) + '</span></div>' +
        '<p class="small" style="margin:6px 0 0">Your team has to drink</p>' +
        '</div>' +
        '<button class="primary" data-act="photo" data-kind="shot">Photo of the shot (+' + SCORE.shot + ')</button>' +
        '<button class="quiet" data-act="skipShot">We skipped the shot</button>';
    } else {
      const nextBar = BARS[bar + 1];
      body =
        '<div class="card"><p style="margin:0;font-weight:700">' + esc(b.name) + ' is done.</p>' +
        '<p class="small" style="margin-top:6px">' + (nextBar ? 'Next: ' + esc(nextBar.name) : 'That was the last bar.') + '</p></div>' +
        '<button class="primary" data-act="nextBar">' + (nextBar ? 'Next bar' : 'See the board') + '</button>';
    }

    const centred = !unlocked || !exit || (b.shot && !shot && !skipped);
    return '<div class="screen teamed' + (centred ? " mid" : "") + '" style="--tc:' + teamColour(t) + '">' + head +
      (centred ? '<div class="midwrap">' + body + '</div>' : body) + nav("map") + '</div>';
  }

  /* the progress view: every stop, what the room has closed, what is next */
  function viewMap() {
    const t = S.myTeam;
    const mine = t ? barIndexFor(D, t.id) : STOPS;
    const teams = D.teams;
    const total = teams.length;
    const roomDone = BARS.filter((b, i) => teams.some((x) => D.exits.some((e) => e.team === x.id && e.bar === i))).length;
    const PTS = [[64, 408], [44, 300], [60, 186], [152, 92], [262, 142], [294, 262], [250, 380], [64, 408]];
    const route = PTS.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ");
    const rows = boardRows();
    const pills = rows.map((r) => {
      const c = teamColour(r.t);
      return '<span class="score' + (t && r.t.id === t.id ? " me" : "") + '" style="--tc:' + c + '">' +
        '<i class="tdot"></i>' +
        '<b>' + esc(r.t.name) + '</b>' + fmt(r.pts) + '</span>';
    }).join("");
    const pins = BARS.map((b, i) => {
      const travelling = !!S.travel;
      const isDone = i < mine;
      const isNow = !D.ended && i === mine && mine < STOPS && !travelling;
      const isNext = !D.ended && (i === mine + 1 || (travelling && i === mine));
      const named = isDone || isNow || isNext || D.ended;
      const x = PTS[i][0], y = PTS[i][1];
      const cls = isDone ? "pin done" : isNow ? "pin now" : isNext ? "pin next" : "pin far";
      const r = isDone ? 9 : isNow ? 11 : isNext ? 8 : D.ended ? 7 : 4;
      const anchor = x < 120 ? "start" : x > 220 ? "end" : "middle";
      const halo = isNow ? '<circle cx="' + x + '" cy="' + y + '" r="22" class="halo"/>' : "";
      /* the last stop sits on the first pin, so its label goes above the line */
      const labelY = i === STOPS - 1 ? y - 16 : y + 26;
      const label = named
        ? '<text x="' + x + '" y="' + labelY + '" text-anchor="' + anchor + '" class="pinlabel' + (isNow ? " on" : "") + '">' + esc(b.name) + '</text>'
        : "";
      return '<g class="' + cls + '">' + halo +
        '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" class="core"/>' + label + '</g>';
    }).join("");
    const line = D.ended ? "The night is over."
      : mine >= STOPS ? "Every stop closed 🎄"
      : S.travel ? "On to " + esc(BARS[S.travel.to].name)
      : "";
    const trav = S.travel
      ? '<circle cx="0" cy="0" r="11" class="travcore" style="--fx:' + PTS[S.travel.from][0] + 'px;--fy:' + PTS[S.travel.from][1] + 'px;--tx:' + PTS[S.travel.to][0] + 'px;--ty:' + PTS[S.travel.to][1] + 'px"/>'
      : "";
    const openBtn = (!D.ended && !S.travel && mine < STOPS)
      ? '<button class="primary" data-act="goBar">Open ' + esc(BARS[mine].name) + '</button>'
      : "";
    return '<div class="screen">' +
      '<div class="top"><h2>The route 🎄</h2></div>' +
      '<div class="scores">' + pills + '</div>' +
      '<div class="mapcard">' +
      '<svg class="mapdraw" viewBox="0 0 340 520" preserveAspectRatio="xMidYMid meet" aria-label="The route">' +
      '<defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse">' +
      '<path d="M34 0H0V34" fill="none" stroke="#CFE3D6" stroke-opacity="0.06" stroke-width="1"/></pattern></defs>' +
      '<rect width="340" height="520" fill="#08150F"/>' +
      '<rect width="340" height="520" fill="url(#grid)"/>' +
      '<polygon points="0,170 340,30 340,106 0,246" fill="#CFE3D6" fill-opacity="0.035"/>' +
      '<polygon points="0,390 340,250 340,300 0,440" fill="#CFE3D6" fill-opacity="0.025"/>' +
      '<path d="' + route + '" fill="none" stroke="#9BD6AE" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>' +
      pins + trav +
      '</svg>' +
      '</div>' +
      (openBtn || (line ? '<p class="small" style="margin:0;text-align:center">' + line + '</p>' : "")) +
      nav("map") +
      '</div>';
  }

  function viewReveal() {
    const r = S.reveal;
    const bits = ["🍺", "🍸", "🥃", "✨", "🎉"];
    const spread = [[-58, -52, -14], [56, -48, 12], [-64, 26, -6], [62, 30, 16], [0, -74, 0]];
    return '<div class="screen reveal" style="--tc:' + r.colour + '">' +
      '<div class="burst">' + bits.map((b, i) =>
        '<span style="--dx:' + spread[i][0] + 'px;--dy:' + spread[i][1] + 'px;--rot:' + spread[i][2] + 'deg;animation-delay:' + (i * 0.03).toFixed(2) + 's">' + b + '</span>'
      ).join("") + '</div>' +
      '<p class="reveal-kicker">You are in · ' + esc(r.name) + '</p>' +
      '<div class="reveal-drink"><span class="big-emoji">' + r.emoji + '</span>' +
      '<span class="drink-name">' + esc(r.drink) + '</span></div>' +
      '<p class="reveal-line">Your team has to drink</p>' +
      '<button class="primary" data-act="photo" data-kind="exit" style="margin-top:10px">Take the team selfie</button>' +
      '</div>';
  }

  /* the get-ready beat when the room starts */
  function viewReady() {
    const t = S.myTeam;
    return '<div class="screen ready" style="--tc:' + teamColour(t) + '">' +
      '<div class="ready-trail">' + BARS.map((b, i) =>
        '<span style="animation-delay:' + (i * 0.14).toFixed(2) + 's">' + (i === 0 ? "🎄" : "•") + '</span>'
      ).join("") + '</div>' +
      '<h1 class="ready-h">Get ready</h1>' +
      '<p class="ready-team"><i class="tdot big" style="--tc:' + teamColour(t) + '"></i>' +
      esc(t ? t.name : "Your team") + '</p>' +
      '<p class="small" style="text-align:center">First stop: <b>' + esc(BARS[0].name) + '</b></p>' +
      '</div>';
  }

  /* the rules, once, as the night begins */
  const RULES = [
    ["🍺", "+2 for every bar your team gets into."],
    ["🥃", "+3 for a shot at a shot bar."],
    ["🤳", "You leave each bar with a team selfie."],
    ["🖐️", "Right hand only. Wrong hand costs points."],
    ["🤐", "Banned: \u201cBesht\u201d, \u201cfacts\u201d, \u201cya\u201d. Each one costs points."],
    ["📉", "Scores can go negative."],
    ["🥴", "Last team takes a shot at the end."],
    ["🔤", "Each of you gets a letter. The team needs all of them."]
  ];

  function viewRules() {
    return '<div class="screen rules" style="--tc:' + teamColour(S.myTeam) + '">' +
      '<h1 class="rules-h">The rules</h1>' +
      '<ul class="rules-list">' + RULES.map((r) =>
        '<li><span class="re">' + r[0] + '</span><span>' + r[1] + '</span></li>'
      ).join("") + '</ul>' +
      '<button class="primary" data-act="rulesGo">Let\u2019s go</button>' +
      '</div>';
  }

  function anyProgress(d) {
    return d.exits.length > 0 || d.shots.length > 0 || Object.keys(d.unlocks).length > 0;
  }

  function boardRows() {
    const teams = D.teams.map((t) => ({
      t: t,
      pts: teamPoints(D, t.id),
      bars: barsDone(D, t.id)
    })).sort((a, b) => (b.pts - a.pts) || (b.bars - a.bars) || a.t.name.localeCompare(b.t.name));
    return teams;
  }

  function viewBoard() {
    const rows = boardRows();
    const list = rows.map((r, i) =>
      '<div class="row' + (S.myTeam && r.t.id === S.myTeam.id ? " mine" : "") + '" style="--tc:' + teamColour(r.t) + '">' +
      '<i class="tdot"></i>' +
      '<span class="name">' + (i + 1) + '. ' + esc(r.t.name) +
      '<span class="small" style="display:block;font-weight:400">' + r.bars + ' of ' + STOPS + ' bars</span></span>' +
      '<span class="pts' + (r.pts < 0 ? ' neg' : '') + '">' + fmt(r.pts) + '</span>' +
      '</div>'
    ).join("");

    if (S.panel === "end") {
      return '<div class="screen">' +
        '<div class="top"><h2>Board 🎄</h2></div>' +
        viewEndPanel() +
        nav("board") +
        '</div>';
    }

    const last = rows[rows.length - 1];
    const lastNote = rows.length > 1
      ? '<p class="note">Last place takes a shot 🥃 ' + esc(last.t.name) + ' is on it right now.</p>'
      : "";

    const penalties = D.penalties.map((p) =>
      '<div class="row"><span class="name">' + esc(playerName(D, p.by)) + ' caught ' + esc(teamNameOf(p.against)) +
      '<span class="small" style="display:block;font-weight:400">' + (p.kind === "phrase" ? "banned phrase: " + esc(p.label || "Besht") : "wrong hand") + ' · ' + SCORE[p.kind] + ' points</span></span>' +
      (!D.ended && p.by === S.me.p ? '<button class="tiny ghost" data-act="undoPenalty" data-id="' + esc(p.id) + '">Remove</button>' : '') +
      '</div>'
    ).join("");

    const bonuses = D.bonuses.map((b) =>
      '<div class="row"><span class="name">' + esc(teamNameOf(b.to)) + ' +' + b.points +
      '<span class="small" style="display:block;font-weight:400">witnessed by ' + esc(playerName(D, b.by)) + ' · ' + esc(b.label || "bonus") + '</span></span>' +
      (!D.ended && b.by === S.me.p ? '<button class="tiny ghost" data-act="undoBonus" data-id="' + esc(b.id) + '">Remove</button>' : '') +
      '</div>'
    ).join("");

    let panel = "";
    if (S.panel === "penalty") panel = viewPenaltyPanel();
    if (S.panel === "bonus") panel = viewBonusPanel();
    if (S.panel === "end") panel = viewEndPanel();

    const seg = D.ended ? "" :
      '<div class="seg">' +
      '<button data-act="panel" data-panel="penalty">Add a penalty</button>' +
      '<button data-act="panel" data-panel="bonus">Add points</button>' +
      '</div>';
    const revealRows = (!D.ended && D.host === S.me.p) ? D.teams.map((t) => {
      const bar = barIndexFor(D, t.id);
      if (bar >= STOPS) return "";
      const letters = lettersFor(S.room, t.id, bar, t.members.length);
      const shown = D.reveals.filter((x) => x.team === t.id && x.bar === bar).map((x) => x.i);
      const mine = t.members.indexOf(S.me.p);
      const left = letters.map((l, i) => i).filter((i) => shown.indexOf(i) < 0 && i !== mine);
      if (!left.length) return "";
      return '<div class="row"><span class="name">' + esc(t.name) +
        '<span class="small" style="display:block;font-weight:400">' + esc(BARS[bar].name) + ' · stuck without a letter</span></span>' +
        '<button class="tiny ghost" data-act="reveal" data-team="' + esc(t.id) + '">Reveal \u22122</button></div>';
    }).join("") : "";
    const revealCard = revealRows
      ? '<div class="card"><div class="label">Reveal a missing letter</div><div class="rows">' + revealRows + '</div>' +
        '<p class="small" style="margin:8px 0 0">Only for a phone that is really gone. Costs the team ' + SCORE.letter + ' points.</p></div>'
      : "";

    const endControl = (D.host === S.me.p && !D.ended && S.panel !== "end")
      ? '<button class="outline" data-act="panel" data-panel="end">End the night</button>' : "";

    return '<div class="screen">' +
      '<div class="top"><h2>' + (D.ended ? 'Final board 🎄' : 'Board 🎄') + '</h2></div>' +
      '<div class="card"><div class="rows">' + list + '</div></div>' +
      lastNote +
      (D.ended ? '<p class="small" style="margin:2px 0 0">The night is over. The photos are still in Photos.</p>' : '') +
      (D.ended ? '<button class="primary" data-act="leave">Back to the home screen</button>' : '') +
      seg +
      panel +
      revealCard +
      (penalties ? '<div class="card"><div class="label">Penalties</div><div class="rows">' + penalties + '</div></div>' : "") +
      (bonuses ? '<div class="card"><div class="label">Bonus points</div><div class="rows">' + bonuses + '</div></div>' : "") +
      endControl +
      nav("board") +
      '</div>';
  }

  function teamNameOf(teamId) {
    const t = D.teams.filter((x) => x.id === teamId)[0];
    return t ? t.name : "a team";
  }

  function viewPenaltyPanel() {
    const others = D.teams.filter((t) => !S.myTeam || t.id !== S.myTeam.id);
    const teamBtns = others.map((t) =>
      '<button class="' + (S.targetTeam === t.id ? 'on' : '') + '" data-act="pickTarget" data-id="' + esc(t.id) + '">' + esc(t.name) + '</button>'
    ).join("");
    const kindBtns = ['hand', 'phrase'].map((k) =>
      '<button class="' + (S.penaltyKind === k ? 'on' : '') + '" data-act="pickKind" data-k="' + k + '">' + (k === 'hand' ? 'Wrong hand' : 'Banned phrase') + '</button>'
    ).join("");
    return '<div class="card">' +
      '<div class="label">Penalty against</div>' +
      '<div class="seg" style="margin-top:8px;flex-wrap:wrap">' + (teamBtns || '<span class="small">No other team yet.</span>') + '</div>' +
      '<div class="label" style="margin-top:12px">What happened</div>' +
      '<div class="seg" style="margin-top:8px">' + kindBtns + '</div>' +
      (S.penaltyKind === "phrase"
        ? '<div class="seg" style="margin-top:8px">' + PHRASES.map((ph) =>
            '<button class="' + (S.phrase === ph ? 'on' : '') + '" data-act="pickPhrase" data-p="' + esc(ph) + '">' + esc(ph) + '</button>'
          ).join("") + '</div>'
        : "") +
      '<p class="small" style="margin-top:10px">' + SCORE.hand + ' off them, and nothing to you. You can remove it later.</p>' +
      '<button class="primary" data-act="addPenalty" style="margin-top:10px" ' + (S.targetTeam ? '' : 'disabled') + '>Add the penalty</button>' +
      '<button class="quiet" data-act="closePanel">Cancel</button>' +
      '</div>';
  }

  function viewBonusPanel() {
    const others = D.teams.filter((t) => !S.myTeam || t.id !== S.myTeam.id);
    const teamBtns = others.map((t) =>
      '<button class="' + (S.targetTeam === t.id ? 'on' : '') + '" data-act="pickTarget" data-id="' + esc(t.id) + '">' + esc(t.name) + '</button>'
    ).join("");
    return '<div class="card">' +
      '<div class="label">Points for</div>' +
      '<div class="seg" style="margin-top:8px;flex-wrap:wrap">' + (teamBtns || '<span class="small">No other team yet.</span>') + '</div>' +
      '<p class="small" style="margin-top:10px">Only another team can add points for them, so this is your witness. A shot is worth ' + SCORE.shot + '.</p>' +
      '<div class="seg" style="margin-top:8px">' +
      '<button data-act="addBonus" data-points="' + SCORE.shot + '" ' + (S.targetTeam ? '' : 'disabled') + '>Shot (+' + SCORE.shot + ')</button>' +
      '</div>' +
      '<button class="quiet" data-act="closePanel">Cancel</button>' +
      '</div>';
  }

  function viewEndPanel() {
    return '<div class="card">' +
      '<div class="label">End the night</div>' +
      '<p style="margin:8px 0 0;font-weight:700">This ends the game on every phone.</p>' +
      '<p class="small" style="margin-top:6px">No more unlocks, selfies or points. The board and the photos stay.</p>' +
      '<button class="primary" data-act="endGame" style="margin-top:12px">End the game</button>' +
      '<button class="quiet" data-act="closePanel" style="margin-top:8px">Not yet</button>' +
      '</div>';
  }

  function viewAlbum() {
    const photos = [];
    D.exits.forEach((e) => photos.push({ url: e.url, bar: e.bar, team: teamNameOf(e.team), label: "selfie" }));
    D.shots.forEach((s) => photos.push({ url: s.url, bar: s.bar, team: teamNameOf(s.team), label: "shot" }));
    D.extras.forEach((x) => photos.push({ url: x.url, bar: x.bar, team: x.team ? teamNameOf(x.team) : "", label: "photo" }));
    const tiles = photos.map((p) =>
      '<figure><a href="' + esc(p.url) + '" download target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="' + esc(BARS[p.bar].name) + '"></a>' +
      '<figcaption>' + esc(BARS[p.bar].name) + ' · ' + esc(p.team) + ' · ' + esc(p.label) + '</figcaption></figure>'
    ).join("");
    return '<div class="screen">' +
      '<div class="top"><h2>Photos 🎄</h2></div>' +
      '<button class="primary" data-act="photo" data-kind="extra">Take a picture</button>' +
      '<p class="small" style="margin:-4px 0 0">Straight to the album. No points, no bar.</p>' +
      (photos.length
        ? '<div class="album">' + tiles + '</div>'
        : '<div class="card"><p style="margin:0">No pictures yet.</p><p class="small" style="margin-top:6px">The selfie at each bar lands here.</p></div>') +
      nav("album") +
      '</div>';
  }

  /* ---------------- actions ---------------- */

  function uniqueNick(taken) {
    const used = {};
    (taken || []).forEach((p) => { used[p.n] = true; });
    const free = NICKNAMES.filter((n) => !used[n]);
    return free.length ? pick(free) : pick(NICKNAMES) + " " + (Object.keys(used).length + 1);
  }

  async function fetchRows() {
    return (await api("entries?room_id=eq." + S.roomId + "&select=id,photo_url,created_at&order=created_at.asc,id.asc&limit=2000")) || [];
  }

  function retryFromLastEvent() {
    const ev = S.lastEvent;
    if (!ev) return null;
    return function () {
      return push(ev).then(function () { S.error = ""; paint(); });
    };
  }

  async function act(name, data) {
    data = data || {};
    S.error = "";
    const blockedAfterEnd = D.ended && ["unlock", "skipShot", "nextBar", "goBar", "addPenalty", "addBonus", "undoPenalty", "undoBonus", "endGame"].indexOf(name) >= 0;
    if (blockedAfterEnd) return paint();
    if (D.ended && name === "photo" && data.kind !== "extra") return paint();
    try {
      if (name === "create") { S.view = "name"; S.error = ""; return paint(); }
      if (name === "doCreate") {
        if (S.busy) return;
        S.busy = true; S.busyNote = "Making the room…"; paint();
        const made = await createRoom();
        S.room = made.code; S.roomId = made.roomId; S.logTeam = made.logTeam; S.rules = null;
        const typed = (S.nameDraft || "").trim().slice(0, 18);
        S.me = { p: uuid(), n: typed || "Player" };
        saveIdentity();
        S.view = "lobby";
        await push({ e: "room", host: S.me.p, name: "The Uncs Pub Crawl 2026" });
        await push({ e: "player", p: S.me.p, n: S.me.n });
        await push({ e: "settings", size: 2 });
        S.busy = false; S.busyNote = "";
        paint();
        startSync();
        return;
      }
      if (name === "codeArea") {
        const el = document.getElementById("unlockInput");
        if (el) el.focus();
        return;
      }
      if (name === "mute") {
        S.muted = !S.muted;
        try { localStorage.setItem(MUTE, S.muted ? "1" : "0"); } catch (e) {}
        if (S.muted) tunePause(); else tuneOn();
        return paint();
      }
      if (name === "goJoin") { S.view = "join"; S.error = ""; return paint(); }
      if (name === "back") { S.view = "land"; return paint(); }
      if (name === "join") {
        const code = (S.joinCode || "").trim().toUpperCase();
        if (code.length < 4) { S.error = "Type the room code."; return paint(); }
        const room = await findRoom(code);
        if (!room) { S.error = "No room with that code."; return paint(); }
        S.room = room.code; S.roomId = room.id; S.rules = null;
        S.logTeam = await logTeamFor(room.id);
        S.rows = await fetchRows();
        D = derive();
        const typed = (S.nameDraft || "").trim().slice(0, 18);
        S.me = { p: uuid(), n: typed || "Player" };
        saveIdentity();
        S.view = "lobby";
        await push({ e: "player", p: S.me.p, n: S.me.n });
        startSync();
        return;
      }
      if (name === "leave") {
        if (S.roomId && S.me && !D.started) {
          try { await push({ e: "leave", p: S.me.p }); } catch (e) {}
        }
        try { localStorage.removeItem(LS); } catch (e) {}
        S.room = null; S.roomId = null; S.logTeam = null; S.me = null; S.rows = []; S.sig = null; S.rules = null; S.sawStart = false;
        S.view = "land"; S.panel = null; S.unlockDraft = "";
        return paint();
      }
      if (name === "takeHost") { await push({ e: "host", p: S.me.p }); return; }
      if (name === "size") { S.sizeDraft = Number(data.n); S.extraTeam = null; return paint(); }
      if (name === "extra") { S.extraTeam = Number(data.i); return paint(); }
      if (name === "start") {
        const ids = D.players.map((p) => p.p);
        if (ids.length < 4) { S.error = "You need at least 4 players."; return paint(); }
        const size = S.sizeDraft;
        const count = Math.max(1, Math.floor(ids.length / size));
        const rem = ids.length % size;
        if (rem && S.extraTeam == null) { S.panel = "extra"; return paint(); }
        const shuffled = shuffle(ids);
        const names = shuffle(TEAM_NAMES);
        const teams = [];
        for (let i = 0; i < count; i++) teams.push({ id: uuid(), name: names[i % names.length], members: [], colour: TEAM_COLOURS[i % TEAM_COLOURS.length] });
        shuffled.slice(0, count * size).forEach((p, i) => { teams[Math.floor(i / size)].members.push(p); });
        shuffled.slice(count * size).forEach((p) => { teams[S.extraTeam || 0].members.push(p); });
        S.panel = null; S.extraTeam = null;
        S.view = "map";
        await push({ e: "start", teams: teams });
        return;
      }
      if (name === "rulesGo") {
        S.rules = false;
        try { localStorage.setItem(LS + "-rules-" + S.room, "1"); } catch (e) {}
        return paint();
      }
      if (name === "reveal") {
        if (D.host !== S.me.p || D.ended) return paint();
        const t = D.teams.filter((x) => x.id === data.team)[0];
        if (!t) return paint();
        const bar = barIndexFor(D, t.id);
        if (bar >= STOPS) return paint();
        const letters = lettersFor(S.room, t.id, bar, t.members.length);
        const shown = D.reveals.filter((x) => x.team === t.id && x.bar === bar).map((x) => x.i);
        const mineIdx = t.members.indexOf(S.me.p);
        let pick = -1;
        for (let i = 0; i < letters.length; i++) {
          if (shown.indexOf(i) < 0 && i !== mineIdx) { pick = i; break; }
        }
        if (pick < 0) return paint();
        await push({ e: "reveal", team: t.id, bar: bar, i: pick, by: S.me.p });
        return;
      }
      if (name === "retry") {
        const again = S.retry;
        S.retry = null; S.error = "";
        if (again) return again();
        return paint();
      }
      if (name === "tab") { S.view = data.view; S.panel = null; S.targetTeam = null; return paint(); }
      if (name === "goBar") { S.view = "bar"; return paint(); }
      if (name === "nextBar") { S.view = "map"; S.unlockDraft = ""; await pull(true); return; }
      if (name === "unlock") {
        const t = S.myTeam;
        const bar = barIndexFor(D, t.id);
        const letters = lettersFor(S.room, t.id, bar, t.members.length);
        const want = letters.join("");
        const got = codeFromDraft(S.unlockDraft, letters, t.members.indexOf(S.me.p));
        if (got !== want) { S.error = "That is not the code. Ask your team again."; return paint(); }
        S.unlockDraft = "";
        S.shownReveal = S.shownReveal || {};
        S.shownReveal[bar] = true;
        await push({ e: "unlock", team: t.id, bar: bar, by: S.me.p });
        if (navigator.vibrate) { try { navigator.vibrate([14, 40, 22]); } catch (e) {} }
        S.reveal = {
          name: BARS[bar].name,
          drink: drinkFor(t.id, bar),
          emoji: drinkEmoji(drinkFor(t.id, bar)),
          colour: teamColour(t)
        };
        /* the reveal holds until they take the selfie */
        return paint();
      }
      if (name === "photo") {
        S.reveal = null;
        const t = S.myTeam;
        const bar = t ? Math.min(barIndexFor(D, t.id), STOPS - 1) : 0;
        S.pending = { bar: bar, kind: data.kind };
        const input = document.getElementById("shotFile");
        if (input) input.click();
        return;
      }
      if (name === "skipShot") {
        const t = S.myTeam;
        const at = barIndexFor(D, t.id);
        await push({ e: "shot_skip", team: t.id, bar: at, by: S.me.p });
        showBeat(at, "Shot skipped");
        return;
      }
      if (name === "panel") { S.panel = data.panel; S.targetTeam = null; return paint(); }
      if (name === "closePanel") { S.panel = null; S.targetTeam = null; return paint(); }
      if (name === "pickTarget") { S.targetTeam = data.id; return paint(); }
      if (name === "pickKind") { S.penaltyKind = data.k; return paint(); }
      if (name === "pickPhrase") { S.phrase = data.p; return paint(); }
      if (name === "addPenalty") {
        if (!S.targetTeam) return paint();
        const target = S.targetTeam;
        S.panel = null; S.targetTeam = null;
        await push({
          e: "penalty", id: uuid(), by: S.me.p, byTeam: S.myTeam.id,
          against: target, kind: S.penaltyKind,
          label: S.penaltyKind === "phrase" ? (S.phrase || "Besht") : "wrong hand"
        });
        return;
      }
      if (name === "undoPenalty") { await push({ e: "penalty_off", id: data.id, by: S.me.p }); return; }
      if (name === "undoBonus") { await push({ e: "bonus_off", id: data.id, by: S.me.p }); return; }
      if (name === "addBonus") {
        if (!S.targetTeam) return paint();
        const pts = Number(data.points) || 1;
        const to = S.targetTeam;
        S.panel = null; S.targetTeam = null;
        await push({
          e: "bonus", id: uuid(), by: S.me.p, byTeam: S.myTeam.id,
          to: to, points: pts, label: pts === SCORE.shot ? "the shot" : "bonus"
        });
        return;
      }
      if (name === "endGame") {
        if (D.host !== S.me.p || D.ended) return paint();
        S.panel = null;
        await push({ e: "end", by: S.me.p });
        return;
      }
      if (name === "saveAll") {
        const links = Array.prototype.slice.call(document.querySelectorAll(".album a"));
        links.forEach((a, i) => setTimeout(() => { try { a.click(); } catch (e) {} }, i * 400));
        return;
      }
    } catch (err) {
      S.busy = false;
      S.error = "That didn't send. Tap to try again.";
      S.retry = retryFromLastEvent();
      paint();
    }
  }

  async function onFile(ev) {
    const input = ev.target;
    const file = input.files && input.files[0];
    input.value = "";
    if (!file || !S.pending) return;
    const job = S.pending;
    S.pending = null;
    const t = S.myTeam;
    S.busy = true;
    paint();
    try {
      const blob = await framePhoto(file, {
        bar: job.kind === "extra" ? "The Uncs" : BARS[job.bar].name,
        stop: job.bar + 1,
        total: STOPS
      });
      const url = await uploadPhoto(blob);
      S.busy = false;
      if (job.kind === "extra") {
        await push({ e: "photo", team: t ? t.id : null, bar: job.bar, url: url, by: S.me.p });
        S.view = "album";
        return paint();
      }
      await push({ e: job.kind === "shot" ? "shot" : "exit", team: t.id, bar: job.bar, url: url, by: S.me.p });
      showBeat(job.bar, job.kind === "shot" ? "+" + SCORE.shot + " for the shot" : "+" + SCORE.bar + " on the board");
    } catch (err) {
      S.busy = false;
      S.error = "That picture didn't send. Tap to try again.";
      S.retry = retryFromLastEvent();
      paint();
    }
  }

  /* one short beat after a bar closes, then it moves on by itself */
  async function showBeat(bar, line) {
    S.reveal = null;
    S.beating = true;
    clearTimeout(S.beatTimer); clearTimeout(S.beatTimer2); clearTimeout(S.beatTimer3);
    try { await pull(true); } catch (e) {}
    const t = S.myTeam;
    const dest = t ? barIndexFor(D, t.id) : bar + 1;
    const moved = dest > bar && dest < STOPS;
    /* a shot bar still owes its shot: the night cannot end before it is offered */
    const pendingShot = !!(t && BARS[bar] && BARS[bar].shot &&
      !D.shots.filter((s) => s.team === t.id && s.bar === bar)[0] &&
      !D.skips[t.id + ":" + bar]);
    const end = !moved && bar >= STOPS - 1 && !pendingShot;
    S.beatTarget = moved ? dest : null;
    S.beat = {
      name: BARS[bar].name, line: line, phase: 1,
      next: pendingShot ? BARS[bar].name : (BARS[dest] ? BARS[dest].name : null),
      same: pendingShot || (!moved && !end), end: end
    };
    S.view = "map";
    paint();
    S.beatTimer = setTimeout(function () { if (S.beat) { S.beat.phase = 2; paint(); } }, 900);
    S.beatTimer2 = setTimeout(function () {
      S.beat = null;
      S.unlockDraft = "";
      if (S.beatTarget != null) {
        /* the marker walks the route on its own, then the stop is live */
        S.travel = { from: bar, to: S.beatTarget };
        S.view = "map";
        paint();
        S.beatTimer3 = setTimeout(function () {
          S.travel = null;
          if (S.myTeam && !D.ended) S.view = "bar";
          paint();
          S.beating = false;
          S.seenBar = S.myTeam ? barIndexFor(D, S.myTeam.id) : null;
        }, 1250);
      } else {
        S.view = end ? "board" : "bar";
        paint();
        S.beating = false;
        S.seenBar = S.myTeam ? barIndexFor(D, S.myTeam.id) : null;
      }
      S.beatTarget = null;
    }, 2200);
  }

  /* keep the place and the half-typed code so a reload lands where they were */
  let lastSaved = "";
  function savePlace() {
    if (!S.room || !S.me) return;
    const sig = S.view + "|" + (S.unlockDraft || "");
    if (sig === lastSaved) return;
    lastSaved = sig;
    saveIdentity();
  }

  /* the back button moves inside the night, never out of it */
  function guardHistory() {
    if (!S.room) return;
    try {
      const want = S.view;
      if (history.state && history.state.crawlView === want) return;
      history.pushState({ crawlView: want }, "");
    } catch (e) {}
  }

  /* ---------------- paint ---------------- */

  function paint() {
    D = derive();
    S.myTeam = S.me ? teamOf(D, S.me.p) : null;
    if (D.started && !S.sawStart) {
      S.sawStart = true;
      S.ready = true;
      clearTimeout(S.readyTimer);
      S.readyTimer = setTimeout(function () { S.ready = false; paint(); }, 2600);
    }
    if (S.ready) {
      document.body.classList.remove("in-room");
      app.innerHTML = viewReady();
      return;
    }
    if (D.started && S.rules === null) {
      /* once per phone per room, and never mid-night for a phone that joins or reloads */
      let seen = false;
      try { seen = localStorage.getItem(LS + "-rules-" + S.room) === "1"; } catch (e) {}
      S.rules = (!seen && !anyProgress(D)) ? true : false;
    }
    if (S.rules) {
      document.body.classList.remove("in-room");
      app.innerHTML = viewRules();
      return;
    }
    if (S.reveal) {
      document.body.classList.remove("in-room");
      app.innerHTML = viewReveal() + '<input type="file" id="shotFile" accept="image/*" capture="environment" class="hide">';
      const rf = document.getElementById("shotFile");
      if (rf) rf.addEventListener("change", onFile);
      return;
    }
    const focusId = document.activeElement && document.activeElement.id;
    let html = "";

    if (D.ended && S.view === "bar") S.view = "board";
    if (!D.started && S.view === "map") S.view = "lobby";
    if (D.started && S.view === "lobby") S.view = "map";
    if (S.view === "join") html = viewJoin();
    else if (S.view === "name") html = viewName();
    else if (!S.me || S.view === "land") html = viewLand();
    else if (!D.started) html = viewLobby();
    else if (S.view === "map") html = S.beat ? viewBeat() : viewMap();
    else if (S.view === "board") html = viewBoard();
    else if (S.view === "album") html = viewAlbum();
    else if (S.myTeam) html = viewBar();
    else html = viewLobby();

    if (S.room && S.me) { savePlace(); guardHistory(); }

    if (S.error) {
      html = (S.retry
        ? '<button class="warn warnbtn" data-act="retry">' + esc(S.error) + '</button>'
        : '<div class="warn">' + esc(S.error) + '</div>') + html;
    }
    if (S.busy) html = '<div class="warn" style="margin-bottom:12px">' + esc(S.busyNote || "Saving the picture…") + '</div>' + html;

    if (D.started && !S.tuneOff) { S.tuneOff = true; tunePause(); }
    document.body.classList.toggle("in-room", html.indexOf('class="nav"') >= 0);
    document.body.classList.toggle("land", html.indexOf('class="screen land"') >= 0);
    app.innerHTML = html + '<input type="file" id="shotFile" accept="image/*" capture="environment" class="hide">';
    const f = document.getElementById("shotFile");
    if (f) f.addEventListener("change", onFile);
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el && el.focus) {
        el.focus();
        try { const v = el.value; el.setSelectionRange(v.length, v.length); } catch (e) {}
      }
    }
  }

  let syncing = false;
  function startSync() {
    if (syncing) return;
    syncing = true;
    setInterval(async () => {
      if (!S.roomId || S.busy) return;
      try {
        const rows = await fetchRows();
        const sig = rows.length + ":" + (rows.length ? rows[rows.length - 1].id : "");
        if (sig === S.sig) return;
        S.sig = sig;
        S.rows = rows;
        paint();
        const curBar = (S.myTeam && D.started) ? barIndexFor(D, S.myTeam.id) : null;
        if (curBar != null && curBar < STOPS && !D.ended && !S.beat && !S.beating) {
          /* the teammate's phone gets the drink too, not just the exit card */
          if (!S.reveal) {
            const open = D.unlocks[S.myTeam.id + ":" + curBar];
            const left = D.exits.some((e) => e.team === S.myTeam.id && e.bar === curBar);
            if (open && !left) {
              if (!S.shownReveal) S.shownReveal = {};
              if (!S.shownReveal[curBar]) {
                S.shownReveal[curBar] = true;
                const drink = drinkFor(S.myTeam.id, curBar);
                S.reveal = { name: BARS[curBar].name, drink: drink, emoji: drinkEmoji(drink), colour: teamColour(S.myTeam) };
                S.seenBar = curBar;
                paint();
              }
            }
          }
          /* the phone that did not take the selfie still gets the moment:
             the team just moved on, so play the same beat here */
          if (S.seenBar != null && curBar > S.seenBar) {
            const closed = S.seenBar;
            const wasShot = !!(BARS[closed] && BARS[closed].shot &&
              D.shots.some((s) => s.team === S.myTeam.id && s.bar === closed));
            S.seenBar = curBar;
            showBeat(closed, wasShot ? "+" + SCORE.shot + " for the shot" : "+" + SCORE.bar + " on the board");
            return;
          }
        }
        if (curBar != null) S.seenBar = curBar;
      } catch (e) { /* the next tick tries again */ }
    }, 3000);
  }

  async function pull(force) {
    const rows = await fetchRows();
    const sig = rows.length + ":" + (rows.length ? rows[rows.length - 1].id : "");
    if (!force && sig === S.sig) return;
    S.sig = sig;
    S.rows = rows;
    paint();
  }

  /* ---------------- wiring ---------------- */

  app.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest && ev.target.closest("[data-act]") && navigator.vibrate) {
      try { navigator.vibrate(8); } catch (e) {}
    }
  }, true);

  app.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el || el.disabled) return;
    ev.preventDefault();
    act(el.getAttribute("data-act"), el.dataset);
  });

  app.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.id === "codeInput") S.joinCode = t.value.toUpperCase();
    if (t.id === "nameInput") S.nameDraft = t.value.slice(0, 18);
    if (t.id === "unlockInput") { S.unlockDraft = t.value.toUpperCase(); paintSlots(); savePlace(); }
  });

  app.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    if (ev.target.id === "codeInput") { ev.preventDefault(); act("join"); }
    if (ev.target.id === "nameInput") { ev.preventDefault(); act(S.view === "name" ? "doCreate" : "join"); }
    if (ev.target.id === "unlockInput") { ev.preventDefault(); act("unlock"); }
  });

  /* ---------------- boot ---------------- */

  (async function boot() {
    try { S.muted = localStorage.getItem(MUTE) === "1"; } catch (e) {}
    document.addEventListener("pointerdown", function () { tuneOn(); }, true);
    document.addEventListener("keydown", function () { tuneOn(); }, true);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        if (tune && !tune.paused) { S.tuneWasPlaying = true; tunePause(); }
      } else if (S.tuneWasPlaying) {
        S.tuneWasPlaying = false;
        tuneOn();
      }
    });
    window.addEventListener("popstate", function (ev) {
      if (!S.room || !S.me) return;
      const to = ev.state && ev.state.crawlView;
      S.beat = null;
      S.view = to || "map";
      paint();
      if (!to) { try { history.pushState({ crawlView: S.view }, ""); } catch (e) {} }
    });

    const params = new URLSearchParams(location.search);
    const shared = (params.get("room") || "").toUpperCase();
    if (loadIdentity() && S.room) {
      try {
        S.rows = await fetchRows();
        D = derive();
        S.view = D.started ? (teamOf(D, S.me.p) ? "map" : "board") : "lobby";
        if (S.savedView && ["map", "bar", "board", "album"].indexOf(S.savedView) >= 0 && D.started) {
          S.view = S.savedView;
        }
        S.sawStart = D.started;
        S.rules = null;
        startSync();
      } catch (e) {
        S.error = "Could not reach the room. Pull to try again.";
      }
    } else if (shared) {
      S.joinCode = shared;
      S.view = "join";
    }
    paint();
  })();

})();

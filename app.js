/* The Laitumkhrah Open — a one-night Christmas pub crawl scorecard.
   No backend. Everything, photos included, lives in this browser's localStorage. */
(function () {
  'use strict';

  /* The old tap-to-score controls stay in the code but off the screen. Flip
     this to true to bring the buttons back. */
  const TAP_SCORING = false;

  /* ==========================================================================
     THE PUBS
     The only place the route lives. Six stops, in walking order. `challenge`
     marks the two shot pubs. Edit, reorder or replace freely.
     ========================================================================== */

  const PUBS = [
    { name: "The Pitch", short: "The Pitch", drink: "Draught beer", order: "One draught beer each", challenge: "Bottle cap", rule: "Bottle cap from across the table. Closest to the glass takes it." },
    { name: "Poinisuk", short: "Poinisuk", drink: "Whiskey", order: "One whiskey each" },
    { name: "The Yeastern Civilization", short: "Yeastern", drink: "Craft beer", order: "One craft beer each" },
    { name: "Deja Vu", short: "Deja Vu", drink: "A shot", order: "One shot each", challenge: "Shot stack", rule: "Stack the empty shot glasses. Tallest tower still standing takes it." },
    { name: "Stairway 66", short: "Stairway 66", drink: "Rum and coke", order: "One rum and coke each" },
    { name: "Roma", short: "Roma", drink: "Wine", order: "One glass of wine each" }
  ];

  /* ==========================================================================
     THE RULE POOL
     One rule per pub, drawn fresh at the start of the night so a second run
     differs. A rule is only ever revealed at the pub it was drawn for.
     ========================================================================== */

  const RULE_POOL = [
    "Wrong hand: everyone drinks with the left hand only.",
    "No first names. Nicknames only until the next pub.",
    "No pointing. Use an elbow or a nod.",
    "No swearing.",
    "Everyone says Merry Christmas to the bar staff on the way in.",
    "Glasses stay in the air between sips.",
    "No phones on the table.",
    "The shortest name in the team orders every round.",
    "Glasses clink before every sip.",
    "No elbows on the table.",
    "Whisper until the next pub.",
    "The last one through the door picks where everyone sits."
  ];

  /* ==========================================================================
     THE PHOTO LIST
     Ten items, one point each. The whole team has to be in the frame.
     ========================================================================== */

  const PHOTOS = [
    "The whole team in a bathroom mirror",
    "A stranger in a Santa hat, with the team",
    "Someone mid-song, mouth open",
    "A photo with the bar staff",
    "A bar with no other customers in it",
    "The whole team on a staircase",
    "Everyone holding the same drink",
    "The pub's name in the frame",
    "The team in a doorway",
    "A stranger's dog"
  ];

  /* ==========================================================================
     THE RULES OF THE GAME
     Every point is a photo. Change the game here.
     ========================================================================== */

  const RULES = {
    points: { pub: 2, challenge: 3, photo: 1, shot: 2, broken: 1 },
    hero: "The photo is the score.",
    heroEm: "One picture a point.",
    lede: "Six pubs through Laitumkhrah, one drink at each, one rule that only shows up when you walk in. The phone comes out to take a picture, and the picture is the point. Nobody taps a score.",
    pointRows: [
      { badge: "+2", label: "The round at each pub", note: "One photo of the team's drinks and that pub is done.", tone: "" },
      { badge: "+3", label: "The shot challenge", note: "Two pubs run one. The winner's photo is the three.", tone: "mint" },
      { badge: "+1", label: "Every photo on the list", note: "Ten items, whole team in frame.", tone: "violet" },
      { badge: "+2", label: "Shot of the night", note: "One photo at the end.", tone: "" },
      { badge: "±1", label: "A rule broken", note: "The other team photographs it: a point to them, one off you.", tone: "red" }
    ],
    steps: [
      { title: "Add the players", note: "Names only. Everyone gets a card, nobody answers a quiz." },
      { title: "Draw the teams", note: "Teams of two or three, drawn at random." },
      { title: "Walk the map", note: "The map is the route. Tap the lit pub, order, take the photo." }
    ],
    mapHint: "Tap the lit pub to open it.",
    challengeLabel: "Shot challenge",
    ruleLabel: "The rule here",
    capture: "Take the photo"
  };

  const POINTS = RULES.points;

  /* ---------------------------------------------------------------------
     State
     photos[] is the score. Each one: { id, kind, pub, team, by, item, at, src }
     kinds: pub | challenge | list | shot | broke
     --------------------------------------------------------------------- */

  const STORE_KEY = "laitumkhrah-open-v4";

  function blank() {
    return {
      players: [], teams: [], teamSize: 2, drawn: false,
      photos: [], rules: [], shot: null, hole: 0
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blank();
      return sanitise(Object.assign(blank(), JSON.parse(raw)));
    } catch (err) {
      return blank();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      /* out of room: drop the oldest picture bytes, keep the record and the score */
      for (let i = 0; i < state.photos.length; i++) {
        if (state.photos[i].src) {
          state.photos[i].src = null;
          try {
            localStorage.setItem(STORE_KEY, JSON.stringify(state));
            toast("Storage is full. The oldest pictures are gone, the scores are not.");
            return true;
          } catch (err2) { /* keep trying */ }
        }
      }
      toast("Storage is full. The scores are safe, the pictures may not be.");
      return false;
    }
  }

  /* Anything in here that does not belong to this night is dropped before it
     can reach the scoreboard: dead teams, dead players, stops that are gone. */
  function sanitise(st) {
    st.players = (Array.isArray(st.players) ? st.players : []).filter((p) => p && p.id && p.persona);
    st.teams = (Array.isArray(st.teams) ? st.teams : []).filter((t) => t && t.id && Array.isArray(t.members));
    const live = {};
    st.teams.forEach((t) => { live[t.id] = true; });

    const kinds = { pub: 1, challenge: 1, list: 1, shot: 1, broke: 1 };
    st.photos = (Array.isArray(st.photos) ? st.photos : []).filter((p) => {
      if (!p || !p.id || !kinds[p.kind]) return false;
      if (p.team && !live[p.team]) return false;
      if (p.by && !live[p.by]) return false;
      if (p.pub != null && (!Number.isInteger(p.pub) || p.pub < 0 || p.pub >= PUBS.length)) return false;
      if (p.item != null && (!Number.isInteger(p.item) || p.item < 0 || p.item >= PHOTOS.length)) return false;
      return true;
    });

    st.rules = (Array.isArray(st.rules) ? st.rules : [])
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < RULE_POOL.length)
      .slice(0, PUBS.length);
    if (st.rules.length !== PUBS.length) st.rules = drawRules();

    if (st.shot && !live[st.shot]) st.shot = null;
    if (!Number.isInteger(st.hole) || st.hole < 0) st.hole = 0;
    if (st.hole > PUBS.length) st.hole = PUBS.length;
    st.teamSize = st.teamSize === 3 ? 3 : 2;
    st.drawn = !!st.drawn && st.teams.length > 1;
    return st;
  }

  function drawRules() {
    const pool = shuffle(RULE_POOL.map((text, i) => i));
    return pool.slice(0, PUBS.length);
  }

  /* ---------------------------------------------------------------------
     The score is a count of pictures
     --------------------------------------------------------------------- */

  function photosFor(match) {
    return state.photos.filter((p) => Object.keys(match).every((k) => p[k] === match[k]));
  }

  function photoOf(kind, opts) {
    return photosFor(Object.assign({ kind: kind }, opts || {}))[0] || null;
  }

  function teamPoints(teamId) {
    let pts = 0;
    state.photos.forEach((p) => {
      if (p.kind === "pub" && p.team === teamId) pts += POINTS.pub;
      if (p.kind === "challenge" && p.team === teamId) pts += POINTS.challenge;
      if (p.kind === "list" && p.team === teamId) pts += POINTS.photo;
      if (p.kind === "shot" && p.team === teamId) pts += POINTS.shot;
      if (p.kind === "broke") {
        if (p.team === teamId) pts -= POINTS.broken;
        if (p.by === teamId) pts += POINTS.broken;
      }
    });
    return Math.max(0, pts);
  }

  function pubsDone(teamId) {
    return photosFor({ kind: "pub", team: teamId }).length;
  }

  function photosShot(teamId) {
    return photosFor({ kind: "list", team: teamId }).length;
  }

  function challengesWon(teamId) {
    return photosFor({ kind: "challenge", team: teamId }).length;
  }

  function rankedTeams() {
    return state.teams
      .map((t) => ({ team: t, points: teamPoints(t.id), pubs: pubsDone(t.id), photos: photosShot(t.id), wins: challengesWon(t.id) }))
      .sort((a, b) => (b.points - a.points) || (b.pubs - a.pubs) || a.team.name.localeCompare(b.team.name));
  }

  function teamOf(playerId) {
    return state.teams.filter((t) => t.members.indexOf(playerId) > -1)[0] || null;
  }

  function playerById(id) {
    return state.players.filter((p) => p.id === id)[0] || null;
  }

  function teamNames(team) {
    return team.members.map((id) => {
      const p = playerById(id);
      return p ? p.name : "";
    }).filter(Boolean).join(", ");
  }

  function pubDone(i) {
    if (!state.teams.length) return false;
    return state.teams.every((t) => !!photoOf("pub", { pub: i, team: t.id }));
  }

  function currentHoleIndex() {
    return Math.min(state.hole, PUBS.length - 1);
  }

  function isComplete() {
    return state.hole >= PUBS.length;
  }

  function isDrawn() {
    return !!state.drawn && state.teams.length > 1;
  }

  function ruleFor(i) {
    const idx = state.rules[i];
    return RULE_POOL[idx] || "";
  }

  /* ---------------------------------------------------------------------
     Photos in and out
     --------------------------------------------------------------------- */

  function recordPhoto(kind, opts) {
    const match = Object.assign({ kind: kind }, opts || {});
    const existing = photoOf(kind, opts);
    if (existing) {
      state.photos = state.photos.filter((p) => p !== existing);
    }
    const record = Object.assign({ id: uid(), at: Date.now(), src: null }, match);
    state.photos.push(record);
    save();
    return record;
  }

  function attachSrc(record, src) {
    if (!record) return;
    record.src = src;
    save();
  }

  /* ---------------------------------------------------------------------
     Teams
     --------------------------------------------------------------------- */

  function buildTeams() {
    const size = state.teamSize;
    const pool = shuffle(state.players.slice());
    if (pool.length < 4) {
      toast("Four players at least. Get the others on the list first.");
      return false;
    }
    const count = Math.max(2, Math.floor(pool.length / size));
    const names = shuffle(TEAM_NAMES.slice()).slice(0, count);
    const teams = names.map((name) => ({ id: uid(), name: name, members: [] }));
    pool.forEach((player, i) => { teams[i % count].members.push(player.id); });

    state.teams = teams;
    state.photos = [];
    state.shot = null;
    state.hole = 0;
    state.rules = drawRules();
    state.drawn = true;
    save();
    return true;
  }

  /* Old tap controls, kept for the day the phone goes back in the pocket. */
  function toggleDone(teamId, hole) {
    if (!TAP_SCORING) return false;
    const i = Number(hole);
    if (!Number.isInteger(i) || i < 0 || i >= PUBS.length) return false;
    const existing = photoOf("pub", { pub: i, team: teamId });
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    else state.photos.push({ id: uid(), at: Date.now(), kind: "pub", pub: i, team: teamId, src: null });
    save();
    return !existing;
  }

  function setWinner(hole, teamId) {
    if (!TAP_SCORING) return;
    const i = Number(hole);
    if (!Number.isInteger(i) || i < 0 || i >= PUBS.length) return;
    const existing = photoOf("challenge", { pub: i, team: teamId });
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    else state.photos.push({ id: uid(), at: Date.now(), kind: "challenge", pub: i, team: teamId, src: null });
    save();
  }

  function togglePhoto(teamId, index) {
    if (!TAP_SCORING) return;
    const n = Number(index);
    const existing = photoOf("list", { item: n, team: teamId });
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    else state.photos.push({ id: uid(), at: Date.now(), kind: "list", item: n, team: teamId, src: null });
    save();
  }

  function breakRule(teamId, byTeamId) {
    if (!TAP_SCORING) return;
    const existing = photoOf("broke", { team: teamId });
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    else state.photos.push({ id: uid(), at: Date.now(), kind: "broke", team: teamId, by: byTeamId || null, src: null });
    save();
  }

  /* ---- flavour tables ---- */

  const NICKNAMES = [
    "Pin High", "Two Putt", "The Duffer", "Sandy", "Scratch", "Divot", "Gimme",
    "Fore", "Backspin", "Sweet Spot", "Chunk", "Whiff", "The Mulligan", "Niblick",
    "Mashie", "Brassie", "Stimp", "Lag Putt", "Yips", "Winter Rules", "Tap In",
    "Sunday Bag", "Nightcap", "Last Orders", "Ice Bucket", "Bottle Cap", "Bogey Man",
    "Clubhouse", "Nine Iron", "Half Pint", "Double Shot", "Uphill Lie", "Rough",
    "The Caddie", "Greenkeeper", "Albatross", "Eagle Eye", "Chip In", "Press",
    "Handicap"
  ];

  const TEAM_NAMES = [
    "The Brass Monkeys", "Three Wise Men", "The Nightcaps", "Pin High",
    "The Carol Singers", "Boxing Day", "The Choir", "Mulled and Dangerous",
    "The Firkin Lot", "Sand Wedge", "The Partridges", "Frosty Lies",
    "The Back Nine", "Last Orders", "The Quiet Ones", "Double Bogey"
  ];

  const AVATAR_COLOURS = [
    "#E8384F", "#2E7BC4", "#E8A22B", "#3FA97A", "#8A5AD6", "#D9603B", "#4FB3C4", "#C74A8B"
  ];

  const BEER_BANDS = {
    0: { line: "Sober, smug, and still somehow in the running.", word: "Saint", v: 1 },
    1: { line: "One pint, nursed like it is the last on earth.", word: "Sipper", v: 2 },
    3: { line: "Comfortable at three, dangerous at four.", word: "Regular", v: 3 },
    5: { line: "Will still be standing when they stack the chairs.", word: "Fiend", v: 4 },
    8: { line: "Counts beers the way other people count blessings.", word: "Legend", v: 5 }
  };

  const WHISKEY_BANDS = {
    single: { adj: "Single Malt", line: "single malt, no ice, no discussion", v: 5 },
    blend: { adj: "House Blend", line: "a blended Scotch and no apology", v: 4 },
    bourbon: { adj: "Kentucky", line: "bourbon, on the grounds that the night is long", v: 4 },
    irish: { adj: "Irish", line: "Irish whiskey, for the conversation", v: 3 },
    any: { adj: "Anything Poured", line: "whatever is being poured, with enthusiasm", v: 3 },
    none: { adj: "Clear-Headed", line: "something clear and cold", v: 1 }
  };

  const SMOKE_LINES = {
    yes: "Smokes. Will deny all of it tomorrow.",
    only: "Only smokes when there is a drink in the other hand, which is now.",
    no: "Doesn't smoke, which is the most sensible thing about them."
  };

  const SMOKE_VALUES = { yes: 5, only: 3, no: 0 };

  /* ---------------------------------------------------------------------
     State
     --------------------------------------------------------------------- */

  /* ---- helpers ---- */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function uid() {
    return Math.random().toString(36).slice(2, 9);
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function initials(name) {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  let toastTimer = null;

  /* The toast lives in a reserved strip at the foot of the viewport, above the
     safe area, so it never lands on a heading or on the text being read. It
     only lifts further when a bottom sheet would otherwise cover it. */
  function placeToast(node) {
    const vh = window.innerHeight || 640;
    const height = node.getBoundingClientRect().height || 44;
    const tabs = document.querySelector(".tabs");
    let need = (tabs ? tabs.offsetHeight : 64) + 12;
    const overlay = document.querySelector(".overlay:not([hidden])");
    if (overlay) {
      const sheet = overlay.querySelector(".sheet");
      if (sheet) {
        let lift = vh - sheet.getBoundingClientRect().top + 12;
        /* stay under the heading block of the screen behind the sheet */
        const head = document.querySelector(".view.is-active .view-head") ||
          document.querySelector(".view.is-active h1, .view.is-active h2");
        if (head) {
          const headBottom = head.getBoundingClientRect().bottom;
          if (headBottom > 0) lift = Math.min(lift, vh - headBottom - height - 8);
        }
        /* and never climb into the tab bar */
        lift = Math.min(lift, vh - 140 - height);
        need = Math.max(need, lift);
      }
    }
    node.style.setProperty("--toast-bottom", Math.round(need) + "px");
  }

  function toast(message) {
    const node = $("#toast");
    node.textContent = message;
    node.hidden = false;
    placeToast(node);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 2800);
  }

  function confirmDialog(title, body, yesLabel) {
    return new Promise((resolve) => {
      const overlay = $("#confirmOverlay");
      $("#confirmTitle").textContent = title;
      $("#confirmBody").textContent = body;
      $("#confirmYes").textContent = yesLabel || "Yes";
      overlay.hidden = false;

      function finish(result) {
        overlay.hidden = true;
        $("#confirmYes").removeEventListener("click", onYes);
        $("#confirmNo").removeEventListener("click", onNo);
        resolve(result);
      }
      function onYes() { finish(true); }
      function onNo() { finish(false); }
      $("#confirmYes").addEventListener("click", onYes);
      $("#confirmNo").addEventListener("click", onNo);
    });
  }

  /* ---------------------------------------------------------------------
     People
     --------------------------------------------------------------------- */

  /* ---- people ---- */

  function statsFor(name, answers) {
    const band = BEER_BANDS[answers.beers] || BEER_BANDS[3];
    const whisky = WHISKEY_BANDS[answers.whiskey] || WHISKEY_BANDS.any;
    return [
      { key: "BEERS", v: band.v },
      { key: "SPIRIT", v: whisky.v },
      { key: "SMOKE", v: SMOKE_VALUES[answers.smoke] != null ? SMOKE_VALUES[answers.smoke] : 0 },
      { key: "LUCK", v: 2 + (hash(name + answers.drink) % 4) }
    ];
  }

  function buildPersona(name, answers) {
    const seed = hash(name.toLowerCase() + "|" + answers.beer + "|" + answers.drink + "|" + answers.whiskey);
    const band = BEER_BANDS[answers.beers] || BEER_BANDS[3];
    const whisky = WHISKEY_BANDS[answers.whiskey] || WHISKEY_BANDS.any;

    const taken = state.players.map((p) => p.persona && p.persona.nick).filter(Boolean);
    const pool = NICKNAMES.filter((n) => taken.indexOf(n) === -1);
    const source = pool.length ? pool : NICKNAMES;
    const nick = source[seed % source.length];

    return {
      nick: nick,
      label: "The " + whisky.adj + " " + band.word,
      desc: band.line + " Goes for " + whisky.line + ". " + (SMOKE_LINES[answers.smoke] || SMOKE_LINES.no),
      initials: initials(name),
      colour: AVATAR_COLOURS[seed % AVATAR_COLOURS.length],
      skin: ["#F0C9A8", "#E0A87E", "#C98A5E", "#A96B42", "#7D4C2B"][seed % 5],
      hair: ["#2B1B12", "#4A2A17", "#151515", "#6B4423", "#8C6239"][(seed >> 3) % 5],
      stats: statsFor(name, answers)
    };
  }

  /* ---- pixel sprite ---- */

  const SPRITE = [
    "....hhhh....",
    "...hhhhhh...",
    "..hhhhhhhh..",
    "..hhhhhhhh..",
    "..ssssssss..",
    "..sEsssEss..",
    "..ssssssss..",
    "...ssMMss...",
    "..cccccccc..",
    ".cccccccccc.",
    ".cwccccccwc.",
    ".cccccccccc.",
    "..cccccccc..",
    "..cc....cc.."
  ];

  function shade(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * amount)));
    g = Math.max(0, Math.min(255, Math.round(g * amount)));
    b = Math.max(0, Math.min(255, Math.round(b * amount)));
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function spriteColours(persona) {
    return {
      h: persona.colour,
      s: persona.skin || "#E0A87E",
      E: "#0B1226",
      M: "#8A4A3A",
      c: shade(persona.colour, 0.55),
      w: "#FFC64A"
    };
  }

  function drawSprite(ctx, persona, x, y, cell) {
    const colours = spriteColours(persona);
    const ink = "#05070F";
    const rows = SPRITE.length;
    const cols = SPRITE[0].length;

    /* outline: ink on every empty cell that touches a filled one */
    for (let r = -1; r <= rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const inside = r >= 0 && r < rows && c >= 0 && c < cols && SPRITE[r][c] !== ".";
        if (inside) continue;
        let touching = false;
        for (let dr = -1; dr <= 1 && !touching; dr++) {
          for (let dc = -1; dc <= 1 && !touching; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && SPRITE[rr][cc] !== ".") touching = true;
          }
        }
        if (!touching) continue;
        ctx.fillStyle = ink;
        ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const key = SPRITE[r][c];
        if (key === ".") continue;
        ctx.fillStyle = colours[key] || "#FFFFFF";
        ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
      }
    }
  }

  function drawAvatar(canvas, persona) {
    const cell = Math.floor(canvas.width / 14);
    const offset = Math.floor((canvas.width - cell * 12) / 2);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    drawSprite(ctx, persona, offset, cell, cell);
  }

  /* ---------------------------------------------------------------------
     Isometric map
     --------------------------------------------------------------------- */

  const PIXEL_FONT = "'Press Start 2P', monospace";
  const HEAD_FONT = "'Pixelify Sans', ui-sans-serif, sans-serif";
  const BODY_FONT = "ui-sans-serif, -apple-system, 'Segoe UI', Roboto, sans-serif";
  let cardPlayer = null;

  function pixelText(ctx, text, x, y, size, colour, align) {
    ctx.font = size + "px " + PIXEL_FONT;
    ctx.fillStyle = colour;
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, font, colour) {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const words = String(text).split(/\s+/);
    let line = "";
    let cursorY = y;
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cursorY);
        cursorY += lineHeight;
        line = word;
      } else {
        line = test;
      }
    });
    if (line) ctx.fillText(line, x, cursorY);
    ctx.restore();
    return cursorY;
  }

  function roundRect(ctx, x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function pixelFrame(ctx, W, H, inset) {
    ctx.strokeStyle = "#05070F";
    ctx.lineWidth = 14;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    ctx.strokeStyle = "#FFC64A";
    ctx.lineWidth = 6;
    ctx.strokeRect(inset + 12, inset + 12, W - (inset + 12) * 2, H - (inset + 12) * 2);
    const studs = [[inset + 12, inset + 12], [W - inset - 12, inset + 12], [inset + 12, H - inset - 12], [W - inset - 12, H - inset - 12]];
    ctx.fillStyle = "#E8384F";
    studs.forEach((s) => {
      ctx.fillRect(s[0] - 7, s[1] - 7, 14, 14);
    });
  }

  function drawFaceCard(canvas, player) {
    const W = 1080;
    const H = 1440;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const persona = player.persona;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#1B2C5C";
    ctx.fillRect(0, 0, W, H);

    /* star specks */
    for (let i = 0; i < 90; i++) {
      const s = hash("card" + i + player.id);
      ctx.fillStyle = i % 7 === 0 ? "rgba(255,214,110,.9)" : "rgba(255,255,255,.6)";
      ctx.fillRect(s % W, (s >> 8) % H, 3, 3);
    }

    pixelFrame(ctx, W, H, 34);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 118, 26, "#FFC64A");

    /* avatar panel */
    ctx.fillStyle = "#0F1A33";
    ctx.fillRect(390, 152, 300, 300);
    ctx.strokeStyle = "#05070F";
    ctx.lineWidth = 8;
    ctx.strokeRect(390, 152, 300, 300);
    drawSprite(ctx, persona, 540 - 6 * 21, 152 + 20, 21);

    pixelText(ctx, persona.nick.toUpperCase(), W / 2, 520, 42, "#F2F6FF");
    pixelText(ctx, persona.label.toUpperCase(), W / 2, 578, 18, "#E8384F");

    ctx.fillStyle = "#22335C";
    ctx.fillRect(W / 2 - 90, 616, 180, 4);

    /* stat bars */
    persona.stats.forEach((stat, i) => {
      const y = 700 + i * 54;
      pixelText(ctx, stat.key, 210, y, 16, "#C4D2EE", "left");
      for (let s = 0; s < 5; s++) {
        const x = 430 + s * 90;
        ctx.fillStyle = s < stat.v ? "#FFC64A" : "#1A2744";
        ctx.fillRect(x, y - 13, 76, 26);
        ctx.strokeStyle = "#05070F";
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y - 13, 76, 26);
      }
    });

    wrapText(ctx, persona.desc, W / 2, 960, 860, 38, "26px " + BODY_FONT, "rgba(242,246,255,.8)");

    pixelText(ctx, "ORDERS " + player.answers.beer.toUpperCase() + " · CLOSES ON " + player.answers.drink.toUpperCase(), W / 2, 1090, 13, "#C4D2EE");

    ctx.fillStyle = "#FFC64A";
    ctx.fillRect(W / 2 - 120, 1140, 240, 4);

    pixelText(ctx, player.name.toUpperCase(), W / 2, 1196, 14, "#F2F6FF");
    pixelText(ctx, "CHRISTMAS PUB CRAWL · LAITUMKHRAH, SHILLONG", W / 2, 1252, 12, "rgba(196,210,238,.6)");

    ctx.fillStyle = "#E8384F";
    ctx.fillRect(W / 2 - 60, 1300, 120, 10);
  }

  function showFaceCard(player) {
    cardPlayer = player;
    const canvas = $("#faceCanvas");
    drawFaceCard(canvas, player);
    captureSaveBlob("card", canvas);
    $("#cardOverlay").hidden = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (cardPlayer === player) {
          drawFaceCard(canvas, player);
          captureSaveBlob("card", canvas);
        }
      });
    }
  }

  /* Saving an image on a phone.
     iOS Safari ignores <a download> for images, so the file lands in Files or
     nowhere. Handing the PNG to the share sheet instead puts "Save Image" one
     tap from Photos. The PNG is captured when the canvas is drawn so the share
     call happens inside the tap Safari requires; the download stays as the
     fallback for desktop and anywhere sharing is unavailable. */

  /* ---- saving an image on a phone ---- */

  const saveBlobs = { photo: null, card: null, score: null };

  function captureSaveBlob(kind, canvas) {
    if (!canvas || !canvas.toBlob) return;
    canvas.toBlob((blob) => {
      if (blob) saveBlobs[kind] = blob;
    }, "image/png");
  }

  function canShareFile(file) {
    try {
      return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
    } catch (err) {
      return false;
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function saveImage(kind, canvas, filename) {
    const label = kind === "card" ? "Card" : kind === "score" ? "Night card" : "Photo";
    const download = (blob) => {
      downloadBlob(blob, filename);
      toast(label + " downloaded");
    };
    const share = (blob) => {
      const file = new File([blob], filename, { type: "image/png" });
      if (!canShareFile(file)) return false;
      navigator.share({ files: [file], title: "The Laitumkhrah Open" }).then(
        () => toast(label + " saved to your photos"),
        (err) => {
          /* closing the share sheet is not a save, and not an error either */
          if (err && err.name === "AbortError") return;
          download(blob);
        }
      );
      return true;
    };

    const cached = saveBlobs[kind];
    if (cached && share(cached)) return;
    canvas.toBlob((blob) => {
      if (!blob) { toast("Couldn't make the image. Try again."); return; }
      saveBlobs[kind] = blob;
      if (share(blob)) return;
      download(blob);
    }, "image/png");
  }

  function slug(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  /* ---------------------------------------------------------------------
     Loot crate / team draw
     --------------------------------------------------------------------- */

  let drawSize = 2;
  let drawnTeams = null;

  /* ---- photo frame ---- */

  const FRAME = {
    portrait: {
      w: 1080, h: 1920,
      photo: { x: 60, y: 250, w: 960, h: 1280 },
      head: 118, sub: 168, rule: 1600, line: 1682, foot: 1752,
      headSize: 30, subSize: 18, lineSize: 44, footSize: 15
    },
    square: {
      w: 1080, h: 1080,
      photo: { x: 52, y: 186, w: 976, h: 616 },
      head: 92, sub: 132, rule: 852, line: 912, foot: 972,
      headSize: 24, subSize: 15, lineSize: 34, footSize: 12
    }
  };

  let photoImage = null;
  let photoFormat = "portrait";

  function drawCover(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function drawPhotoFrame() {
    const canvas = $("#photoCanvas");
    if (!canvas) return;
    const frame = FRAME[photoFormat];
    canvas.width = frame.w;
    canvas.height = frame.h;
    const ctx = canvas.getContext("2d");
    const W = frame.w;
    const H = frame.h;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#1B2C5C";
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 70; i++) {
      const s = hash("frame" + i + photoFormat);
      ctx.fillStyle = i % 6 === 0 ? "rgba(255,214,110,.85)" : "rgba(255,255,255,.6)";
      ctx.fillRect(s % W, (s >> 8) % (frame.photo.y - 20), 3, 3);
    }

    if (photoImage) {
      drawCover(ctx, photoImage, frame.photo.x, frame.photo.y, frame.photo.w, frame.photo.h);
    } else {
      ctx.fillStyle = "#2A4477";
      ctx.fillRect(frame.photo.x, frame.photo.y, frame.photo.w, frame.photo.h);
      pixelText(ctx, "YOUR PHOTO HERE", W / 2, frame.photo.y + frame.photo.h / 2, 18, "rgba(255,253,246,.78)");
    }
    ctx.strokeStyle = "#0A1526";
    ctx.lineWidth = 10;
    ctx.strokeRect(frame.photo.x - 5, frame.photo.y - 5, frame.photo.w + 10, frame.photo.h + 10);
    ctx.strokeStyle = "#FFC64A";
    ctx.lineWidth = 4;
    ctx.strokeRect(frame.photo.x - 12, frame.photo.y - 12, frame.photo.w + 24, frame.photo.h + 24);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, frame.head, frame.headSize, "#FFFDF6");
    pixelText(ctx, "CHRISTMAS PUB CRAWL", W / 2, frame.sub, frame.subSize, "#FFC64A");

    ctx.fillStyle = "#FFC64A";
    ctx.fillRect(W / 2 - 70, frame.rule, 140, 5);
    ctx.fillStyle = "#E8384F";
    ctx.fillRect(W / 2 + 86, frame.rule - 4, 14, 14);

    const stop = isComplete() ? null : PUBS[currentHoleIndex()];
    ctx.font = "700 " + frame.lineSize + "px " + HEAD_FONT;
    ctx.fillStyle = "#F2F6FF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stop ? "Stop " + (currentHoleIndex() + 1) + " · " + stop.name : "Full time", W / 2, frame.line);

    pixelText(ctx, "LAITUMKHRAH · SHILLONG", W / 2, frame.foot, frame.footSize, "rgba(196,210,238,.7)");

    captureSaveBlob("photo", canvas);
    $("#savePhoto").disabled = !photoImage;
  }

  /* ---------------------------------------------------------------------
     Wiring
     --------------------------------------------------------------------- */

  /* ==========================================================================
     Screens
     ========================================================================== */

  let pubIndex = 0;
  let lastPoints = {};
  let pendingShot = null;

  function challengeStops() {
    return PUBS.filter((stop) => stop.challenge);
  }

  function teamColour(i) {
    return AVATAR_COLOURS[i % AVATAR_COLOURS.length];
  }

  function setView(name) {
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === name));
    if (name === "map") startMap();
    else stopMap();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderAll(animate) {
    renderChrome(animate);
    renderHow();
    if ($("#view-pub").classList.contains("is-active")) renderPub();
  }

  /* ---------------- chrome: score bar + stop pill ---------------- */

  function renderChrome(animate) {
    const bar = $("#scorebar");
    const pill = $("#stopPill");
    if (!isDrawn()) {
      bar.innerHTML = "";
      pill.hidden = true;
      $("#brandSub").textContent = "Christmas pub crawl";
      return;
    }
    bar.innerHTML = state.teams.map((t, i) => {
      const shots = state.photos.filter((p) => p.team === t.id || p.by === t.id).length;
      return '<button class="chip" type="button" data-team="' + t.id + '">' +
        '<span class="dot" style="background:' + teamColour(i) + '"></span>' +
        '<span class="name">' + esc(t.name) + "</span>" +
        '<b data-pts="' + t.id + '">' + teamPoints(t.id) + "</b>" +
        (shots ? '<i class="chip-ph">' + shots + " pics</i>" : "") +
        "</button>";
    }).join("");
    pill.hidden = false;
    pill.textContent = isComplete() ? "Full time" : "Stop " + (currentHoleIndex() + 1) + " / " + PUBS.length;
    $("#brandSub").textContent = isComplete() ? "Full time" : "Christmas pub crawl";
    if (animate) {
      state.teams.forEach((t) => {
        const pts = teamPoints(t.id);
        if (lastPoints[t.id] !== undefined && lastPoints[t.id] !== pts) {
          const chip = $('[data-team="' + t.id + '"]', bar);
          if (chip) chip.classList.add("pop");
        }
      });
    }
    const next = {};
    state.teams.forEach((t) => { next[t.id] = teamPoints(t.id); });
    lastPoints = next;
  }

  /* ---------------- how it works ---------------- */

  function statCard(value, label, tone) {
    return '<div class="stat ' + (tone || "") + '"><b>' + value + "</b><span>" + esc(label) + "</span></div>";
  }

  function renderHow() {
    const body = $("#howBody");
    const typed = ($("#playerName") || {}).value || "";
    const drawn = isDrawn();
    const html = [];

    html.push('<div class="hero-block">' +
      '<div class="eyebrow">Laitumkhrah · Shillong · ' + PUBS.length + " pubs</div>" +
      '<h1 class="hero">' + esc(RULES.hero) + " <em>" + esc(RULES.heroEm) + "</em></h1>" +
      '<p class="lede">' + esc(RULES.lede) + "</p>" +
      "</div>");

    html.push('<div class="stat-grid">' +
      statCard(PUBS.length, "pubs") +
      statCard(challengeStops().length, "shot pubs", "gold") +
      statCard(PHOTOS.length, "photos", "violet") +
      "</div>");

    html.push('<div class="card section-gap"><div class="eyebrow">How you score</div>' +
      '<div class="points" style="margin-top:14px">' +
      RULES.pointRows.map((row) =>
        '<div class="point-row"><span class="point-badge ' + (row.tone || "") + '">' + esc(row.badge) + "</span>" +
        '<div class="point-copy"><b>' + esc(row.label) + "</b><span>" + esc(row.note) + "</span></div></div>"
      ).join("") + "</div></div>");

    html.push('<div class="card section-gap"><div class="eyebrow">The night</div>' +
      '<div class="steps" style="margin-top:14px">' +
      RULES.steps.map((step, i) =>
        '<div class="step"><span class="step-n">' + (i + 1) + "</span>" +
        '<div class="step-copy"><b>' + esc(step.title) + "</b><span>" + esc(step.note) + "</span></div></div>"
      ).join("") + "</div></div>");

    if (!drawn) {
      html.push('<div class="card section-gap funnel-step">' +
        '<div class="funnel-head"><span class="funnel-title">1 · Add the players</span>' +
        '<span class="funnel-title">' + state.players.length + " on the list</span></div>" +
        '<div class="field"><input id="playerName" placeholder="Name" maxlength="24" autocomplete="off" enterkeyhint="done">' +
        '<button class="btn primary small" type="button" data-add-player>Add</button></div>' +
        '<div class="player-list" id="playerList"></div>' +
        "</div>");

      html.push('<div class="card section-gap funnel-step">' +
        '<div class="funnel-head"><span class="funnel-title">2 · Draw the teams</span></div>' +
        '<div class="seg" id="sizeSeg">' +
        '<button class="seg-btn' + (state.teamSize === 2 ? " is-active" : "") + '" type="button" data-size="2">Teams of 2</button>' +
        '<button class="seg-btn' + (state.teamSize === 3 ? " is-active" : "") + '" type="button" data-size="3">Teams of 3</button>' +
        "</div>" +
        '<button class="btn ghost" type="button" data-draw>Draw the teams</button>' +
        "</div>");

      html.push('<div class="section-gap"><button class="btn primary" type="button" data-start disabled>Start the night</button></div>');
    } else {
      html.push('<div class="card section-gap">' +
        '<div class="funnel-head"><span class="funnel-title">Night in progress</span>' +
        '<span class="funnel-title">' + (isComplete() ? "Full time" : "Stop " + (currentHoleIndex() + 1) + " of " + PUBS.length) + "</span></div>" +
        '<div class="teams-preview" style="margin-top:12px">' +
        state.teams.map((t) =>
          '<div class="team-line"><b>' + esc(t.name) + "</b><span>" + esc(teamNames(t)) + "</span></div>"
        ).join("") + "</div>" +
        '<button class="btn primary" style="margin-top:14px" type="button" data-open-map>' +
        (isComplete() ? "See the night card" : "Open the map") + "</button>" +
        '<button class="btn ghost" style="margin-top:10px" type="button" data-reset>Start over</button>' +
        "</div>");
    }

    html.push('<div class="card section-gap"><div class="funnel-head">' +
      '<span class="eyebrow">The photo list</span>' +
      '<span class="funnel-title">+' + POINTS.photo + " each</span></div>" +
      '<p class="lede" style="margin:6px 0 12px">Ten shots, whole team in frame. Tap a team to take it.</p>' +
      '<div class="photo-list">' + photoRowsHTML() + "</div></div>");

    html.push('<div class="card section-gap"><div class="eyebrow">The route</div>' +
      '<div class="route-list" style="margin-top:8px">' +
      PUBS.map((stop, i) => {
        const done = drawn && pubDone(i);
        return '<div class="route-row"><span class="route-n">' + (i + 1) + "</span>" +
          '<div class="route-main"><b>' + esc(stop.name) + "</b><span>" + esc(stop.drink) +
          (done ? " · done" : "") + "</span></div>" +
          (stop.challenge ? '<span class="route-tag">' + esc(stop.challenge) + "</span>" : "") +
          "</div>";
      }).join("") + "</div></div>");

    body.innerHTML = html.join("");
    renderPlayerList();
    if (typed && $("#playerName")) $("#playerName").value = typed;
    const startBtn = $("[data-start]", body);
    if (startBtn) startBtn.disabled = !isDrawn();
  }

  function teamInitials(team) {
    return team.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  }

  function photoRowsHTML() {
    return PHOTOS.map((item, i) => {
      const chips = isDrawn()
        ? state.teams.map((t, n) => {
            const got = !!photoOf("list", { item: i, team: t.id });
            return '<button class="ph-chip' + (got ? " is-on" : "") + '" type="button" data-capture="list" data-team="' + t.id +
              '" data-item="' + i + '" style="--tone:' + teamColour(n) + '" aria-label="' + esc(t.name + " · " + item) + '">' +
              teamInitials(t) + "</button>";
          }).join("")
        : "";
      return '<div class="photo-row"><span class="ph-n">' + String(i + 1).padStart(2, "0") + "</span>" +
        '<span class="ph-text">' + esc(item) + "</span>" +
        '<span class="ph-teams">' + chips + "</span></div>";
    }).join("");
  }

  function renderPlayerList() {
    const list = $("#playerList");
    if (!list) return;
    if (!state.players.length) {
      list.innerHTML = '<p class="lede" style="margin:0">Nobody yet. Add the first name.</p>';
      return;
    }
    list.innerHTML = state.players.map((p) =>
      '<button class="player-chip" type="button" data-show-card="' + p.id + '">' +
      '<canvas width="26" height="26" data-avatar="' + p.id + '"></canvas>' +
      esc(p.persona.nick) +
      '<span class="pc-x" data-remove-player="' + p.id + '" role="button" aria-label="Remove">×</span>' +
      "</button>"
    ).join("");
    $$("[data-avatar]", list).forEach((canvas) => {
      const p = playerById(canvas.dataset.avatar);
      if (p) drawAvatar(canvas, p.persona);
    });
  }

  /* ---------------- pub ---------------- */

  let ruleShownFor = -1;

  function shotButton(opts, label, cls) {
    const got = photoOf(opts.kind, opts);
    return '<button class="' + (cls || "btn ghost") + (got ? " has-shot" : "") + '" type="button" data-capture="' + opts.kind + '"' +
      (opts.pub != null ? ' data-pub="' + opts.pub + '"' : "") +
      (opts.team ? ' data-team="' + opts.team + '"' : "") +
      (opts.by ? ' data-by="' + opts.by + '"' : "") +
      (opts.item != null ? ' data-item="' + opts.item + '"' : "") + ">" +
      (got ? "✓ " + label : label) + "</button>";
  }

  function renderPub() {
    const body = $("#pubBody");
    if (isComplete()) {
      body.innerHTML = fullTimeHTML();
      const canvas = $("#scoreCanvas");
      if (canvas) { drawScoreCard(canvas); captureSaveBlob("score", canvas); }
      return;
    }
    const i = Math.min(Math.max(pubIndex, 0), PUBS.length - 1);
    const stop = PUBS[i];
    const isNow = i === state.hole;
    const firstLook = ruleShownFor !== i;
    ruleShownFor = i;

    const rows = state.teams.map((t, n) => {
      const got = photoOf("pub", { pub: i, team: t.id });
      return '<button class="team-row' + (got ? " is-done" : "") + '" type="button" data-capture="pub" data-pub="' + i +
        '" data-team="' + t.id + '"' + (isNow ? "" : " disabled") + ">" +
        '<span class="tr-dot" style="background:' + teamColour(n) + '"></span>' +
        '<span class="tr-copy"><b>' + esc(t.name) + "</b><span>" + esc(teamNames(t)) + "</span></span>" +
        '<span class="tr-state">' + (got ? "✓" : "📷") + "</span></button>";
    }).join("");

    const pending = state.teams.filter((t) => !photoOf("pub", { pub: i, team: t.id })).length;

    body.innerHTML =
      '<div class="pub-hero">' +
      '<div class="eyebrow">' + (isNow ? "Stop " + (i + 1) + " of " + PUBS.length : "Revisiting stop " + (i + 1)) + "</div>" +
      "<h1>" + esc(stop.name) + "</h1>" +
      '<div class="pub-meta">' +
      (stop.challenge ? '<span class="route-tag">' + esc(stop.challenge) + "</span>" : "") +
      '<span class="eyebrow">' + esc(stop.drink) + "</span>" +
      "</div></div>" +
      '<div class="card section-gap drink-card">' +
      '<span class="drink-ico">◍</span>' +
      '<div class="drink-copy"><span>Order</span><b>' + esc(stop.order) + "</b></div></div>" +
      '<div class="card section-gap rule-card' + (firstLook ? " reveal" : "") + '">' +
      '<div class="ch-label">' + esc(RULES.ruleLabel) + "</div>" +
      '<p class="rule-text">' + esc(ruleFor(i)) + "</p>" +
      (isNow && isDrawn()
        ? '<div class="break-row">' + state.teams.map((t) => {
            const other = state.teams.filter((x) => x.id !== t.id)[0];
            const got = photoOf("broke", { team: t.id });
            return '<button class="break-btn' + (got ? " is-on" : "") + '" type="button" data-capture="broke" data-pub="' + i +
              '" data-team="' + t.id + '"' + (other ? ' data-by="' + other.id + '"' : "") + ">" +
              (got ? "✓ " : "") + esc(t.name) + " broke it</button>";
          }).join("") + "</div>"
        : "") +
      "</div>" +
      (stop.challenge
        ? '<div class="card section-gap challenge">' +
          '<div class="ch-label">' + esc(RULES.challengeLabel) + " · +" + POINTS.challenge + "</div>" +
          "<p>" + esc(stop.rule) + "</p>" +
          '<div class="pick-row">' + state.teams.map((t) =>
            shotButton({ kind: "challenge", pub: i, team: t.id }, esc(t.name) + " won it", "pick" + (photoOf("challenge", { pub: i, team: t.id }) ? " is-won" : ""))
          ).join("") + "</div></div>"
        : "") +
      '<div class="section-gap"><div class="eyebrow" style="margin-bottom:10px">The round · +' + POINTS.pub + " each</div>" +
      '<div class="team-rows">' + rows + "</div>" +
      (pending && isNow ? '<p class="board-note">' + pending + (pending === 1 ? " team" : " teams") + " still to photograph.</p>" : "") +
      "</div>" +
      '<div class="pub-actions">' +
      (isNow
        ? '<button class="btn primary" type="button" data-next>' + (i === PUBS.length - 1 ? "Finish the night" : "Next pub →") + "</button>"
        : '<button class="btn primary" type="button" data-back>Back to the current pub</button>') +
      '<button class="btn ghost" type="button" data-back>Back to the map</button>' +
      "</div>";
  }

  function fullTimeHTML() {
    const ranked = rankedTeams();
    const top = ranked[0];
    const tie = ranked.filter((r) => r.points === top.points).length > 1;
    const shotOptions = state.teams.map((t) =>
      shotButton({ kind: "shot", team: t.id }, esc(t.name) + " · shot of the night", "pick" + (photoOf("shot", { team: t.id }) ? " is-won" : ""))
    ).join("");
    return '<div class="pub-hero"><div class="eyebrow">Full time</div><h1>' +
      (tie ? "Level at the top" : esc(top.team.name) + " takes it") + "</h1>" +
      '<p class="lede">' + (tie ? "Same points." : esc(teamNames(top.team)) + " · " + top.points + " points") + "</p></div>" +
      '<div class="card section-gap"><div class="eyebrow">The night card</div>' +
      '<canvas id="scoreCanvas" class="night-card" aria-label="The night in photos"></canvas>' +
      '<div class="sheet-row"><button class="btn primary" id="saveScore" type="button">Save the card</button></div></div>' +
      '<div class="card section-gap"><div class="eyebrow">Final scores</div>' +
      '<div class="board" style="margin-top:12px">' + boardRows() + "</div></div>" +
      '<div class="card section-gap"><div class="eyebrow">Shot of the night · +' + POINTS.shot + "</div>" +
      '<div class="pick-row">' + shotOptions + "</div></div>" +
      '<div class="pub-actions"><button class="btn ghost" type="button" data-back>Back to the map</button>' +
      '<button class="btn ghost" type="button" data-reset>Start over</button></div>';
  }

  function boardRows() {
    return rankedTeams().map((row, i) =>
      '<div class="board-row' + (i === 0 ? " is-lead" : "") + '">' +
      '<span class="rank">' + (i + 1) + "</span>" +
      '<div class="bd-copy"><b>' + esc(row.team.name) + "</b><span>" +
      row.pubs + " of " + PUBS.length + " pubs · " + row.photos + " list photos" +
      (row.wins ? " · " + row.wins + " challenge" + (row.wins > 1 ? "s" : "") : "") + "</span></div>" +
      '<span class="bd-pts">' + row.points + "</span></div>"
    ).join("");
  }

  function renderBoard() {
    $("#boardBody").innerHTML = state.teams.length
      ? '<div class="board">' + boardRows() + "</div>" +
        '<div class="card" style="margin-top:14px"><div class="eyebrow">Shot of the night · +' + POINTS.shot + "</div>" +
        '<div class="pick-row">' + state.teams.map((t) =>
          shotButton({ kind: "shot", team: t.id }, esc(t.name), "pick" + (photoOf("shot", { team: t.id }) ? " is-won" : ""))
        ).join("") + "</div></div>"
      : '<p class="lede">No teams drawn yet.</p>';
  }

  /* ---------------- the night card: every photo laid out ---------------- */

  function drawScoreCard(canvas) {
    const ranked = rankedTeams();
    const W = 1080;
    const cols = 3;
    const cell = 300;
    const gap = 24;
    const rows = Math.max(1, Math.ceil(state.photos.length / cols));
    const H = 300 + rows * (cell + 46);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#080B14";
    ctx.fillRect(0, 0, W, H);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 70, 30, "#F5C451");
    pixelText(ctx, "THE NIGHT IN PICTURES", W / 2, 116, 16, "rgba(242,246,255,.6)");

    ctx.textAlign = "left";
    ranked.forEach((row, i) => {
      const y = 176 + i * 34;
      ctx.font = "600 24px ui-sans-serif, -apple-system, sans-serif";
      ctx.fillStyle = i === 0 ? "#F5C451" : "#F2F6FF";
      ctx.fillText((i + 1) + "  " + row.team.name, 60, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#F2F6FF";
      ctx.fillText(row.points + " pts", W - 60, y);
      ctx.textAlign = "left";
    });

    const top = 300;
    state.photos.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 60 + col * (cell + gap);
      const y = top + row * (cell + 46);
      ctx.fillStyle = "#121A2C";
      ctx.fillRect(x, y, cell, cell);
      if (p.src) {
        const img = new Image();
        img.onload = () => {
          drawCover(ctx, img, x, y, cell, cell);
          ctx.strokeStyle = "rgba(245,196,81,.5)";
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, cell, cell);
        };
        img.src = p.src;
      } else {
        pixelText(ctx, "NO PHOTO", x + cell / 2, y + cell / 2, 12, "rgba(242,246,255,.4)");
      }
      const team = state.teams.filter((t) => t.id === p.team || t.id === p.by)[0];
      ctx.font = "500 18px ui-sans-serif, -apple-system, sans-serif";
      ctx.fillStyle = "rgba(242,246,255,.75)";
      ctx.fillText(photoLabel(p, team), x + 2, y + cell + 26);
    });

    pixelText(ctx, "LAITUMKHRAH · SHILLONG · CHRISTMAS", W / 2, H - 40, 12, "rgba(196,210,238,.55)");
  }

  function photoLabel(p, team) {
    const who = team ? team.name : "";
    if (p.kind === "pub") return PUBS[p.pub].short + " · " + who;
    if (p.kind === "challenge") return PUBS[p.pub].short + " challenge · " + who;
    if (p.kind === "list") return PHOTOS[p.item] + " · " + who;
    if (p.kind === "shot") return "Shot of the night · " + who;
    if (p.kind === "broke") return "Rule broken · " + who;
    return "";
  }

  /* ==========================================================================
     The map — the route is the navigation
     ========================================================================== */

  const MAP = { w: 720, h: 1180 };
  const NODES = [
    { x: 190, y: 1000 }, { x: 420, y: 880 }, { x: 220, y: 700 },
    { x: 470, y: 560 }, { x: 260, y: 380 }, { x: 480, y: 200 }
  ];
  const ZOOM = 0.85;
  const cam = { x: NODES[0].x, y: NODES[0].y, z: ZOOM };
  const camTo = { x: NODES[0].x, y: NODES[0].y, z: ZOOM };
  const marker = { x: NODES[0].x, y: NODES[0].y };
  let mapOn = false;
  let mapRaf = 0;
  let pulse = 0;
  let travelJob = null;

  function nodeAt(i) {
    return NODES[Math.max(0, Math.min(i, NODES.length - 1))];
  }

  function startMap() {
    const cv = $("#mapCanvas");
    if (!cv) return;
    const node = nodeAt(currentHoleIndex());
    cam.x = node.x; cam.y = node.y; camTo.x = node.x; camTo.y = node.y;
    marker.x = node.x; marker.y = node.y;
    travelJob = null;
    mapOn = true;
    cancelAnimationFrame(mapRaf);
    const step = () => {
      if (!mapOn) return;
      pulse += 0.045;
      drawMap();
      mapRaf = requestAnimationFrame(step);
    };
    mapRaf = requestAnimationFrame(step);
  }

  function stopMap() {
    mapOn = false;
    cancelAnimationFrame(mapRaf);
  }

  function travelTo(index, done) {
    const to = nodeAt(index);
    travelJob = { from: { x: marker.x, y: marker.y }, to: { x: to.x, y: to.y }, start: performance.now(), dur: 1500, done: done };
  }

  function drawMap() {
    const cv = $("#mapCanvas");
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    if (travelJob) {
      const t = Math.min(1, (performance.now() - travelJob.start) / travelJob.dur);
      const e = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      marker.x = travelJob.from.x + (travelJob.to.x - travelJob.from.x) * e;
      marker.y = travelJob.from.y + (travelJob.to.y - travelJob.from.y) * e;
      camTo.x = marker.x; camTo.y = marker.y;
      if (t >= 1) {
        const cb = travelJob.done;
        travelJob = null;
        if (cb) cb();
      }
    }

    const W = rect.width;
    const H = rect.height;
    const halfW = W / 2 / camTo.z;
    const halfH = H / 2 / camTo.z;
    camTo.x = MAP.w > halfW * 2 ? Math.min(MAP.w - halfW, Math.max(halfW, camTo.x)) : MAP.w / 2;
    camTo.y = MAP.h > halfH * 2 ? Math.min(MAP.h - halfH, Math.max(halfH, camTo.y)) : MAP.h / 2;

    cam.x += (camTo.x - cam.x) * 0.14;
    cam.y += (camTo.y - cam.y) * 0.14;
    cam.z += (camTo.z - cam.z) * 0.14;
    ctx.save();
    ctx.translate(W / 2 - cam.x * cam.z, H / 2 - cam.y * cam.z);
    ctx.scale(cam.z, cam.z);

    ctx.fillStyle = "rgba(255,255,255,.06)";
    for (let x = 40; x < MAP.w; x += 56) {
      for (let y = 40; y < MAP.h; y += 56) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    /* faint streets, so the map reads as a place rather than a void */
    ctx.strokeStyle = "rgba(255,255,255,.045)";
    ctx.lineWidth = 10;
    [120, 300, 480, 660].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(-40, y);
      ctx.lineTo(MAP.w + 40, y + 26);
      ctx.stroke();
    });
    [90, 280, 470].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, -40);
      ctx.lineTo(x + 30, MAP.h + 40);
      ctx.stroke();
    });

    const here = Math.min(state.hole, PUBS.length - 1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([2, 14]);
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(NODES[0].x, NODES[0].y);
    for (let i = 1; i < NODES.length; i++) ctx.lineTo(NODES[i].x, NODES[i].y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(245,196,81,.85)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(NODES[0].x, NODES[0].y);
    for (let i = 1; i <= Math.max(0, here); i++) ctx.lineTo(NODES[i].x, NODES[i].y);
    ctx.lineTo(marker.x, marker.y);
    ctx.stroke();

    NODES.forEach((node, i) => {
      const unlocked = i <= state.hole;
      const isHere = i === currentHoleIndex() && !isComplete();
      const isNext = i === state.hole + 1;
      const done = pubDone(i) || (i < state.hole && unlocked);

      if (unlocked || isNext) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, isHere ? 15 : 12, 0, Math.PI * 2);
        ctx.fillStyle = done ? "#F5C451" : unlocked ? "rgba(245,196,81,.22)" : "rgba(255,255,255,.06)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = done ? "#F5C451" : unlocked ? "rgba(245,196,81,.9)" : "rgba(255,255,255,.28)";
        ctx.stroke();
        if (done) {
          ctx.strokeStyle = "#0A0F1C";
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.moveTo(node.x - 5, node.y);
          ctx.lineTo(node.x - 1, node.y + 4.5);
          ctx.lineTo(node.x + 6, node.y - 4);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(node.x, node.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,.14)";
        ctx.fill();
      }

      if (unlocked || isNext) {
        ctx.font = (isHere ? "600 15px " : "500 13px ") + "ui-sans-serif, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = isHere ? "#F2F6FF" : "rgba(242,246,255,.62)";
        ctx.fillText(PUBS[i].short, node.x, node.y + 22);
        if (PUBS[i].challenge) {
          ctx.fillStyle = "rgba(245,196,81,.85)";
          ctx.font = "500 11px ui-sans-serif, -apple-system, sans-serif";
          ctx.fillText(PUBS[i].challenge, node.x, node.y + 40);
        }
      }
    });

    const glow = 16 + Math.sin(pulse) * 4;
    const grad = ctx.createRadialGradient(marker.x, marker.y, 2, marker.x, marker.y, glow + 16);
    grad.addColorStop(0, "rgba(255,255,255,.9)");
    grad.addColorStop(0.45, "rgba(245,196,81,.35)");
    grad.addColorStop(1, "rgba(245,196,81,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(marker.x, marker.y, glow + 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(marker.x, marker.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#FFF6DC";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(10,15,28,.85)";
    ctx.stroke();

    ctx.restore();
  }

  function openPub(index) {
    pubIndex = index;
    renderPub();
    setView("pub");
  }

  function nextStop() {
    if (state.hole >= PUBS.length) return;
    const from = { x: marker.x, y: marker.y };
    const target = state.hole + 1;
    state.hole = target;
    save();
    renderChrome(true);
    setView("map");
    marker.x = from.x; marker.y = from.y;
    cam.x = from.x; cam.y = from.y;
    camTo.x = from.x; camTo.y = from.y;
    travelTo(Math.min(target, PUBS.length - 1), () => {
      renderAll();
      if (target < PUBS.length) {
        setTimeout(() => { pubIndex = target; renderPub(); setView("pub"); }, 320);
      } else {
        pubIndex = 0;
        renderPub();
        setView("pub");
      }
    });
  }

  /* ==========================================================================
     Photos: the camera is the scoreboard
     ========================================================================== */

  function askPhoto(context) {
    if (!isDrawn()) { toast("Draw the teams first."); return; }
    pendingShot = context;
    const input = $("#shotInput");
    input.value = "";
    input.click();
  }

  function compressPhoto(img) {
    const max = 900;
    const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.62);
  }

  function takeShot(file) {
    const context = pendingShot;
    pendingShot = null;
    if (!file || !context) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const src = compressPhoto(img);
        const record = recordPhoto(context.kind, {
          pub: context.pub, team: context.team, by: context.by, item: context.item
        });
        attachSrc(record, src);
        afterShot(context);
      };
      img.onerror = () => toast("That photo did not open. Try again.");
      img.src = String(reader.result);
    };
    reader.onerror = () => toast("Could not read that photo. Try again.");
    reader.readAsDataURL(file);
  }

  function afterShot(context) {
    renderChrome(true);
    if ($("#view-pub").classList.contains("is-active")) renderPub();
    renderHow();
    if (!$("#boardOverlay").hidden) renderBoard();
    const team = state.teams.filter((t) => t.id === (context.team || context.by))[0];
    const label = context.kind === "list" ? "Photo list" : context.kind === "broke" ? "Rule broken" : "In the bag";
    const worth = { pub: POINTS.pub, challenge: POINTS.challenge, list: POINTS.photo, shot: POINTS.shot, broke: POINTS.broken }[context.kind] || 0;
    toast(label + (team ? " · " + team.name : "") + " · +" + worth);
  }

  /* ==========================================================================
     Wiring
     ========================================================================== */

  function addPlayer() {
    const input = $("#playerName");
    const name = ((input && input.value) || "").trim().slice(0, 24);
    if (!name) { toast("A name first."); return; }
    if (state.players.length >= 12) { toast("Twelve is the limit. That is already a party."); return; }
    const answers = randomAnswers();
    state.players.push({ id: uid(), name: name, answers: answers, persona: buildPersona(name, answers) });
    save();
    renderHow();
    const again = $("#playerName");
    if (again) again.focus();
    toast(name + " is on the list.");
  }

  function randomAnswers() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    return {
      beers: pick([0, 1, 3, 5, 8]),
      whiskey: pick(["single", "blend", "bourbon", "irish", "any", "none"]),
      smoke: pick(["yes", "only", "no"]),
      beer: pick(["lager", "stout", "IPA", "cider", "pale ale"]),
      drink: pick(["whiskey", "rum", "gin", "vodka", "beer"])
    };
  }

  function removePlayer(id) {
    if (isDrawn()) { toast("Teams are drawn. Start over to change the players."); return; }
    state.players = state.players.filter((p) => p.id !== id);
    save();
    renderHow();
  }

  function resetNight() {
    confirmDialog("Start over?", "This clears the players, the teams, the photos and every point on this phone.", "Clear it all").then((yes) => {
      if (!yes) return;
      state = blank();
      state.rules = drawRules();
      save();
      lastPoints = {};
      renderAll();
      setView("how");
      toast("Clean card. Add the first player.");
    });
  }

  document.addEventListener("click", (event) => {
    const target = event.target;
    const hit = (attr) => target.closest("[" + attr + "]");

    const tab = hit("data-view");
    if (tab && tab.dataset.view) { setView(tab.dataset.view); return; }

    if (hit("data-add-player")) { addPlayer(); return; }

    const rm = hit("data-remove-player");
    if (rm) { event.stopPropagation(); removePlayer(rm.dataset.removePlayer); return; }

    const card = hit("data-show-card");
    if (card) {
      const player = playerById(card.dataset.showCard);
      if (player) showFaceCard(player);
      return;
    }

    const size = hit("data-size");
    if (size) {
      state.teamSize = Number(size.dataset.size) === 3 ? 3 : 2;
      save();
      renderHow();
      return;
    }

    if (hit("data-draw")) {
      if (buildTeams()) { renderAll(); toast("Teams drawn. " + state.teams.length + " of them."); }
      return;
    }

    if (hit("data-start")) {
      if (!isDrawn()) { toast("Draw the teams first."); return; }
      pubIndex = state.hole;
      setView("map");
      toast("First stop: " + PUBS[0].name);
      return;
    }

    if (hit("data-open-map")) {
      if (isComplete()) { pubIndex = 0; renderPub(); setView("pub"); }
      else setView("map");
      return;
    }

    if (hit("data-reset")) { resetNight(); return; }

    const capture = hit("data-capture");
    if (capture) {
      const d = capture.dataset;
      askPhoto({
        kind: d.capture,
        pub: d.pub != null ? Number(d.pub) : undefined,
        team: d.team || undefined,
        by: d.by || undefined,
        item: d.item != null ? Number(d.item) : undefined
      });
      return;
    }

    const teamChip = hit("data-team");
    if (teamChip && !hit("data-capture")) {
      renderBoard();
      $("#boardOverlay").hidden = false;
      return;
    }

    if (hit("data-next")) { nextStop(); return; }
    if (hit("data-back")) { setView("map"); return; }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target && event.target.id === "playerName") {
      event.preventDefault();
      addPlayer();
    }
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest("#saveScore")) {
      const canvas = $("#scoreCanvas");
      if (canvas) saveImage("score", canvas, "laitumkhrah-night.png");
    }
  });

  $("#mapCanvas").addEventListener("pointerdown", (event) => {
    const cv = $("#mapCanvas");
    const rect = cv.getBoundingClientRect();
    const wx = (event.clientX - rect.left - rect.width / 2) / cam.z + cam.x;
    const wy = (event.clientY - rect.top - rect.height / 2) / cam.z + cam.y;
    let best = -1;
    let bestD = 1e9;
    NODES.forEach((node, i) => {
      const d = Math.hypot(node.x - wx, node.y - wy);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0 || bestD > 52) return;
    if (best > state.hole) { toast("That pub is further down the route."); return; }
    openPub(best);
  });

  $("#shotInput").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    takeShot(file);
  });

  $("#mapBoardBtn").addEventListener("click", () => { renderBoard(); $("#boardOverlay").hidden = false; });
  $("#boardClose").addEventListener("click", () => { $("#boardOverlay").hidden = true; });
  $("#photoBtn").addEventListener("click", () => { drawPhotoFrame(); $("#photoOverlay").hidden = false; });
  $("#photoClose").addEventListener("click", () => { $("#photoOverlay").hidden = true; });

  /* ---- card + photo overlays (kept from the first build) ---- */

  $("#saveCard").addEventListener("click", () => {
    if (!cardPlayer) { toast("Open a card first."); return; }
    saveImage("card", $("#faceCanvas"), "laitumkhrah-" + slug(cardPlayer.persona.nick) + ".png");
  });
  $("#cardDone").addEventListener("click", () => { $("#cardOverlay").hidden = true; });

  $("#photoInput").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        photoImage = image;
        drawPhotoFrame();
        toast("In the frame. Save it when the crop looks right.");
      };
      image.onerror = () => { toast("That file didn't open. Try a JPG or a PNG."); };
      image.src = String(reader.result);
    };
    reader.onerror = () => { toast("Couldn't read that file. Try another one."); };
    reader.readAsDataURL(file);
  });

  $$("#formatSeg button").forEach((button) => {
    button.addEventListener("click", () => {
      photoFormat = button.dataset.format;
      $$("#formatSeg button").forEach((b) => b.classList.toggle("is-active", b === button));
      drawPhotoFrame();
    });
  });

  $("#savePhoto").addEventListener("click", () => {
    if (!photoImage) { toast("Choose a photo first."); return; }
    saveImage("photo", $("#photoCanvas"), "laitumkhrah-open-" + photoFormat + ".png");
  });

  /* ---- boot ---- */

  drawPhotoFrame();
  renderAll();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      drawPhotoFrame();
      renderHow();
      if ($("#view-map").classList.contains("is-active")) startMap();
    });
  }
})();

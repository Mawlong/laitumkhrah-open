/* The Laitumkhrah Open — a one-night Christmas pub crawl scorecard, arcade edition.
   No backend. Everything lives in this browser's localStorage. */
(function () {
  'use strict';

  /* ==========================================================================
     THE COURSE
     The only place the route lives. Reorder, add or delete a line and the map,
     the hole counter, the scoring rows and the scorecard all follow.
     `challenge` points at a key in CHALLENGES below. The Pitch keeps 'bottlecap'.
     ========================================================================== */

  const COURSE = [
    { name: "The Pitch",                tag: "Bottle caps",     challenge: "bottlecap", short: "The Pitch" },
    { name: "Poinisuk",                 tag: "Klong Lounge Bar", challenge: "blindtaste", short: "Poinisuk" },
    { name: "The Yeastern Civilization", tag: "Craft beer",      challenge: "vote", short: "Yeastern" },
    { name: "Deja Vu",                  tag: "Invent a cocktail", challenge: "invent", short: "Deja Vu" },
    { name: "Stairway 66",              tag: "Five seconds",     challenge: "song", short: "Stairway 66" },
    { name: "Roma",                     tag: "Pockets out",      challenge: "capcount", short: "Roma" },
    { name: "The Roof Top Lounge",      tag: "Guess the bill",   challenge: "guessbill", short: "Roof Top" },
    { name: "Fusion Bar",               tag: "The toast",        challenge: "toast", short: "Fusion Bar" }
  ];

  const CHALLENGES = {
    bottlecap: {
      label: "Bottle caps",
      text: "Bottle cap into a glass from across the table. Closest wins.",
      won: "the closest cap to the glass"
    },
    blindtaste: {
      label: "Blind taste",
      text: "Blind taste. Guess what you are drinking.",
      won: "the most correct guesses"
    },
    vote: {
      label: "Something new",
      text: "Everyone orders something they have never had. The table votes the best pick.",
      won: "the table's vote"
    },
    invent: {
      label: "Invent and name",
      text: "Each team invents a cocktail and names it. Best name takes the hole.",
      won: "the best name"
    },
    song: {
      label: "Five seconds each",
      text: "Christmas song, five seconds each, no repeats. Last team standing.",
      won: "the last team still singing"
    },
    capcount: {
      label: "Pockets out",
      text: "Everyone empties their pockets onto the table. The rarest thing wins the hole.",
      won: "the rarest object on the table"
    },
    guessbill: {
      label: "Guess the bill",
      text: "Guess the price of the next round to the rupee. Closest wins.",
      won: "the closest guess"
    },
    toast: {
      label: "The toast",
      text: "One toast per team. Best delivered takes the hole.",
      won: "the best toast"
    }
  };

  /* ---------------------------------------------------------------------
     Flavour tables
     --------------------------------------------------------------------- */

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

  const STORE_KEY = "laitumkhrah-open-v1";

  function blank() {
    return { players: [], teams: [], scores: {}, hole: 0, shot: null, teamSize: 2, drawn: false };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blank();
      const parsed = JSON.parse(raw);
      const base = blank();
      const merged = Object.assign(base, parsed, {
        players: Array.isArray(parsed.players) ? parsed.players : [],
        teams: Array.isArray(parsed.teams) ? parsed.teams : [],
        scores: parsed.scores && typeof parsed.scores === "object" ? parsed.scores : {}
      });
      sanitiseScores(merged);
      return merged;
    } catch (err) {
      return blank();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (err) {
      /* private mode: the night goes on in memory */
    }
  }

  /* Scores are keyed by hole and by team. Anything else in there is leftovers
     from an older night or an older draw, and it must never reach the card. */
  function sanitiseScores(target) {
    const st = target || state;
    const live = {};
    (st.teams || []).forEach((t) => { live[t.id] = true; });
    const clean = {};
    Object.keys(st.scores || {}).forEach((key) => {
      const hole = Number(key);
      if (!Number.isInteger(hole) || hole < 0 || hole >= COURSE.length) return;
      const row = st.scores[key] || {};
      const next = {};
      Object.keys(row).forEach((teamId) => {
        if (!live[teamId]) return;
        const value = Number(row[teamId]);
        if (value !== 0 && value !== 1 && value !== 3 && value !== 4) return;
        next[teamId] = value;
      });
      if (Object.keys(next).length) clean[hole] = next;
    });
    st.scores = clean;
    if (!Number.isInteger(st.hole) || st.hole < 0) st.hole = 0;
    if (st.hole > COURSE.length) st.hole = COURSE.length;
    if (st.shot && !live[st.shot]) st.shot = null;
    return st.scores;
  }

  /* ---------------------------------------------------------------------
     Helpers
     --------------------------------------------------------------------- */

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
    let need = 14;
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

  function playerById(id) {
    return state.players.filter((p) => p.id === id)[0] || null;
  }

  function teamById(id) {
    return state.teams.filter((t) => t.id === id)[0] || null;
  }

  function teamMembers(team) {
    return team.members.map(playerById).filter(Boolean);
  }

  function memberNames(team) {
    return teamMembers(team).map((p) => (p.persona ? p.persona.nick : p.name)).join(", ");
  }

  function teamTotals() {
    const totals = {};
    state.teams.forEach((t) => { totals[t.id] = 0; });
    Object.keys(state.scores).forEach((holeKey) => {
      const row = state.scores[holeKey] || {};
      Object.keys(row).forEach((teamId) => {
        const value = Number(row[teamId]);
        if (totals[teamId] !== undefined && (value === 0 || value === 1 || value === 3 || value === 4)) {
          totals[teamId] += value;
        }
      });
    });
    return totals;
  }

  function holesWon(teamId) {
    let count = 0;
    Object.keys(state.scores).forEach((holeKey) => {
      const row = state.scores[holeKey] || {};
      const winners = Object.keys(row).filter((k) => row[k] === 4);
      if (row[teamId] === 4 && winners.length === 1) count++;
    });
    return count;
  }

  function rankedTeams() {
    const totals = teamTotals();
    return state.teams
      .map((t) => ({ team: t, points: totals[t.id] || 0, wins: holesWon(t.id) }))
      .sort((a, b) => (b.points - a.points) || (b.wins - a.wins) || a.team.name.localeCompare(b.team.name));
  }

  function currentHoleIndex() {
    return Math.min(Math.max(state.hole, 0), COURSE.length - 1);
  }

  function isComplete() {
    return state.hole >= COURSE.length;
  }

  /* ---------------------------------------------------------------------
     Navigation
     --------------------------------------------------------------------- */

  function setView(name) {
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === name));
    if (name === "map") drawMap();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.addEventListener("click", (event) => {
    const nav = event.target.closest("[data-view]");
    if (nav && nav.dataset.view) {
      event.preventDefault();
      setView(nav.dataset.view);
    }
  });

  /* ---------------------------------------------------------------------
     Render all
     --------------------------------------------------------------------- */

  let lastTotals = {};

  function renderAll() {
    sanitiseScores();
    const chip = $("#holeChip");
    if (chip) {
      chip.textContent = isComplete()
        ? "FULL TIME"
        : "HOLE " + (currentHoleIndex() + 1) + "/" + COURSE.length;
    }
    const sub = $("#brandSub");
    if (sub) sub.textContent = COURSE.length + " holes · " + (state.players.length || "no") + " players";

    renderPlay();
    renderCard();
    renderPlayers();
    if ($("#view-map").classList.contains("is-active")) drawMap();
    if (window.refreshPhotoFrame) window.refreshPhotoFrame();
    save();
  }

  function countUp(el, from, to) {
    const start = performance.now();
    const duration = 460;
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 2);
      el.textContent = Math.round(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function animateScores() {
    const totals = teamTotals();
    state.teams.forEach((team) => {
      const el = document.querySelector('[data-total="' + team.id + '"]');
      if (!el) return;
      const to = totals[team.id] || 0;
      const from = lastTotals[team.id];
      if (from === undefined || from === to) {
        el.textContent = to;
      } else {
        countUp(el, from, to);
        const coin = document.querySelector('[data-coin="' + team.id + '"]');
        if (coin) {
          coin.classList.remove("pop");
          void coin.offsetWidth;
          coin.classList.add("pop");
        }
      }
    });
    lastTotals = totals;
  }

  /* ---------------------------------------------------------------------
     Play view
     --------------------------------------------------------------------- */

  /* static map scene used as the title treatment before anyone has joined */
  function drawHero() {
    const canvas = $("#heroCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const points = [0, 1, 2].map((i) => ({
      x: 112 + i * 188,
      y: 150,
      i: i,
      row: 0,
      col: i,
      stop: COURSE[i] || { name: "", tag: "", challenge: "bottlecap" }
    }));
    renderMapScene(ctx, { W: 600, H: 246, points: points, rows: 1, cols: 3 }, 1, null, null, { labels: false });
  }

  function renderPlay() {
    const root = $("#view-play");

    if (!state.players.length) {
      root.innerHTML =
        '<div class="hero">' +
          '<canvas id="heroCanvas" class="hero-canvas" width="1200" height="492"></canvas>' +
          '<div class="hero-copy">' +
            '<p class="eyebrow">Christmas pub crawl</p>' +
            '<h2 class="hero-title">The Laitumkhrah Open</h2>' +
            '<p class="hero-sub">Eight holes through Laitumkhrah, Shillong. Half four to eleven.</p>' +
            '<button class="btn" type="button" data-action="add-player">Roll the first player</button>' +
            '<p class="hero-hint">Six quick questions each: class, nickname, sheet.</p>' +
          "</div>" +
        "</div>";
      drawHero();
      return;
    }

    if (!state.teams.length) {
      root.innerHTML =
        '<div class="empty">' +
          "<h3>" + state.players.length + " on the card</h3>" +
          "<p>Time to open the crate and pull the teams. You can redraw before the first hole, not after.</p>" +
          '<button class="btn" type="button" data-action="open-draw">Open the crate</button>' +
        "</div>" +
        shotPanelHTML();
      return;
    }

    if (isComplete()) {
      root.innerHTML =
        '<div class="panel panel-hero">' +
          '<div class="hole-top"><span class="hole-num">FULL TIME</span><span class="hole-tag">' + COURSE.length + " HOLES</span></div>" +
          '<h2 class="hole-name">The clubhouse</h2>' +
          '<p class="hole-challenge">That is the round. Winner takes the bragging rights until next December.</p>' +
          '<div class="hole-actions">' +
            '<button class="btn" type="button" data-view="card">See the card</button>' +
            '<button class="btn btn-ghost" type="button" data-action="back-hole">Back a hole</button>' +
          "</div>" +
        "</div>" +
        '<div style="margin-top:16px">' + scoreboardHTML(true) + "</div>";
      animateScores();
      return;
    }

    const index = currentHoleIndex();
    const stop = COURSE[index];
    const challenge = CHALLENGES[stop.challenge] || CHALLENGES.bottlecap;
    const scored = state.teams.filter((t) => (state.scores[index] || {})[t.id] !== undefined).length;

    root.innerHTML =
      '<div class="play-grid">' +
        "<div>" +
          '<div class="panel panel-hero">' +
            '<div class="hole-top">' +
              '<span class="hole-num">HOLE ' + (index + 1) + "</span>" +
              '<span class="hole-tag">' + esc(stop.tag || "") + "</span>" +
            "</div>" +
            '<h2 class="hole-name">' + esc(stop.name) + "</h2>" +
            '<p class="hole-challenge">' + esc(challenge.text) + "</p>" +
            '<p class="hole-won">WON BY <b>' + esc(challenge.won) + "</b></p>" +
            '<div class="hole-actions">' +
              (index < COURSE.length - 1
                ? '<button class="btn" type="button" data-action="next-hole">Next stop &#9654;</button>'
                : '<button class="btn btn-red" type="button" data-action="finish">Finish the round</button>') +
              (index > 0 ? '<button class="btn btn-ghost" type="button" data-action="back-hole">Back a hole</button>' : "") +
            "</div>" +
          "</div>" +
          shotPanelHTML() +
        "</div>" +
        '<div class="play-aside">' +
          scoreboardHTML(false) +
          '<p class="hint" style="margin-top:10px">' + scored + " of " + state.teams.length + " teams in. One tap per team per hole.</p>" +
        "</div>" +
      "</div>";

    animateScores();
  }

  function scoreboardHTML(compact) {
    const index = currentHoleIndex();
    const totals = teamTotals();
    const rows = state.teams.map((team) => {
      const row = state.scores[index] || {};
      const value = row[team.id];
      const has = value !== undefined;
      const replaying = team.mulliganHole === index;
      const mulliganLabel = team.mulliganHole == null ? "Mulligan" : (replaying ? "Replay" : "Burnt");

      const chip = (points, label, cls) => {
        const on = has && value === points ? " is-on" : "";
        return compact
          ? '<span class="chip is-static ' + (cls || "") + on + '">' + points + "<small>" + label + "</small></span>"
          : '<button class="chip ' + (cls || "") + on + '" type="button" ' +
              'data-action="score" data-team="' + team.id + '" data-points="' + points + '" ' +
              'aria-pressed="' + on + '">' + points + "<small>" + label + "</small></button>";
      };

      return '<div class="team-row">' +
        '<div class="team-id">' +
          '<div class="team-name">' + esc(team.name) + "</div>" +
          '<div class="team-meta">' + esc(memberNames(team)) + "</div>" +
        "</div>" +
        '<div class="team-score">' +
          '<span class="coin" data-coin="' + team.id + '"></span>' +
          '<span class="val" data-total="' + team.id + '">' + (totals[team.id] || 0) + "</span>" +
        "</div>" +
        '<div class="chips">' + chip(4, "WON", "win") + chip(3, "2ND") + chip(1, "IN") + chip(0, "OUT") + "</div>" +
        (compact
          ? ""
          : '<button class="mull' + (replaying ? " is-burnt" : "") + '" type="button" data-action="mulligan" data-team="' + team.id + '"' +
              (team.mulliganHole != null ? " disabled" : "") + ">" + mulliganLabel + "</button>") +
      "</div>";
    }).join("");

    return '<div class="panel">' +
      '<div class="board-head">' +
        "<h3>" + (compact ? "Final board" : "Hole " + (index + 1) + " scoring") + "</h3>" +
      "</div>" + rows + "</div>";
  }

  function shotPanelHTML() {
    if (!state.teams.length) return "";
    const awarded = state.shot ? teamById(state.shot) : null;
    if (awarded) {
      return '<div class="shot-panel">' +
        '<span class="eyebrow">Shot of the night</span>' +
        '<div class="shot-awarded"><span class="shot-flag">&#9733; ' + esc(awarded.name) + "</span>" +
        '<button class="btn-quiet" type="button" data-action="clear-shot">Take it back</button></div>' +
      "</div>";
    }
    return '<div class="shot-panel">' +
      '<span class="eyebrow">Shot of the night</span>' +
      '<div class="shot-title">Someone earned it. Hand it over.</div>' +
      '<div class="shot-list">' +
        state.teams.map((t) => '<button class="shot-choice" type="button" data-action="award-shot" data-team="' + t.id + '">' + esc(t.name) + "</button>").join("") +
      "</div>" +
    "</div>";
  }

  /* ---------------------------------------------------------------------
     Card view
     --------------------------------------------------------------------- */

  function renderCard() {
    const root = $("#view-card");
    if (!state.teams.length) {
      root.innerHTML =
        '<div class="empty">' +
          "<h3>The card is empty</h3>" +
          "<p>Pull the teams and the board fills itself in.</p>" +
          '<button class="btn" type="button" data-action="open-draw">Open the crate</button>' +
        "</div>";
      return;
    }

    const before = new Map();
    const live = $("#scoreboard-rows");
    if (live && root.classList.contains("is-active")) {
      $$(".sb-row", live).forEach((row) => before.set(row.dataset.key, row.getBoundingClientRect().top));
    }

    const ranked = rankedTeams();
    const rows = ranked.map((entry, i) => {
      const rank = i > 0 && ranked[i - 1].points === entry.points ? "=" : i + 1;
      const badges = [];
      if (state.shot === entry.team.id) badges.push('<span class="flag">&#9733; SHOT</span>');
      badges.push(entry.team.mulliganHole == null
        ? '<span class="mtag">MULLIGAN IN HAND</span>'
        : '<span class="mtag is-burnt">MULLIGAN BURNT</span>');
      return '<div class="sb-row" data-key="' + entry.team.id + '">' +
        '<div class="sb-rank">' + (rank || "-") + "</div>" +
        "<div>" +
          '<div class="sb-name">' + esc(entry.team.name) + " " + badges.join(" ") + "</div>" +
          '<div class="sb-meta">' + esc(memberNames(entry.team)) +
            (entry.wins ? " · " + entry.wins + " HOLE" + (entry.wins === 1 ? "" : "S") : "") + "</div>" +
        "</div>" +
        '<div class="sb-points">' + entry.points + "</div>" +
      "</div>";
    }).join("");

    const head = "<tr><th class=\"name\">TEAM</th>" +
      COURSE.map((stop, i) => '<th class="' + (i === state.hole ? "cur" : "") + '" title="' + esc(stop.name) + '">H' + (i + 1) + "</th>").join("") +
      "<th>TOTAL</th></tr>";

    const body = ranked.map((entry) => {
      const cells = COURSE.map((stop, i) => {
        const row = state.scores[i] || {};
        const v = row[entry.team.id];
        const cls = [i === state.hole ? "cur" : "", v === undefined || v === 0 ? "zero" : ""].join(" ");
        return '<td class="' + cls + '">' + (v === undefined ? "-" : v) + "</td>";
      }).join("");
      return '<tr><td class="name">' + esc(entry.team.name) + "</td>" + cells + '<td class="total">' + entry.points + "</td></tr>";
    }).join("");

    root.innerHTML =
      '<div class="scoreboard">' +
        '<div class="board-head"><h3>The board</h3><span class="eyebrow" style="margin:0">' +
          (isComplete() ? "FINAL" : "HOLE " + (currentHoleIndex() + 1) + "/" + COURSE.length) + "</span></div>" +
        '<div id="scoreboard-rows">' + rows + "</div>" +
      "</div>" +
      '<div class="panel" style="margin-top:16px">' +
        '<div class="board-head"><h3>Hole by hole</h3><span class="eyebrow" style="margin:0">4 · 3 · 1 · 0</span></div>' +
        '<div class="card-scroll"><table class="pix-table"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
        '<div class="hole-notes">' + COURSE.map((stop, i) => "<span><b>H" + (i + 1) + "</b> " + esc(stop.name) + "</span>").join("") + "</div>" +
      "</div>";

    const after = $("#scoreboard-rows");
    if (after && before.size) {
      $$(".sb-row", after).forEach((row) => {
        const was = before.get(row.dataset.key);
        if (was === undefined) return;
        const dy = was - row.getBoundingClientRect().top;
        if (!dy) return;
        row.style.transition = "none";
        row.style.transform = "translateY(" + dy + "px)";
        requestAnimationFrame(() => {
          row.style.transition = "transform .35s steps(4)";
          row.style.transform = "";
        });
      });
    }
  }

  /* ---------------------------------------------------------------------
     Actions
     --------------------------------------------------------------------- */

  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "add-player") { openQuiz(); return; }
    if (action === "open-draw") { openDraw(); return; }

    if (action === "score") {
      const index = currentHoleIndex();
      /* a tap on a stale render must never land on a different hole */
      if (index !== state.hole) return;
      const team = teamById(el.dataset.team);
      if (!team || !state.teams.some((t) => t.id === team.id)) return;
      const points = Number(el.dataset.points);
      if ([0, 1, 3, 4].indexOf(points) === -1) return;
      state.scores[index] = state.scores[index] || {};
      const previous = state.scores[index][team.id];
      if (team.mulliganHole === index && previous !== undefined) {
        state.scores[index][team.id] = Math.max(previous, points);
      } else {
        state.scores[index][team.id] = points;
      }
      renderAll();
      return;
    }

    if (action === "mulligan") {
      const team = teamById(el.dataset.team);
      if (!team || team.mulliganHole != null) return;
      team.mulliganHole = currentHoleIndex();
      save();
      renderAll();
      toast(team.name + " burns the mulligan. Re-pick the hole, the better score stands.");
      return;
    }

    if (action === "award-shot") {
      state.shot = el.dataset.team;
      renderAll();
      const team = teamById(state.shot);
      toast(team ? "Shot of the night: " + team.name : "Awarded");
      return;
    }

    if (action === "clear-shot") { state.shot = null; renderAll(); return; }

    if (action === "next-hole" || action === "finish") {
      state.hole = Math.min(state.hole + 1, COURSE.length);
      renderAll();
      if (state.hole >= COURSE.length) toast("That is the round. Get the cards out.");
      return;
    }

    if (action === "back-hole") { state.hole = Math.max(state.hole - 1, 0); renderAll(); return; }

    if (action === "reset") {
      confirmDialog("Start the night again?", "This clears the players, the teams and every score on this phone.", "Clear it all")
        .then((ok) => {
          if (!ok) return;
          state = blank();
          lastTotals = {};
          save();
          renderAll();
          setView("play");
        });
      return;
    }

    if (action === "redraw") {
      confirmDialog("Open the crate again?", "New teams, and every score already on the card is wiped.", "Redraw")
        .then((ok) => { if (ok) openDraw(); });
      return;
    }
  });

  /* ---------------------------------------------------------------------
     Pixel art helpers
     --------------------------------------------------------------------- */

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

  const MAP_W = 600;
  const BUILDING_TONES = ["#B03A4B", "#2F7A5C", "#5A4E9E", "#9C4A30", "#3E6FA0", "#7C3A6E"];

  function mapLayout() {
    const n = COURSE.length;
    const cols = 3;
    const rows = Math.max(1, Math.ceil(n / cols));
    const colX = [104, 300, 496];
    const rowGap = 244;
    const top = 132;
    const H = top + (rows - 1) * rowGap + 168;
    const points = COURSE.map((stop, i) => {
      const row = Math.floor(i / cols);
      const inRow = i % cols;
      const col = row % 2 === 0 ? inRow : cols - 1 - inRow;
      return { x: colX[col], y: top + row * rowGap, stop: stop, i: i, row: row, col: col };
    });
    return { W: MAP_W, H: H, points: points, rows: rows, cols: cols };
  }

  function poly(ctx, pts, fill, stroke, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth || 2; ctx.stroke(); }
  }

  function drawBuilding(ctx, point, opts) {
    const x = point.x;
    const y = point.y;
    const bw = 46, bh = 23, wh = 48, rh = 28;
    const ink = "#05070F";
    const lit = opts.lit;
    const hidden = opts.hidden;
    const tone = hidden ? "#1B3060" : BUILDING_TONES[point.i % BUILDING_TONES.length];

    const L = [x - bw, y];
    const B = [x, y + bh];
    const R = [x + bw, y];
    const apex = [x, y - wh - bh - rh];

    if (opts.glow) {
      const g = ctx.createRadialGradient(x, y - wh * 0.6, 6, x, y - wh * 0.6, 96);
      g.addColorStop(0, "rgba(255,198,74,.34)");
      g.addColorStop(1, "rgba(255,198,74,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 110, y - wh - 90, 220, 200);
    }

    /* ground shadow */
    poly(ctx, [[x - bw + 4, y + 4], [x, y + bh + 4], [x + bw + 4, y + 4], [x, y - bh + 4]], "rgba(8,18,42,.45)");

    /* walls */
    poly(ctx, [[L[0], L[1]], [B[0], B[1]], [B[0], B[1] - wh], [L[0], L[1] - wh]],
      hidden ? "#1E3466" : (lit ? "#4A6FA8" : "#35538A"), ink, 2);
    poly(ctx, [[B[0], B[1]], [R[0], R[1]], [R[0], R[1] - wh], [B[0], B[1] - wh]],
      hidden ? "#1A2C58" : (lit ? "#3D5C90" : "#2A4270"), ink, 2);

    /* windows: two on each face */
    const winColour = lit ? "#FFE39A" : "#2B4270";
    const winEdge = lit ? "#B8791C" : "#16294C";
    function windowOnWall(a, b, t, top, hgt, wdt) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const px = a[0] + dx * t, py = a[1] + dy * t;
      const ux = dx * wdt, uy = dy * wdt;
      poly(ctx, [
        [px, py - wh + top],
        [px + ux, py + uy - wh + top],
        [px + ux, py + uy - wh + top - hgt],
        [px, py - wh + top - hgt]
      ], winColour, winEdge, 1.5);
    }
    if (!hidden) {
      windowOnWall(L, B, 0.18, 8, 12, 0.24);
      windowOnWall(L, B, 0.58, 8, 12, 0.24);
      windowOnWall(B, R, 0.18, 8, 12, 0.24);
      windowOnWall(B, R, 0.58, 8, 12, 0.24);
    }

    /* roof */
    poly(ctx, [
      [x - bw - 6, y - wh],
      [x, y - wh - bh - 8],
      [x + bw + 6, y - wh],
      [x, y - wh + bh + 8]
    ], tone, ink, 2);

    /* snow on the two upper roof edges */
    poly(ctx, [
      [x - bw - 6, y - wh],
      [x, y - wh - bh - 8],
      [x, y - wh - bh - 2],
      [x - bw + 2, y - wh + 4]
    ], "#FFFFFF", null);
    poly(ctx, [
      [x + bw + 6, y - wh],
      [x, y - wh - bh - 8],
      [x, y - wh - bh - 2],
      [x + bw - 2, y - wh + 4]
    ], "#EAF2FF", null);

    /* chimney with snow */
    ctx.fillStyle = "#6B3A28";
    ctx.fillRect(x + 16, y - wh - bh - 20, 10, 18);
    ctx.fillStyle = "#F2F6FF";
    ctx.fillRect(x + 14, y - wh - bh - 24, 14, 5);

    /* number badge floating above */
    const badgeY = apex[1] - 30;
    ctx.fillStyle = hidden ? "#1B3060" : opts.done ? "#FFC64A" : (opts.now ? "#F0455C" : "#3E63A2");
    ctx.fillRect(x - 16, badgeY, 32, 26);
    ctx.strokeStyle = "#0A1526";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 16, badgeY, 32, 26);
    ctx.fillStyle = opts.done || opts.now ? "#0A1526" : "#E8F0FF";
    ctx.font = "13px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hidden ? "?" : String(point.i + 1), x, badgeY + 14);

  }

  /* stop name plate, drawn after the fog so played stops stay readable */
  function drawStopLabel(ctx, point, opts) {
    /* Short plate names keep the map readable at phone width. Full names live
       in the route list beside the map, so nothing is lost. */
    const text = String(point.stop.short || point.stop.name).toUpperCase();
    const x = point.x;
    let size = 15;
    const maxW = 170;
    ctx.font = size + "px 'Press Start 2P', monospace";
    while (size > 11 && ctx.measureText(text).width > maxW) {
      size -= 1;
      ctx.font = size + "px 'Press Start 2P', monospace";
    }
    const textW = ctx.measureText(text).width;
    const padX = 9;
    const boxW = textW + padX * 2;
    const boxH = size + 13;
    const mapW = opts && opts.mapW ? opts.mapW : 600;
    const mapH = opts && opts.mapH ? opts.mapH : 800;
    /* centre under the building, then nudge the plate back inside the map */
    const cx = Math.max(boxW / 2 + 8, Math.min(mapW - boxW / 2 - 8, x));
    const cy = Math.max(boxH / 2 + 8, Math.min(mapH - boxH / 2 - 10, point.y + 69));
    const left = cx - boxW / 2;
    const top = cy - boxH / 2;

    /* a short tick ties the plate to its building when the plate had to move */
    if (Math.abs(cx - x) > 1) {
      ctx.strokeStyle = opts.now ? "#FFC64A" : "rgba(90,135,196,.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, point.y + 23 + 2);
      ctx.lineTo(cx, top);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(12,24,52,.94)";
    ctx.fillRect(left, top, boxW, boxH);
    ctx.strokeStyle = opts.now ? "#FFC64A" : "rgba(90,135,196,.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, boxW, boxH);
    ctx.fillStyle = opts.now ? "#FFD96E" : "#EAF2FF";
    ctx.font = size + "px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy + 1);
  }

  function drawMarker(ctx, x, y, bob) {
    const cell = 5;
    const sprite = [
      "..rr..",
      ".rrrr.",
      "..ss..",
      ".cccc.",
      ".cccc.",
      "..c...",
      ".c.c..",
      "c...c."
    ];
    const colours = { r: "#E8384F", s: "#F0C9A8", c: "#FFC64A" };
    const w = sprite[0].length * cell;
    const h = sprite.length * cell;
    const ox = Math.round(x - w / 2);
    const oy = Math.round(y - h - 4 - bob);

    for (let r = 0; r < sprite.length; r++) {
      for (let c = 0; c < sprite[r].length; c++) {
        const key = sprite[r][c];
        if (key === ".") continue;
        ctx.fillStyle = colours[key];
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
    ctx.strokeStyle = "#05070F";
    ctx.lineWidth = 2;
    ctx.strokeRect(ox - 2, oy - 2, w + 4, h + 4);
  }

  function renderMapScene(ctx, geo, progress, fromIndex, fog, opts) {
    const W = geo.W;
    const H = geo.H;
    const index = currentHoleIndex();
    const complete = isComplete();

    ctx.fillStyle = "#1B2C5C";
    ctx.fillRect(0, 0, W, H);

    /* stars */
    for (let i = 0; i < 80; i++) {
      const s = hash("star" + i + "|" + geo.points.length);
      const x = s % W;
      const y = (s >> 9) % Math.round(H * 0.62);
      ctx.fillStyle = i % 6 === 0 ? "rgba(255,214,110,.9)" : "rgba(255,255,255,.72)";
      ctx.fillRect(x, y, 2, 2);
    }

    /* ground plane */
    poly(ctx, [
      [W / 2, 40],
      [W - 10, H * 0.52],
      [W / 2, H - 6],
      [10, H * 0.52]
    ], "#2C4C7C", "#6B9AD6", 3);

    /* snow patches */
    for (let i = 0; i < 70; i++) {
      const s = hash("snow" + i + "|" + geo.points.length);
      const px = 30 + (s % (W - 60));
      const py = 70 + ((s >> 7) % Math.max(1, Math.round(H - 110)));
      const dx = Math.abs(px - W / 2) / (W / 2);
      const dy = Math.abs(py - H / 2) / (H / 2);
      if (dx + dy > 0.92) continue;
      ctx.fillStyle = i % 5 === 0 ? "rgba(255,214,110,.6)" : "rgba(255,255,255,.5)";
      ctx.fillRect(px, py, 3, 2);
    }

    /* pines */
    const pines = [[52, 240], [556, 300], [64, 470], [540, 520], [300, 90]];
    pines.forEach((p, i) => {
      if (p[1] > H - 40) return;
      const px = p[0], py = p[1];
      ctx.fillStyle = "#14513C";
      ctx.fillRect(px - 3, py + 10, 6, 10);
      for (let k = 0; k < 3; k++) {
        const w = 26 - k * 6;
        ctx.fillStyle = k === 2 ? "#2C7A5C" : "#1F6349";
        ctx.beginPath();
        ctx.moveTo(px, py - 10 - k * 10);
        ctx.lineTo(px + w / 2, py + 12 - k * 10);
        ctx.lineTo(px - w / 2, py + 12 - k * 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(px - 6, py - 20, 12, 3);
    });

    /* road */
    ctx.strokeStyle = "#16305C";
    ctx.lineWidth = 26;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    geo.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y + 6);
      else ctx.lineTo(p.x, p.y + 6);
    });
    ctx.stroke();

    ctx.strokeStyle = "#FFD96E";
    ctx.lineWidth = 4;
    ctx.setLineDash([9, 11]);
    ctx.beginPath();
    geo.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y + 6);
      else ctx.lineTo(p.x, p.y + 6);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    /* buildings */
    geo.points.forEach((point) => {
      const done = complete || point.i < index;
      const now = !complete && point.i === index;
      const next = !complete && point.i === index + 1;
      const hidden = !complete && point.i > index + 1;
      drawBuilding(ctx, point, { done: done, now: now, next: next, hidden: hidden, lit: done || now, glow: now });
    });

    /* fog of war: only the stop you are at and the one after it are lit */
    if (fog) ctx.drawImage(fog, 0, 0, geo.W, geo.H);

    /* stop names, drawn over the fog so played stops stay readable */
    if (!opts || opts.labels !== false) {
      geo.points.forEach((point) => {
        const hidden = !complete && point.i > index + 1;
        if (hidden) return;
        drawStopLabel(ctx, point, { now: !complete && point.i === index, mapW: W, mapH: H });
      });
    }

    /* marker */
    const here = geo.points[Math.min(index, geo.points.length - 1)];
    let mx = here.x - 90;
    let my = here.y + 12;
    if (progress < 1 && fromIndex != null && geo.points[fromIndex]) {
      const a = geo.points[fromIndex];
      const b = here;
      mx = (a.x - 90) + ((b.x - 90) - (a.x - 90)) * progress;
      my = (a.y + 12) + ((b.y + 12) - (a.y + 12)) * progress;
    }
    const bob = progress < 1 ? Math.abs(Math.sin(progress * Math.PI * 6)) * 5 : 0;
    drawMarker(ctx, mx, my, bob);
  }

  function buildFog(geo, index) {
    const c = document.createElement("canvas");
    c.width = geo.W;
    c.height = geo.H;
    const f = c.getContext("2d");
    f.fillStyle = "rgba(9,18,44,.93)";
    f.fillRect(0, 0, geo.W, geo.H);
    f.globalCompositeOperation = "destination-out";
    [index, index + 1].forEach((i, k) => {
      const p = geo.points[i];
      if (!p) return;
      const r = k === 0 ? 158 : 120;
      const g = f.createRadialGradient(p.x, p.y - 26, 8, p.x, p.y - 26, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.6, "rgba(0,0,0,.94)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      f.fillStyle = g;
      f.beginPath();
      f.arc(p.x, p.y - 26, r, 0, Math.PI * 2);
      f.fill();
    });
    /* played stops stay faintly visible so the route reads as walked */
    geo.points.forEach((p) => {
      if (p.i >= index) return;
      const g = f.createRadialGradient(p.x, p.y - 26, 6, p.x, p.y - 26, 108);
      g.addColorStop(0, "rgba(0,0,0,.66)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      f.fillStyle = g;
      f.beginPath();
      f.arc(p.x, p.y - 26, 108, 0, Math.PI * 2);
      f.fill();
    });
    return c;
  }

  let mapFrom = null;

  function drawMap() {
    const root = $("#view-map");
    const geo = mapLayout();
    const index = currentHoleIndex();
    const complete = isComplete();

    const list = COURSE.map((stop, i) => {
      const done = complete || i < index;
      const now = !complete && i === index;
      const next = !complete && i === index + 1;
      const hidden = !complete && i > index + 1;
      const challenge = CHALLENGES[stop.challenge] || CHALLENGES.bottlecap;
      const mark = done ? "Played" : now ? "You are here" : next ? "Next" : "Locked";
      return '<li class="' + (done ? "done" : now ? "now" : next ? "next" : "locked") + '">' +
        '<span class="n">' + String(i + 1).padStart(2, "0") + "</span>" +
        '<span class="who"><b>' + (hidden ? "? ? ?" : esc(stop.name)) + "</b><span>" + (hidden ? "Not yet revealed" : esc(challenge.label)) + "</span></span>" +
        '<span class="mark">' + mark + "</span></li>";
    }).join("");

    root.innerHTML =
      '<div class="panel">' +
        '<span class="eyebrow">The route</span>' +
        '<h2 class="h2">' + COURSE.length + " holes through Laitumkhrah</h2>" +
        '<p class="lede">Half four to eleven. Your team walks the street as the holes go by.</p>' +
      "</div>" +
      '<div class="map-layout">' +
        '<div class="map-frame">' +
          '<canvas id="mapCanvas" class="map-canvas" width="' + geo.W * 2 + '" height="' + geo.H * 2 + '"></canvas>' +
        "</div>" +
        '<div class="map-side">' +
          '<ul class="map-list">' + list + "</ul>" +
          '<div class="row-actions">' +
            (index > 0 ? '<button class="btn btn-ghost" type="button" data-action="back-hole">Back a hole</button>' : "") +
            (complete
              ? '<button class="btn" type="button" data-view="card">See the card</button>'
              : '<button class="btn" type="button" data-action="' + (index === COURSE.length - 1 ? "finish" : "next-hole") + '">' +
                  (index === COURSE.length - 1 ? "Finish the round" : "Next stop &#9654;") + "</button>") +
          "</div>" +
        "</div>" +
      "</div>";

    const canvas = $("#mapCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const from = mapFrom;
    mapFrom = index;

    const fog = buildFog(geo, index);

    if (from == null || from === index) {
      renderMapScene(ctx, geo, 1, null, fog);
      return;
    }

    const start = performance.now();
    const duration = 900;
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      renderMapScene(ctx, geo, t, from, fog);
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------------
     Teams view
     --------------------------------------------------------------------- */

  function teamOf(playerId) {
    return state.teams.filter((t) => t.members.indexOf(playerId) > -1)[0] || null;
  }

  function statBarsHTML(stats) {
    return stats.map((stat) =>
      '<div class="stat">' +
        '<span class="stat-name">' + stat.key + "</span>" +
        '<span class="stat-bar">' +
          [0, 1, 2, 3, 4].map((i) => '<span class="stat-seg' + (i < stat.v ? " on" : "") + '"></span>').join("") +
        "</span>" +
      "</div>"
    ).join("");
  }

  function renderPlayers() {
    const root = $("#view-players");
    const players = state.players;

    if (!players.length) {
      root.innerHTML =
        '<div class="empty">' +
          "<h3>The card is empty</h3>" +
          "<p>Every player answers six quick questions and rolls a character: class, nickname, stats and a sheet worth screenshotting.</p>" +
          '<button class="btn" type="button" data-action="add-player">Roll the first player</button>' +
        "</div>";
      return;
    }

    const sheets = players.map((player) => {
      const team = teamOf(player.id);
      return '<button class="sheet" type="button" data-action="show-card" data-player="' + player.id + '">' +
        '<div class="sheet-top">' +
          '<canvas class="sheet-avatar" data-avatar="' + player.id + '" width="96" height="96"></canvas>' +
          "<div>" +
            '<div class="sheet-nick">' + esc(player.persona.nick) + "</div>" +
            '<div class="sheet-class">' + esc(player.persona.label.toUpperCase()) + "</div>" +
          "</div>" +
        "</div>" +
        '<div class="sheet-stats">' + statBarsHTML(player.persona.stats) + "</div>" +
        '<div class="sheet-foot">' + esc(player.name) + " · " + (team ? esc(team.name) : "no team yet") + "</div>" +
      "</button>";
    }).join("");

    const teams = state.teams.map((team) =>
      '<div class="team-block">' +
        "<h3>" + esc(team.name) + '<span class="tname">' + (team.mulliganHole != null ? "MULLIGAN BURNT" : "MULLIGAN IN HAND") + "</span></h3>" +
        '<div class="team-members-list">' +
          teamMembers(team).map((player) => '<span class="member">' + esc(player.persona.nick) + "</span>").join("") +
        "</div>" +
      "</div>"
    ).join("");

    const bench = state.teams.length ? players.filter((p) => !teamOf(p.id)) : [];
    const benchHTML = bench.length
      ? '<div class="bench">' +
          "<h3>" + bench.length + " still without a team</h3>" +
          "<p>Arrived after the draw. Drop them into a team, or redraw and start the card again.</p>" +
          bench.map((player) =>
            '<div style="display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap">' +
              '<span class="member">' + esc(player.persona.nick) + "</span>" +
              '<select class="field" style="width:auto;padding:8px;font-size:13px" data-action="assign-team" data-player="' + player.id + '">' +
                '<option value="">Add to…</option>' +
                state.teams.map((t) => '<option value="' + t.id + '">' + esc(t.name) + "</option>").join("") +
              "</select>" +
            "</div>"
          ).join("") +
        "</div>"
      : "";

    root.innerHTML =
      '<div class="panel">' +
        '<span class="eyebrow">Teams</span>' +
        '<h2 class="h2">' + players.length + " on the card</h2>" +
        '<p class="lede">Tap a sheet to see it full size and save it. Stats come straight off the quiz.</p>' +
        '<div class="row-actions">' +
          '<button class="btn" type="button" data-action="add-player">Roll a player</button>' +
          '<button class="btn btn-ghost" type="button" data-action="' + (state.teams.length ? "redraw" : "open-draw") + '">' +
            (state.teams.length ? "Redraw teams" : "Open the crate") + "</button>" +
        "</div>" +
      "</div>" +
      '<div class="sheet-grid">' + sheets + "</div>" +
      teams + benchHTML +
      '<div class="danger"><button class="btn-quiet" type="button" data-action="reset">Start the night again</button></div>';

    players.forEach((player) => {
      const canvas = document.querySelector('[data-avatar="' + player.id + '"]');
      if (canvas) drawAvatar(canvas, player.persona);
    });
  }

  document.addEventListener("change", (event) => {
    const select = event.target.closest('[data-action="assign-team"]');
    if (!select) return;
    const team = teamById(select.value);
    const player = playerById(select.dataset.player);
    if (!team || !player) return;
    team.members.push(player.id);
    save();
    renderAll();
    toast(player.persona.nick + " joins " + team.name);
  });

  /* ---------------------------------------------------------------------
     The quiz
     --------------------------------------------------------------------- */

  const QUIZ = [
    {
      key: "name", type: "text",
      q: "Who are you?",
      help: "First name is plenty. It goes on the sheet.",
      placeholder: "Your name"
    },
    {
      key: "beers", type: "options", numeric: true,
      q: "On a normal night, how many beers?",
      help: "Normal night. Not tonight.",
      options: [
        { v: 0, l: "None, I'm the driver" },
        { v: 1, l: "One or two" },
        { v: 3, l: "Three or four" },
        { v: 5, l: "Five or six" },
        { v: 8, l: "Seven plus" }
      ]
    },
    {
      key: "beer", type: "chips",
      q: "Your beer of choice?",
      help: "Tap one, or type your own.",
      options: ["Kingfisher", "Bira 91", "Budweiser", "Tuborg", "Haywards 5000", "Simba", "Singha"]
    },
    {
      key: "drink", type: "chips",
      q: "And the drink you actually order?",
      help: "The one you'd have if the bar has it.",
      options: ["Old Monk", "Gin and tonic", "Vodka", "Whisky", "Wine", "Cocktail", "Beer only"]
    },
    {
      key: "whiskey", type: "options",
      q: "What whiskey do you go for?",
      help: "No judgement either way.",
      options: [
        { v: "single", l: "Single malt" },
        { v: "blend", l: "Blended Scotch" },
        { v: "bourbon", l: "Bourbon" },
        { v: "irish", l: "Irish" },
        { v: "any", l: "Whatever is poured" },
        { v: "none", l: "I don't drink whiskey" }
      ]
    },
    {
      key: "smoke", type: "options",
      q: "Do you smoke?",
      help: "Last one.",
      options: [
        { v: "yes", l: "Yes" },
        { v: "only", l: "Only when drinking" },
        { v: "no", l: "No" }
      ]
    }
  ];

  let quizStep = 0;
  let quizAnswers = {};

  function openQuiz() {
    quizStep = 0;
    quizAnswers = {};
    $("#quizOverlay").hidden = false;
    renderQuizStep();
  }

  function renderQuizStep() {
    const step = QUIZ[quizStep];
    const value = quizAnswers[step.key];

    $("#quizDots").innerHTML = QUIZ.map((s, i) =>
      '<span class="dot ' + (i === quizStep ? "is-on" : i < quizStep ? "is-done" : "") + '"></span>'
    ).join("");
    $("#quizStepLabel").textContent = "Question " + (quizStep + 1) + " / " + QUIZ.length;
    $("#quizQuestion").textContent = step.q;
    $("#quizHelp").textContent = step.help || "";
    $("#quizBack").style.visibility = quizStep === 0 ? "hidden" : "visible";

    const body = $("#quizBody");

    if (step.type === "text") {
      body.innerHTML = '<input class="field" id="quizInput" type="text" maxlength="40" autocomplete="off" ' +
        'placeholder="' + esc(step.placeholder || "") + '" value="' + esc(value || "") + '">';
      const input = $("#quizInput");
      input.addEventListener("input", () => {
        quizAnswers[step.key] = input.value;
        updateQuizNext();
      });
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") nextQuizStep();
      });
      setTimeout(() => input.focus(), 80);
    }

    if (step.type === "options") {
      body.innerHTML = step.options.map((option) =>
        '<button class="opt ' + (value === option.v ? "is-on" : "") + '" type="button" data-value="' + esc(option.v) + '">' +
          esc(option.l) + "</button>"
      ).join("");
      $$(".opt", body).forEach((button) => {
        button.addEventListener("click", () => {
          quizAnswers[step.key] = step.numeric ? Number(button.dataset.value) : button.dataset.value;
          renderQuizStep();
        });
      });
    }

    if (step.type === "chips") {
      const isPreset = step.options.indexOf(value) > -1;
      body.innerHTML =
        '<div class="chips-wrap">' +
          step.options.map((option) =>
            '<button class="pick ' + (value === option ? "is-on" : "") + '" type="button" data-value="' + esc(option) + '">' + esc(option) + "</button>"
          ).join("") +
        "</div>" +
        '<input class="field" id="quizOther" type="text" maxlength="40" autocomplete="off" style="margin-top:8px" ' +
          'placeholder="Or type your own" value="' + (isPreset ? "" : esc(value || "")) + '">';

      $$(".pick", body).forEach((button) => {
        button.addEventListener("click", () => {
          quizAnswers[step.key] = button.dataset.value;
          renderQuizStep();
        });
      });
      const other = $("#quizOther");
      other.addEventListener("input", () => {
        if (other.value.trim()) {
          quizAnswers[step.key] = other.value.trim();
          $$(".pick", body).forEach((button) => button.classList.remove("is-on"));
        } else {
          delete quizAnswers[step.key];
        }
        updateQuizNext();
      });
      other.addEventListener("keydown", (event) => {
        if (event.key === "Enter") nextQuizStep();
      });
    }

    updateQuizNext();
  }

  function quizAnswered() {
    const step = QUIZ[quizStep];
    const value = quizAnswers[step.key];
    return step.type === "text"
      ? String(value || "").trim().length > 0
      : value !== undefined && value !== null && value !== "";
  }

  function updateQuizNext() {
    const button = $("#quizNext");
    button.disabled = false;
    button.textContent = quizStep === QUIZ.length - 1 ? "Roll the sheet" : "Next";
    const hint = $("#quizHint");
    if (hint) hint.hidden = true;
  }

  function nudgeQuiz() {
    const step = QUIZ[quizStep];
    const body = $("#quizBody");
    if (body) {
      body.classList.remove("needs-answer");
      void body.offsetWidth;
      body.classList.add("needs-answer");
    }
    const hint = $("#quizHint");
    if (hint) {
      hint.textContent = step.type === "text" ? "Type a name to carry on." : "Pick an answer to carry on.";
      hint.hidden = false;
    }
  }

  function nextQuizStep() {
    if (!quizAnswered()) { nudgeQuiz(); return; }
    if (quizStep === QUIZ.length - 1) {
      finishQuiz();
    } else {
      quizStep += 1;
      renderQuizStep();
    }
  }

  function finishQuiz() {
    const name = String(quizAnswers.name || "").trim();
    if (!name) return;
    const answers = {
      beers: Number(quizAnswers.beers),
      beer: quizAnswers.beer || "Whatever's cold",
      drink: quizAnswers.drink || "Whatever's going",
      whiskey: quizAnswers.whiskey || "any",
      smoke: quizAnswers.smoke || "no"
    };
    const player = { id: uid(), name: name, answers: answers, persona: buildPersona(name, answers) };
    state.players.push(player);
    save();
    $("#quizOverlay").hidden = true;
    renderAll();
    showFaceCard(player);
  }

  /* ---------------------------------------------------------------------
     Character sheet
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
  const saveBlobs = { photo: null, card: null };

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
    const label = kind === "card" ? "Card" : "Photo";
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

  function openDraw() {
    if (state.players.length < 2) {
      toast("Two players at least. Get the others on the card first.");
      return;
    }
    drawSize = state.teamSize || 2;
    drawnTeams = null;
    $("#drawStage").innerHTML = "";
    $("#drawLock").hidden = true;
    const crate = $("#crate");
    crate.classList.remove("shake", "burst");
    crate.style.opacity = "";
    $("#drawBtn").disabled = false;
    $("#drawBtn").textContent = "Open it";
    $$("#sizeSeg button").forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.size) === drawSize);
    });
    refreshDraw();
    $("#drawOverlay").hidden = false;
  }

  /* What the crate needs before it will open, and what it wants to warn about. */
  function drawCheck() {
    const players = state.players.length;
    if (players < 2) return { block: "Two players at least. You have " + players + "." };
    if (players < drawSize) {
      return { block: "You need " + drawSize + " players for teams of " + drawSize + ". You have " + players + "." };
    }
    if (players % drawSize === 1 && players > drawSize) {
      return { warn: "One team will be left with a single player." };
    }
    return {};
  }

  function refreshDraw() {
    const check = drawCheck();
    const note = $("#drawNote");
    const text = check.block || check.warn || "";
    if (note) {
      note.textContent = text;
      note.hidden = !text;
      note.classList.toggle("is-block", Boolean(check.block));
    }
    const button = $("#drawBtn");
    if (button) {
      button.disabled = Boolean(check.block);
      button.setAttribute("aria-disabled", check.block ? "true" : "false");
    }
    if (check.block) {
      drawnTeams = null;
      $("#drawStage").innerHTML = "";
      $("#drawLock").hidden = true;
      if (button) button.textContent = "Open it";
    }
  }

  function buildTeams() {
    const order = shuffle(state.players);
    const groups = [];
    for (let i = 0; i < order.length; i += drawSize) groups.push(order.slice(i, i + drawSize));
    const names = shuffle(TEAM_NAMES);
    drawnTeams = groups.map((members, i) => ({
      id: uid(),
      name: names[i % names.length],
      members: members.map((player) => player.id),
      mulliganHole: null
    }));

    $("#drawStage").innerHTML = drawnTeams.map((team, i) =>
      '<div class="draw-team" style="animation-delay:' + i * 160 + 'ms">' +
        '<div class="dname">' + esc(team.name) + "</div>" +
        '<div class="dmem">' + team.members.map((id) => esc(playerById(id).name)).join(" &amp; ") + "</div>" +
        '<div class="dnick">' + team.members.map((id) => esc(playerById(id).persona.nick)).join(" · ") + "</div>" +
      "</div>"
    ).join("");
  }

  function runDraw() {
    const check = drawCheck();
    if (check.block) {
      refreshDraw();
      toast(check.block);
      return;
    }
    const crate = $("#crate");
    crate.classList.remove("shake", "burst");
    void crate.offsetWidth;
    crate.classList.add("shake");
    $("#drawBtn").disabled = true;
    setTimeout(() => {
      crate.classList.add("burst");
      buildTeams();
      $("#drawBtn").disabled = false;
      $("#drawBtn").textContent = "Open again";
      $("#drawLock").hidden = false;
    }, 760);
  }

  function lockDraw() {
    if (!drawnTeams) {
      toast(drawCheck().block || "Open the crate first.");
      return;
    }
    state.teams = drawnTeams;
    state.scores = {};
    state.hole = 0;
    state.shot = null;
    state.teamSize = drawSize;
    state.drawn = true;
    lastTotals = {};
    save();
    $("#drawOverlay").hidden = true;
    renderAll();
    setView("play");
    toast("Teams are set. First stop: " + COURSE[0].name);
  }

  /* ---------------------------------------------------------------------
     Photo frame
     --------------------------------------------------------------------- */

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

    const stop = isComplete() ? null : COURSE[currentHoleIndex()];
    ctx.font = "700 " + frame.lineSize + "px " + HEAD_FONT;
    ctx.fillStyle = "#F2F6FF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stop ? "Hole " + (currentHoleIndex() + 1) + " · " + stop.name : "Full time", W / 2, frame.line);

    pixelText(ctx, "LAITUMKHRAH · SHILLONG", W / 2, frame.foot, frame.footSize, "rgba(196,210,238,.7)");

    captureSaveBlob("photo", canvas);
    $("#savePhoto").disabled = !photoImage;
  }

  /* ---------------------------------------------------------------------
     Wiring
     --------------------------------------------------------------------- */

  $("#quizNext").addEventListener("click", nextQuizStep);
  $("#quizBack").addEventListener("click", () => {
    if (quizStep > 0) { quizStep -= 1; renderQuizStep(); }
  });
  $("#quizClose").addEventListener("click", () => { $("#quizOverlay").hidden = true; });

  $("#saveCard").addEventListener("click", () => {
    if (!cardPlayer) { toast("Open a card first."); return; }
    saveImage("card", $("#faceCanvas"), "laitumkhrah-" + slug(cardPlayer.persona.nick) + ".png");
  });
  $("#cardDone").addEventListener("click", () => { $("#cardOverlay").hidden = true; });

  document.addEventListener("click", (event) => {
    const card = event.target.closest('[data-action="show-card"]');
    if (!card) return;
    const player = playerById(card.dataset.player);
    if (player) showFaceCard(player);
  });

  $("#drawClose").addEventListener("click", () => { $("#drawOverlay").hidden = true; });
  $("#drawBtn").addEventListener("click", runDraw);
  $("#drawLock").addEventListener("click", lockDraw);
  $$("#sizeSeg button").forEach((button) => {
    button.addEventListener("click", () => {
      drawSize = Number(button.dataset.size);
      $$("#sizeSeg button").forEach((b) => b.classList.toggle("is-active", b === button));
      if (drawnTeams) {
        drawnTeams = null;
        $("#drawStage").innerHTML = "";
        $("#drawLock").hidden = true;
        $("#drawBtn").textContent = "Open it";
      }
      refreshDraw();
    });
  });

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

  window.refreshPhotoFrame = drawPhotoFrame;

  drawPhotoFrame();
  renderAll();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      drawPhotoFrame();
      if ($("#view-map").classList.contains("is-active")) drawMap();
    });
  }
})();

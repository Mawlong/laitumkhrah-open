(function () {
  'use strict';

/* The Laitumkhrah Open — a one-night Christmas pub crawl scorecard.
   No backend today. Every read and write of the night goes through the data
   layer below, so a hosted backend or a Notion table can replace it later
   without a screen changing. */

/* ==========================================================================
   THE PUBS — the only place the route lives. Six stops in walking order.
   `challenge` marks the two shot pubs. Edit, reorder or replace freely.
   ========================================================================== */

const PUBS_SOURCE = [
  { name: "The Pitch", short: "The Pitch", drink: "Draught beer", order: "One draught beer each", challenge: "Bottle cap", rule: "Bottle cap from across the table. Closest to the glass takes it." },
  { name: "Poinisuk", short: "Poinisuk", drink: "Whiskey", order: "One whiskey each" },
  { name: "The Yeastern Civilization", short: "Yeastern", drink: "Craft beer", order: "One craft beer each" },
  { name: "Deja Vu", short: "Deja Vu", drink: "A shot", order: "One shot each", challenge: "Shot stack", rule: "Stack the empty shot glasses. Tallest tower still standing takes it." },
  { name: "Stairway 66", short: "Stairway 66", drink: "Rum and coke", order: "One rum and coke each" },
  { name: "Roma", short: "Roma", drink: "Wine", order: "One glass of wine each" }
];

/* ==========================================================================
   THE RULE POOL — one rule per pub, drawn fresh at the start of the night.
   A rule is only ever revealed at the pub it was drawn for.
   ========================================================================== */

const RULE_POOL_SOURCE = [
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
   THE PHOTO LIST — ten items, one point each, whole team in the frame.
   ========================================================================== */

const PHOTO_LIST_SOURCE = [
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
   THE RULES OF THE GAME — every point is a picture.
   ========================================================================== */

const RULES = {
  points: { round: 2, shotChallenge: 3, break: 1, list: 1, night: 2 },
  line: "Six pubs. One photo each.",
  steps: [
    { icon: "1", text: "Add names." },
    { icon: "2", text: "Draw teams." },
    { icon: "3", text: "Shoot each pub." }
  ],
  pointRows: [
    { badge: "+2", label: "Our round", note: "One photo.", tone: "" },
    { badge: "+3", label: "The shot", note: "Winner's photo.", tone: "mint" },
    { badge: "+1", label: "Rule break", note: "You catch it.", tone: "red" },
    { badge: "+1", label: "Photo list", note: "Ten items.", tone: "violet" },
    { badge: "+2", label: "Shot of the night", note: "One photo, at the end.", tone: "" }
  ],
  prose: [
    "Names only.",
    "Teams drawn at random.",
    "One rule per pub.",
    "Every point is a photo."
  ],
  mapHint: "Tap the lit pub to open it.",
  ruleLabel: "The rule here",
  challengeLabel: "Shot challenge"
};

const POINTS = RULES.points;

/* line icons for the landing facts */
const ICON = {
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6-5.4 6-10.2A6 6 0 1 0 6 10.8C6 15.6 12 21 12 21z"/><circle cx="12" cy="10.6" r="2.3"/></svg>',
  shot: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h11l-1.1 5.9A4.6 4.6 0 0 1 12 14.4a4.6 4.6 0 0 1-4.4-4.5z"/><path d="M12 14.4V19"/><path d="M8.5 20h7"/></svg>',
  photo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="6" width="17" height="13" rx="3.5"/><circle cx="12" cy="12.5" r="3.1"/></svg>'
};


/* ==========================================================================
   SUPABASE — rooms, teams, entries, photos. The room code is the only secret.
   Every call is guarded: if the signal drops the night keeps running on the
   local layer and catches up when the network does.
   ========================================================================== */

const SUPA = {
  url: "https://vdlttfzczvhmanbnllst.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZkbHR0ZnpjenZobWFuYm5sbHN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzQ2MDMsImV4cCI6MjExMjgxMDYwM30.NGLLYpEgalnV-ZmfQW-OkmpMWAMWOJlLNr-9Grr5nzo"
};

/* the five entry kinds, in the spelling the database uses */
const KIND_ROW = { round: "round", shot: "shot", break: "rule_break", list: "photo_item", night: "shot_of_night" };
const KIND_POINTS = { round: POINTS.round, shot: POINTS.shotChallenge, break: POINTS.break, list: POINTS.list, night: POINTS.night };

/* ==========================================================================
   THE DATA LAYER
   Today: local JSON in, localStorage out. Tomorrow: swap the body of these
   five methods for a fetch and nothing on screen has to change.
   ========================================================================== */

function createDataLayer() {
  const STORE_KEY = "laitumkhrah-open-v5";
  const PUBS = PUBS_SOURCE;
  const RULE_POOL = RULE_POOL_SOURCE;
  const PHOTOS = PHOTO_LIST_SOURCE;

  let state = load();

  function blank() {
    return { room: null, roomId: null, players: [], teams: [], teamSize: 2, drawn: false, photos: [], rules: [], hole: 0 };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blank();
      return sanitise(Object.assign(blank(), JSON.parse(raw)));
    } catch (err) {
      return blank();
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      /* out of room: drop the oldest picture bytes, keep every record */
      for (let i = 0; i < state.photos.length; i++) {
        if (state.photos[i].src) {
          state.photos[i].src = null;
          try {
            localStorage.setItem(STORE_KEY, JSON.stringify(state));
            toast("Storage is full. The oldest pictures are gone, the points are not.");
            return true;
          } catch (err2) { /* keep trying */ }
        }
      }
      toast("Storage is full. The points are safe, the pictures may not be.");
      return false;
    }
  }

  /* Anything that does not belong to this night is dropped before it can reach
     the scoreboard: dead teams, dead players, stops that are gone. */
  function sanitise(st) {
    st.players = (Array.isArray(st.players) ? st.players : []).filter((p) => p && p.id && p.persona);
    st.teams = (Array.isArray(st.teams) ? st.teams : []).filter((t) => t && t.id && Array.isArray(t.members));
    const live = {};
    st.teams.forEach((t) => { live[t.id] = true; });

    const kinds = { round: 1, shot: 1, break: 1, list: 1, night: 1 };
    st.photos = (Array.isArray(st.photos) ? st.photos : []).filter((p) => {
      if (!p || !p.id || !kinds[p.kind]) return false;
      if (p.team && !live[p.team]) return false;
      if (p.against && !live[p.against]) p.against = null;
      if (p.pub != null && (!Number.isInteger(p.pub) || p.pub < 0 || p.pub >= PUBS.length)) return false;
      if (p.item != null && (!Number.isInteger(p.item) || p.item < 0 || p.item >= PHOTOS.length)) return false;
      return true;
    });

    st.rules = (Array.isArray(st.rules) ? st.rules : [])
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < RULE_POOL.length)
      .slice(0, PUBS.length);
    if (st.rules.length !== PUBS.length) st.rules = drawRules();

    if (!Number.isInteger(st.hole) || st.hole < 0) st.hole = 0;
    if (st.hole > PUBS.length) st.hole = PUBS.length;
    st.teamSize = st.teamSize === 3 ? 3 : 2;
    st.drawn = !!st.drawn && st.teams.length > 1;
    return st;
  }

  function drawRules() {
    return shuffle(RULE_POOL.map((text, i) => i)).slice(0, PUBS.length);
  }

  /* ---- derived ---- */

  function photosFor(match) {
    return state.photos.filter((p) => Object.keys(match).every((k) => p[k] === match[k]));
  }

  function photoOf(kind, opts) {
    return photosFor(Object.assign({ kind: kind }, opts || {}))[0] || null;
  }

  function teamPoints(teamId) {
    let pts = 0;
    state.photos.forEach((p) => {
      if (p.team !== teamId) return;
      if (p.kind === "round") pts += POINTS.round;
      if (p.kind === "shot") pts += POINTS.shotChallenge;
      if (p.kind === "break") pts += POINTS.break;
      if (p.kind === "list") pts += POINTS.list;
      if (p.kind === "night") pts += POINTS.night;
    });
    return pts;
  }

  function rankedTeams() {
    return state.teams
      .map((t) => ({
        team: t,
        points: teamPoints(t.id),
        pubs: photosFor({ kind: "round", team: t.id }).length,
        shots: photosFor({ kind: "shot", team: t.id }).length,
        breaks: photosFor({ kind: "break", team: t.id }).length,
        photos: photosFor({ kind: "list", team: t.id }).length
      }))
      .sort((a, b) => (b.points - a.points) || (b.pubs - a.pubs) || a.team.name.localeCompare(b.team.name));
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
    return state.teams.every((t) => !!photoOf("round", { pub: i, team: t.id }));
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

  /* ---------------- the wire ---------------- */

  const wire = {
    ok: !!(typeof fetch === "function" && SUPA.url && SUPA.key),
    timer: 0,
    headers(extra) {
      return Object.assign({
        apikey: SUPA.key,
        Authorization: "Bearer " + SUPA.key,
        "Content-Type": "application/json"
      }, extra || {});
    },
    async rest(path, opts) {
      const o = opts || {};
      const res = await fetch(SUPA.url + "/rest/v1/" + path, {
        method: o.method || "GET",
        headers: wire.headers(o.headers),
        body: o.body,
        cache: "no-store"
      });
      if (!res.ok) throw new Error("rest " + res.status);
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    },
    async upload(path, blob) {
      const res = await fetch(SUPA.url + "/storage/v1/object/photos/" + path, {
        method: "POST",
        headers: {
          apikey: SUPA.key,
          Authorization: "Bearer " + SUPA.key,
          "Content-Type": blob.type || "image/jpeg",
          "x-upsert": "true"
        },
        body: blob
      });
      if (!res.ok) throw new Error("upload " + res.status);
      return SUPA.url + "/storage/v1/object/public/photos/" + path;
    }
  };

  function makeCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  function newId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (err) {}
    return "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function rowOf(entry) {
    return {
      id: entry.id,
      room_id: state.roomId,
      team_id: entry.team || null,
      pub_index: typeof entry.pub === "number" ? entry.pub : null,
      kind: KIND_ROW[entry.kind] || "round",
      points: KIND_POINTS[entry.kind] || 0,
      photo_url: entry.src || null
    };
  }

  async function ensureRoom() {
    if (!wire.ok || !state.room) return null;
    if (state.roomId) return state.roomId;
    const found = await wire.rest("rooms?code=eq." + encodeURIComponent(state.room) + "&select=id,code");
    if (found && found.length) { state.roomId = found[0].id; persist(); return state.roomId; }
    const made = await wire.rest("rooms", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify([{ code: state.room, name: "The Laitumkhrah Open" }])
    });
    if (made && made.length) { state.roomId = made[0].id; persist(); }
    return state.roomId;
  }

  async function postTeams() {
    if (!wire.ok || !state.roomId || !state.teams.length) return false;
    const palette = ["#E8384F", "#3B82F6", "#22C55E", "#F5C451"];
    const rows = await wire.rest("teams", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(state.teams.map((t, i) => ({
        room_id: state.roomId, name: t.name, colour: palette[i % palette.length]
      })))
    });
    if (!rows || rows.length !== state.teams.length) return false;
    state.teams.forEach((t, i) => { t.id = rows[i].id; });
    persist();
    if (typeof renderAll === "function") renderAll();
    return true;
  }

  async function postHole() {
    if (!wire.ok || !state.roomId) return false;
    try {
      await wire.rest("rooms?id=eq." + state.roomId, {
        method: "PATCH",
        body: JSON.stringify({ hole: state.hole })
      });
      return true;
    } catch (err) { return false; }
  }

  async function pullHole() {
    if (!wire.ok || !state.roomId) return false;
    let rows = null;
    try {
      rows = await wire.rest("rooms?id=eq." + state.roomId + "&select=hole");
    } catch (err) { return false; }
    if (!rows || !rows.length) return false;
    const remote = rows[0].hole;
    if (!Number.isInteger(remote) || remote === state.hole) return false;
    state.hole = Math.max(0, Math.min(PUBS.length, remote));
    persist();
    if (typeof renderAll === "function") renderAll();
    return true;
  }

  async function pullTeams() {
    if (!wire.ok || !state.roomId) return false;
    const rows = await wire.rest("teams?room_id=eq." + state.roomId + "&select=*&order=created_at.asc");
    if (!rows || !rows.length) return false;
    state.teams = rows.map((r) => ({ id: r.id, name: r.name, members: [] }));
    state.drawn = true;
    persist();
    if (typeof renderAll === "function") renderAll();
    return true;
  }

  async function pull() {
    if (!wire.ok || !state.roomId) return false;
    const rows = await wire.rest("entries?room_id=eq." + state.roomId + "&select=*&order=created_at.asc");
    let changed = false;
    (rows || []).forEach((row) => {
      const local = state.photos.filter((p) => p.id === row.id)[0];
      if (!local) {
        state.photos.push({
          id: row.id,
          at: row.created_at ? Date.parse(row.created_at) : Date.now(),
          kind: Object.keys(KIND_ROW).filter((k) => KIND_ROW[k] === row.kind)[0] || "round",
          pub: row.pub_index,
          team: row.team_id,
          src: row.photo_url || null,
          remote: true
        });
        changed = true;
      } else if (!local.src && row.photo_url) {
        local.src = row.photo_url;
        changed = true;
      }
    });
    if (changed) {
      persist();
      if (typeof renderAll === "function") renderAll();
    }
    await pullHole();
    return changed;
  }

  function startSync() {
    if (!wire.ok) return;
    clearInterval(wire.timer);
    wire.timer = setInterval(() => { pull().catch(() => {}); }, 4000);
  }

  function ruleFor(i) {
    return RULE_POOL[state.rules[i]] || "";
  }

  /* ---- the five things a screen may ask for ---- */

  return {
    /* ---- reads ---- */
    getPubs: () => PUBS.slice(),
    getRulePool: () => RULE_POOL.slice(),
    getPhotoList: () => PHOTOS.slice(),
    getNight: () => state,
    listEntries: () => state.photos.slice(),
    getRoom: () => state.room || null,

    /* ---- rooms ---- */
    /* Local stand-in for the Supabase room: the code is kept on the device and
       the night stays playable offline. Swap this body for the Supabase call. */
    joinRoom: function (code) {
      const typed = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      state.room = typed || makeCode();
      state.roomId = null;
      persist();
      ensureRoom()
        .then(() => pullTeams())
        .then(() => pull())
        .then(() => pullHole())
        .then(() => startSync())
        .catch(() => {});
      startSync();
      return state.room;
    },

    /* ---- writes ---- */
    recordEntry: function (entry) {
      const existing = photoOf(entry.kind, entry);
      if (existing) state.photos = state.photos.filter((p) => p !== existing);
      const record = Object.assign({ id: newId(), at: Date.now(), src: null }, entry);
      state.photos.push(record);
      persist();
      if (typeof renderAll === "function") renderAll();
      if (wire.ok && state.roomId && record.team) {
        wire.rest("entries", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify([rowOf(record)])
        }).catch(() => {});
      }
      return record;
    },
    setSrc: function (id, src) {
      const record = state.photos.filter((p) => p.id === id)[0];
      if (!record) return null;
      record.src = src;
      persist();
      if (wire.ok && state.roomId && /^data:/.test(src)) {
        (async () => {
          try {
            const blob = await (await fetch(src)).blob();
            const url = await wire.upload(state.room + "/" + record.id + ".jpg", blob);
            record.photoUrl = url;
            persist();
            await wire.rest("entries?id=eq." + encodeURIComponent(record.id), {
              method: "PATCH",
              body: JSON.stringify({ photo_url: url })
            });
          } catch (err) { /* keep the picture on the phone */ }
        })();
      }
      return record;
    },
    setHole: function (i) {
      state.hole = Math.max(0, Math.min(PUBS.length, Number(i) || 0));
      persist();
      postHole();
      return state.hole;
    },
    setTeamSize: function (n) {
      state.teamSize = Number(n) === 3 ? 3 : 2;
      persist();
      return state.teamSize;
    },
    addPlayer: function (player) {
      state.players.push(player);
      persist();
      return player;
    },
    removePlayer: function (id) {
      state.players = state.players.filter((p) => p.id !== id);
      persist();
    },
    drawTeams: function () {
      const size = state.teamSize;
      const pool = shuffle(state.players.slice());
      if (pool.length < 4) return null;
      const count = Math.max(2, Math.floor(pool.length / size));
      const names = shuffle(TEAM_NAMES.slice()).slice(0, count);
      const teams = names.map((name) => ({ id: uid(), name: name, members: [] }));
      pool.forEach((player, i) => { teams[i % count].members.push(player.id); });
      state.teams = teams;
      state.photos = [];
      state.hole = 0;
      state.rules = drawRules();
      state.drawn = true;
      persist();
      ensureRoom().then(() => postTeams()).then(() => postHole()).catch(() => {});
      return teams;
    },
    reset: function () {
      state = blank();
      state.rules = drawRules();
      persist();
      return state;
    },

    /* derived helpers a screen needs */
    teamPoints: teamPoints,
    rankedTeams: rankedTeams,
    photoOf: photoOf,
    photosFor: photosFor,
    playerById: playerById,
    teamNames: teamNames,
    pubDone: pubDone,
    currentHoleIndex: currentHoleIndex,
    isComplete: isComplete,
    isDrawn: isDrawn,
    ruleFor: ruleFor,
    drawRules: drawRules
  };
}

const DATA = createDataLayer();

/* the static content, read once through the layer */
const PUBS = DATA.getPubs();
const PHOTOS = DATA.getPhotoList();

/* the derived helpers, under the names the screens already use */
const teamPoints = DATA.teamPoints;
const rankedTeams = DATA.rankedTeams;
const photoOf = DATA.photoOf;
const photosFor = DATA.photosFor;
const playerById = DATA.playerById;
const teamNames = DATA.teamNames;
const pubDone = DATA.pubDone;
const currentHoleIndex = DATA.currentHoleIndex;
const isComplete = DATA.isComplete;
const isDrawn = DATA.isDrawn;
const ruleFor = DATA.ruleFor;
const drawRules = DATA.drawRules;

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
    let need = (tabs ? tabs.offsetHeight : 68) + 14;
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

    const taken = DATA.getNight().players.map((p) => p.persona && p.persona.nick).filter(Boolean);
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
      w: "#F4C452"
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
    ctx.strokeStyle = "#F4C452";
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

    ctx.fillStyle = "#0E2A1D";
    ctx.fillRect(0, 0, W, H);

    /* star specks */
    for (let i = 0; i < 90; i++) {
      const s = hash("card" + i + player.id);
      ctx.fillStyle = i % 7 === 0 ? "rgba(255,214,110,.9)" : "rgba(255,255,255,.6)";
      ctx.fillRect(s % W, (s >> 8) % H, 3, 3);
    }

    pixelFrame(ctx, W, H, 34);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 118, 26, "#F4C452");

    /* avatar panel */
    ctx.fillStyle = "#123524";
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
        ctx.fillStyle = s < stat.v ? "#F4C452" : "#1A2744";
        ctx.fillRect(x, y - 13, 76, 26);
        ctx.strokeStyle = "#05070F";
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y - 13, 76, 26);
      }
    });

    wrapText(ctx, persona.desc, W / 2, 960, 860, 38, "26px " + BODY_FONT, "rgba(242,246,255,.8)");

    pixelText(ctx, "ORDERS " + player.answers.beer.toUpperCase() + " · CLOSES ON " + player.answers.drink.toUpperCase(), W / 2, 1090, 13, "#C4D2EE");

    ctx.fillStyle = "#F4C452";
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

    ctx.fillStyle = "#0E2A1D";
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
    ctx.strokeStyle = "#F4C452";
    ctx.lineWidth = 4;
    ctx.strokeRect(frame.photo.x - 12, frame.photo.y - 12, frame.photo.w + 24, frame.photo.h + 24);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, frame.head, frame.headSize, "#FFFDF6");
    pixelText(ctx, "CHRISTMAS PUB CRAWL", W / 2, frame.sub, frame.subSize, "#F4C452");

    ctx.fillStyle = "#F4C452";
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
  let ruleShownFor = -1;

  function challengeStops() {
    return PUBS.filter((stop) => stop.challenge);
  }

  function teamColour(i) {
    return AVATAR_COLOURS[i % AVATAR_COLOURS.length];
  }

  function setView(name) {
    document.body.classList.toggle("on-landing", name === "how" && !isDrawn());
    document.body.classList.toggle("scroll-view", name === "roll" || name === "tally");
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === name));
    if (name === "map") startMap();
    else stopMap();
    if (name === "roll") renderRoll();
    if (name === "tally") renderTally();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderAll(animate) {
    renderChrome(animate);
    renderHow();
    if ($("#view-pub").classList.contains("is-active")) renderPub();
    if ($("#view-roll").classList.contains("is-active")) renderRoll();
    if ($("#view-tally").classList.contains("is-active")) renderTally();
  }

  /* ---------------- chrome: score bar + stop pill ---------------- */

  function stopLabel() {
    return isComplete() ? "Full time" : "Stop " + (currentHoleIndex() + 1) + " of " + PUBS.length;
  }

  function renderChrome() {
    const chip = $("#mapStop");
    if (chip) {
      const show = isDrawn();
      chip.hidden = !show;
      if (show) chip.textContent = stopLabel();
    }
    const next = {};
    DATA.getNight().teams.forEach((t) => { next[t.id] = teamPoints(t.id); });
    lastPoints = next;
  }

  /* ---------------- how it works ---------------- */

  function statCard(value, label, tone) {
    return '<div class="stat ' + (tone || "") + '"><b>' + value + "</b><span>" + esc(label) + "</span></div>";
  }

  let howStage = "idle";
  let introStep = 0;

  const INTRO = [
    { art: "6", line: "Six pubs. One drink each." },
    { art: "✦", line: "Each pub hides a rule." },
    { art: "◉", line: "Every point is a photo." }
  ];

  function renderIntro() {
    const card = INTRO[Math.min(introStep, INTRO.length - 1)];
    $("#introArt").textContent = card.art;
    $("#introLine").textContent = card.line;
    $("#introDots").innerHTML = INTRO.map((c, i) =>
      '<span class="dot' + (i === introStep ? " is-on" : i < introStep ? " is-done" : "") + '"></span>').join("");
    $("#introNext").textContent = introStep >= INTRO.length - 1 ? "Add names" : "Next";
    $("#introOverlay").hidden = false;
  }

  function nextIntro() {
    if (introStep < INTRO.length - 1) {
      introStep += 1;
      renderIntro();
      return;
    }
    $("#introOverlay").hidden = true;
    if (!DATA.getRoom()) DATA.joinRoom("");
    howStage = "room";
    renderHow();
  }

  function startIntro() {
    introStep = 0;
    renderIntro();
  }

  /* the pill is a button, and the screen itself is the gesture: swipe up. */
  function wireSwipe() {
    const land = $("#howBody .land-splash");
    if (!land) return;
    let from = null;
    land.addEventListener("pointerdown", (e) => { from = e.clientY; });
    land.addEventListener("pointerup", (e) => {
      const start = from;
      from = null;
      if (start != null && start - e.clientY > 48) startIntro();
    });
    land.addEventListener("pointercancel", () => { from = null; });
  }

  function renderHow() {
    const body = $("#howBody");
    const typed = ($("#playerName") || {}).value || "";
    const drawn = isDrawn();
    const html = [];

    if (drawn) {
      const ranked = rankedTeams();
      html.push('<div class="land">' +
        '<h1 class="land-name">The Laitumkhrah Open</h1>' +
        '<p class="land-line">' + (isComplete() ? "Full time." : "Stop " + (currentHoleIndex() + 1) + " of " + PUBS.length + ".") + "</p>" +
        '<button class="btn primary play" type="button" data-open-map>' + (isComplete() ? "See the tally" : "Back to the map") + "</button>" +
        '<div class="chip-row">' + ranked.map((r) =>
          '<span class="mini-chip"><b>' + r.points + "</b>" + esc(r.team.name) + "</span>").join("") + "</div>" +
        '<button class="btn ghost" style="margin-top:12px" type="button" data-reset>Start over</button>' +
        "</div>");
      body.innerHTML = html.join("");
      return;
    }

    const splash = howStage === "idle";

    html.push('<div class="land' + (splash ? " land-splash" : "") + '">');

    if (splash) {
      /* the reference: headline, one line under it, art floating in the glow,
         one pill at the bottom. Nothing else. */
      html.push('<h1 class="land-name">Time for the<br>Laitumkhrah Open</h1>' +
        '<p class="land-line">Six pubs. One drink. One photo each.</p>' +
        '<div class="hero-shot"><img src="hero.jpg?v=3" alt="A Christmas tree in the lobby"></div>' +
        '<button class="swipe-pill" type="button" data-play>' +
        '<span class="swipe-btn" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" ' +
        'stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M6 15l6-6 6 6"/><path d="M6 20l6-6 6 6"/></svg></span>' +
        '<span class="swipe-text">Swipe up to tee off</span></button>');
    } else {
      html.push('<div class="hero-shot"><img src="hero.jpg?v=3" alt="A Christmas tree in the lobby">' +
        '<span class="hero-tag"><i class="tag-dot"></i>Laitumkhrah, Shillong</span></div>' +
        '<h1 class="land-name">The Laitumkhrah Open</h1>' +
        '<p class="land-line">' + esc(RULES.line) + "</p>");
    }

    if (howStage === "names") {
      html.push('<div class="field"><input id="playerName" placeholder="Name" maxlength="24" autocomplete="off" enterkeyhint="done">' +
        '<button class="btn ghost small" type="button" data-add-player>Add</button></div>' +
        '<div class="player-list" id="playerList"></div>');
      html.push('<button class="btn primary play" type="button" data-draw' +
        (DATA.getNight().players.length < 4 ? " disabled" : "") + ">Draw the teams</button>");
    } else if (howStage === "join") {
      html.push('<div class="join-card">' +
        '<input id="roomCode" placeholder="Room code" maxlength="6" autocomplete="off" autocapitalize="characters" enterkeyhint="go">' +
        '<button class="btn primary play" type="button" data-join>Join</button></div>');
    } else if (howStage === "room") {
      html.push('<div class="room-card">' +
        '<div class="room-kicker">Room code</div>' +
        '<div class="room-code">' + esc(DATA.getRoom() || "—") + "</div>" +
        '<p class="room-line">Everyone else types this in.</p>' +
        '<button class="btn primary play" type="button" data-continue>Add names</button>' +
        '<button class="btn quiet" type="button" data-join-link>I have a code</button></div>');
    }


    html.push("</div>");
    body.innerHTML = html.join("");
    renderPlayerList();
    document.body.classList.toggle("on-landing", !drawn);
    document.body.classList.toggle("stage-tight", howStage === "room" || howStage === "join");
    document.body.classList.toggle("stage-names", !drawn && howStage === "names");
    wireSwipe();
    if (typed && $("#playerName")) $("#playerName").value = typed;
  }

  function renderPlayerList() {
    const list = $("#playerList");
    if (!list) return;
    if (!DATA.getNight().players.length) {
      list.innerHTML = '<p class="lede" style="margin:0">Nobody yet. Add the first name.</p>';
      return;
    }
    list.innerHTML = DATA.getNight().players.map((p) =>
      '<button class="player-chip" type="button" data-show-card="' + p.id + '">' +
      '<canvas width="26" height="26" data-avatar="' + p.id + '"></canvas>' + esc(p.persona.nick) +
      '<span class="pc-x" data-remove-player="' + p.id + '" role="button" aria-label="Remove">×</span></button>'
    ).join("");
    $$("[data-avatar]", list).forEach((canvas) => {
      const p = playerById(canvas.dataset.avatar);
      if (p) drawAvatar(canvas, p.persona);
    });
  }

  /* ---------------- pub ---------------- */

  function renderPub() {
    const body = $("#pubBody");
    const i = Math.min(Math.max(pubIndex, 0), PUBS.length - 1);
    const stop = PUBS[i];
    const isNow = i === DATA.getNight().hole;
    const firstLook = ruleShownFor !== i;
    ruleShownFor = i;
    const missing = DATA.getNight().teams.filter((t) => !photoOf("round", { pub: i, team: t.id }));

    body.innerHTML =
      '<div class="pub-hero">' +
      '<span class="stop-chip">' + (isNow ? stopLabel() : "Stop " + (i + 1)) + "</span>" +
      "<h1>" + esc(stop.name) + "</h1>" +
      (stop.challenge ? '<div class="pub-meta"><span class="route-tag">' + esc(stop.challenge) + "</span></div>" : "") + "</div>" +
      '<div class="card section-gap drink-card">' +
      '<span class="drink-ico">◍</span>' +
      '<div class="drink-copy"><span>Order</span><b>' + esc(stop.order) + "</b></div></div>" +
      '<div class="card section-gap rule-card' + (firstLook ? " reveal" : "") + '">' +
      '<div class="ch-label">' + esc(RULES.ruleLabel) + "</div>" +
      '<p class="rule-text">' + esc(ruleFor(i)) + "</p></div>" +
      '<div class="pub-actions">' +
      (isNow ? '<button class="btn primary big" type="button" data-label-sheet>Log a picture</button>' : "") +
      (isNow && missing.length
        ? '<p class="board-note">' + missing.map((t) => esc(t.name)).join(" and ") + (missing.length === 1 ? " still needs" : " still need") + " a round photo.</p>"
        : "") +
      "</div>";
  }

  /* ---------------- the label sheet ---------------- */

  function renderLabels() {
    const i = Math.min(Math.max(pubIndex, 0), PUBS.length - 1);
    const stop = PUBS[i];
    const rows = [];

    DATA.getNight().teams.forEach((t) => {
      rows.push('<button class="label-row" type="button" data-capture="round" data-pub="' + i + '" data-team="' + t.id + '">' +
        '<span class="lb-main">Our round</span><span class="lb-sub">' + esc(t.name) + " · the pub is done</span></button>");
    });
    if (stop.challenge) {
      DATA.getNight().teams.forEach((t) => {
        rows.push('<button class="label-row shot" type="button" data-capture="shot" data-pub="' + i + '" data-team="' + t.id + '">' +
          '<span class="lb-main">The shot</span><span class="lb-sub">' + esc(t.name) + " won it · +" + POINTS.shotChallenge + "</span></button>");
      });
    }
    DATA.getNight().teams.forEach((t) => {
      const other = DATA.getNight().teams.filter((x) => x.id !== t.id)[0];
      rows.push('<button class="label-row broke" type="button" data-capture="break" data-pub="' + i + '" data-team="' + t.id + '"' +
        (other ? ' data-against="' + other.id + '"' : "") + ">" +
        '<span class="lb-main">Rule break</span><span class="lb-sub">caught by ' + esc(t.name) + " · +" + POINTS.break + "</span></button>");
    });
    rows.push('<button class="label-row" type="button" data-go-roll><span class="lb-main">Photo list</span>' +
      '<span class="lb-sub">pick an item on the roll</span></button>');

    $("#labelBody").innerHTML = rows.join("");
    $("#labelTitle").textContent = stop.short + " · what is this picture?";
    $("#labelOverlay").hidden = false;
  }

  /* ---------------- roll ---------------- */

  function photoThumb(p, small, caption) {
    const team = DATA.getNight().teams.filter((t) => t.id === p.team)[0];
    const label = caption || photoLabel(p, team);
    return '<figure class="shot' + (small ? " small" : "") + '">' +
      (p.src ? '<img src="' + p.src + '" alt="' + esc(label) + '">' : '<div class="shot-empty">no image</div>') +
      '<figcaption>' + esc(label) + "</figcaption></figure>";
  }

  /* on the roll the group heading already names the pub, so the caption under
     each picture only has to say who and what */
  function rollCaption(p, team) {
    const who = team ? team.name : "";
    if (p.kind === "round") return who;
    if (p.kind === "shot") return who + " · shot";
    if (p.kind === "break") return "Caught by " + who;
    if (p.kind === "list") return PHOTOS[p.item] + " · " + who;
    if (p.kind === "night") return "Shot of the night · " + who;
    return who;
  }

  function renderRoll() {
    const body = $("#rollBody");
    if (!isDrawn()) {
      body.innerHTML = '<p class="lede">Draw the teams first, then every picture you take lands here.</p>';
      return;
    }
    const html = [];
    html.push('<div class="roll-head"><div class="eyebrow">The roll</div>' +
      '<button class="ghost-btn" type="button" data-view="tally">Tally</button></div>');

    /* the photo list comes first: this is the screen you land on when you tap
       "Photo list", and you are here to tick something off */
    html.push('<div class="card" style="margin-top:14px"><div class="funnel-head">' +
      '<span class="eyebrow">The photo list</span><span class="funnel-title">+' + POINTS.list + " each</span></div>" +
      '<p class="lede" style="margin:6px 0 10px">Whole team in frame. Tap a team to take it.</p>' +
      '<div class="ph-legend">' + DATA.getNight().teams.map((t, i) =>
        '<span><i style="background:' + teamColour(i) + '"></i>' + teamInitials(t) + " · " + esc(t.name) + "</span>"
      ).join("") + "</div>" +
      '<div class="photo-list">' + photoRowsHTML() + "</div></div>");

    const groups = [];
    PUBS.forEach((stop, i) => {
      const shots = DATA.listEntries().filter((p) => p.pub === i);
      if (shots.length) {
        groups.push('<div class="roll-group"><div class="roll-title">' + esc(stop.short) + "</div>" +
          '<div class="shot-grid">' + shots.map((p) => {
            const team = DATA.getNight().teams.filter((t) => t.id === p.team)[0];
            return photoThumb(p, false, rollCaption(p, team));
          }).join("") + "</div></div>");
      }
    });
    const loose = DATA.listEntries().filter((p) => p.pub == null);
    if (loose.length) {
      groups.push('<div class="roll-group"><div class="roll-title">Photo list and the night</div>' +
        '<div class="shot-grid">' + loose.map((p) => photoThumb(p)).join("") + "</div></div>");
    }
    if (!groups.length) {
      groups.push('<p class="lede">Nothing on the roll yet. The first picture starts it.</p>');
    }
    html.push('<div class="roll-gallery">' + groups.join("") + "</div>");

    body.innerHTML = html.join("");
  }

  function teamInitials(team) {
    return team.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  }

  function photoRowsHTML() {
    return PHOTOS.map((item, i) => {
      const chips = DATA.getNight().teams.map((t, n) => {
        const got = !!photoOf("list", { item: i, team: t.id });
        return '<button class="ph-chip' + (got ? " is-on" : "") + '" type="button" data-capture="list" data-team="' + t.id +
          '" data-item="' + i + '" style="--tone:' + teamColour(n) + '" aria-label="' + esc(t.name + " · " + item) + '">' +
          teamInitials(t) + "</button>";
      }).join("");
      return '<div class="photo-row"><span class="ph-n">' + String(i + 1).padStart(2, "0") + "</span>" +
        '<span class="ph-text">' + esc(item) + '</span><span class="ph-teams">' + chips + "</span></div>";
    }).join("");
  }

  /* ---------------- tally ---------------- */

  function renderTally() {
    const body = $("#tallyBody");
    if (!isDrawn()) {
      body.innerHTML = '<p class="lede">Nothing to tally yet.</p>';
      return;
    }
    const ranked = rankedTeams();
    const top = ranked[0];
    const tie = ranked.filter((r) => r.points === top.points).length > 1;
    body.innerHTML =
      '<div class="pub-hero"><div class="eyebrow">' + (isComplete() ? "Full time" : "So far") + "</div>" +
      "<h1>" + (tie ? "Level at the top" : esc(top.team.name) + " on top") + "</h1>" +
      '<p class="lede">' + DATA.listEntries().length + " pictures on the roll.</p></div>" +
      '<div class="card section-gap"><div class="eyebrow">The count</div>' +
      '<div class="board" style="margin-top:12px">' + boardRows() + "</div></div>" +
      '<div class="card section-gap"><div class="eyebrow">The night card</div>' +
      '<canvas id="scoreCanvas" class="night-card" aria-label="The night in pictures"></canvas>' +
      '<div class="sheet-row"><button class="btn primary" id="saveScore" type="button">Save the card</button></div></div>' +
      '<div class="card section-gap"><div class="eyebrow">Shot of the night · +' + POINTS.night + "</div>" +
      '<div class="pick-row">' + DATA.getNight().teams.map((t) =>
        '<button class="pick' + (photoOf("night", { team: t.id }) ? " is-won" : "") + '" type="button" data-capture="night" data-team="' + t.id + '">' +
        esc(t.name) + "</button>").join("") + "</div></div>" +
      '<div class="pub-actions"><button class="btn ghost" type="button" data-reset>Start over</button></div>';
    const canvas = $("#scoreCanvas");
    if (canvas) { drawScoreCard(canvas); captureSaveBlob("score", canvas); }
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function boardRows() {
    return rankedTeams().map((row, i) =>
      '<div class="board-row' + (i === 0 ? " is-lead" : "") + '">' +
      '<span class="rank">' + (i + 1) + "</span>" +
      '<div class="bd-copy"><b>' + esc(row.team.name) + "</b><span>" +
      plural(row.pubs, "pub round") + " · " + plural(row.shots, "shot") + " · " + row.breaks + " caught · " +
      plural(row.photos, "list") + (photoOf("night", { team: row.team.id }) ? " · shot of the night" : "") + "</span></div>" +
      '<span class="bd-pts">' + row.points + "</span></div>"
    ).join("");
  }

  /* ---------------- the night card ---------------- */

  function drawScoreCard(canvas) {
    const ranked = rankedTeams();
    const W = 1080;
    const cols = 3;
    const cell = 300;
    const gap = 24;
    const rows = Math.max(1, Math.ceil(DATA.listEntries().length / cols));
    const H = 340 + rows * (cell + 52);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#07190F";
    ctx.fillRect(0, 0, W, H);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 70, 30, "#F5C451");
    pixelText(ctx, "THE NIGHT IN PICTURES", W / 2, 116, 15, "rgba(255,247,234,.55)");

    ranked.forEach((row, i) => {
      const y = 178 + i * 36;
      ctx.font = "600 25px ui-sans-serif, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = i === 0 ? "#F4C452" : "#FFF7EA";
      ctx.fillText((i + 1) + "  " + row.team.name, 60, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#FFF7EA";
      ctx.fillText(row.points + " pts", W - 60, y);
    });

    const top = 340;
    DATA.listEntries().forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 60 + col * (cell + gap);
      const y = top + row * (cell + 52);
      ctx.fillStyle = "#0E2A1D";
      ctx.fillRect(x, y, cell, cell);
      if (p.src) {
        const img = new Image();
        img.onload = () => {
          drawCover(ctx, img, x, y, cell, cell);
          ctx.strokeStyle = "rgba(245,196,81,.45)";
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, cell, cell);
        };
        img.src = p.src;
      } else {
        pixelText(ctx, "NO PHOTO", x + cell / 2, y + cell / 2, 11, "rgba(255,247,234,.35)");
      }
      const team = DATA.getNight().teams.filter((t) => t.id === p.team)[0];
      ctx.textAlign = "left";
      ctx.font = "500 17px ui-sans-serif, -apple-system, sans-serif";
      ctx.fillStyle = "rgba(255,247,234,.72)";
      ctx.fillText(photoLabel(p, team), x + 2, y + cell + 26);
    });

    pixelText(ctx, "LAITUMKHRAH · SHILLONG · CHRISTMAS", W / 2, H - 34, 12, "rgba(255,247,234,.45)");
  }

  function photoLabel(p, team) {
    const who = team ? team.name : "";
    if (p.kind === "round") return PUBS[p.pub].short + " · " + who;
    if (p.kind === "shot") return PUBS[p.pub].short + " shot · " + who;
    if (p.kind === "break") return "Caught by " + who;
    if (p.kind === "list") return PHOTOS[p.item] + " · " + who;
    if (p.kind === "night") return "Shot of the night · " + who;
    return "";
  }

  /* ==========================================================================
     The map
     ========================================================================== */

  const MAP = { w: 720, h: 1180 };
  const NODES = [
    { x: 190, y: 950 }, { x: 590, y: 860 }, { x: 170, y: 700 },
    { x: 580, y: 580 }, { x: 190, y: 420 }, { x: 545, y: 310 }
  ];
  const ZOOM = 0.62;
  const INTRO_Z = 0.4;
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
    /* open wide on the whole route, then settle on the current stop */
    cam.x = MAP.w / 2; cam.y = MAP.h / 2; cam.z = INTRO_Z;
    camTo.x = node.x; camTo.y = node.y; camTo.z = ZOOM;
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
    travelJob = { from: { x: marker.x, y: marker.y }, to: { x: to.x, y: to.y }, start: performance.now(), dur: 1400, done: done };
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
      if (t >= 1) {
        const cb = travelJob.done;
        travelJob = null;
        if (cb) cb();
      }
    }

    const W = rect.width;
    const H = rect.height;

    /* frame the whole route across the card, then settle on the stop you are at
       and the one you walk to, keeping both comfortably inside the frame */
    const nodeXs = NODES.map((n) => n.x);
    const nodeYs = NODES.map((n) => n.y);
    const routeMinX = Math.min.apply(null, nodeXs);
    const routeMaxX = Math.max.apply(null, nodeXs);
    const routeMinY = Math.min.apply(null, nodeYs);
    const routeMaxY = Math.max.apply(null, nodeYs);
    const fitW = W / (routeMaxX - routeMinX + 110);
    const fitH = H / (routeMaxY - routeMinY + 140);
    const fitZ = Math.max(0.42, Math.min(1.2, Math.min(fitW, fitH)));
    camTo.z = fitZ;
    camTo.x = (routeMinX + routeMaxX) / 2;
    camTo.y = (routeMinY + routeMaxY) / 2;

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
    ctx.strokeStyle = "rgba(255,255,255,.05)";
    ctx.lineWidth = 12;
    [90, 250, 410, 570, 730, 890, 1050].forEach((y, i) => {
      ctx.beginPath();
      ctx.moveTo(-40, y);
      ctx.lineTo(MAP.w + 40, y + (i % 2 ? 22 : -18));
      ctx.stroke();
    });
    [70, 210, 350, 490, 630].forEach((x, i) => {
      ctx.beginPath();
      ctx.moveTo(x, -40);
      ctx.lineTo(x + (i % 2 ? 26 : -20), MAP.h + 40);
      ctx.stroke();
    });
    ctx.strokeStyle = "rgba(255,255,255,.03)";
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(-60, 1160);
    ctx.lineTo(MAP.w + 60, 60);
    ctx.stroke();

    const here = Math.min(DATA.getNight().hole, PUBS.length - 1);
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
      const unlocked = i <= DATA.getNight().hole;
      const isHere = i === currentHoleIndex() && !isComplete();
      const isNext = i === DATA.getNight().hole + 1;
      const done = pubDone(i) || (i < DATA.getNight().hole && unlocked);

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
        ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,.10)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(255,255,255,.22)";
        ctx.stroke();
      }

      /* only the pub you are at and the one you walk to are ever named */
      if (isHere || isNext) {
        const k = 1 / Math.max(cam.z, 0.25);
        /* a label never runs off the bottom of the card: it flips above the node */
        const screenY = H / 2 + (node.y - cam.y) * cam.z;
        const below = screenY < H - 48;
        ctx.textAlign = "center";
        ctx.textBaseline = below ? "top" : "bottom";
        ctx.shadowColor = "rgba(0,0,0,.85)";
        ctx.shadowBlur = 8 * k;
        ctx.font = (isHere ? "700 " : "600 ") + Math.round((isHere ? 15 : 13.5) * k) + "px ui-sans-serif, -apple-system, sans-serif";
        ctx.fillStyle = isHere ? "#FFF7EA" : "rgba(255,247,234,.80)";
        const nameY = node.y + (below ? 22 : -20) * k;
        ctx.fillText(PUBS[i].short, node.x, nameY);
        if (isHere && PUBS[i].challenge) {
          ctx.fillStyle = "rgba(245,196,81,.95)";
          ctx.font = "600 " + Math.round(11.5 * k) + "px ui-sans-serif, -apple-system, sans-serif";
          ctx.fillText(PUBS[i].challenge, node.x, nameY + (below ? 18 : -18) * k);
        }
        ctx.shadowBlur = 0;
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

  function goToStop(index) {
    if (index > DATA.getNight().hole) {
      if (index > DATA.getNight().hole + 1) { toast("That pub is further down the route."); return; }
      const from = { x: marker.x, y: marker.y };
      DATA.setHole(index);
      renderChrome(true);
      setView("map");
      marker.x = from.x; marker.y = from.y;
      cam.x = from.x; cam.y = from.y;
      camTo.x = from.x; camTo.y = from.y;
      travelTo(index, () => {
        renderAll();
        setTimeout(() => openPub(index), 320);
      });
      return;
    }
    openPub(index);
  }

  /* ==========================================================================
     Photos
     ========================================================================== */

  function pubLineFor(record) {
    if (record.pub != null && PUBS[record.pub]) return PUBS[record.pub].name + " · Laitumkhrah, Shillong";
    return "The Laitumkhrah Open · Christmas pub crawl";
  }

  /* The picture gets the night's frame before it is stored, so the roll and the
     shared card already look like the game. */
  function frameCapture(dataUrl, label, sub) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const W = 1080;
        const H = 1350;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#07190F";
        ctx.fillRect(0, 0, W, H);
        const px = 48, py = 48, pw = W - 96, ph = 1010;
        drawCover(ctx, img, px, py, pw, ph);
        ctx.strokeStyle = "#F5C451";
        ctx.lineWidth = 6;
        ctx.strokeRect(px - 6, py - 6, pw + 12, ph + 12);
        pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 1128, 24, "#F5C451");
        ctx.font = "600 40px ui-sans-serif, -apple-system, sans-serif";
        ctx.fillStyle = "#F2F6FF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(label).slice(0, 34), W / 2, 1196);
        pixelText(ctx, String(sub).toUpperCase().slice(0, 44), W / 2, 1252, 13, "rgba(196,210,238,.7)");
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.72));
        } catch (err) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function askPhoto(context) {
    if (!isDrawn()) { toast("Draw the teams first."); return; }
    $("#labelOverlay").hidden = true;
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
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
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
        const record = DATA.recordEntry({
          kind: context.kind, pub: context.pub, team: context.team,
          against: context.against, item: context.item
        });
        const team = DATA.getNight().teams.filter((t) => t.id === context.team)[0];
        frameCapture(compressPhoto(img), photoLabel(record, team), pubLineFor(record))
          .then((framed) => {
            DATA.setSrc(record.id, framed);
            afterShot(context);
          });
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
    if ($("#view-roll").classList.contains("is-active")) renderRoll();
    if ($("#view-tally").classList.contains("is-active")) renderTally();
    const team = DATA.getNight().teams.filter((t) => t.id === context.team)[0];
    const worth = { round: POINTS.round, shot: POINTS.shotChallenge, break: POINTS.break, list: POINTS.list, night: POINTS.night }[context.kind] || 0;
    toast((team ? team.name : "Logged") + " · +" + worth);
  }

  /* ==========================================================================
     Wiring
     ========================================================================== */

  function addPlayer() {
    const input = $("#playerName");
    const name = ((input && input.value) || "").trim().slice(0, 24);
    if (!name) { toast("A name first."); return; }
    if (DATA.getNight().players.length >= 12) { toast("Twelve is the limit. That is already a party."); return; }
    const answers = randomAnswers();
    DATA.addPlayer({ id: uid(), name: name, answers: answers, persona: buildPersona(name, answers) });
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
    DATA.removePlayer(id);
    renderHow();
  }

  function resetNight() {
    confirmDialog("Start over?", "This clears the players, the teams, the pictures and every point on this phone.", "Clear it all").then((yes) => {
      if (!yes) return;
      DATA.reset();
      lastPoints = {};
      renderAll();
      setView("how");
      toast("Clean card. Add the first player.");
    });
  }

  document.addEventListener("click", (event) => {
    const hit = (attr) => event.target.closest("[" + attr + "]");

    const tab = hit("data-view");
    if (tab && tab.dataset.view) { setView(tab.dataset.view); return; }

    if (hit("data-play")) { startIntro(); return; }

    if (hit("data-add-player")) { addPlayer(); return; }
    if (hit("data-join-link")) { howStage = "join"; renderHow(); const f = $("#roomCode"); if (f) f.focus(); return; }
    if (hit("data-join")) {
      const field = $("#roomCode");
      const code = DATA.joinRoom(field ? field.value : "");
      howStage = "room";
      renderHow();
      toast("Room " + code);
      return;
    }
    if (hit("data-continue")) {
      howStage = "names";
      renderHow();
      const f = $("#playerName");
      if (f) f.focus();
      return;
    }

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
      DATA.setTeamSize(size.dataset.size);
      renderHow();
      return;
    }

    if (hit("data-draw")) {
      const drawn = DATA.drawTeams();
      if (drawn) { howStage = "idle"; renderAll(); setView("map"); }
      else toast("Four players at least. Get the others on the list first.");
      return;
    }

    if (hit("data-start")) {
      if (!isDrawn()) { toast("Draw the teams first."); return; }
      pubIndex = DATA.getNight().hole;
      setView("map");
      toast("First stop: " + PUBS[0].name);
      return;
    }

    if (hit("data-open-map")) { setView("map"); return; }
    if (hit("data-reset")) { resetNight(); return; }

    if (hit("data-label-sheet")) { renderLabels(); return; }
    if (hit("data-go-roll")) { $("#labelOverlay").hidden = true; setView("roll"); return; }

    const capture = hit("data-capture");
    if (capture) {
      const d = capture.dataset;
      askPhoto({
        kind: d.capture,
        pub: d.pub != null ? Number(d.pub) : undefined,
        team: d.team || undefined,
        against: d.against || undefined,
        item: d.item != null ? Number(d.item) : undefined
      });
      return;
    }

    if (hit("data-team")) { setView("tally"); return; }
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
    if (best < 0 || bestD > 60) return;
    goToStop(best);
  });

  $("#shotInput").addEventListener("change", (event) => {
    takeShot(event.target.files && event.target.files[0]);
  });

  $("#introNext").addEventListener("click", nextIntro);
  $("#labelClose").addEventListener("click", () => { $("#labelOverlay").hidden = true; });
  $("#mapBoardBtn").addEventListener("click", () => setView("tally"));
  $("#photoClose").addEventListener("click", () => { $("#photoOverlay").hidden = true; });

  /* ---- card + photo overlays ---- */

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

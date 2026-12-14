/* The Laitumkhrah Open — a one-night Christmas pub crawl scorecard.
   No backend. Everything, pictures included, lives in this browser's localStorage. */
(function () {
  'use strict';

  /* The old tap-to-score controls are gone from the screen. Flip this if the
     phone ever needs to work without the camera. */
  const TAP_SCORING = false;

  /* ==========================================================================
     THE PUBS
     The only place the route lives. Six stops in walking order. `challenge`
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
     One rule per pub, drawn fresh at the start of the night. A rule is only
     ever revealed at the pub it was drawn for.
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
     Every point is a picture. Change the game here.
     ========================================================================== */

  const RULES = {
    points: { round: 2, shotChallenge: 3, break: 1, list: 1, night: 2 },
    hero: "The photo is the score.",
    heroEm: "One picture a point.",
    lede: "Six pubs through Laitumkhrah, one drink at each, one rule that only shows up when you walk in. The phone comes out to take a picture, and the picture is the point.",
    pointRows: [
      { badge: "+2", label: "Our round", note: "One picture of the round and that pub is done.", tone: "" },
      { badge: "+3", label: "The shot", note: "Two pubs run a shot challenge. The winner's picture.", tone: "mint" },
      { badge: "+1", label: "Rule break", note: "Caught against the other team, credited to you.", tone: "red" },
      { badge: "+1", label: "Photo list", note: "Ten items, whole team in frame.", tone: "violet" },
      { badge: "+2", label: "Shot of the night", note: "One picture at the end.", tone: "" }
    ],
    steps: [
      { title: "Add the players", note: "Names only. Everyone gets a card, nobody answers a quiz." },
      { title: "Draw the teams", note: "Teams of two or three, drawn at random." },
      { title: "Walk the map", note: "Tap the lit pub, order the drink, log a picture." },
      { title: "Tally it at the end", note: "The night counts itself. Share the card." }
    ],
    mapHint: "Tap the lit pub to open it.",
    ruleLabel: "The rule here",
    challengeLabel: "Shot challenge"
  };

  const POINTS = RULES.points;

  /* ---------------------------------------------------------------------
     State
     photos[] is the score. Each one:
     { id, kind, pub, team, against, item, at, src }
     kinds: round | shot | break | list | night
     --------------------------------------------------------------------- */

  const STORE_KEY = "laitumkhrah-open-v5";

  function blank() {
    return { players: [], teams: [], teamSize: 2, drawn: false, photos: [], rules: [], hole: 0 };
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

  /* Anything that does not belong to this night is dropped before it can
     reach the scoreboard: dead teams, dead players, stops that are gone. */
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

  function ruleFor(i) {
    return RULE_POOL[state.rules[i]] || "";
  }

  /* ---------------------------------------------------------------------
     Recording a picture
     --------------------------------------------------------------------- */

  function recordPhoto(kind, opts) {
    const existing = photoOf(kind, opts);
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    const record = Object.assign({ id: uid(), at: Date.now(), src: null, kind: kind }, opts || {});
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
    state.hole = 0;
    state.rules = drawRules();
    state.drawn = true;
    save();
    return true;
  }

  /* Kept for the day the phone goes back in the pocket. */
  function toggleDone(teamId, hole) {
    if (!TAP_SCORING) return false;
    const i = Number(hole);
    if (!Number.isInteger(i) || i < 0 || i >= PUBS.length) return false;
    const existing = photoOf("round", { pub: i, team: teamId });
    if (existing) state.photos = state.photos.filter((p) => p !== existing);
    else state.photos.push({ id: uid(), at: Date.now(), kind: "round", pub: i, team: teamId, src: null });
    save();
    return !existing;
  }

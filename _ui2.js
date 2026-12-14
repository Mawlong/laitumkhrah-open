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
      const pics = state.photos.filter((p) => p.team === t.id).length;
      return '<button class="chip" type="button" data-team="' + t.id + '">' +
        '<span class="dot" style="background:' + teamColour(i) + '"></span>' +
        '<span class="name">' + esc(t.name) + "</span>" +
        '<b data-pts="' + t.id + '">' + teamPoints(t.id) + "</b>" +
        (pics ? '<i class="chip-ph">' + pics + "</i>" : "") +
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
      '<p class="lede">' + esc(RULES.lede) + "</p></div>");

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
        '<div class="player-list" id="playerList"></div></div>');

      html.push('<div class="card section-gap funnel-step">' +
        '<div class="funnel-head"><span class="funnel-title">2 · Draw the teams</span></div>' +
        '<div class="seg" id="sizeSeg">' +
        '<button class="seg-btn' + (state.teamSize === 2 ? " is-active" : "") + '" type="button" data-size="2">Teams of 2</button>' +
        '<button class="seg-btn' + (state.teamSize === 3 ? " is-active" : "") + '" type="button" data-size="3">Teams of 3</button>' +
        "</div>" +
        '<button class="btn ghost" type="button" data-draw>Draw the teams</button></div>');

      html.push('<div class="section-gap"><button class="btn primary" type="button" data-start disabled>Start the night</button></div>');
    } else {
      html.push('<div class="card section-gap">' +
        '<div class="funnel-head"><span class="funnel-title">Night in progress</span>' +
        '<span class="funnel-title">' + (isComplete() ? "Full time" : "Stop " + (currentHoleIndex() + 1) + " of " + PUBS.length) + "</span></div>" +
        '<div class="teams-preview" style="margin-top:12px">' +
        state.teams.map((t) =>
          '<div class="team-line"><b>' + esc(t.name) + "</b><span>" + esc(teamNames(t)) + "</span></div>"
        ).join("") + "</div>" +
        '<button class="btn primary" style="margin-top:14px" type="button" data-open-map>Open the map</button>' +
        '<button class="btn ghost" style="margin-top:10px" type="button" data-view="roll">See the roll</button>' +
        '<button class="btn ghost" style="margin-top:10px" type="button" data-reset>Start over</button></div>');
    }

    html.push('<div class="card section-gap"><div class="eyebrow">The route</div>' +
      '<div class="route-list" style="margin-top:8px">' +
      PUBS.map((stop, i) => {
        const done = drawn && pubDone(i);
        return '<div class="route-row"><span class="route-n">' + (i + 1) + "</span>" +
          '<div class="route-main"><b>' + esc(stop.name) + "</b><span>" + esc(stop.drink) + (done ? " · done" : "") + "</span></div>" +
          (stop.challenge ? '<span class="route-tag">' + esc(stop.challenge) + "</span>" : "") + "</div>";
      }).join("") + "</div></div>");

    body.innerHTML = html.join("");
    renderPlayerList();
    if (typed && $("#playerName")) $("#playerName").value = typed;
    const startBtn = $("[data-start]", body);
    if (startBtn) startBtn.disabled = !isDrawn();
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
    const isNow = i === state.hole;
    const firstLook = ruleShownFor !== i;
    ruleShownFor = i;
    const missing = state.teams.filter((t) => !photoOf("round", { pub: i, team: t.id }));

    body.innerHTML =
      '<div class="pub-hero">' +
      '<div class="eyebrow">' + (isNow ? "Stop " + (i + 1) + " of " + PUBS.length : "Revisiting stop " + (i + 1)) + "</div>" +
      "<h1>" + esc(stop.name) + "</h1>" +
      '<div class="pub-meta">' +
      (stop.challenge ? '<span class="route-tag">' + esc(stop.challenge) + "</span>" : "") +
      '<span class="eyebrow">' + esc(stop.drink) + "</span></div></div>" +
      '<div class="card section-gap drink-card">' +
      '<span class="drink-ico">◍</span>' +
      '<div class="drink-copy"><span>Order</span><b>' + esc(stop.order) + "</b></div></div>" +
      '<div class="card section-gap rule-card' + (firstLook ? " reveal" : "") + '">' +
      '<div class="ch-label">' + esc(RULES.ruleLabel) + "</div>" +
      '<p class="rule-text">' + esc(ruleFor(i)) + "</p></div>" +
      '<div class="pub-actions">' +
      (isNow
        ? '<button class="btn primary big" type="button" data-label-sheet>Log a picture</button>'
        : '<button class="btn primary" type="button" data-back>Back to the map</button>') +
      (isNow && missing.length
        ? '<p class="board-note">' + missing.map((t) => esc(t.name)).join(" and ") + (missing.length === 1 ? " still needs" : " still need") + " a round photo.</p>"
        : "") +
      '<button class="btn ghost" type="button" data-back>Back to the map</button></div>';
  }

  /* ---------------- the label sheet ---------------- */

  function renderLabels() {
    const i = Math.min(Math.max(pubIndex, 0), PUBS.length - 1);
    const stop = PUBS[i];
    const rows = [];

    state.teams.forEach((t) => {
      rows.push('<button class="label-row" type="button" data-capture="round" data-pub="' + i + '" data-team="' + t.id + '">' +
        '<span class="lb-main">Our round</span><span class="lb-sub">' + esc(t.name) + " · the pub is done</span></button>");
    });
    if (stop.challenge) {
      state.teams.forEach((t) => {
        rows.push('<button class="label-row shot" type="button" data-capture="shot" data-pub="' + i + '" data-team="' + t.id + '">' +
          '<span class="lb-main">The shot</span><span class="lb-sub">' + esc(t.name) + " won it · +" + POINTS.shotChallenge + "</span></button>");
      });
    }
    state.teams.forEach((t) => {
      const other = state.teams.filter((x) => x.id !== t.id)[0];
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

  function photoThumb(p, small) {
    const team = state.teams.filter((t) => t.id === p.team)[0];
    return '<figure class="shot' + (small ? " small" : "") + '">' +
      (p.src ? '<img src="' + p.src + '" alt="' + esc(photoLabel(p, team)) + '">' : '<div class="shot-empty">no image</div>') +
      '<figcaption>' + esc(photoLabel(p, team)) + "</figcaption></figure>";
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
    html.push('<div class="tally-strip">' + state.teams.map((t, i) =>
      '<div class="tally-chip"><span class="dot" style="background:' + teamColour(i) + '"></span>' +
      '<b>' + teamPoints(t.id) + "</b><span>" + esc(t.name) + "</span></div>"
    ).join("") + "</div>");

    const groups = [];
    PUBS.forEach((stop, i) => {
      const shots = state.photos.filter((p) => p.pub === i);
      if (shots.length) {
        groups.push('<div class="roll-group"><div class="roll-title">' + esc(stop.short) + "</div>" +
          '<div class="shot-grid">' + shots.map((p) => photoThumb(p)).join("") + "</div></div>");
      }
    });
    const loose = state.photos.filter((p) => p.pub == null);
    if (loose.length) {
      groups.push('<div class="roll-group"><div class="roll-title">Photo list and the night</div>' +
        '<div class="shot-grid">' + loose.map((p) => photoThumb(p)).join("") + "</div></div>");
    }
    if (!groups.length) {
      groups.push('<p class="lede">Nothing on the roll yet. The first picture starts it.</p>');
    }
    html.push(groups.join(""));

    html.push('<div class="card section-gap"><div class="funnel-head">' +
      '<span class="eyebrow">The photo list</span><span class="funnel-title">+' + POINTS.list + " each</span></div>" +
      '<p class="lede" style="margin:6px 0 12px">Whole team in frame. Tap a team to take it.</p>' +
      '<div class="photo-list">' + photoRowsHTML() + "</div></div>");

    html.push('<div class="section-gap"><button class="btn primary" type="button" data-view="tally">See the tally</button></div>');

    body.innerHTML = html.join("");
  }

  function teamInitials(team) {
    return team.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  }

  function photoRowsHTML() {
    return PHOTOS.map((item, i) => {
      const chips = state.teams.map((t, n) => {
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
      "<h1>" + (tie ? "Level at the top" : esc(top.team.name) + " leads") + "</h1>" +
      '<p class="lede">' + state.photos.length + " pictures on the roll.</p></div>" +
      '<div class="card section-gap"><div class="eyebrow">The count</div>' +
      '<div class="board" style="margin-top:12px">' + boardRows() + "</div></div>" +
      '<div class="card section-gap"><div class="eyebrow">The night card</div>' +
      '<canvas id="scoreCanvas" class="night-card" aria-label="The night in pictures"></canvas>' +
      '<div class="sheet-row"><button class="btn primary" id="saveScore" type="button">Save the card</button></div></div>' +
      '<div class="card section-gap"><div class="eyebrow">Shot of the night · +' + POINTS.night + "</div>" +
      '<div class="pick-row">' + state.teams.map((t) =>
        '<button class="pick' + (photoOf("night", { team: t.id }) ? " is-won" : "") + '" type="button" data-capture="night" data-team="' + t.id + '">' +
        esc(t.name) + "</button>").join("") + "</div></div>" +
      '<div class="pub-actions"><button class="btn ghost" type="button" data-view="roll">Back to the roll</button>' +
      '<button class="btn ghost" type="button" data-reset>Start over</button></div>';
    const canvas = $("#scoreCanvas");
    if (canvas) { drawScoreCard(canvas); captureSaveBlob("score", canvas); }
  }

  function boardRows() {
    return rankedTeams().map((row, i) =>
      '<div class="board-row' + (i === 0 ? " is-lead" : "") + '">' +
      '<span class="rank">' + (i + 1) + "</span>" +
      '<div class="bd-copy"><b>' + esc(row.team.name) + "</b><span>" +
      row.pubs + " pub rounds · " + row.shots + " shots · " + row.breaks + " caught · " + row.photos + " list" +
      (photoOf("night", { team: row.team.id }) ? " · shot of the night" : "") + "</span></div>" +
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
    const rows = Math.max(1, Math.ceil(state.photos.length / cols));
    const H = 340 + rows * (cell + 52);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#080B14";
    ctx.fillRect(0, 0, W, H);

    pixelText(ctx, "THE LAITUMKHRAH OPEN", W / 2, 70, 30, "#F5C451");
    pixelText(ctx, "THE NIGHT IN PICTURES", W / 2, 116, 15, "rgba(242,246,255,.55)");

    ranked.forEach((row, i) => {
      const y = 178 + i * 36;
      ctx.font = "600 25px ui-sans-serif, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = i === 0 ? "#F5C451" : "#F2F6FF";
      ctx.fillText((i + 1) + "  " + row.team.name, 60, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#F2F6FF";
      ctx.fillText(row.points + " pts", W - 60, y);
    });

    const top = 340;
    state.photos.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 60 + col * (cell + gap);
      const y = top + row * (cell + 52);
      ctx.fillStyle = "#121A2C";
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
        pixelText(ctx, "NO PHOTO", x + cell / 2, y + cell / 2, 11, "rgba(242,246,255,.35)");
      }
      const team = state.teams.filter((t) => t.id === p.team)[0];
      ctx.textAlign = "left";
      ctx.font = "500 17px ui-sans-serif, -apple-system, sans-serif";
      ctx.fillStyle = "rgba(242,246,255,.7)";
      ctx.fillText(photoLabel(p, team), x + 2, y + cell + 26);
    });

    pixelText(ctx, "LAITUMKHRAH · SHILLONG · CHRISTMAS", W / 2, H - 34, 12, "rgba(196,210,238,.5)");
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

  function goToStop(index) {
    if (index > state.hole) {
      if (index > state.hole + 1) { toast("That pub is further down the route."); return; }
      const from = { x: marker.x, y: marker.y };
      state.hole = index;
      save();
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
        const src = compressPhoto(img);
        const record = recordPhoto(context.kind, {
          pub: context.pub, team: context.team, against: context.against, item: context.item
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
    if ($("#view-roll").classList.contains("is-active")) renderRoll();
    if ($("#view-tally").classList.contains("is-active")) renderTally();
    const team = state.teams.filter((t) => t.id === context.team)[0];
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
    confirmDialog("Start over?", "This clears the players, the teams, the pictures and every point on this phone.", "Clear it all").then((yes) => {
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
    const hit = (attr) => event.target.closest("[" + attr + "]");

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

  $("#labelClose").addEventListener("click", () => { $("#labelOverlay").hidden = true; });
  $("#mapBoardBtn").addEventListener("click", () => setView("tally"));
  $("#photoBtn").addEventListener("click", () => { drawPhotoFrame(); $("#photoOverlay").hidden = false; });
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

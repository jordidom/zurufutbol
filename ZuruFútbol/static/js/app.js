const el = (sel) => document.querySelector(sel);
const exists = (sel) => !!document.querySelector(sel);
const els = (sel) => [...document.querySelectorAll(sel)];

const state = {
  competitions: [],
  featured: [],
  matches: [],
  standingsByCompetition: {},
  standings: [],
  news: [],
  featuredIndex: 0,
  filters: { competition: "", team: "", matchday: "" },
  european: {},
  euKey: "UCL",
};

function fmtDateTime(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function bubble(letter) {
  const cls = letter === "W" ? "w" : letter === "D" ? "d" : "l";
  return `<span class="bubble ${cls}">${letter}</span>`;
}

async function loadLocalData() {
  const res = await fetch("./data.json");
  if (!res.ok) throw new Error("No se pudo cargar data.json");
  return res.json();
}

function setActiveNavFromHash() {
  const hash = location.hash || "#partidos";
  els(".nav__link").forEach((a) =>
    a.classList.toggle("is-active", a.getAttribute("href") === hash)
  );
}

function renderCompetitions() {
  if (!exists("#competitionSelect")) return;

  const select = el("#competitionSelect");
  select.innerHTML = state.competitions
    .map((c) => `<option value="${c.code}">${c.name} (${c.code})</option>`)
    .join("");

  // default: primera competición
  select.value = state.filters.competition || state.competitions[0]?.code || "PD";
}

function renderFeatured() {
  if (!exists("#featuredTrack") || !exists("#featuredDots")) return;

  const track = el("#featuredTrack");
  const dots = el("#featuredDots");

  track.innerHTML = state.featured
    .map(
      (item) => `
      <article class="featuredCard">
        <span class="featuredCard__tag">★ ${item.tag}</span>
        <h3>${item.title}</h3>
        <p>${item.subtitle}</p>
      </article>
    `
    )
    .join("");

  dots.innerHTML = state.featured
    .map(
      (_, i) =>
        `<span class="dot ${
          i === state.featuredIndex ? "is-active" : ""
        }" data-dot="${i}"></span>`
    )
    .join("");

  track.style.transform = `translateX(-${state.featuredIndex * 100}%)`;

  els("[data-dot]").forEach((d) => {
    d.onclick = () => {
      state.featuredIndex = Number(d.dataset.dot);
      renderFeatured();
    };
  });
}

function renderMatches() {
  if (!exists("#matchesGrid") || !exists("#matchesMeta")) return;

  const grid = el("#matchesGrid");
  const meta = el("#matchesMeta");

  const { competition, team, matchday } = state.filters;

  let matches = [...state.matches];

  // Filtra por competición (local, ahora sí tiene sentido)
  if (competition) {
    matches = matches.filter((m) => m.competition_code === competition);
  }

  // filtro por equipo (local)
  if (team) {
    const t = team.trim().toLowerCase();
    matches = matches.filter(
      (m) =>
        (m.home_team || "").toLowerCase().includes(t) ||
        (m.away_team || "").toLowerCase().includes(t)
    );
  }

  // filtro por jornada (local)
  if (matchday) {
    matches = matches.filter((m) => String(m.matchday) === String(matchday));
  }

  meta.textContent = `${matches.length} partido(s)`;

  if (!matches.length) {
    grid.innerHTML = `<div class="hint">No hay partidos con esos filtros.</div>`;
    return;
  }

  grid.innerHTML = matches
    .map((m) => {
      const played = m.status === "FT" || m.status === "LIVE";
      const score =
        played && m.home_goals != null && m.away_goals != null
          ? `${m.home_goals} - ${m.away_goals}`
          : "—";

      const chipText =
        m.status === "LIVE" ? "EN DIRECTO" : m.status === "FT" ? "FINAL" : "PRÓXIMO";

      return `
        <article class="match">
          <div class="match__top">
            <span class="chip">${m.competition} · J${m.matchday}</span>
            <span>${m.kickoff ? fmtDateTime(m.kickoff) : "—"}</span>
          </div>

          <div class="match__row">
            <div class="team">
              <b>${m.home_team || "—"}</b>
              <span>${m.venue || "—"}</span>
            </div>
            <div class="score">${score}</div>
            <div class="team" style="text-align:right">
              <b>${m.away_team || "—"}</b>
              <span>${chipText}</span>
            </div>
          </div>

          <div class="match__bottom">
            <span class="hint">${m.note || ""}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function getCompetitionZones(code){
  // Config por defecto (útil para muchas ligas)
  const defaultZones = {
    champions: [1, 4],     // 1-4
    europa: [5, 5],        // 5
    conference: [6, 6],    // 6 (opcional)
    relegation: "bottom3"  // últimos 3
  };

  // Ajustes específicos si quieres por liga:
  if (code === "PD") {
    return {
      champions: [1, 4],
      europa: [5, 5],
      conference: [6, 6],
      relegation: [18, 20] // LaLiga: 18-20
    };
  }

  if (code === "PL") {
    return {
      champions: [1, 4],
      europa: [5, 5],
      conference: [6, 6],
      relegation: "bottom3"
    };
  }

  if (code === "HYP") {
    return {
      promote: [1, 2],     // ascenso directo
      playoff: [3, 6],     // playoff
      relegation: [19, 22] // descenso
    };
  }

  return defaultZones;
}

function rowZoneClass(position, totalTeams, zones){
  const inRange = (pos, range) => pos >= range[0] && pos <= range[1];

  // HYP (ascenso/playoff/descenso)
  if (zones.promote && inRange(position, zones.promote)) return "zone-promote";
  if (zones.playoff && inRange(position, zones.playoff)) return "zone-playoff";

  // Ligas tipo Champions/Europa/Conference (PD, PL, etc.)
  if (zones.champions && inRange(position, zones.champions)) return "zone-cl";
  if (zones.europa && inRange(position, zones.europa)) return "zone-el";
  if (zones.conference && inRange(position, zones.conference)) return "zone-ecl";

  // Descenso (común)
  if (zones.relegation) {
    if (Array.isArray(zones.relegation) && inRange(position, zones.relegation)) return "zone-rel";
    if (zones.relegation === "bottom3" && position > totalTeams - 3) return "zone-rel";
  }

  return "";
}

function getBadgeForRow(position, totalTeams, zones, compCode){
  // Podio
  if (position === 1) return "🥇";
  if (position === 2) return "🥈";
  if (position === 3) return "🥉";

  // HYP: ascenso directo
  if (compCode === "HYP" && zones?.promote && position >= zones.promote[0] && position <= zones.promote[1]) {
    return "⬆️";
  }

  // Descenso (según zonas)
  const inRange = (pos, range) => pos >= range[0] && pos <= range[1];
  if (zones?.relegation) {
    if (Array.isArray(zones.relegation) && inRange(position, zones.relegation)) return "🔻";
    if (zones.relegation === "bottom3" && position > totalTeams - 3) return "🔻";
  }

  // HYP: descenso
  if (compCode === "HYP" && zones?.relegation && Array.isArray(zones.relegation) && inRange(position, zones.relegation)) {
    return "🔻";
  }

  return "";
}

function renderStandingsLegend(code){
  const legend = el("#standingsLegend");
  if (!legend) return;

  // Leyenda especial para HYP
  if (code === "HYP") {
    legend.innerHTML = `
      <span class="legend__item">
        <span class="legend__dot promote"></span>
        Ascenso (1–2)
      </span>
      <span class="legend__item">
        <span class="legend__dot playoff"></span>
        Playoff (3–6)
      </span>
      <span class="legend__item">
        <span class="legend__dot releg"></span>
        Descenso (19–22)
      </span>
    `;
    return;
  }

  // Leyenda normal (PD/PL)
  legend.innerHTML = `
    <span class="legend__item">
      <span class="legend__dot cl"></span>
      Champions
    </span>
    <span class="legend__item">
      <span class="legend__dot el"></span>
      Europa League
    </span>
    <span class="legend__item">
      <span class="legend__dot ecl"></span>
      Conference
    </span>
    <span class="legend__item">
      <span class="legend__dot rel"></span>
      Descenso
    </span>
  `;
}

function renderStandings() {
  if (!exists("#standingsTable") || !exists("#standingsMeta")) return;

  const tbody = el("#standingsTable tbody");
  const meta = el("#standingsMeta");

  const comp = state.filters.competition || "PD";
  const zones = getCompetitionZones(comp);
  const total = state.standings.length;

  meta.textContent = `${total} equipos`;

  renderStandingsLegend(comp);

  tbody.innerHTML = state.standings
    .map((r) => {
      const pos = Number(r.position);
      const zoneCls = rowZoneClass(pos, total, zones);
      const badge = getBadgeForRow(pos, total, zones, comp);

      return `
        <tr class="${zoneCls}">
          <td class="pos">${badge ? `${badge} ` : ""}${r.position}</td>
          <td><b>${r.team}</b></td>
          <td><b>${r.points}</b></td>
          <td>${r.played}</td>
          <td>${r.won}</td>
          <td>${r.draw}</td>
          <td>${r.lost}</td>
          <td>${r.gf}</td>
          <td>${r.ga}</td>
          <td>${r.gd}</td>
          <td>
            <span class="form">
              ${(r.form || "-----").split("").map(bubble).join("")}
            </span>
          </td>
        </tr>
      `;
    })
    .join("");
}

function safeNum(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function getStandingsTeamNames() {
  return (state.standings || []).map(r => r.team).filter(Boolean);
}

function fillTeamComparatorSelects() {
  if (!exists("#teamASelect") || !exists("#teamBSelect")) return;

  const names = getStandingsTeamNames();
  const a = el("#teamASelect");
  const b = el("#teamBSelect");

  a.innerHTML = names.map(t => `<option value="${t}">${t}</option>`).join("");
  b.innerHTML = names.map(t => `<option value="${t}">${t}</option>`).join("");

  // Defaults: primero vs segundo (si existe)
  if (names.length) a.value = names[0];
  if (names.length > 1) b.value = names[1];
}

function updateCompareToggleTitle() {
  if (!exists("#compareToggle") || !exists("#teamASelect") || !exists("#teamBSelect")) return;

  const toggle = el("#compareToggle");
  const icon = exists("#compareToggleIcon") ? el("#compareToggleIcon") : null;

  const teamA = el("#teamASelect").value;
  const teamB = el("#teamBSelect").value;

  const isOpen = toggle.getAttribute("aria-expanded") === "true";

  // Si está cerrado → mostrar equipos
  if (!isOpen && teamA && teamB) {
    toggle.innerHTML = `
      <span>Comparador: <b>${teamA}</b> vs <b>${teamB}</b></span>
      <span id="compareToggleIcon">＋</span>
    `;
  } else {
    toggle.innerHTML = `
      <span>Comparador de equipos</span>
      <span id="compareToggleIcon">${isOpen ? "－" : "＋"}</span>
    `;
  }
}

function getTeamRow(teamName) {
  const t = (teamName || "").toLowerCase();
  return (state.standings || []).find(r => (r.team || "").toLowerCase() === t);
}

function compareTeams(teamA, teamB) {
  const A = getTeamRow(teamA);
  const B = getTeamRow(teamB);
  return { A, B };
}

function metricWinner(a, b) {
  // devuelve "A" si a>b, "B" si b>a, "" si empate
  if (a > b) return "A";
  if (b > a) return "B";
  return "";
}

function compareRow(label, aVal, bVal, higherIsBetter = true) {
  const a = safeNum(aVal);
  const b = safeNum(bVal);
  const w = higherIsBetter ? metricWinner(a, b) : metricWinner(b, a);

  const aStrong = w === "A" ? `style="color:var(--text); font-weight:800;"` : `style="color:var(--muted)"`
  const bStrong = w === "B" ? `style="color:var(--text); font-weight:800;"` : `style="color:var(--muted)"`

  return `
    <div style="display:grid; grid-template-columns: 1fr 160px 1fr; gap:10px; align-items:center; padding:10px; border:1px solid var(--line); border-radius:14px; background: rgba(255,255,255,.03);">
      <div ${aStrong}>${a}</div>
      <div style="text-align:center; color:var(--muted); font-size:12px;">${label}</div>
      <div ${bStrong} style="text-align:right">${b}</div>
    </div>
  `;
}

function renderCompareResult(teamA, teamB) {
  if (!exists("#compareResult")) return;

  const box = el("#compareResult");
  const { A, B } = compareTeams(teamA, teamB);

  if (!A || !B) {
    box.innerHTML = `<div class="hint">Selecciona dos equipos válidos.</div>`;
    return;
  }

  const header = `
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-bottom:10px;">
      <div>
        <b>${A.team}</b> <span style="color:var(--muted)">(#${A.position})</span>
        <span style="color:var(--muted)">vs</span>
        <b>${B.team}</b> <span style="color:var(--muted)">(#${B.position})</span>
      </div>
      <span class="chip">PTS: ${A.points} - ${B.points}</span>
    </div>
  `;

  // Métricas básicas
  const rows = [
    compareRow("Puntos", A.points, B.points, true),
    compareRow("PJ", A.played, B.played, true),
    compareRow("Victorias", A.won, B.won, true),
    compareRow("Empates", A.draw, B.draw, true),
    compareRow("Derrotas (menos mejor)", A.lost, B.lost, false),
    compareRow("Goles a favor", A.gf, B.gf, true),
    compareRow("Goles en contra (menos mejor)", A.ga, B.ga, false),
    compareRow("Diferencia", A.gd, B.gd, true),
  ].join(`<div style="height:10px"></div>`);

  box.innerHTML = `
    <div class="newsItem" style="cursor:default;">
      ${header}
      <div style="display:grid; gap:10px;">
        ${rows}
      </div>
    </div>
  `;
}

function bindComparator() {
  if (!exists("#compareToggle") || !exists("#comparePanel")) return;

  const toggle = el("#compareToggle");
  const panel = el("#comparePanel");

  const setOpen = (isOpen) => {
    panel.style.display = isOpen ? "block" : "none";
    toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");

    // Render si se abre
    if (isOpen && exists("#teamASelect") && exists("#teamBSelect")) {
      renderCompareResult(el("#teamASelect").value, el("#teamBSelect").value);
    }

    updateCompareToggleTitle();
  };

  // Estado inicial cerrado
  setOpen(false);

  toggle.onclick = () => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    setOpen(!isOpen);
  };

  // Swap
  if (exists("#btnCompareSwap")) {
    el("#btnCompareSwap").onclick = () => {
      const a = el("#teamASelect");
      const b = el("#teamBSelect");
      const tmp = a.value;
      a.value = b.value;
      b.value = tmp;

      renderCompareResult(a.value, b.value);
      updateCompareToggleTitle();
    };
  }

  // Cambio automático
  if (exists("#teamASelect") && exists("#teamBSelect")) {
    el("#teamASelect").onchange = () => {
      if (toggle.getAttribute("aria-expanded") === "true") {
        renderCompareResult(el("#teamASelect").value, el("#teamBSelect").value);
      }
      updateCompareToggleTitle();
    };

    el("#teamBSelect").onchange = () => {
      if (toggle.getAttribute("aria-expanded") === "true") {
        renderCompareResult(el("#teamASelect").value, el("#teamBSelect").value);
      }
      updateCompareToggleTitle();
    };
  }
}

function euZoneClass(pos, zones){
  const inRange = (p, r) => p >= r[0] && p <= r[1];
  if (zones?.top8 && inRange(pos, zones.top8)) return "zone-cl";     // verde
  if (zones?.playoff && inRange(pos, zones.playoff)) return "zone-ecl"; // amarillo
  return "";
}

function renderEuropeanLegend(euKey){
  const legend = el("#euLegend");
  if (!legend) return;

  legend.innerHTML = `
    <span class="legend__item">
      <span class="legend__dot cl"></span>
      Top 8: pasan directos
    </span>
    <span class="legend__item">
      <span class="legend__dot ecl"></span>
      9–24: playoff
    </span>
  `;
}

function renderEuropean(){
  if (!exists("#euStandingsTable") || !exists("#euPlayoffs")) return;

  const meta = el("#euMeta");
  const tbody = el("#euStandingsTable tbody");
  const playoffsWrap = el("#euPlayoffs");

  const key = state.euKey || "UCL";
  const comp = state.european[key];

  if (!comp){
    meta.textContent = "Sin datos";
    tbody.innerHTML = `<tr><td colspan="10">No hay datos para ${key}</td></tr>`;
    playoffsWrap.innerHTML = `<div class="hint">No hay playoffs cargados.</div>`;
    return;
  }

  meta.textContent = comp.name || key;

  const zones = comp.zones || { top8:[1,8], playoff:[9,24] };
  renderEuropeanLegend(key);

  const rows = (comp.standings || []).slice().sort((a,b)=> (a.position||0)-(b.position||0));

  tbody.innerHTML = rows.map(r => {
    const cls = euZoneClass(Number(r.position), zones);
    return `
      <tr class="${cls}">
        <td class="pos">${r.position ?? "-"}</td>
        <td><b>${r.team ?? "-"}</b></td>
        <td><b>${r.points ?? "-"}</b></td>
        <td>${r.played ?? "-"}</td>
        <td>${r.won ?? "-"}</td>
        <td>${r.draw ?? "-"}</td>
        <td>${r.lost ?? "-"}</td>
        <td>${r.gf ?? "-"}</td>
        <td>${r.ga ?? "-"}</td>
        <td>${r.gd ?? "-"}</td>
      </tr>
    `;
  }).join("");

  const rounds = comp.playoffs || [];
  if (!rounds.length){
    playoffsWrap.innerHTML = `<div class="hint">No hay playoffs cargados para esta competición.</div>`;
    return;
  }

  playoffsWrap.innerHTML = rounds.map((round, ri) => `
    <div class="roundCard">
      <h3>${round.round || `Ronda ${ri+1}`}</h3>
      ${(round.ties || []).map((t, ti) => `
        <div class="tie" data-eu-tie="${key}|${ri}|${ti}">
          <div>
            <b>${t.home || "—"} vs ${t.away || "—"}</b><br/>
            <span>${t.note || "Eliminatoria"}</span>
          </div>
          <div style="text-align:right">
            <b>${t.score || "—"}</b>
          </div>
        </div>
      `).join("")}
    </div>
  `).join("");

  // Click en una eliminatoria -> modal
  playoffsWrap.onclick = (e) => {
    const card = e.target.closest("[data-eu-tie]");
    if (!card) return;

    const [k, rIndex, tIndex] = card.dataset.euTie.split("|");
    const c = state.european[k];
    const r = c?.playoffs?.[Number(rIndex)];
    const t = r?.ties?.[Number(tIndex)];
    if (!t) return;

    openModal(
      `${c.name} · ${r.round}`,
      `
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="chip">${k}</span>
          <span class="chip">${r.round}</span>
        </div>
        <p style="margin:0 0 10px; color:var(--muted); line-height:1.7;">
          <b>${t.home}</b> vs <b>${t.away}</b>
        </p>
        <p style="margin:0; color:var(--muted); line-height:1.7;">
          Resultado: <b style="color:var(--text)">${t.score || "—"}</b>
        </p>
      `
    );
  };
}

function renderNews() {
  if (!exists("#newsList")) return;

  const list = el("#newsList");

  if (!state.news.length) {
    list.innerHTML = `<div class="hint">No hay noticias por ahora.</div>`;
    return;
  }

  list.innerHTML = state.news
    .map(
      (n, i) => `
      <article class="newsItem" data-news="${i}" tabindex="0">
        <div class="newsItem__kicker">${n.category} · ${n.date}</div>
        <h3>${n.title}</h3>
        <p>${n.summary}</p>
      </article>
    `
    )
    .join("");

  // Delegación (click)
  list.onclick = (e) => {
    const card = e.target.closest("[data-news]");
    if (!card) return;

    const n = state.news[Number(card.dataset.news)];
    if (!n) return;

    const bodyText = n.body || n.summary || "";
    openModal(
      n.title,
      `
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="chip">${n.category}</span>
          <span class="chip">${n.date}</span>
        </div>
        <p style="margin:0; color:var(--muted); line-height:1.7;">${bodyText}</p>
      `
    );
  };

  // Delegación (teclado)
  list.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-news]");
    if (!card) return;
    e.preventDefault();
    card.click();
  };
}

function openModal(title, html) {
  const modal = el("#modal");
  if (!modal) return;

  if (exists("#modalTitle")) el("#modalTitle").textContent = title || "Detalle";
  if (exists("#modalBody")) el("#modalBody").innerHTML = html || "";

  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
}

// Modal: ya no se usa, pero lo dejamos sin romper nada
function closeModal() {
  const modal = el("#modal");
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
}

async function loadAll() {
  const data = await loadLocalData();

  state.competitions = data.competitions || [];
  state.featured = data.featured || [];
  state.news = data.news || [];
  state.matches = data.matches || [];
  state.standingsByCompetition = data.standings || {};
  state.european = data.european || {};

  // default competition
  if (!state.filters.competition) {
    state.filters.competition = state.competitions[0]?.code || "PD";
  }

  // standings por competición seleccionada
  state.standings = state.standingsByCompetition[state.filters.competition] || [];

  renderCompetitions();
  renderFeatured();
  renderMatches();
  renderStandings();

  fillTeamComparatorSelects();
  bindComparator();
  updateCompareToggleTitle();
  
  renderEuropean();
  renderNews();
}

function bindUI() {
  // Año (seguro)
  if (exists("#year")) {
    el("#year").textContent = new Date().getFullYear();
  }

  // Solo tiene sentido si usas navegación por hash (#partidos, etc.)
  // En tu versión con index.html + clasificacion.html normalmente NO hace falta,
  // pero lo dejamos sin romper nada.
  if (els(".nav__link").some(a => (a.getAttribute("href") || "").startsWith("#"))) {
    window.addEventListener("hashchange", setActiveNavFromHash);
    setActiveNavFromHash();
  }

  // Botón aplicar (seguro)
  if (exists("#btnApply")) {
    el("#btnApply").onclick = () => {
      state.filters.competition = exists("#competitionSelect")
        ? el("#competitionSelect").value
        : state.filters.competition;

      state.filters.team = exists("#teamInput") ? el("#teamInput").value : "";
      state.filters.matchday = exists("#matchdayInput") ? el("#matchdayInput").value : "";

      state.standings = state.standingsByCompetition[state.filters.competition] || [];
      fillTeamComparatorSelects();

      renderMatches();
      renderStandings();
    };
  }

  // Botón reset (seguro)
  if (exists("#btnReset")) {
    el("#btnReset").onclick = () => {
      state.filters = {
        competition: state.competitions[0]?.code || "PD",
        team: "",
        matchday: "",
      };

      if (exists("#competitionSelect")) el("#competitionSelect").value = state.filters.competition;
      if (exists("#teamInput")) el("#teamInput").value = "";
      if (exists("#matchdayInput")) el("#matchdayInput").value = "";

      state.standings = state.standingsByCompetition[state.filters.competition] || [];
      fillTeamComparatorSelects();

      renderMatches();
      renderStandings();
    };
  }

  // Featured prev/next (seguro)
  if (exists("#featuredPrev")) {
    el("#featuredPrev").onclick = () => {
      if (!state.featured.length) return;
      state.featuredIndex =
        (state.featuredIndex - 1 + state.featured.length) % state.featured.length;
      renderFeatured();
    };
  }

  if (exists("#featuredNext")) {
    el("#featuredNext").onclick = () => {
      if (!state.featured.length) return;
      state.featuredIndex = (state.featuredIndex + 1) % state.featured.length;
      renderFeatured();
    };
  }

  // Modal close (seguro)
  if (exists("#modal")) {
    el("#modal").addEventListener("click", (e) => {
      if (e.target && e.target.dataset && e.target.dataset.close) closeModal();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });
  }

  // Theme (seguro)
  if (exists("#btnTheme")) {
    el("#btnTheme").onclick = () => {
      const root = document.documentElement;
      const next = root.getAttribute("data-theme") === "light" ? "" : "light";
      if (next) root.setAttribute("data-theme", next);
      else root.removeAttribute("data-theme");
      localStorage.setItem("theme", next || "dark");
    };
  }

  // Europeas
  if (exists("#euCompetitionSelect")) {
    // default
    state.euKey = el("#euCompetitionSelect").value || "UCL";

    if (exists("#btnEuApply")) {
      el("#btnEuApply").onclick = () => {
        state.euKey = el("#euCompetitionSelect").value || "UCL";
        renderEuropean();
      };
    }
  }

  // Aplica tema guardado (esto puede ir siempre)
  const saved = localStorage.getItem("theme");
  if (saved === "light") document.documentElement.setAttribute("data-theme", "light");
}

bindUI();
loadAll().catch((err) => {
  console.error(err);
  alert("No se pudo cargar data.json. Asegúrate de abrir la web con un servidor local.");
});
/* Données : index.js remplit window.VGC_EXPORTS ; utilitaires dans common.js. */
const state = { A: [], B: [], leadOnly: false };
const LEGAL = window.VGC_LEGAL || [];
const sortFr = (arr) => [...new Set(arr)].sort((x, y) => disp(x).localeCompare(disp(y), LANG));
let games = [], POOL = [];
// replays publics (index.js) + replays gardés sur cet ordinateur (navigateur)
function buildGames() {
  const pub = (window.VGC_EXPORTS || []).flatMap(normalize);
  const loc = localExports().flatMap((e) => normalize(e).map((g) => ({ ...g, local: true, localId: e._localId })));
  games = [...pub, ...loc].map((g, i) => ({ ...g, i }));
  POOL = sortFr([...LEGAL, ...games.flatMap((g) => ["me", "opp"].flatMap((s) => [...g.sel[s].lead, ...g.sel[s].back])).map(base)]);
}
buildGames();

/* ---------- plan tour par tour ---------- */
function actionText(a) {
  if (a.kind !== "switch" && !a.move) return null;
  let s = a.kind === "switch"
    ? `${a.mon} ⇄ ${a.target}`
    : `${a.mon}${a.kind === "mega" ? ` (${t("mega")})` : ""} : ${a.move}${a.target ? " → " + a.target : ""}`;
  if (a.pivot) s += ` (${t("pivot", { x: a.pivot })})`;
  for (const [tg, v] of Object.entries(a.outcome?.targets || {})) {
    const bits = [...(v.effects || []), v.crit ? "crit" : "", v.hp === 0 ? t("ko") : v.hp != null ? v.hp + " %" : ""].filter(Boolean);
    if (bits.length) s += ` [${tg} : ${bits.join(", ")}]`;
  }
  return s;
}

function turnEl(node, turn, who) {
  const col = (side, label) => {
    const c = el("div", { class: "col " + side }, el("h4", {}, label));
    for (const a of (node.actions || []).filter((x) => x.side === side)) {
      const txt = actionText(a);
      if (txt) c.append(el("p", {}, txt));
    }
    return c;
  };
  const hasT = node.start != null && who.jump;
  const tn = hasT
    ? el("button", { type: "button", class: "tn tcbtn", title: t("see_turn") }, "T" + turn, el("small", {}, fmt(Math.floor(node.start))))
    : el("span", { class: "tn" }, "T" + turn);
  if (hasT) tn.onclick = () => who.jump(Math.floor(node.start), "T" + turn);
  const box = el("div", { class: "turn" }, tn, col("me", who.me), col("opp", who.opp));
  const extra = [node.title, node.note].filter(Boolean).join(" — ");
  if (extra) box.append(el("p", { class: "tnote" }, extra));
  return box;
}

function chain(node, turn, who) {
  const box = el("div", { class: "chain" });
  for (let cur = node; cur; turn++) {
    box.append(turnEl(cur, turn, who));
    const kids = cur.children || [];
    if (kids.length > 1) {
      kids.forEach((k, i) =>
        box.append(el("div", { class: "branch" }, el("p", { class: "bl" }, t("variant", { n: i + 1 })), chain(k, turn + 1, who))));
      break;
    }
    cur = kids[0];
  }
  return box;
}

/* ---------- cartes de résultat ---------- */
const hitOf = (n) => { const b = base(n); return state.A.includes(b) ? "hitA" : state.B.includes(b) ? "hitB" : ""; };

function teamRow(g, side) {
  const row = el("div", { class: "team" });
  for (const n of [...g.sel[side].lead, ...g.sel[side].back]) {
    row.append(icon(n, [g.sel[side].lead.includes(n) ? "lead" : "", hitOf(n)].join(" ").trim()));
  }
  return row;
}

function thumb(g) {
  const v = videoRef(g.vod);
  if (!v) return null;          // pas de vidéo : pas de vignette (carte compacte)
  const b = el("button", { type: "button", class: "thumb" + (v.kind === "twitch" ? " tw" : ""), "aria-label": t("watch_vod") },
    v.kind === "youtube"
      ? el("img", { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: "", loading: "lazy" })
      : el("span", { class: "twlabel" }, "Twitch"),          // Twitch n'a pas de vignette publique par identifiant
    el("span", { class: "play" }, "▶"));
  if (startOf(g.vod)) b.append(el("span", { class: "tc" }, timecode(g.vod)));
  b.onclick = () => openViewer(g);
  return b;
}

// JSON de CETTE game : le JSON d'origine du parseur, ou l'export vgcplanner réduit à la game
function gameJson(g) {
  if (g.src.kind === "replay") { const { _localId, ...rest } = g.src.raw; return rest; }
  const { data, team, plan, tab } = g.src;
  return {
    format: data.format || "vgc-gameplan-planner", version: data.version || 2, regulation: data.regulation || "",
    teams: [{ ...team, plans: [{ ...plan, tabs: [tab] }] }],
  };
}
async function copyJson(g, btn) {
  const ok = await copyText(JSON.stringify(gameJson(g), null, 2));
  btn.textContent = ok ? t("copied") : t("copy_fail");
  setTimeout(() => { btn.textContent = t("copy_json"); }, 1600);
}

function deleteLocal(g) {
  const n = games.filter((x) => x.local && x.localId === g.localId).length;
  if (!confirm(n > 1 ? t("confirm_delete_n", { n: n - 1 }) : t("confirm_delete"))) return;
  saveLocal(localExports().filter((e) => e._localId !== g.localId));
  buildGames();
  refresh();
}

function card(g) {
  const watch = videoRef(g.vod)
    ? el("button", { type: "button", class: "btn primary" }, startOf(g.vod) ? t("watch_at", { t: timecode(g.vod) }) : t("watch"))
    : el("span", { class: "novod" }, t("no_vod"));
  if (videoRef(g.vod)) watch.onclick = () => openViewer(g);
  const copy = el("button", { type: "button", class: "btn ghost small" }, t("copy_json"));
  copy.onclick = () => copyJson(g, copy);

  const players = el("p", { class: "players" }, `${g.me} vs ${g.opponent}` + (g.archetype ? ` · ${g.archetype}` : ""));
  if (g.local) players.append(el("span", { class: "tag-local", title: t("local_title") }, t("local_badge")));
  const body = el("div", { class: "body" },
    players,
    el("p", { class: "meta" }, [g.channel, g.event, g.round, g.name, g.date].filter(Boolean).join(" · ")),
    el("div", { class: "teams" }, teamRow(g, "me"), teamRow(g, "opp")));
  if (g.winner) body.append(el("p", { class: "winner" }, t("winner", { name: g.winner })));

  const th = thumb(g);
  const c = el("article", { class: "card" + (th ? "" : " nov") }, ...(th ? [th] : []), body, el("div", { class: "act" }, watch, copy,
      ...(g.local ? [el("button", { type: "button", class: "btn ghost small" }, t("delete_local"))] : [])));
  if (g.local) c.querySelector(".act").lastChild.onclick = () => deleteLocal(g);

  if (g.flow.length) {
    const plan = el("details", { class: "plan" }, el("summary", {}, t("plan")));
    plan.addEventListener("toggle", () => {
      if (!plan.open || plan.dataset.done) return;
      plan.dataset.done = "1";
      const who = { me: g.me, opp: g.opponent, jump: videoRef(g.vod) ? (sec, label) => jumpTo(g, sec, label) : null };
      g.flow.forEach((n) => plan.append(chain(n, 1, who)));
      plan.append(el("details", { class: "sets" }, el("summary", {}, t("sets")),
        el("pre", {}, `${g.me}\n\n` + g.myPaste), el("pre", {}, `${g.opponent}\n\n` + g.oppPaste)));
    });
    c.append(plan);
  }
  return c;
}

/* ---------- lecteur intégré (un bouton par game du même match) ---------- */
function embedUrl(url) {
  const v = videoRef(url), t = startOf(url);
  if (v.kind === "twitch") return `https://player.twitch.tv/?video=v${v.id}&parent=${encodeURIComponent(location.hostname)}&time=${hms(t)}&autoplay=true`;
  return `https://www.youtube-nocookie.com/embed/${v.id}?start=${t}&autoplay=1&rel=0`;
}
function loadVideo(g) {
  $("viewer-title").textContent = `${g.me} vs ${g.opponent} · ${g.name}`;
  $("viewer-frame").src = embedUrl(g.vod);
  $("viewer-yt").href = g.vod;
  $("viewer-yt").textContent = videoRef(g.vod).kind === "twitch" ? t("open_tw") : t("open_yt");
  const list = games.filter((x) => x.matchKey === g.matchKey && videoRef(x.vod));
  if (g.matchVod && startOf(g.matchVod)) list.unshift({ ...g, name: t("match_start"), vod: g.matchVod, isMatch: true });
  $("viewer-games").replaceChildren(...(list.length > 1 ? list.map((x) => {
    const on = x.isMatch ? g.isMatch : x === g;
    const b = el("button", { type: "button", class: "chip" + (on ? " on" : "") },
      x.name + (startOf(x.vod) ? " · " + timecode(x.vod) : ""));
    b.onclick = () => loadVideo(x.isMatch ? { ...x } : x);
    return b;
  }) : []));
}
function jumpTo(g, sec, label) {
  loadVideo({ ...g, vod: withT(g.vod, sec), name: `${g.name} · ${label}` });
  $("viewer").hidden = false;
}
function openViewer(g) { loadVideo(g); $("viewer").hidden = false; }
function closeViewer() { $("viewer").hidden = true; $("viewer-frame").src = "about:blank"; }
$("viewer-close").onclick = closeViewer;
$("viewer").addEventListener("click", (e) => { if (e.target === $("viewer")) closeViewer(); });

/* ---------- recherche : les Pokémon d'un filtre sont dans le même camp, les deux filtres dans des camps OPPOSÉS ---------- */
function matches(g) {
  const { A, B } = state;
  if (!A.length && !B.length) return false;
  const pool = (s) => (state.leadOnly ? g.sel[s].lead : [...g.sel[s].lead, ...g.sel[s].back]).map(base);
  const me = pool("me"), opp = pool("opp");
  const has = (arr, want) => want.every((w) => arr.includes(w));
  if (A.length && B.length) return (has(me, A) && has(opp, B)) || (has(opp, A) && has(me, B));
  const only = A.length ? A : B;      // un seul filtre : le Pokémon peut être dans n'importe quel camp
  return has(me, only) || has(opp, only);
}

const PAGE = 40;
let shown = PAGE;
function renderResults() {
  const active = state.A.length > 0 || state.B.length > 0;
  $("stage").dataset.state = active ? "active" : "idle";
  $("results").hidden = !active;
  if (!active) { $("list").replaceChildren(); return; }
  const out = games.filter(matches).sort((a, b) => b.date.localeCompare(a.date) || a.i - b.i);
  $("list").replaceChildren(...out.slice(0, shown).map(card));
  $("noresult").hidden = out.length > 0;
  $("count").textContent = out.length ? tp("replays", out.length) : "";
  $("more").hidden = out.length <= shown;
  $("more").textContent = t("more", { n: out.length - shown });
  return out.length;
}
$("more").onclick = () => { shown += PAGE; renderResults(); };

/* ---------- les deux Pokéballs ---------- */
function drawTokens(side) {
  $("tokens-" + side).replaceChildren(...state[side].map((n) => {
    const b = el("button", { type: "button", class: "token", title: t("remove", { name: disp(n) }), "aria-label": t("remove", { name: disp(n) }) }, icon(n), el("span", {}, disp(n)));
    b.onclick = () => toggle(side, n);
    return b;
  }));
  const k = state[side].length;
  $("cap-" + side).textContent = k ? t("pick_n", { n: k }) : t("pick_none");
  $("ball-" + side).dataset.active = String(k > 0);
}

/* ---------- panneau de choix (s'ouvre du côté de la Pokéball) ---------- */
let openSide = null, lastFocus = null;
function candidates() {
  const q = norm($("sheet-q").value);
  if (!q) return POOL;
  const list = POOL.filter((n) => matchName(n, q));
  const exact = list.find((n) => matchName(n, q, true));
  return exact ? [exact, ...list.filter((n) => n !== exact)] : list;
}
function drawSheet() {
  const side = openSide;
  $("sheet-grid").replaceChildren(...(candidates().map((n) => {
    const on = state[side].includes(n);
    const b = el("button", { type: "button", class: "tile" + (on ? " on" : ""), "aria-pressed": String(on), title: n }, icon(n), el("span", {}, disp(n)));
    b.onclick = () => toggle(side, n);
    return b;
  })));
  if (!$("sheet-grid").children.length) $("sheet-grid").append(el("p", { class: "none" }, t("no_pokemon")));
  $("sheet-sel").replaceChildren(...state[side].map((n) => {
    const c = el("button", { type: "button", class: "chip on", "aria-label": t("remove", { name: disp(n) }) }, disp(n) + " ✕");
    c.onclick = () => toggle(side, n);
    return c;
  }));
  const any = state.A.length || state.B.length;
  const n = any ? games.filter(matches).length : 0;
  $("sheet-done").textContent = !any ? t("done") : n ? tp("see", n) : t("noresult");
  $("sheet-title").textContent = t(side === "A" ? "sheet_left" : "sheet_right");
}
function openSheet(side) {
  openSide = side;
  lastFocus = document.activeElement;
  $("sheet").dataset.side = side;
  $("sheet-q").value = "";
  $("leadOnly").checked = state.leadOnly;
  $("sheet").hidden = false;
  document.body.classList.add("lock");
  drawSheet();
  $("sheet-q").focus();
}
function closeSheet() {
  $("sheet").hidden = true;
  document.body.classList.remove("lock");
  openSide = null;
  if (lastFocus) lastFocus.focus();
}

function toggle(side, n) {
  state[side] = state[side].includes(n) ? state[side].filter((x) => x !== n) : [...state[side], n];
  refresh();
}
function refresh() {
  shown = PAGE;
  drawTokens("A"); drawTokens("B");
  renderResults();
  $("home").hidden = !(state.A.length || state.B.length);
  if (openSide) drawSheet();
}

for (const side of ["A", "B"]) $("ball-" + side).onclick = () => openSheet(side);
$("home").onclick = () => {          // retour à l'accueil : plus aucun filtre
  state.A = []; state.B = []; state.leadOnly = false;
  refresh();
  window.scrollTo({ top: 0 });
};
$("scrim").onclick = closeSheet;
$("sheet-close").onclick = closeSheet;
$("sheet-done").onclick = closeSheet;
$("sheet-clear").onclick = () => { state[openSide] = []; refresh(); };
$("sheet-q").addEventListener("input", drawSheet);
$("sheet-q").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const first = candidates()[0];
  if (first && !state[openSide].includes(first)) { $("sheet-q").value = ""; toggle(openSide, first); }
});
$("leadOnly").addEventListener("change", () => { state.leadOnly = $("leadOnly").checked; refresh(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("viewer").hidden) closeViewer(); else if (openSide) closeSheet();
});
langHooks.push(() => {
  buildGames();      // renomme aussi les games sans nom (« Replay ») et retrie la liste des Pokémon dans la nouvelle langue
  refresh();
});
initLang();
refresh();

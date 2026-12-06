/* Page "Ajouter" : enregistre les games dans index.js via l'API GitHub (pas de commande). */
const sel = { me: { lead: [], back: [] }, opp: { lead: [], back: [] } };
const POOL = [...(window.VGC_LEGAL || Object.keys(names))].sort((x, y) => disp(x).localeCompare(disp(y), "fr"));
let player = null, videoId = "";

/* ---------- réglages GitHub ---------- */
function showCfg() {
  const c = cfg();
  $("gh-repo").value = c.repo || "DioXy8/banquePKMN";
  $("gh-branch").value = c.branch || "main";
  $("gh-token").value = c.token || "";
  $("gh-state").textContent = c.repo && c.token ? "· connecté à " + c.repo : "· à renseigner une fois";
  $("gh-box").open = !(c.repo && c.token);
}
$("gh-save").onclick = () => {
  localStorage.setItem("vgc-gh", JSON.stringify({
    repo: $("gh-repo").value.trim(), branch: $("gh-branch").value.trim() || "main", token: $("gh-token").value.trim(),
  }));
  // les options du gagnant portent le nom des joueurs
function winnerNames() {
  $("res").options[1].textContent = $("pa").value.trim() || "Joueur (mon côté)";
  $("res").options[2].textContent = $("pb").value.trim() || "Adversaire";
}
$("pa").addEventListener("input", winnerNames);
$("pb").addEventListener("input", winnerNames);
winnerNames();
showCfg();
  status("Réglages enregistrés.", true);
};

function status(msg, ok) {
  const s = $("status");
  s.textContent = msg;
  s.className = "status " + (ok === true ? "good" : ok === false ? "bad" : "");
}

/* ---------- vidéo YouTube ---------- */
function makePlayer() {
  if (player) { player.loadVideoById(videoId); return; }
  player = new YT.Player("player", { videoId, width: "100%", height: "100%" });
}
$("yt-load").onclick = () => {
  videoId = parseId($("yt-url").value);
  if (!videoId) return status("Lien YouTube non reconnu.", false);
  $("player-box").hidden = false;
  status("");
  if (window.YT && YT.Player) return makePlayer();
  window.onYouTubeIframeAPIReady = makePlayer;
  document.head.append(el("script", { src: "https://www.youtube.com/iframe_api" }));
};
$("grab").onclick = () => {
  if (!player || !player.getCurrentTime) return status("Charge d'abord la vidéo (depuis le site en ligne, pas en double-clic).", false);
  const t = Math.floor(player.getCurrentTime());
  $("time").value = fmt(t);
};

/* ---------- choix des Pokémon : lead -> derrière -> retiré ---------- */
const stateOf = (side, n) => (sel[side].lead.includes(n) ? "lead" : sel[side].back.includes(n) ? "back" : "");
function cycle(side, n) {
  const s = sel[side];
  if (s.lead.includes(n)) { s.lead = s.lead.filter((x) => x !== n); s.back.push(n); }
  else if (s.back.includes(n)) s.back = s.back.filter((x) => x !== n);
  else if (s.lead.length < 2) s.lead.push(n);
  else s.back.push(n);
  draw(side);
}
function candidates(side) {
  const q = norm($(side + "-q").value);
  if (!q) return POOL;
  const list = POOL.filter((n) => norm(n).includes(q) || norm(disp(n)).includes(q));
  const exact = list.find((n) => norm(n) === q || norm(disp(n)) === q);
  return exact ? [exact, ...list.filter((n) => n !== exact)] : list;
}
function draw(side) {
  const tiles = candidates(side).map((n) => {
    const st = stateOf(side, n);
    const b = el("button", { type: "button", class: "tile " + st, title: n }, icon(n), el("span", {}, disp(n)));
    b.onclick = () => cycle(side, n);
    return b;
  });
  $(side + "-grid").replaceChildren(...(tiles.length ? tiles : [el("p", { class: "none" }, "Aucun Pokémon de ce nom")]));
  for (const k of ["lead", "back"]) {
    const row = $(`${side}-${k}`);
    row.replaceChildren(k === "lead" ? "Leads : " : "Derrière : ", ...sel[side][k].map((n) => {
      const c = el("button", { type: "button", class: "chip " + (k === "lead" ? "lead" : ""), "aria-label": "Retirer " + disp(n) }, disp(n) + " ×");
      c.onclick = () => { sel[side][k] = sel[side][k].filter((x) => x !== n); draw(side); };
      return c;
    }));
  }
}
for (const side of ["me", "opp"]) {
  const input = $(side + "-q");
  input.addEventListener("input", () => draw(side));
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = candidates(side)[0];
    if (first && !stateOf(side, first)) { cycle(side, first); input.value = ""; draw(side); }
  });
  draw(side);
}

$("save").onclick = async () => {
  const c = cfg();
  if (!c.repo || !c.token) return status("Renseigne d'abord le dépôt et le jeton GitHub (étape 1).", false);
  if (!parseId($("yt-url").value)) return status("Colle le lien YouTube (étape 2).", false);
  const a = $("pa").value.trim(), b = $("pb").value.trim();
  if (!a || !b) return status("Indique les deux joueurs.", false);
  const mine = [...sel.me.lead, ...sel.me.back], theirs = [...sel.opp.lead, ...sel.opp.back];
  if (!mine.length || !theirs.length) return status("Choisis au moins un Pokémon de chaque côté.", false);
  const t = parseTime($("time").value);
  if (t === null || !$("time").value.trim()) return status("Début de la game invalide (ex : 1:02:05).", false);

  const id = parseId($("yt-url").value);
  const vod = `https://www.youtube.com/watch?v=${id}&t=${t}`;
  const ev = $("ev").value.trim(), rd = $("rd").value.trim(), gm = $("gm").value.trim() || "Game 1";
  const entry = {
    name: a, player: a, paste: "", pokemon: [],
    plans: [{
      name: rd ? `${rd} - ${a} vs ${b}` : `${a} vs ${b}`,
      opponent: { name: ev ? `${b} · ${ev}` : b, paste: "" },
      date: $("dt").value, vod,
      tabs: [{ name: gm, result: $("res").value, vod,
        selection: { me: { lead: [...sel.me.lead], back: [...sel.me.back] }, opp: { lead: [...sel.opp.lead], back: [...sel.opp.back] } },
        flow: [] }],
    }],
  };
  $("save").disabled = true;
  status("Enregistrement…");
  try {
    await appendTeams([entry], `${a} vs ${b} (${gm})`);
    status("Ajouté. Visible sur le site dans environ une minute.", true);
    $("done").append(el("li", {}, `${a} vs ${b} · ${gm} · ${fmt(t)}`));
    sel.me = { lead: [], back: [] }; sel.opp = { lead: [], back: [] };
    for (const s of ["me", "opp"]) { $(s + "-q").value = ""; draw(s); }
    $("time").value = "";
    const n = /(\d+)\s*$/.exec(gm);
    $("gm").value = n ? gm.replace(/\d+\s*$/, String(+n[1] + 1)) : gm;
  } catch (e) {
    status(e.message, false);
  } finally {
    $("save").disabled = false;
  }
};

// les options du gagnant portent le nom des joueurs
function winnerNames() {
  $("res").options[1].textContent = $("pa").value.trim() || "Joueur (mon côté)";
  $("res").options[2].textContent = $("pb").value.trim() || "Adversaire";
}
$("pa").addEventListener("input", winnerNames);
$("pb").addEventListener("input", winnerNames);
winnerNames();
showCfg();

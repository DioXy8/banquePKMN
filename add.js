/* Page "Ajouter" : enregistre les games dans data/live.js via l'API GitHub (pas de commande). */
const sel = { me: { lead: [], back: [] }, opp: { lead: [], back: [] } };
const ALL = Object.keys(names).sort((x, y) => disp(x).localeCompare(disp(y), "fr"));
const PATH = "live.js";
let player = null, videoId = "";

/* ---------- réglages GitHub ---------- */
const cfg = () => { try { return JSON.parse(localStorage.getItem("vgc-gh") || "{}"); } catch { return {}; } };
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
  showCfg();
  status("Réglages enregistrés.", true);
};

function status(msg, ok) {
  const s = $("status");
  s.textContent = msg;
  s.className = "status " + (ok === true ? "good" : ok === false ? "bad" : "");
}

/* ---------- vidéo YouTube ---------- */
const parseId = (u) => {
  const m = /(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(u) || /^([A-Za-z0-9_-]{11})$/.exec(u.trim());
  return m ? m[1] : "";
};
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
const fmt = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
};
function parseTime(str) {
  const p = str.trim().split(":").map(Number);
  if (!p.length || p.length > 3 || p.some((x) => !Number.isFinite(x) || x < 0)) return null;
  return p.reduce((a, x) => a * 60 + x, 0);
}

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
  if (!q) return [];
  const list = ALL.filter((n) => norm(n).includes(q) || norm(disp(n)).includes(q));
  const exact = list.find((n) => norm(n) === q || norm(disp(n)) === q);
  return (exact ? [exact, ...list.filter((n) => n !== exact)] : list).slice(0, 24);
}
function draw(side) {
  const tiles = candidates(side).map((n) => {
    const st = stateOf(side, n);
    const b = el("button", { type: "button", class: "tile " + st, title: n }, icon(n), el("span", {}, disp(n)));
    b.onclick = () => cycle(side, n);
    return b;
  });
  $(side + "-grid").replaceChildren(...(tiles.length ? tiles : [el("p", { class: "none" }, $(side + "-q").value ? "Aucun Pokémon de ce nom" : "Tape un nom pour chercher…")]));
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

/* ---------- écriture dans le dépôt GitHub ---------- */
const dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
const enc = (s) => { let bin = ""; new TextEncoder().encode(s).forEach((b) => (bin += String.fromCharCode(b))); return btoa(bin); };
const wrap = (data) => "(window.VGC_EXPORTS = window.VGC_EXPORTS || []).push(" + JSON.stringify(data, null, 1) + ");\n";

function gh(init = {}) {
  const c = cfg();
  const url = `https://api.github.com/repos/${c.repo}/contents/${PATH}` + (init.method === "PUT" ? "" : `?ref=${encodeURIComponent(c.branch || "main")}`);
  return fetch(url, { ...init, headers: { Authorization: `Bearer ${c.token}`, Accept: "application/vnd.github+json" } });
}
async function why(r) {
  if (r.status === 401) return "Jeton refusé (expiré ou mal copié).";
  if (r.status === 403) return "Droits insuffisants : le jeton doit avoir « Contents : Read and write » sur ce dépôt.";
  if (r.status === 404) return "Dépôt ou branche introuvable (vérifie le nom et les droits du jeton).";
  try { return (await r.json()).message || "Erreur GitHub " + r.status; } catch { return "Erreur GitHub " + r.status; }
}
async function append(entry, label) {
  const c = cfg();
  for (let i = 0; i < 2; i++) {
    const r = await gh();
    let data = { format: "vgc-gameplan-planner", version: 2, regulation: "", teams: [] }, sha;
    if (r.ok) {
      const j = await r.json();
      sha = j.sha;
      const m = /push\(([\s\S]*)\);\s*$/.exec(dec(j.content));
      if (!m) throw new Error("live.js illisible.");
      data = JSON.parse(m[1]);
    } else if (r.status !== 404) throw new Error(await why(r));
    data.teams.push(entry);
    const body = { message: "Ajout : " + label, content: enc(wrap(data)), branch: c.branch || "main" };
    if (sha) body.sha = sha;
    const p = await gh({ method: "PUT", body: JSON.stringify(body) });
    if (p.ok) return;
    if (p.status !== 409 && p.status !== 422) throw new Error(await why(p));
  }
  throw new Error("Le fichier a changé entre-temps, réessaie.");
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
    await append(entry, `${a} vs ${b} (${gm})`);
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

showCfg();

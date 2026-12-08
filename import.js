/* Page "Importer" : reçoit un JSON (parseur "champions-replay" ou export vgcplanner), laisse compléter, publie dans index.js. */
const imports = [];   // { name, data }
const rows = [];      // { kind, data, win, time, team?, plan?, tab? }

function status(msg, ok) {
  const s = $("status");
  s.textContent = msg;
  s.className = "status " + (ok === true ? "good" : ok === false ? "bad" : "");
}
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

function addData(text, name) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error(`${name} : JSON invalide.`); }
  for (const o of Array.isArray(obj) ? obj : [obj]) {
    if (!isReplay(o) && !(o && Array.isArray(o.teams))) throw new Error(`${name} : format non reconnu (ni « champions-replay », ni export vgcplanner).`);
    imports.push({ name, data: o });
  }
}

const label = (a) => (a || []).filter(Boolean).map((n) => disp(base(n))).join(", ");
const winSelect = (aName, bName, aVal, bVal, cur) => {
  const s = el("select", { "aria-label": "Gagnant" },
    el("option", { value: "" }, "Gagnant : non renseigné"), el("option", { value: aVal }, aName), el("option", { value: bVal }, bName));
  s.value = cur || "";
  return s;
};
const timeInput = (t0) => {
  const i = el("input", { placeholder: "Début ex : 1:02:05", "aria-label": "Début de la game", autocomplete: "off" });
  if (t0) i.value = fmt(t0);
  return i;
};
const line = (title, sub, win, time) =>
  el("div", { class: "grow" }, el("div", {}, el("p", { class: "lbl" }, title), el("p", { class: "hint" }, sub)), win, time);

function refresh() {
  rows.length = 0;
  const box = $("rows");
  box.replaceChildren();
  for (const { data } of imports) {
    if (isReplay(data)) {
      const g = normalize(data)[0];
      const win = winSelect(g.me, g.opponent, "me", "opp", data.game?.winner);
      const time = timeInput(startOf(g.vod));
      rows.push({ kind: "replay", data, win, time });
      box.append(line(`${g.me} vs ${g.opponent} · ${g.name}`, `${label(g.sel.me.lead)} vs ${label(g.sel.opp.lead)}`, win, time));
      continue;
    }
    for (const team of data.teams || []) for (const plan of team.plans || []) for (const tab of plan.tabs || []) {
      if (!tab.selection) continue;
      const g = normalize({ ...data, teams: [{ ...team, plans: [{ ...plan, tabs: [tab] }] }] })[0];
      const cur = g.winner && g.winner === g.me ? "win" : g.winner && g.winner === g.opponent ? "loss" : "";
      const win = winSelect(g.me, g.opponent, "win", "loss", cur);
      const time = timeInput(startOf(g.vod));
      rows.push({ kind: "planner", data, team, plan, tab, win, time });
      box.append(line(`${g.me} vs ${g.opponent} · ${g.name}`, `${label(g.sel.me.lead)} vs ${label(g.sel.opp.lead)}`, win, time));
    }
  }
  $("found").textContent = rows.length ? `${rows.length} game${rows.length > 1 ? "s" : ""} trouvée${rows.length > 1 ? "s" : ""}` : "Aucune game chargée.";
  $("publish").disabled = !rows.length;
  $("save-local").disabled = !rows.length;
}

async function handleFiles(files) {
  status("");
  for (const f of files) {
    try { addData(await f.text(), f.name); } catch (e) { status(e.message, false); }
  }
  showCfg();
refresh();
}
$("file").addEventListener("change", (e) => handleFiles([...e.target.files]));
$("drop").addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
$("drop").addEventListener("dragleave", () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); handleFiles([...e.dataTransfer.files]); });
$("read-paste").onclick = () => {
  try { addData($("paste").value, "JSON collé"); $("paste").value = ""; status(""); } catch (e) { status(e.message, false); }
  showCfg();
refresh();
};
$("reset").onclick = () => { imports.length = 0; refresh(); status(""); };

// Valide les champs et applique les modifications aux JSON importés (commun aux deux enregistrements)
function applyEdits() {
  const raw = $("video").value.trim(), ref = raw ? videoRef(raw) : null;
  if (raw && !ref) { status("Lien YouTube ou Twitch non reconnu.", false); return false; }
  const url = ref ? ref.url : "";
  const times = [];
  for (const r of rows) {
    const v = r.time.value.trim(), t = v ? parseTime(v) : null;
    if (v && t === null) { status(`Début invalide : « ${v} » (ex : 1:02:05).`, false); return false; }
    times.push(t);
  }
  const ev = $("ev").value.trim(), dt = $("dt").value, pl = $("player").value.trim(), op = $("opp").value.trim();
  const plans = new Set(rows.filter((r) => r.kind === "planner").map((r) => r.plan));

  rows.forEach((r, i) => {
    if (r.kind === "replay") {
      const d = r.data;
      d.game = d.game || {}; d.source = d.source || {}; d.players = d.players || {};
      if (r.win.value) d.game.winner = r.win.value; else delete d.game.winner;
      if (times[i] !== null) d.game.start = times[i];
      if (ref) { d.source.id = ref.id; d.source.url = ref.url; d.source.kind = ref.kind; }
      if (ev) d.source.title = ev;
      if (dt) d.source.upload_date = dt.replace(/-/g, "");
      if (pl) (d.players.me = d.players.me || {}).name = pl;
      if (op) (d.players.opp = d.players.opp || {}).name = op;
      return;
    }
    const { tab, plan, team, data } = r;
    if (r.win.value) tab.result = r.win.value; else delete tab.result;
    const infoRef = sourceRef(data.analysis?.source || {});
    const b = url || stripT(tab.vod || plan.vod || (infoRef ? infoRef.url : ""));
    if (b && times[i] !== null) tab.vod = withT(b, times[i]);
    else if (url) tab.vod = url;
    if (url) plan.vod = url;
    if (ev) plan.event = ev;
    if (dt) plan.date = dt;
    if (pl) team.player = pl;
    if (op && plans.size === 1) plan.opponentPlayer = op;
  });
  return true;
}

// Publier pour tout le monde : écrit dans index.js sur GitHub
$("publish").onclick = async () => {
  const c = cfg();
  if (!c.repo || !c.token) return status("Renseigne d'abord ton dépôt et ton jeton GitHub (section « Connexion GitHub »).", false);
  if (!applyEdits()) return;
  $("publish").disabled = true;
  status("Publication…");
  try {
    await appendExports(imports.map((i) => i.data), `import de ${rows.length} game${rows.length > 1 ? "s" : ""}`);
    status(`Publié : ${rows.length} game${rows.length > 1 ? "s" : ""}. Visible sur le site dans environ une minute.`, true);
    imports.length = 0;
    refresh();
  } catch (e) {
    status(e.message, false);
    $("publish").disabled = false;
  }
};

// Garder sur cet ordinateur : localStorage du navigateur, invisible pour les autres
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function showLocal() {
  const n = localExports().length;
  $("local-info").textContent = n
    ? `${n} import${n > 1 ? "s" : ""} gardé${n > 1 ? "s" : ""} dans ce navigateur (visible${n > 1 ? "s" : ""} uniquement par toi). Tu peux les supprimer un par un depuis la page d'accueil.`
    : "Aucun replay gardé sur cet ordinateur.";
  $("local-clear").hidden = !n;
}
$("save-local").onclick = () => {
  if (!applyEdits()) return;
  const entries = imports.map((i) => ({ ...i.data, _localId: newId() }));
  const count = rows.length;
  try { addLocal(entries); }
  catch (e) { return status("Le stockage de ce navigateur est plein : supprime des replays locaux ou publie-les sur GitHub.", false); }
  status(`Gardé sur cet ordinateur : ${count} game${count > 1 ? "s" : ""}. Retourne à l'accueil pour les voir (personne d'autre ne les verra).`, true);
  imports.length = 0;
  refresh();
  showLocal();
};
$("local-clear").onclick = () => {
  if (!confirm("Supprimer tous les replays gardés sur cet ordinateur ?")) return;
  saveLocal([]);
  showLocal();
};

// Privé (ce navigateur) ou public (GitHub) : choisi tout en haut, mémorisé ; en privé, aucune trace du jeton
const MODE_KEY = "vgc-mode";
function applyMode(mode) {
  const pub = mode === "public";
  document.querySelector(`input[name="mode"][value="${mode}"]`).checked = true;
  $("opt-private").classList.toggle("on", !pub);
  $("opt-public").classList.toggle("on", pub);
  $("gh-box").hidden = !pub;
  $("publish").hidden = !pub;
  $("save-local").hidden = pub;
  $("local-box").hidden = pub;
  status("");
  try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* ignoré */ }
}
for (const r of document.querySelectorAll('input[name="mode"]')) r.addEventListener("change", () => applyMode(r.value));
let savedMode = "private";
try { savedMode = localStorage.getItem(MODE_KEY) === "public" ? "public" : "private"; } catch (e) { /* ignoré */ }
showCfg();
showLocal();
refresh();
applyMode(savedMode);

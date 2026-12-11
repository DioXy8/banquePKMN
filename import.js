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
  $("gh-state").textContent = c.repo && c.token ? t("gh_state_ok", { repo: c.repo }) : t("gh_state_todo");
  $("gh-box").open = !(c.repo && c.token);
}
$("gh-save").onclick = () => {
  localStorage.setItem("vgc-gh", JSON.stringify({
    repo: $("gh-repo").value.trim(), branch: $("gh-branch").value.trim() || "main", token: $("gh-token").value.trim(),
  }));
  showCfg();
  status(t("s_cfg_saved"), true);
};

function addData(text, name) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error(t("e_json", { name })); }
  for (const o of Array.isArray(obj) ? obj : [obj]) {
    if (!isReplay(o) && !(o && Array.isArray(o.teams))) throw new Error(t("e_format", { name }));
    imports.push({ name, data: o });
  }
}

const label = (a) => (a || []).filter(Boolean).map((n) => disp(base(n))).join(", ");
const winSelect = (aName, bName, aVal, bVal, cur) => {
  const s = el("select", { "aria-label": t("winner_aria") },
    el("option", { value: "" }, t("winner_none")), el("option", { value: aVal }, aName), el("option", { value: bVal }, bName));
  s.value = cur || "";
  return s;
};
const timeInput = (t0) => {
  const i = el("input", { placeholder: t("time_ph"), "aria-label": t("time_aria"), autocomplete: "off" });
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
  $("found").textContent = rows.length ? tp("g_found", rows.length) : t("g_none");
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
  try { addData($("paste").value, "JSON"); $("paste").value = ""; status(""); } catch (e) { status(e.message, false); }
  showCfg();
refresh();
};
$("reset").onclick = () => { imports.length = 0; refresh(); status(""); };

// Valide les champs et applique les modifications aux JSON importés (commun aux deux enregistrements)
function applyEdits() {
  const raw = $("video").value.trim(), ref = raw ? videoRef(raw) : null;
  if (raw && !ref) { status(t("e_video"), false); return false; }
  const url = ref ? ref.url : "";
  const times = [];
  for (const r of rows) {
    const v = r.time.value.trim(), secs = v ? parseTime(v) : null;
    if (v && secs === null) { status(t("e_time", { v }), false); return false; }
    times.push(secs);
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
  if (!c.repo || !c.token) return status(t("e_gh"), false);
  if (!applyEdits()) return;
  $("publish").disabled = true;
  status(t("s_publishing"));
  try {
    await appendExports(imports.map((i) => i.data), `import de ${rows.length} game${rows.length > 1 ? "s" : ""}`);
    status(tp("s_published", rows.length), true);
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
  $("local-info").textContent = n ? tp("l_info", n) : t("l_none");
  $("local-clear").hidden = !n;
}
$("save-local").onclick = () => {
  if (!applyEdits()) return;
  const entries = imports.map((i) => ({ ...i.data, _localId: newId() }));
  const count = rows.length;
  try { addLocal(entries); }
  catch (e) { return status(t("e_full"), false); }
  status(tp("s_local", count), true);
  imports.length = 0;
  refresh();
  showLocal();
};
$("local-clear").onclick = () => {
  if (!confirm(t("l_confirm"))) return;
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
langHooks.push(() => { showCfg(); showLocal(); refresh(); status(""); });
initLang();

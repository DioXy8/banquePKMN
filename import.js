/* Page "Importer" : reçoit un JSON (parseur / vgcplanner), laisse compléter, publie dans index.js. */
const imports = [];   // { name, data }
const rows = [];      // { tab, plan, team, res, time }

function status(msg, ok) {
  const s = $("status");
  s.textContent = msg;
  s.className = "status " + (ok === true ? "good" : ok === false ? "bad" : "");
}
const c0 = cfg();
$("gh-state").textContent = c0.repo && c0.token
  ? "Connecté à " + c0.repo
  : "GitHub non connecté : renseigne le dépôt et le jeton à l'étape 1 de la page « Ajouter une game ».";

function addData(text, name) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error(`${name} : JSON invalide.`); }
  for (const o of Array.isArray(obj) ? obj : [obj]) {
    if (!o || !Array.isArray(o.teams)) throw new Error(`${name} : format non reconnu (il faut un champ "teams").`);
    imports.push({ name, data: o });
  }
}

const stripT = (u) => u.replace(/([?&#])t=\d+s?&?/, "$1").replace(/[?&#]$/, "");
const label = (a) => (a || []).filter(Boolean).map((n) => disp(base(n))).join(", ");

function refresh() {
  rows.length = 0;
  const box = $("rows");
  box.replaceChildren();
  for (const { data } of imports) {
    for (const team of data.teams || []) for (const plan of team.plans || []) for (const [i, tab] of (plan.tabs || []).entries()) {
      if (!tab.selection) continue;
      const res = el("select", { "aria-label": "Résultat" },
        el("option", { value: "" }, "Résultat ?"), el("option", { value: "win" }, "Victoire"), el("option", { value: "loss" }, "Défaite"));
      res.value = tab.result || "";
      const time = el("input", { placeholder: "Début ex : 1:02:05", "aria-label": "Début de la game", autocomplete: "off" });
      const t0 = startOf(tab.vod || plan.vod);
      if (t0) time.value = fmt(t0);
      rows.push({ tab, plan, team, res, time });
      box.append(el("div", { class: "grow" },
        el("div", {}, el("p", { class: "lbl" }, `${fix(plan.name)} · ${tab.name || "Game " + (i + 1)}`),
          el("p", { class: "hint" }, `${label(tab.selection.me?.lead)} vs ${label(tab.selection.opp?.lead)}`)),
        res, time));
    }
  }
  $("found").textContent = rows.length ? `${rows.length} game${rows.length > 1 ? "s" : ""} trouvée${rows.length > 1 ? "s" : ""}` : "Aucune game chargée.";
  $("publish").disabled = !rows.length;
  const first = imports[0]?.data.teams?.[0];
  if (first && !$("player").value && first.player) $("player").value = first.player;
}

async function handleFiles(files) {
  status("");
  for (const f of files) {
    try { addData(await f.text(), f.name); } catch (e) { status(e.message, false); }
  }
  refresh();
}
$("file").addEventListener("change", (e) => handleFiles([...e.target.files]));
$("drop").addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
$("drop").addEventListener("dragleave", () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); handleFiles([...e.dataTransfer.files]); });
$("read-paste").onclick = () => {
  try { addData($("paste").value, "JSON collé"); $("paste").value = ""; status(""); } catch (e) { status(e.message, false); }
  refresh();
};
$("reset").onclick = () => { imports.length = 0; refresh(); status(""); };

$("publish").onclick = async () => {
  const c = cfg();
  if (!c.repo || !c.token) return status("Connecte GitHub d'abord (étape 1 de la page « Ajouter une game »).", false);
  const raw = $("video").value.trim(), vid = parseId(raw);
  if (raw && !vid) return status("Lien YouTube non reconnu.", false);
  const url = vid ? `https://www.youtube.com/watch?v=${vid}` : "";
  const times = [];
  for (const r of rows) {
    const v = r.time.value.trim(), t = v ? parseTime(v) : null;
    if (v && t === null) return status(`Début invalide : « ${v} » (ex : 1:02:05).`, false);
    times.push(t);
  }
  const ev = $("ev").value.trim(), dt = $("dt").value, pl = $("player").value.trim(), op = $("opp").value.trim();
  const plans = new Set(rows.map((r) => r.plan));

  rows.forEach((r, i) => {
    if (r.res.value) r.tab.result = r.res.value; else delete r.tab.result;
    const b = url || stripT(r.tab.vod || r.plan.vod || "");
    if (b && times[i] !== null) r.tab.vod = b + (b.includes("?") ? "&" : "?") + "t=" + times[i];
    else if (url) r.tab.vod = url;
    if (url) r.plan.vod = url;
    if (ev) r.plan.event = ev;
    if (dt) r.plan.date = dt;
    if (pl) r.team.player = pl;
    if (op && plans.size === 1) r.plan.opponentPlayer = op;
  });

  const teams = [...new Set(rows.map((r) => r.team))];
  $("publish").disabled = true;
  status("Publication…");
  try {
    await appendTeams(teams, `import de ${rows.length} game${rows.length > 1 ? "s" : ""}`);
    status(`Publié : ${rows.length} game${rows.length > 1 ? "s" : ""}. Visible sur le site dans environ une minute.`, true);
    imports.length = 0;
    refresh();
  } catch (e) {
    status(e.message, false);
    $("publish").disabled = false;
  }
};
refresh();

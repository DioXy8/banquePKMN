const $ = (id) => document.getElementById(id);
const state = { me: [], opp: [] };
let games = [];

/* ---------- utilitaires ---------- */
const spriteUrl = (name) =>
  "https://play.pokemonshowdown.com/sprites/gen5/" +
  name.toLowerCase().replace(/[^a-z0-9-]/g, "") + ".png";
let names = {};      // EN -> FR (data/names.json)
let toEn = {};       // nom normalisé (FR ou EN) -> EN
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const disp = (n) => names[n] || n;
// "Floette-Eternal" -> "Floette", "Salamence-Mega" -> "Salamence", "Ho-Oh" reste "Ho-Oh"
function base(n) {
  for (let s = n; s; s = s.slice(0, s.lastIndexOf("-"))) {
    if (names[s]) return s;
    if (s.lastIndexOf("-") < 0) break;
  }
  return n.replace(/-Mega(-[XY])?$/, "");
}
// timecode lu dans l'URL (?t=123 ou &t=123s)
function timecode(url) {
  const m = /[?&#]t=(\d+)/.exec(url);
  if (!m) return "";
  const t = +m[1], h = Math.floor(t / 3600), mi = Math.floor((t % 3600) / 60), se = t % 60;
  return (h ? h + ":" + String(mi).padStart(2, "0") : mi) + ":" + String(se).padStart(2, "0");
}
const fix = (s = "") => s.replace(/Â·/g, "·").replace(/\s+/g, " ").trim();

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

/* ---------- chargement : un fichier = un export vgcplanner ---------- */
function normalize(data) {
  const out = [];
  for (const team of data.teams || []) {
    for (const plan of team.plans || []) {
      const [opponent, ...ev] = fix(plan.opponent?.name).split(" · ");
      for (const tab of plan.tabs || []) {
        const s = tab.selection;
        if (!s) continue;
        out.push({
          regulation: data.regulation || "",
          me: team.player || team.name,
          opponent: opponent || "?",
          event: ev.join(" · "),
          round: fix(plan.name),
          name: tab.name,
          date: plan.date || "",
          result: tab.result || "",
          vod: tab.vod || plan.vod || "",
          sel: s,
          flow: tab.flow || [],
          myPaste: team.paste || "",
          oppPaste: plan.opponent?.paste || "",
        });
      }
    }
  }
  return out;
}

async function load() {
  const files = await (await fetch("data/index.json")).json();
  const all = await Promise.all(
    files.map((f) => fetch("data/" + f).then((r) => r.json()).then(normalize))
  );
  return all.flat().sort((a, b) => b.date.localeCompare(a.date));
}

/* ---------- affichage du plan (arbre de tours) ---------- */
function actionText(a) {
  if (a.kind !== "switch" && !a.move) return null;
  let s = a.kind === "switch"
    ? `${a.mon} ⇄ ${a.target}`
    : `${a.mon}${a.kind === "mega" ? " (méga)" : ""} : ${a.move}${a.target ? " → " + a.target : ""}`;
  for (const [t, v] of Object.entries(a.outcome?.targets || {})) {
    const bits = [...(v.effects || []), v.crit ? "crit" : ""].filter(Boolean);
    if (bits.length) s += ` [${t} : ${bits.join(", ")}]`;
  }
  return s;
}

function turnEl(node, t) {
  const col = (side, label) => {
    const c = el("div", { class: "col " + side }, el("h4", {}, label));
    for (const a of node.actions.filter((x) => x.side === side)) {
      const txt = actionText(a);
      if (txt) c.append(el("p", {}, txt));
    }
    return c;
  };
  const box = el("div", { class: "turn" }, el("span", { class: "tn" }, "T" + t),
    col("me", "Moi"), col("opp", "Adversaire"));
  const extra = [node.title, node.note].filter(Boolean).join(" — ");
  if (extra) box.append(el("p", { class: "tnote" }, extra));
  return box;
}

function chain(node, t) {
  const box = el("div", { class: "chain" });
  for (let cur = node; cur; t++) {
    box.append(turnEl(cur, t));
    const kids = cur.children || [];
    if (kids.length > 1) {
      kids.forEach((k, i) =>
        box.append(el("div", { class: "branch" }, el("p", { class: "bl" }, `Variante ${i + 1}`), chain(k, t + 1))));
      break;
    }
    cur = kids[0];
  }
  return box;
}

/* ---------- cartes ---------- */
function teamRow(names, leads, label) {
  const row = el("div", { class: "team", "aria-label": label });
  for (const n of names) {
    const img = el("img", { src: spriteUrl(n), alt: n, title: n, loading: "lazy" });
    if (leads.includes(n)) img.className = "lead";
    img.onerror = () => img.replaceWith(el("span", { class: "fallback" }, n));
    row.append(img);
  }
  return row;
}

function card(g) {
  const verdict = { win: "Victoire", loss: "Défaite" }[g.result];
  const head = el("div", { class: "head" },
    verdict ? el("span", { class: "verdict" }, verdict) : el("span", { class: "verdict unknown" }, "Résultat ?"),
    el("span", { class: "versus" }, `${g.me} vs ${g.opponent}`),
    el("span", { class: "meta" }, [g.event, g.round, g.name, g.date].filter(Boolean).join(" · ")));

  const teams = el("div", { class: "teams" },
    teamRow([...g.sel.me.lead, ...g.sel.me.back], g.sel.me.lead, "Mes Pokémon"),
    teamRow([...g.sel.opp.lead, ...g.sel.opp.back], g.sel.opp.lead, "Pokémon adverses"));

  const vod = g.vod
    ? el("a", { class: "open", href: g.vod, target: "_blank", rel: "noopener" },
        "Voir la VOD" + (timecode(g.vod) ? " à " + timecode(g.vod) : ""))
    : el("span", { class: "novod" }, "VOD à ajouter");

  if (!g.flow.length) return el("article", { class: `card ${g.result || "none"}` }, head, teams, el("div", { class: "foot" }, vod));
  const plan = el("details", { class: "plan" }, el("summary", {}, "Plan de la game"));
  plan.addEventListener("toggle", () => {
    if (!plan.open || plan.dataset.done) return;
    plan.dataset.done = "1";
    g.flow.forEach((n) => plan.append(chain(n, 1)));
    plan.append(el("details", { class: "sets" }, el("summary", {}, "Sets"),
      el("pre", {}, "Moi\n\n" + g.myPaste), el("pre", {}, "Adversaire\n\n" + g.oppPaste)));
  });

  return el("article", { class: `card ${g.result || "none"}` }, head, teams,
    el("div", { class: "foot" }, vod), plan);
}

/* ---------- recherche ---------- */
function matches(g) {
  const lead = $("leadOnly").checked;
  const has = (side, wanted) => {
    const pool = (lead ? g.sel[side].lead : [...g.sel[side].lead, ...g.sel[side].back]).map(base);
    return wanted.every((w) => pool.includes(w));
  };
  const q = $("q").value.trim().toLowerCase();
  const r = $("result").value;
  return has("me", state.me) && has("opp", state.opp) &&
    (!r || g.result === r) &&
    (!q || [g.me, g.opponent, g.event, g.round].join(" ").toLowerCase().includes(q));
}

function render() {
  const out = games.filter(matches);
  $("list").replaceChildren(...out.map(card));
  $("empty").hidden = out.length > 0;
  const w = out.filter((g) => g.result === "win").length;
  const l = out.filter((g) => g.result === "loss").length;
  $("count").textContent = out.length
    ? `${out.length} game${out.length > 1 ? "s" : ""}` + (w + l ? ` · ${w} victoire${w > 1 ? "s" : ""}, ${l} défaite${l > 1 ? "s" : ""}` : "")
    : "";
}

function drawChips(side) {
  $(side + "-chips").replaceChildren(...state[side].map((n) => {
    const b = el("button", { type: "button", class: "chip", "aria-label": "Retirer " + disp(n) }, disp(n) + " ×");
    b.onclick = () => { state[side] = state[side].filter((x) => x !== n); drawChips(side); render(); };
    return b;
  }));
}

function bindPicker(side) {
  const input = $(side + "-in");
  input.addEventListener("change", () => {
    const typed = input.value.trim();
    const v = toEn[norm(typed)] || base(typed);
    input.value = "";
    if (v && !state[side].includes(v)) { state[side].push(v); drawChips(side); render(); }
  });
}

async function init() {
  try {
    names = await (await fetch("data/names.json")).json();
    for (const [en, fr] of Object.entries(names)) { toEn[norm(en)] = en; toEn[norm(fr)] = en; }
  } catch (e) { /* recherche en anglais seulement */ }
  try {
    games = await load();
  } catch (e) {
    $("empty").hidden = false;
    $("empty").textContent =
      "Impossible de charger data/index.json. En local, lance un serveur (python -m http.server) au lieu d'ouvrir le fichier directement.";
    return;
  }
  const species = new Set(games.flatMap((g) =>
    ["me", "opp"].flatMap((s) => [...g.sel[s].lead, ...g.sel[s].back]).map(base)));
  $("mons").replaceChildren(...[...species].sort((a, b) => disp(a).localeCompare(disp(b), "fr"))
    .map((n) => el("option", { value: disp(n), label: n })));
  bindPicker("me"); bindPicker("opp");
  for (const id of ["q", "result", "leadOnly"]) $(id).addEventListener("input", render);
  render();
}

init();

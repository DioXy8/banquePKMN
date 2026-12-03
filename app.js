/* Données : data/*.js remplissent window.VGC_EXPORTS (exports vgcplanner) et window.VGC_NAMES (EN -> FR). */
const $ = (id) => document.getElementById(id);
const names = window.VGC_NAMES || {};
const state = { me: [], opp: [] };

/* ---------- utilitaires ---------- */
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const disp = (n) => names[n] || n;
const fix = (s = "") => s.replace(/Â·/g, "·").replace(/\s+/g, " ").trim();
const spriteUrl = (n) =>
  "https://play.pokemonshowdown.com/sprites/gen5/" + n.toLowerCase().replace(/[^a-z0-9-]/g, "") + ".png";

// "Floette-Eternal" -> "Floette", "Salamence-Mega" -> "Salamence", "Ho-Oh" reste "Ho-Oh"
function base(n) {
  for (let s = n; s; s = s.slice(0, s.lastIndexOf("-"))) {
    if (names[s]) return s;
    if (s.lastIndexOf("-") < 0) break;
  }
  return n.replace(/-Mega(-[XY])?$/, "");
}

function timecode(url) {
  const m = /[?&#]t=(\d+)/.exec(url);
  if (!m) return "";
  const t = +m[1], h = Math.floor(t / 3600), mi = Math.floor((t % 3600) / 60), se = t % 60;
  return (h ? h + ":" + String(mi).padStart(2, "0") : mi) + ":" + String(se).padStart(2, "0");
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

function icon(n, cls = "") {
  const img = el("img", { src: spriteUrl(n), alt: disp(base(n)), title: disp(base(n)), loading: "lazy" });
  if (cls) img.className = cls;
  img.onerror = () => img.replaceWith(el("span", { class: "fallback" }, disp(base(n))));
  return img;
}

/* ---------- données ---------- */
function normalize(data) {
  const out = [];
  for (const team of data.teams || []) {
    for (const plan of team.plans || []) {
      const [opponent, ...ev] = fix(plan.opponent?.name).split(" · ");
      for (const tab of plan.tabs || []) {
        const s = tab.selection;
        if (!s) continue;
        out.push({
          me: team.player || team.name,
          opponent: opponent || "?",
          event: ev.join(" · "),
          round: fix(plan.name),
          name: tab.name,
          date: plan.date || "",
          result: tab.result || "",
          vod: tab.vod || plan.vod || "",
          sel: {
            me: { lead: s.me?.lead || [], back: s.me?.back || [] },
            opp: { lead: s.opp?.lead || [], back: s.opp?.back || [] },
          },
          flow: tab.flow || [],
          myPaste: team.paste || "",
          oppPaste: plan.opponent?.paste || "",
        });
      }
    }
  }
  return out;
}

const games = (window.VGC_EXPORTS || []).flatMap(normalize).sort((a, b) => b.date.localeCompare(a.date));
const speciesOf = (side) =>
  [...new Set(games.flatMap((g) => [...g.sel[side].lead, ...g.sel[side].back]).map(base))]
    .sort((a, b) => disp(a).localeCompare(disp(b), "fr"));
const pool = { me: speciesOf("me"), opp: speciesOf("opp") };

/* ---------- plan tour par tour ---------- */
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
  const box = el("div", { class: "turn" }, el("span", { class: "tn" }, "T" + t), col("me", "Moi"), col("opp", "Adversaire"));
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

/* ---------- lignes de résultat ---------- */
function teamRow(g, side) {
  const row = el("div", { class: "team " + side });
  for (const n of [...g.sel[side].lead, ...g.sel[side].back]) {
    const cls = [g.sel[side].lead.includes(n) ? "lead" : "", state[side].includes(base(n)) ? "hit" : ""].join(" ").trim();
    row.append(icon(n, cls));
  }
  return row;
}

function card(g) {
  const verdict = { win: "Victoire", loss: "Défaite" }[g.result];
  const vod = g.vod
    ? el("a", { class: "open", href: g.vod, target: "_blank", rel: "noopener" },
        "Regarder" + (timecode(g.vod) ? " à " + timecode(g.vod) : ""))
    : el("span", { class: "novod" }, "VOD à ajouter");

  const c = el("article", { class: `card ${g.result || "none"}` },
    el("div", { class: "teams" }, teamRow(g, "me"), teamRow(g, "opp")),
    el("div", { class: "info" },
      el("p", { class: "players" }, `${g.me} vs ${g.opponent}`),
      el("p", { class: "meta" }, [g.event, g.round, g.name, g.date].filter(Boolean).join(" · "))),
    el("div", { class: "act" }, el("span", { class: "verdict" }, verdict || "Résultat ?"), vod));

  if (g.flow.length) {
    const plan = el("details", { class: "plan" }, el("summary", {}, "Plan de la game"));
    plan.addEventListener("toggle", () => {
      if (!plan.open || plan.dataset.done) return;
      plan.dataset.done = "1";
      g.flow.forEach((n) => plan.append(chain(n, 1)));
      plan.append(el("details", { class: "sets" }, el("summary", {}, "Sets"),
        el("pre", {}, "Moi\n\n" + g.myPaste), el("pre", {}, "Adversaire\n\n" + g.oppPaste)));
    });
    c.append(plan);
  }
  return c;
}

/* ---------- recherche ---------- */
function matches(g) {
  const lead = $("leadOnly").checked;
  const has = (side) => {
    const p = (lead ? g.sel[side].lead : [...g.sel[side].lead, ...g.sel[side].back]).map(base);
    return state[side].every((w) => p.includes(w));
  };
  const q = $("q").value.trim().toLowerCase();
  const r = $("result").value;
  return has("me") && has("opp") && (!r || g.result === r) &&
    (!q || [g.me, g.opponent, g.event, g.round].join(" ").toLowerCase().includes(q));
}

function render() {
  const out = games.filter(matches);
  $("list").replaceChildren(...out.map(card));
  $("empty").hidden = out.length > 0;
  $("empty").textContent = games.length
    ? "Aucune game ne correspond. Retire un Pokémon ou un filtre."
    : "Aucune donnée. Ajoute un export avec tools/add_export.py (voir le README).";
  const w = out.filter((g) => g.result === "win").length;
  const l = out.filter((g) => g.result === "loss").length;
  $("count").textContent = out.length
    ? `${out.length} game${out.length > 1 ? "s" : ""}` + (w + l ? ` · ${w} victoire${w > 1 ? "s" : ""}, ${l} défaite${l > 1 ? "s" : ""}` : "")
    : "";
}

/* ---------- sélecteur de Pokémon (portraits) ---------- */
function drawPicker(side) {
  const q = norm($(side + "-q").value);
  const tiles = pool[side]
    .filter((n) => !q || norm(n).includes(q) || norm(disp(n)).includes(q))
    .map((n) => {
      const on = state[side].includes(n);
      const b = el("button", { type: "button", class: "tile" + (on ? " on" : ""), "aria-pressed": String(on), title: n },
        icon(n), el("span", {}, disp(n)));
      b.onclick = () => {
        state[side] = on ? state[side].filter((x) => x !== n) : [...state[side], n];
        drawPicker(side);
        render();
      };
      return b;
    });
  $(side + "-grid").replaceChildren(...(tiles.length ? tiles : [el("p", { class: "none" }, "Aucun Pokémon")]));
}

for (const side of ["me", "opp"]) {
  $(side + "-q").addEventListener("input", () => drawPicker(side));
  $(side + "-clear").onclick = () => { state[side] = []; drawPicker(side); render(); };
  drawPicker(side);
}
for (const id of ["q", "result", "leadOnly"]) $(id).addEventListener("input", render);
render();

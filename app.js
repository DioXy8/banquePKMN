/* Données : stuttgart.js et live.js remplissent window.VGC_EXPORTS ; utilitaires dans common.js. */
const state = { me: [], opp: [] };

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
    : "Aucune game chargée : names.js, stuttgart.js et live.js doivent être à côté de index.html sur GitHub.";
  const w = out.filter((g) => g.result === "win").length;
  const l = out.filter((g) => g.result === "loss").length;
  $("count").textContent = out.length
    ? `${out.length} game${out.length > 1 ? "s" : ""}` + (w + l ? ` · ${w} victoire${w > 1 ? "s" : ""}, ${l} défaite${l > 1 ? "s" : ""}` : "")
    : "";
}

/* ---------- sélecteur de Pokémon (portraits) ---------- */
const ALL = Object.keys(names).sort((x, y) => disp(x).localeCompare(disp(y), "fr"));

// Sans saisie : les Pokémon présents dans les données. Avec saisie : tous les Pokémon qui correspondent.
function candidates(side) {
  const q = norm($(side + "-q").value);
  if (!q) return pool[side];
  const src = ALL.length ? ALL : pool[side];
  const list = src.filter((n) => norm(n).includes(q) || norm(disp(n)).includes(q));
  const exact = list.find((n) => norm(n) === q || norm(disp(n)) === q);
  return (exact ? [exact, ...list.filter((n) => n !== exact)] : list).slice(0, 30);
}

function toggle(side, n) {
  state[side] = state[side].includes(n) ? state[side].filter((x) => x !== n) : [...state[side], n];
  drawPicker(side);
  render();
}

function drawPicker(side) {
  const tiles = candidates(side).map((n) => {
    const on = state[side].includes(n);
    const b = el("button", { type: "button", class: "tile" + (on ? " on" : ""), "aria-pressed": String(on), title: n },
      icon(n), el("span", {}, disp(n)));
    b.onclick = () => toggle(side, n);
    return b;
  });
  $(side + "-grid").replaceChildren(...(tiles.length ? tiles : [el("p", { class: "none" }, "Aucun Pokémon de ce nom")]));
  $(side + "-sel").replaceChildren(...state[side].map((n) => {
    const c = el("button", { type: "button", class: "chip", "aria-label": "Retirer " + disp(n) }, disp(n) + " ×");
    c.onclick = () => toggle(side, n);
    return c;
  }));
}

for (const side of ["me", "opp"]) {
  const input = $(side + "-q");
  input.addEventListener("input", () => drawPicker(side));
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = candidates(side)[0];
    if (first && !state[side].includes(first)) { input.value = ""; toggle(side, first); }
    else drawPicker(side);
  });
  $(side + "-clear").onclick = () => { state[side] = []; input.value = ""; drawPicker(side); render(); };
  drawPicker(side);
}
for (const id of ["q", "result", "leadOnly"]) $(id).addEventListener("input", render);
render();

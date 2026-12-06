/* Utilitaires partagés (index.html et add.html). Nécessite data/names.js avant. */
const $ = (id) => document.getElementById(id);
const names = window.VGC_NAMES || {};
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const disp = (n) => names[n] || n;
const fix = (s = "") => s.replace(/Â·/g, "·").replace(/\s+/g, " ").trim();
const spriteUrl = (n) =>
  "https://play.pokemonshowdown.com/sprites/gen5/" +
  n.toLowerCase().replace(/-mega-([xy])$/, "-mega$1").replace(/[^a-z0-9-]/g, "") + ".png";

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
  let retried = false;
  img.onerror = () => {
    // sprite introuvable (ex. nouvelle méga) : on essaie l'espèce de base, puis le nom en texte
    if (!retried && base(n) !== n) { retried = true; img.src = spriteUrl(base(n)); return; }
    img.replaceWith(el("span", { class: "fallback" }, disp(base(n))));
  };
  return img;
}

/* ---------- vidéo / temps ---------- */
const parseId = (u = "") => {
  const m = /(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(u) || /^([A-Za-z0-9_-]{11})$/.exec(u.trim());
  return m ? m[1] : "";
};
const startOf = (url) => { const m = /[?&#]t=(\d+)/.exec(url || ""); return m ? +m[1] : 0; };
const fmt = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
};
function parseTime(str) {
  const p = str.trim().split(":").map(Number);
  if (!p.length || p.length > 3 || p.some((x) => !Number.isFinite(x) || x < 0)) return null;
  return p.reduce((a, x) => a * 60 + x, 0);
}

/* ---------- export (format vgcplanner) -> liste de games ---------- */
function normalize(data) {
  const out = [];
  const pairs = (data.teams || []).flatMap((t) => (t.plans || []).map((p) => [t, p]));
  const eventOf = (p) => p.event || fix(p.opponent?.name).split(" · ").slice(1).join(" · ");
  const defaultEvent = pairs.map(([, p]) => eventOf(p)).find(Boolean) || "";
  const clean = (a) => (a || []).filter(Boolean);

  for (const [team, plan] of pairs) {
    const planName = fix(plan.name);
    const oppName = fix(plan.opponent?.name);
    const parts = planName.split(" - ").map((x) => x.trim());
    let opponent = oppName.includes(" · ") ? oppName.split(" · ")[0] : "";
    let archetype = "";
    if (parts.length >= 3) { opponent = opponent || parts[1]; archetype = parts.slice(2).join(" - "); }
    if (!opponent && /^(.+) vs (.+)$/.test(parts[1] || "")) opponent = parts[1].split(" vs ")[1];
    if (!opponent) { opponent = "Adversaire"; archetype = archetype || oppName.replace(/\s*-\s*$/, ""); }
    if (plan.opponentPlayer) opponent = plan.opponentPlayer;
    if (plan.archetype) archetype = plan.archetype;
    const event = plan.event || (oppName.includes(" · ") ? eventOf(plan) : defaultEvent);
    const round = plan.round !== undefined ? plan.round : /^new gameplan/i.test(planName) ? "" : parts[0];

    (plan.tabs || []).forEach((tab, i) => {
      const s = tab.selection;
      if (!s) return;
      let name = tab.name || `Game ${i + 1}`, result = tab.result || "";
      if (/victoire|d[ée]faite/i.test(name)) {   // onglets nommés d'après le résultat
        result = result || (/victoire/i.test(name) ? "win" : "loss");
        name = `Game ${i + 1}`;
      }
      out.push({
        me: team.player || team.name, opponent, archetype, event, round, name,
        date: plan.date || "", result,
        vod: tab.vod || plan.vod || "",
        sel: {
          me: { lead: clean(s.me?.lead), back: clean(s.me?.back) },
          opp: { lead: clean(s.opp?.lead), back: clean(s.opp?.back) },
        },
        flow: tab.flow || [],
        myPaste: team.paste || "",
        oppPaste: plan.opponent?.paste || "",
      });
    });
  }
  return out;
}

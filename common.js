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

/* Utilitaires partagés (index.html et import.html). Nécessite names.js et i18n.js avant. */
const $ = (id) => document.getElementById(id);
// Noms des espèces par langue : window.VGC_NAMES = { en: [...], fr: [...], ... } (même ordre)
const RAW_NAMES = window.VGC_NAMES || {};
const NAMES = {};
for (const l of Object.keys(RAW_NAMES)) NAMES[l] = Object.fromEntries((RAW_NAMES.en || []).map((en, i) => [en, RAW_NAMES[l][i]]));
const names = NAMES.en || {};           // clés = espèces (noms anglais) : sert aussi de liste d'espèces
const speciesName = (n) => (NAMES[LANG] && NAMES[LANG][n]) || n;
const norm = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// Espèces dont le mâle et la femelle se jouent différemment : on les garde séparées (♂ = nom de base, ♀ = "-F")
const SPLIT = ["Basculegion-F", "Indeedee-F", "Meowstic-F"];
const SPLIT_MALE = SPLIT.map((n) => n.replace(/-F$/, ""));
const disp = (n) => {
  if (SPLIT.includes(n)) return `${speciesName(n.replace(/-F$/, ""))} ♀`;
  if (SPLIT_MALE.includes(n)) return `${speciesName(n)} ♂`;
  return speciesName(n);
};
// Recherche multilingue : un nom tapé dans n'importe quelle langue (fr, en, de, es, ja) retrouve le Pokémon
const SEARCH = {};
for (const en of Object.keys(names)) SEARCH[en] = Object.keys(NAMES).map((l) => norm(NAMES[l][en] || "")).filter(Boolean);
function matchName(n, q, exact = false) {
  const keys = [...(SEARCH[n.replace(/-F$/, "")] || []), norm(n)];
  return exact ? keys.includes(q) || norm(disp(n)) === q : keys.some((k) => k.includes(q)) || norm(disp(n)).includes(q);
}
const fix = (s = "") => s.replace(/Â·/g, "·").replace(/\s+/g, " ").trim();
const spriteUrl = (n) =>
  "https://play.pokemonshowdown.com/sprites/gen5/" +
  n.toLowerCase().replace(/-mega-([xy])$/, "-mega$1").replace(/[^a-z0-9-]/g, "") + ".png";

// "Floette-Eternal" -> "Floette", "Salamence-Mega" -> "Salamence", "Ho-Oh" reste "Ho-Oh"
function base(n) {
  const f = SPLIT.find((s) => n === s || n.startsWith(s + "-"));
  if (f) return f;
  for (let s = n; s; s = s.slice(0, s.lastIndexOf("-"))) {
    if (names[s]) return s;
    if (s.lastIndexOf("-") < 0) break;
  }
  return n.replace(/-Mega(-[XY])?$/, "");
}

function timecode(url) { const t = startOf(url); return t ? fmt(t) : ""; }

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
// Reconnaît un lien YouTube ou Twitch (VOD) et renvoie { kind, id, url } ou null
function videoRef(u = "") {
  const s = String(u).trim();
  const tw = /twitch\.tv\/videos\/(\d+)/i.exec(s) || /twitch\.tv\/[^/?#]+\/v\/(\d+)/i.exec(s) || (/twitch\.tv/i.test(s) ? /[?&]video=v?(\d+)/i.exec(s) : null);
  if (tw) return { kind: "twitch", id: tw[1], url: `https://www.twitch.tv/videos/${tw[1]}` };
  const yt = /(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(s) || /^(?!\d+$)([A-Za-z0-9_-]{11})$/.exec(s);
  return yt ? { kind: "youtube", id: yt[1], url: `https://www.youtube.com/watch?v=${yt[1]}` } : null;
}
const parseId = (u = "") => { const v = videoRef(u); return v && v.kind === "youtube" ? v.id : ""; };   // YouTube seulement (compat)
// "source" d'un JSON (parseur / analysis) -> référence vidéo
const sourceRef = (src = {}) => videoRef(src.url || "") ||
  (src.id ? { kind: src.kind === "twitch" ? "twitch" : "youtube", id: String(src.id), url: src.kind === "twitch" ? `https://www.twitch.tv/videos/${src.id}` : `https://www.youtube.com/watch?v=${src.id}` } : null);

// temps dans l'URL : t=123, t=123s (YouTube) ou t=1h2m3s (Twitch)
function startOf(url) {
  const m = /[?&#]t=([0-9hms]+)/i.exec(url || "");
  if (!m) return 0;
  const v = m[1];
  if (/^\d+s?$/i.test(v)) return parseInt(v, 10);
  const h = /(\d+)h/i.exec(v), mi = /(\d+)m/i.exec(v), s = /(\d+)s/i.exec(v);
  return (h ? +h[1] * 3600 : 0) + (mi ? +mi[1] * 60 : 0) + (s ? +s[1] : 0);
}
const hms = (t) => { t = Math.floor(t); return `${Math.floor(t / 3600)}h${Math.floor((t % 3600) / 60)}m${t % 60}s`; };
const fmt = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
};
function parseTime(str) {
  const p = str.trim().split(":").map(Number);
  if (!p.length || p.length > 3 || p.some((x) => !Number.isFinite(x) || x < 0)) return null;
  return p.reduce((a, x) => a * 60 + x, 0);
}

/* ---------- exports -> liste de games (formats "champions-replay" et vgcplanner) ---------- */
let matchCounter = 0;
const ymd = (s = "") => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : "");
const cleanPaste = (p = "") => p.split("\n").filter((l) => !/^-\s*$/.test(l) && !/^Ability: No Ability\s*$/.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
const videoUrl = (ref, t) => (ref ? withT(ref.url, t || 0) : "");
const stripT = (u) => u.replace(/([?&#])t=[0-9hms]+&?/i, "$1").replace(/[?&#]$/, "");
const withT = (u, t) => { const b = stripT(u); return b + (b.includes("?") ? "&" : "?") + "t=" + (/twitch\.tv/i.test(b) ? hms(t) : Math.floor(t)); };
const compact = (a) => (a || []).filter(Boolean);
const isReplay = (o) => !!o && (o.format === "champions-replay" || (Array.isArray(o.turns) && !!o.players));

// Sortie du parseur : une game, avec le timecode de la game (game.start) et de chaque tour (turns[].start)
function replayGame(r) {
  const src = r.source || {}, pl = r.players || {}, gm = r.game || {};
  const me = pl.me?.name || "Joueur 1", opponent = pl.opp?.name || "Joueur 2";
  const ref = sourceRef(src);
  let node = null;
  const turns = r.turns || [];
  for (let i = turns.length - 1; i >= 0; i--) {
    node = { title: "", tags: [], note: "", start: turns[i].start, actions: turns[i].actions || [], children: node ? [node] : [] };
  }
  return {
    me, opponent, archetype: "", channel: src.channel || "", event: src.title || "", round: "",
    name: gm.name || t("replay_name"), date: ymd(src.upload_date),
    winner: gm.winner === "me" ? me : gm.winner === "opp" ? opponent : "",
    vod: videoUrl(ref, gm.start ?? src.start), matchVod: "", matchKey: ++matchCounter,
    sel: {
      me: { lead: compact(pl.me?.lead), back: compact(pl.me?.back) },
      opp: { lead: compact(pl.opp?.lead), back: compact(pl.opp?.back) },
    },
    flow: node ? [node] : [],
    myPaste: cleanPaste(pl.me?.paste), oppPaste: cleanPaste(pl.opp?.paste),
    src: { kind: "replay", raw: r },
  };
}

function normalize(data) {
  if (isReplay(data)) return [replayGame(data)];
  const out = [];
  const info = data.analysis?.source || {};
  const infoRef = sourceRef(info);
  const pairs = (data.teams || []).flatMap((t) => (t.plans || []).map((p) => [t, p]));
  const eventOf = (p) => p.event || fix(p.opponent?.name).split(" · ").slice(1).join(" · ");
  const defaultEvent = pairs.map(([, p]) => eventOf(p)).find(Boolean) || "";

  for (const [team, plan] of pairs) {
    const planName = fix(plan.name);
    const oppName = fix(plan.opponent?.name);
    const parts = planName.split(" - ").map((x) => x.trim());
    const me = team.player || data.analysis?.trainer || team.name;
    let opponent = oppName.includes(" · ") ? oppName.split(" · ")[0] : "";
    let archetype = "";
    if (parts.length >= 3) { opponent = opponent || parts[1]; archetype = parts.slice(2).join(" - "); }
    if (!opponent && /^(.+) vs (.+)$/.test(parts[1] || "")) opponent = parts[1].split(" vs ")[1];
    if (!opponent) { const mv = /^vs\.?\s+(.+)$/i.exec(planName); if (mv) opponent = mv[1].trim(); }
    if (!opponent) { opponent = "Adversaire"; archetype = archetype || oppName.replace(/\s*-\s*$/, ""); }
    if (plan.opponentPlayer) opponent = plan.opponentPlayer;
    if (plan.archetype) archetype = plan.archetype;
    const event = plan.event || (oppName.includes(" · ") ? eventOf(plan) : defaultEvent) || info.title || "";
    const round = plan.round !== undefined ? plan.round : /^(new gameplan|vs\b)/i.test(planName) ? "" : parts[0];
    const matchKey = ++matchCounter;

    (plan.tabs || []).forEach((tab, i) => {
      const s = tab.selection;
      if (!s) return;
      let name = fix(tab.name || "") || `Game ${i + 1}`, result = tab.result || "";
      const num = /^game\s*(\d+)/i.exec(name);
      if (!result) {
        if (/victoire/i.test(name)) result = "win";
        else if (/d[ée]faite/i.test(name)) result = "loss";
        else {                                   // ex : "Game 2 Leonardo win"
          const w = /(\S+)\s+win\b/i.exec(name), k = w ? norm(w[1]) : "";
          if (k.length >= 3 && norm(me).includes(k)) result = "win";
          else if (k.length >= 3 && norm(opponent).includes(k)) result = "loss";
        }
      }
      if (/victoire|d[ée]faite/i.test(name)) name = `Game ${i + 1}`;
      else if (num) name = `Game ${num[1]}`;
      let winner = result === "win" ? me : result === "loss" ? opponent : "";
      if (!winner && (plan.tabs || []).length === 1 && data.analysis?.winner)
        winner = data.analysis.winner === "me" ? me : data.analysis.winner === "opp" ? opponent : "";
      out.push({
        me, opponent, archetype, channel: info.channel || "", event, round, name,
        date: plan.date || ymd(info.upload_date), winner,
        vod: tab.vod || plan.vod || videoUrl(infoRef, info.start),
        matchVod: plan.vod || "", matchKey,
        sel: {
          me: { lead: compact(s.me?.lead), back: compact(s.me?.back) },
          opp: { lead: compact(s.opp?.lead), back: compact(s.opp?.back) },
        },
        flow: tab.flow || [],
        myPaste: team.paste || "",
        oppPaste: plan.opponent?.paste || "",
        src: { data, team, plan, tab },
      });
    });
  }
  return out;
}

/* ---------- presse-papiers ---------- */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* repli ci-dessous */ }
  const ta = el("textarea", { style: "position:fixed;opacity:0" });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}

/* ---------- replays gardés sur cet ordinateur uniquement (localStorage du navigateur) ---------- */
const LOCAL_KEY = "vgc-local";
function localExports() {
  try { const a = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
const saveLocal = (list) => localStorage.setItem(LOCAL_KEY, JSON.stringify(list));   // peut lever une erreur si le stockage est plein
function addLocal(entries) { const list = localExports(); list.push(...entries); saveLocal(list); }

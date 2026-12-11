/* Écriture dans le dépôt GitHub (fichier index.js). Partagé par add.js et import.js. */
const PATH = "index.js";
const HEADER = "/* BANQUE DE REPLAYS : liste d'exports JSON (une ligne par export). */\n";
const cfg = () => { try { return JSON.parse(localStorage.getItem("vgc-gh") || "{}"); } catch { return {}; } };
const dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
const enc = (s) => { let bin = ""; new TextEncoder().encode(s).forEach((b) => (bin += String.fromCharCode(b))); return btoa(bin); };

function gh(init = {}) {
  const c = cfg();
  const url = `https://api.github.com/repos/${c.repo}/contents/${PATH}` + (init.method === "PUT" ? "" : `?ref=${encodeURIComponent(c.branch || "main")}`);
  return fetch(url, { ...init, headers: { Authorization: `Bearer ${c.token}`, Accept: "application/vnd.github+json" } });
}
async function why(r) {
  if (r.status === 401) return t("g_401");
  if (r.status === 403) return t("g_403");
  if (r.status === 404) return t("g_404");
  try { return (await r.json()).message || t("g_err", { n: r.status }); } catch { return t("g_err", { n: r.status }); }
}

// Ajoute des exports (n'importe quel format accepté) à la liste de index.js, en gardant l'en-tête et les exports existants
async function appendExports(entries, label) {
  const c = cfg();
  for (let i = 0; i < 2; i++) {
    const r = await gh();
    let head = HEADER, list = [], sha;
    if (r.ok) {
      const j = await r.json();
      sha = j.sha;
      if (!j.content && j.size > 0) throw new Error(t("g_big"));
      const m = /^([\s\S]*?)window\.VGC_EXPORTS\s*=\s*([\s\S]*?);\s*$/.exec(dec(j.content));
      if (!m) throw new Error(t("g_unread"));
      head = m[1];
      try { list = JSON.parse(m[2]); } catch (e) { throw new Error(t("g_json")); }
    } else if (r.status !== 404) throw new Error(await why(r));
    list.push(...entries);
    const text = head + "window.VGC_EXPORTS = [\n" + list.map((e) => JSON.stringify(e)).join(",\n") + "\n];\n";
    const body = { message: "Ajout : " + label, content: enc(text), branch: c.branch || "main" };
    if (sha) body.sha = sha;
    const p = await gh({ method: "PUT", body: JSON.stringify(body) });
    if (p.ok) return;
    if (p.status !== 409 && p.status !== 422) throw new Error(await why(p));
  }
  throw new Error(t("g_conflict"));
}

// Raccourci : ajoute des "teams" au format vgcplanner
const appendTeams = (teams, label) =>
  appendExports([{ format: "vgc-gameplan-planner", version: 2, regulation: "", teams }], label);

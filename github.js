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
  if (r.status === 401) return "Jeton refusé (expiré ou mal copié).";
  if (r.status === 403) return "Droits insuffisants : le jeton doit avoir « Contents : Read and write » sur ce dépôt.";
  if (r.status === 404) return "Dépôt ou branche introuvable (vérifie le nom et les droits du jeton).";
  try { return (await r.json()).message || "Erreur GitHub " + r.status; } catch { return "Erreur GitHub " + r.status; }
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
      if (!j.content && j.size > 0) throw new Error("index.js dépasse 1 Mo : il faut le scinder en plusieurs fichiers (dis-le moi).");
      const m = /^([\s\S]*?)window\.VGC_EXPORTS\s*=\s*([\s\S]*?);\s*$/.exec(dec(j.content));
      if (!m) throw new Error("index.js illisible : la ligne « window.VGC_EXPORTS = [ … ]; » est introuvable.");
      head = m[1];
      try { list = JSON.parse(m[2]); } catch (e) { throw new Error("index.js n'est pas du JSON valide (virgule en trop ou commentaire dans la liste ?)."); }
    } else if (r.status !== 404) throw new Error(await why(r));
    list.push(...entries);
    const text = head + "window.VGC_EXPORTS = [\n" + list.map((e) => JSON.stringify(e)).join(",\n") + "\n];\n";
    const body = { message: "Ajout : " + label, content: enc(text), branch: c.branch || "main" };
    if (sha) body.sha = sha;
    const p = await gh({ method: "PUT", body: JSON.stringify(body) });
    if (p.ok) return;
    if (p.status !== 409 && p.status !== 422) throw new Error(await why(p));
  }
  throw new Error("Le fichier a changé entre-temps, réessaie.");
}

// Raccourci : ajoute des "teams" au format vgcplanner
const appendTeams = (teams, label) =>
  appendExports([{ format: "vgc-gameplan-planner", version: 2, regulation: "", teams }], label);

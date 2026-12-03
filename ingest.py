#!/usr/bin/env python3
"""Génère un squelette data/<videoId>.json à partir d'une VOD YouTube.

Usage :  python tools/ingest.py "https://www.youtube.com/watch?v=XXXX" --event "NAIC 2026"
Prérequis : pip install yt-dlp

Source des matchs : les chapitres YouTube, sinon les lignes "h:mm:ss Titre" de la description.
Seuls les chapitres de type "Joueur A vs Joueur B" sont gardés (intro, pauses… ignorés).
Les Pokémon (selection) restent vides : à remplir à la main ou par une étape de reconnaissance.
"""
import argparse, json, re, subprocess, sys
from pathlib import Path

VS = re.compile(r"^(?:(?P<round>.*?)\s*[-–:|]\s*)?(?P<a>.+?)\s+(?:vs\.?|VS|Vs)\s+(?P<b>.+)$")
TS = re.compile(r"^\s*(?:(\d+):)?(\d{1,2}):(\d{2})\s+(.+)$")


def chapters(info):
    if info.get("chapters"):
        return [(int(c["start_time"]), c["title"]) for c in info["chapters"]]
    out = []
    for line in (info.get("description") or "").splitlines():
        m = TS.match(line)
        if m:
            h, mi, s, title = m.groups()
            out.append((int(h or 0) * 3600 + int(mi) * 60 + int(s), title.strip()))
    return out


def build(info, event=""):
    vid = info["id"]
    d = info.get("upload_date") or ""
    date = f"{d[:4]}-{d[4:6]}-{d[6:]}" if len(d) == 8 else ""
    empty = {"lead": [], "back": []}
    teams = []
    for t, title in chapters(info):
        m = VS.match(title.strip())
        if not m:
            continue
        a, b, rnd = m["a"].strip(), m["b"].strip(), (m["round"] or "").strip()
        url = f"https://www.youtube.com/watch?v={vid}&t={t}"
        teams.append({
            "name": a, "player": a, "paste": "", "pokemon": [],
            "plans": [{
                "name": f"{rnd} - {a} vs {b}" if rnd else f"{a} vs {b}",
                "opponent": {"name": f"{b} · {event}" if event else b, "paste": ""},
                "date": date, "vod": url,
                "tabs": [{"name": "Game 1", "result": "", "vod": url,
                          "selection": {"me": dict(empty), "opp": dict(empty)}, "flow": []}],
            }],
        })
    return {"format": "vgc-gameplan-planner", "version": 2, "regulation": "", "teams": teams}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--event", default="")
    ap.add_argument("--info", help="JSON yt-dlp déjà téléchargé (test hors ligne)")
    args = ap.parse_args()

    if args.info:
        info = json.loads(Path(args.info).read_text(encoding="utf-8"))
    else:
        raw = subprocess.run(["yt-dlp", "-J", "--skip-download", args.url],
                             capture_output=True, text=True, check=True).stdout
        info = json.loads(raw)

    data = build(info, args.event)
    if not data["teams"]:
        sys.exit("Aucun chapitre 'A vs B' trouvé : ajoute les matchs à la main.")
    out = Path(__file__).resolve().parent.parent / "data" / f"{info['id']}.json"
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    idx = out.parent / "index.json"
    files = json.loads(idx.read_text(encoding="utf-8")) if idx.exists() else []
    if out.name not in files:
        idx.write_text(json.dumps(files + [out.name], indent=1), encoding="utf-8")
    print(f"{len(data['teams'])} matchs -> {out}")


if __name__ == "__main__":
    main()

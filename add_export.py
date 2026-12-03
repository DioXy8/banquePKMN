#!/usr/bin/env python3
"""Ajoute un export vgcplanner (JSON) au site.

Usage :  python tools/add_export.py mon_export.json
Crée data/<nom>.js et ajoute la balise <script> dans index.html. Aucun serveur nécessaire.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
END = "<!-- /DATA -->"


def register(name, data):
    name = re.sub(r"[^A-Za-z0-9_-]", "-", name)
    (ROOT / "data").mkdir(exist_ok=True)
    js = "(window.VGC_EXPORTS = window.VGC_EXPORTS || []).push(" + json.dumps(data, ensure_ascii=False) + ");\n"
    (ROOT / "data" / f"{name}.js").write_text(js, encoding="utf-8")
    page = ROOT / "index.html"
    html = page.read_text(encoding="utf-8")
    tag = f'<script src="data/{name}.js"></script>'
    if tag not in html:
        page.write_text(html.replace(END, f"{tag}\n  {END}"), encoding="utf-8")
    return name


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    print("ajouté :", register(src.stem, json.loads(src.read_text(encoding="utf-8"))))

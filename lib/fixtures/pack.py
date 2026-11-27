"""[INPUT]: Original bytes and evidence manifests under public/demo and public/scenarios.
[OUTPUT]: Writes evidence-bytes.json with one compressed original per public path.
[POS]: Regenerates the application bundle for disconnected scenario selection.
[PROTOCOL]: Update this header on change, then check AGENTS.md
"""
import base64
import gzip
import json
from pathlib import Path

here = Path(__file__).resolve().parent
public = here.parents[1] / "public"
hero = json.loads((public / "demo/fixture.json").read_text())
variants = json.loads((public / "scenarios/index.json").read_text())["cases"]
packed = {}
for directory, manifests in [("demo", [hero]), ("scenarios", variants)]:
    for manifest in manifests:
        for entry in manifest["evidence"]:
            path = f"{directory}/{entry['filename']}"
            compressed = gzip.compress((public / path).read_bytes(), mtime=0)
            packed[path] = base64.b64encode(compressed).decode("ascii")

(here / "evidence-bytes.json").write_text(json.dumps(packed, indent=2) + "\n")

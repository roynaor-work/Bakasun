"""Bundle the local sources into a file-openable prototype without dependencies."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return (ROOT / name).read_text(encoding="utf-8")

module = read("credits.mjs").replace("export function renderCredits", "function renderCredits")
imports = """import {renderCredits} from './credits.mjs';
import entries from './credits.json' with {type: 'json'};
"""
app = read("prototype.mjs")
if not app.startswith(imports):
    raise ValueError("Update the offline bundle for the prototype imports")
app = app.removeprefix(imports)
data = read("credits.json").replace("<", r"\u003c")
html = f'''<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>תודות ורישיונות · האי</title>
<style>{read("credits.css")}</style>
<main></main>
<script type="module">
{module}
const entries = {data};
{app}
</script>
</html>
'''
(ROOT / "index.html").write_bytes(html.encode("utf-8"))

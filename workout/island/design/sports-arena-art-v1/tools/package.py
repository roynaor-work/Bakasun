"""Package and verify the offline capture set. Reads the runner's output directory."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
import sys

from PIL import Image, ImageStat

PACK = Path(__file__).resolve().parents[1]
VERIFICATION = PACK / "verification"
LEVELS = ("before", "mid", "high")
GAMES = {"soccer": "כדורגל", "hoops": "כדורסל"}
SCENES = {
    "broadcast": "מצלמת משחק",
    "sideline": "קו צד",
    "near-end": "ליד השער או הסל",
    "wide": "מבט רחב",
    "net-impulse": "תקריב רשת בפגיעה מדומה",
    "reverse": "היציע מהצד הנגדי",
}
REFS = {
    "render-quality-v1": "2359d3fe8f0b749950a6f23994e7d060f6b5f864",
    "render-quality-games-v1": "f6b66b20904dd28bc753f13f165c2af476f1014d",
    "kits-v1": "685e0a09d0f907bba16a24da3377171b2c593ee6",
    "character-readability-v1": "59ba3e33335a6fe2c4e372f89f20d2fdaa1bd96f",
}


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def info(file):
    with Image.open(file) as image:
        image.verify()
        dimensions = list(image.size)
        assert image.format == "WEBP", file
    return {"file": file.relative_to(PACK).as_posix(), "size": dimensions,
            "bytes": file.stat().st_size, "sha256": digest(file)}


def gallery(rows):
    header = """<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>השוואת עיצוב אולם ואצטדיון</title>
<style>
  * { box-sizing: border-box; }
  body { margin: auto; padding: clamp(16px, 3vw, 42px); max-width: 1740px;
    background: #10171b; color: #edf1f0; font: 16px/1.55 system-ui, sans-serif; }
  a { color: #a8ddd4; }
  h1, h2, h3, p { margin: 0 0 .6rem; }
  section { margin-block: 2.6rem; }
  article { margin-block: 1.8rem; }
  .frames { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; direction: ltr; }
  figure { margin: 0; direction: rtl; }
  img { display: block; width: 100%; height: auto; border: 1px solid #4d6269; border-radius: 3px; }
  figcaption { color: #c7d5d6; padding-block: .3rem; }
  @media (max-width: 720px) { .frames { grid-template-columns: 1fr; } }
</style>
<main>
<h1>עיצוב אולם ואצטדיון</h1>
<p>פריימים מזירות הייחוס המקומיות. אותו טיק ואותה מצלמה בכל שורה.</p>
<p>לחיצה על צילום פותחת אותו בגודל מלא. <a href="../REPORT.md">דוח מדידות ומגבלות</a></p>"""
    page = [header]
    titles = {"before": "לפני", "mid": "אחרי · mid", "high": "אחרי · high"}
    for sport, heading in GAMES.items():
        page.append(f"<section><h2>{heading}</h2>")
        for row in rows[sport]:
            name = SCENES[row["name"]]
            page.append(f'<article><h3>{name}</h3><div class="frames">')
            for level in LEVELS:
                file = Path(row["captures"][level]["file"]).name
                label = titles[level]
                page.append(f'<figure><a href="{file}"><img src="{file}" width="844" height="390" '
                            f'loading="lazy" alt="{heading} · {name} · {label}"></a><figcaption>{label}</figcaption></figure>')
            page.append("</div></article>")
        page.append("</section>")
    page.append("</main>")
    return "\n".join(page) + "\n"


def package(source):
    run = json.loads((source / "measurements.json").read_text())
    assert not run["errors"] and not run["blocked"]
    assert set(run["games"]) == set(GAMES)
    manifest = {"base": run["base"], "references": REFS, "textures": [], "scenes": {}}
    for texture in sorted((PACK / "textures").glob("*/*.webp")):
        record = info(texture)
        limit = 512 if texture.parent.name == "mid" else 1024
        assert max(record["size"]) <= limit
        manifest["textures"].append(record)
    assert len(manifest["textures"]) == 18
    for game, row in run["games"].items():
        shots = row["scenes"]
        assert [r["name"] for r in shots] == list(SCENES)
        manifest["scenes"][game] = []
        source_hashes = set()
        for scene in shots:
            counts = Counter(block["level"] for block in scene["blocks"])
            assert counts == {level: run["passes"] * 2 for level in LEVELS}
            for block in scene["blocks"]:
                assert block["pose"] == scene["pose"] and block["buffer"] == [844, 390]
                assert len(block["samples"]) == run["samplesPerBlock"]
                assert all(0 < sample < 10000 for sample in block["samples"])
            record = {"name": scene["name"], "tick": scene["tick"], "pose": scene["pose"], "captures": {},
                      "meanMs": {level: round(mean(v for b in scene["blocks"] if b["level"] == level
                                                   for v in b["samples"]), 4) for level in LEVELS}}
            for level, filename in scene["captures"].items():
                png = source / filename
                png_hash = digest(png)
                assert png_hash not in source_hashes
                source_hashes.add(png_hash)
                file = VERIFICATION / (png.stem + ".webp")
                with Image.open(png) as shot:
                    shot = shot.convert("RGB")
                    assert shot.size == (844, 390)
                    assert max(ImageStat.Stat(shot).stddev) > 12
                    shot.save(file, "WEBP", quality=93, method=6)
                record["captures"][level] = {**info(file), "sourcePngSha256": png_hash}
            manifest["scenes"][game].append(record)
    (VERIFICATION / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (VERIFICATION / "measurements.json").write_text(json.dumps(run, indent=2) + "\n")
    (VERIFICATION / "index.html").write_text(gallery(manifest["scenes"]))
    files = [p for p in PACK.rglob("*") if p.is_file()]
    byte_count = sum(p.stat().st_size for p in files)
    assert len(files) <= 80 and byte_count <= 20_000_000, (len(files), byte_count)
    print(f"Verified 18 textures, 36 frames, {len(files)} files, {byte_count:,} bytes")


if __name__ == "__main__":
    package(Path(sys.argv[1]))

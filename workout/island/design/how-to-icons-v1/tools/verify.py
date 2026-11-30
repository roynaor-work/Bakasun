"""Check the package and capture the offline preview with installed Chromium."""
import argparse
import html
from importlib.metadata import version
import json
from pathlib import Path
import re
from shutil import which
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
NS = "{http://www.w3.org/2000/svg}"
WIDTHS = [288, 144]
GAMES = {"soccer", "streetSlam", "tennis", "islandRacing", "alpineRush",
         "fireRescue", "alienDefense", "navalDuel", "boarDefense"}
COLUMNS = ("Approach", "Touch / aim", "Outcome")
TOUCH_TIME = {
    "soccer-pass": .86, "soccer-slide": .85, "hoops-pass": .86, "hoops-block": .86,
    "tennis-hit": 1.75, "tennis-serve": 1.86, "tennis-lob": 1.76, "tennis-drop": 1.76,
    "racing-nitro": .86, "racing-pit": .84, "ski-league-boost": .86, "ski-league-trick": 1.62,
    "fire-refill": .80, "fire-approach": .8, "fire-ladder": 1.58, "fire-moving": 1.58,
    "fire-sequence": 2.59, "fire-wind": 1.58, "alien-missile": .85, "alien-boss": .85,
    "naval-lock": 2.49, "naval-torpedo": .86, "boar-garage": .88,
}
OUTCOME_TIME = {"fire-spray": 3.25, "fire-moving": 3.5, "fire-sequence": 3.88,
                "fire-wind": 3.57, "ski-duck": 1.88, "fire-ladder": 3.57, "naval-lock": 3.59, "racing-pit": 3.24}
ALLOWED_TAGS = {"svg", "defs", "linearGradient", "stop", "clipPath", "marker", "path",
                "g", "rect", "ellipse", "circle", "animate", "animateTransform"}


def package_check(manifest):
    assert len(manifest["baseCommit"]) == 40
    assert set(manifest["games"]) == GAMES
    used = set()
    for game in manifest["games"].values():
        for group in [game, *game.get("variants", {}).values()]:
            assert group["beforeStage"]["1"]
            for stage, clips in group["beforeStage"].items():
                assert str(int(stage)) == stage and int(stage) >= 1 and clips
                assert len(clips) == len(set(clips))
                used.update(clips)
            used.update(group["beforeMechanic"].values())
    assert used == set(manifest["demos"])
    assert {path.name for path in (ROOT / "demos").glob("*.svg")} == {
        Path(item["file"]).name for item in manifest["demos"].values()}

    measurements = {}
    for clip, item in manifest["demos"].items():
        assert item["file"] == f"demos/{clip}.svg"
        path = ROOT / item["file"]
        svg = ET.parse(path).getroot()
        assert path.stat().st_size <= 40_000 and svg.attrib["viewBox"] == "0 0 320 180"
        tags = [node.tag.removeprefix(NS) for node in svg.iter()]
        assert set(tags) <= ALLOWED_TAGS
        ids = [node.get("id") for node in svg.iter() if node.get("id")]
        assert len(set(ids)) == len(ids) and "hand" in ids
        assert not "".join(svg.itertext()).strip()
        animations = 0
        for node in svg.iter():
            for key, value in node.attrib.items():
                assert key not in {"href", "src", "style"} and not key.startswith("on")
                if "url(" in value:
                    target = re.fullmatch(r"url\(#([\w-]+)\)", value)
                    assert target and target[1] in ids, (clip, value)
            if node.tag not in {NS+"animate", NS+"animateTransform"}:
                continue
            animations += 1
            times = [float(value) for value in node.get("keyTimes").split(";")]
            assert times[0] == 0 and times[-1] == 1
            assert all(a < b for a, b in zip(times, times[1:])), (clip, times, node.attrib)
            assert len(node.get("values").split(";")) == len(times)
            assert node.get("repeatCount") == "indefinite"
            assert float(node.get("dur").removesuffix("s")) == item["durationSeconds"]
        assert animations > 2 and 3 <= item["durationSeconds"] <= 5
        measurements[clip] = {"bytes": path.stat().st_size, "seconds": item["durationSeconds"],
                              "animations": animations}
    return measurements


def preview_check(context, output, manifest, route_local):
    clip_ids = set(manifest["demos"])
    entry_url = (ROOT / "preview.html").as_uri()
    allowed = {entry_url, *((ROOT / demo["file"]).as_uri() for demo in manifest["demos"].values())}
    if route_local:
        # Chromium policies may disable file URLs. Playwright serves disk bytes
        # directly to this synthetic loopback origin, with the browser offline.
        origin = "http://127.0.0.1:8765/"
        entry_url = origin + "preview.html"
        allowed = {entry_url, *(origin + demo["file"] for demo in manifest["demos"].values())}

        def serve(route):
            url = route.request.url
            if url not in allowed:
                route.abort()
                return
            file = ROOT / urlsplit(url).path.lstrip("/")
            mime = "image/svg+xml" if file.suffix == ".svg" else "text/html; charset=utf-8"
            route.fulfill(path=file, content_type=mime)

        context.route("**/*", serve)
    page = context.new_page()
    errors = []
    requests = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda event: errors.append(event.text) if event.type == "error" else None)
    page.on("request", lambda request: requests.append(request.url))
    page.goto(entry_url)
    page.wait_for_function("Array.from(document.images).every(img => img.complete && img.naturalWidth === 320)")
    assert set(page.locator("[data-clip]").evaluate_all("nodes => nodes.map(n => n.dataset.clip)")) == clip_ids
    assert page.locator("img").count() == 2 * len(clip_ids)
    assert page.locator("nav a").count() == len(GAMES)
    assert page.locator("html").get_attribute("data-theme") == "dark"
    dimensions = page.locator("[data-clip] img").evaluate_all(
        "nodes => nodes.map(n => [n.clientWidth, n.clientHeight])")
    assert {tuple(pair) for pair in dimensions} == {(288, 162), (144, 81)}
    sample_image = page.locator("img").first
    first_frame = sample_image.screenshot(type="png")
    # The SVG may already be in its still payoff phase when the page finishes loading.
    # Sample for an entire loop before declaring native img playback static.
    for _ in range(18):
        page.wait_for_timeout(280)
        if sample_image.screenshot(type="png") != first_frame:
            break
    else:
        raise AssertionError("Native SVG image stayed static through a full loop")
    page.screenshot(path=output / "preview-dark.jpg", type="jpeg", quality=86, full_page=True)

    page.locator("#theme").click()
    assert page.locator("html").get_attribute("data-theme") == "light"
    assert page.locator("#theme").get_attribute("aria-pressed") == "false"
    page.screenshot(path=output / "preview-light.jpg", type="jpeg", quality=86)
    page.locator("#labels").click()
    assert not page.locator(".caption").first.is_visible()
    page.locator("#labels").click()
    assert page.locator(".caption").first.is_visible()
    page.locator("#theme").click()

    viewport = {"width": 390, "height": 844}
    page.set_viewport_size(viewport)
    assert page.locator("html").evaluate("node => node.scrollWidth") == viewport["width"]
    assert page.locator(".frames").first.evaluate(
        "node => Array.from(node.querySelectorAll('img'), img => img.clientWidth)") == WIDTHS
    page.screenshot(path=output / "preview-mobile.jpg", type="jpeg", quality=86)
    assert not errors, errors
    assert requests and set(requests) == allowed, set(requests) ^ allowed
    page.close()
    return {"desktopViewport": [1200, 880], "mobileViewport": list(viewport.values()),
            "images": len(dimensions), "nativeImageMotionVerified": True,
            "loadMode": "local Playwright routes" if route_local else "file URLs",
            "externalRequests": 0, "browserErrors": len(errors)}


def storyboard(page, output, manifest, clips, part):
    rows = []
    for clip in clips:
        item = manifest["demos"][clip]
        source = (ROOT / item["file"]).read_text(encoding="utf-8")
        encoded = html.escape(source, quote=True)
        times = [.31, TOUCH_TIME.get(clip, 1.43), OUTCOME_TIME.get(clip, 3.11)]
        frames = "".join(f'<iframe title="{phase}" data-time="{time}" srcdoc="{encoded}"></iframe>'
                         for phase, time in zip(COLUMNS, times))
        rows.append(f'<section><p>{clip}</p><div>{frames}</div></section>')
    page.set_content(
        """<!doctype html><meta charset="utf-8">
        <style>
          * { box-sizing:border-box }
          body {margin:0;padding:14px 16px;background:#101b2d;color:#f7fbff;font:14px system-ui}
          header,section div { display:grid;grid-template-columns:repeat(3,216px);gap:8px }
          header {color:#a6bbce}
          p {margin:7px 0 3px}
          iframe {width:216px;height:121.5px;border:0;display:block}
        </style><header>"""
        + "".join(f"<span>{phase}</span>" for phase in COLUMNS) + "</header>" + "".join(rows))
    page.wait_for_function("""Array.from(document.querySelectorAll('iframe')).every(
        frame => frame.contentDocument?.querySelector('svg'))""")
    browser_frames = page.locator("iframe").evaluate_all("""frames => frames.map(frame => {
        const svg = frame.contentDocument.querySelector('svg');
        svg.setAttribute('width', '216');
        svg.setAttribute('height', '121.5');
        frame.contentDocument.body.style.cssText = 'margin:0;overflow:hidden;background:#101b2d';
        const fixed = Number(frame.dataset.time);
        svg.pauseAnimations();
        svg.setCurrentTime(fixed);
        const hand = svg.querySelector('#hand');
        const position = () => {
            const matrix = hand.transform.animVal.getItem(0).matrix;
            return [matrix.e, matrix.f];
        };
        const parked = position();
        svg.setCurrentTime(fixed + 4.5);
        const repeated = position();
        svg.setCurrentTime(fixed);
        return {time: svg.getCurrentTime(), parked, repeated};
    })""")
    for i, sample in enumerate(browser_frames):
        clip = clips[i // 3]
        phase = i % 3
        expected = [.31, TOUCH_TIME.get(clip, 1.43), OUTCOME_TIME.get(clip, 3.11)][phase]
        assert abs(sample["time"] - expected) < .002, sample
        assert all(abs(a-b) < .15 for a, b in zip(sample["parked"], sample["repeated"])), (clip, sample)
    for index, clip in enumerate(clips):
        before, touch, _ = browser_frames[index*3:index*3+3]
        assert before["parked"] != touch["parked"], (clip, before, touch)
    page.screenshot(path=output / f"frames-{part}.jpg", type="jpeg", quality=87, full_page=True)
    return len(browser_frames)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", default=which("chromium"))
    parser.add_argument("--output", type=Path, default=ROOT / "verification")
    parser.add_argument("--route-local", action="store_true", help="Serve local files through Playwright without sockets")
    args = parser.parse_args()
    assert args.browser, "Pass the path to an installed Chromium executable"
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((ROOT / "manifest.json").read_text())
    measurements = package_check(manifest)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.browser, headless=True)
        context = browser.new_context(viewport={"width": 1200, "height": 880}, offline=True,
                                      service_workers="block")
        preview = preview_check(context, args.output, manifest, args.route_local)
        context.close()
        storyboard_context = browser.new_context(viewport={"width": 696, "height": 800}, offline=True)
        page = storyboard_context.new_page()
        ids = list(manifest["demos"])
        frame_count = 0
        for part, offset in enumerate(range(0, len(ids), 11), 1):
            frame_count += storyboard(page, args.output, manifest, ids[offset:offset+11], part)
        results = {"baseCommit": manifest["baseCommit"], "chromium": browser.version,
                   "playwright": version("playwright"), "preview": preview,
                   "storyboardFrames": frame_count, "loopRepeatsChecked": frame_count,
                   "measurements": measurements}
        browser.close()
    (args.output / "measurements.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    files = [file for file in ROOT.rglob("*") if file.is_file()]
    assert len(files) <= 60 and sum(file.stat().st_size for file in files) <= 3_000_000
    print(f"{len(measurements)} clips, {frame_count} sampled frames, {len(files)} files")


if __name__ == "__main__":
    main()

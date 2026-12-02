"""Offline Chromium check. Requires an existing Playwright and Chromium installation."""
import sys
sys.dont_write_bytecode = True

from argparse import ArgumentParser
from base64 import b64encode
import json
from pathlib import Path
from shutil import which
from zipfile import ZipFile

from playwright.sync_api import Error, sync_playwright
from verify import ROOT, require
from svg import HEIGHT, OPTION_H, OPTION_W, OPTION_X, OPTION_Y, WIDTH, render

RASTER_CHECK = r"""
async ({rows, offsets, top, width, height, size}) => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = size;
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  const results = [];
  for (const {id, url} of rows) {
    const img = new Image();
    img.src = url;
    await img.decode();
    ctx.clearRect(0, 0, ...size);
    ctx.drawImage(img, 0, 0, ...size);
    const previous = [];
    let smallestInk = Infinity;
    for (const x of offsets) {
      const pixels = ctx.getImageData(x + 8, top + 8, width - 16, height - 16).data;
      let ink = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] >= 200 && Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 95) ink++;
      }
      if (previous.some(other => other.every((color, i) => color === pixels[i]))) {
        throw new Error(id + " has identical rendered choice regions");
      }
      previous.push(pixels);
      smallestInk = Math.min(smallestInk, ink);
    }
    results.push(smallestInk);
  }
  return results;
}
"""

BOX_CHECK = r"""
({offsets, top, width, height, size}) => {
  return [...document.querySelectorAll(".boards:not([hidden]) .game")].flatMap(game => {
    const art = game.querySelector(".art").getBoundingClientRect();
    return [...game.querySelectorAll(".choice")].map((choice, i) => {
      const box = choice.getBoundingClientRect();
      const scale = art.width / size[0];
      const expected = [art.left + offsets[i] * scale, art.top + top * scale,
                        width * scale, height * scale];
      const actual = [box.left, box.top, box.width, box.height];
      return {width: box.width, height: box.height, error: Math.max(
                ...actual.map((value, j) => Math.abs(value - expected[j])),
                Math.abs(art.height - size[1] * scale)
              )};
    });
  });
}
"""

GEOMETRY = {"offsets": list(OPTION_X), "top": OPTION_Y, "width": OPTION_W, "height": OPTION_H,
            "size": [WIDTH, HEIGHT]}
VIEWPORTS = [(320, 780), (390, 844), (768, 1024), (1160, 920)]


def data_url(svg):
    return "data:image/svg+xml;base64," + b64encode(svg).decode()


def with_art(page, directory, puzzles, monochrome):
    least_ink = (WIDTH * HEIGHT, "")
    with ZipFile(directory / "puzzles-svg.zip") as archive:
        for start in range(0, len(puzzles), 24):
            rows = []
            for p in puzzles[start:start + 24]:
                art = render(p, mono=True).encode() if monochrome else archive.read(p["svg"])
                rows.append({"id": p["id"], "url": data_url(art)})
            result = page.evaluate(RASTER_CHECK, {**GEOMETRY, "rows": rows})
            least_ink = min(least_ink, *((ink, row["id"]) for ink, row in zip(result, rows, strict=True)))
    pixels, puzzle_id = least_ink
    require(pixels >= 20, f"{puzzle_id} choice has insufficient dark pixels: {pixels}")
    return pixels


def check_preview(page, puzzles):
    lookup = {p["id"]: p for p in puzzles}
    total_boxes, total_clicks, examples = 0, 0, 0
    min_width, min_height, max_alignment_error = WIDTH, HEIGHT, 0
    ages = range(7, 13)
    for width, height in VIEWPORTS:
        page.set_viewport_size({"width": width, "height": height})
        for age in ages:
            page.locator(f'button[data-age="{age}"]').click()
            visible = page.locator(".boards:not([hidden]) .card")
            require(visible.count() == 10, f"age {age} doesn't show ten cards")
            require(page.evaluate("document.documentElement.scrollWidth === innerWidth"), "horizontal overflow")
            boxes = page.evaluate(BOX_CHECK, GEOMETRY)
            require(len(boxes) == 40 and max(box["error"] for box in boxes) <= 1,
                    f"answer hit boxes don't align at width {width}, age {age}")
            min_width = min(min_width, *(box["width"] for box in boxes))
            min_height = min(min_height, *(box["height"] for box in boxes))
            max_alignment_error = max(max_alignment_error, *(box["error"] for box in boxes))
            total_boxes += len(boxes)
            require(page.locator(".boards:not([hidden]) .art").evaluate_all(
                """imgs => imgs.every(img => img.complete && img.naturalWidth > 0)"""
            ), "an embedded preview image did not decode")
            require(page.locator(".boards:not([hidden]) .game").evaluate_all(
                """games => games.every(game => game.innerText.trim() === "")"""
            ), "visible words inside a game")
            if width != 390:
                continue
            kinds = set()
            for card in visible.all():
                p = lookup[card.get_attribute("data-id")]
                require(p["age"] == age, "preview shows a card from a different age")
                kinds.add(p["type"])
                right = card.locator(f'.choice[data-option="{p["answer"]}"]')
                wrong = card.locator(f'.choice:not([data-option="{p["answer"]}"])').first
                wrong.tap()
                require(wrong.get_attribute("data-result") == "wrong", "wrong-answer feedback")
                right.tap()
                require(right.get_attribute("data-result") == "right", "right-answer feedback")
                require(wrong.get_attribute("data-result") is None, "stale wrong-answer feedback")
                total_clicks += 2
            require(len(kinds) == 8, f"preview at age {age} should sample all types")

    require(min(min_width, min_height) >= 44, "touch target under 44 css pixels")
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator('button[data-age="7"]').click()
    distinct_demos = page.evaluate("""() => {
      const ids = new Set([...document.querySelectorAll(".card")].map(card => card.dataset.id));
      return [...document.querySelectorAll("template")].every(demo => !ids.has(demo.dataset.id));
    }""")
    require(distinct_demos, "a demonstration gives away a preview puzzle")
    for button in page.locator(".boards:not([hidden]) .example").all()[:8]:
        button.focus()
        page.keyboard.press("Enter")
        require(page.locator("dialog").evaluate("dialog => dialog.open"), "visual demo button")
        require(page.locator("dialog .example-result").count() == 1, "no solved visual option")
        page.keyboard.press("Escape")
        require(not page.locator("dialog").evaluate("dialog => dialog.open"), "Escape didn't close demo")
        examples += 1

    return {"ages": len(ages), "previewCards": len(ages) * 10, "viewports": VIEWPORTS,
            "hitBoxes": total_boxes, "touchChoices": total_clicks, "keyboardDemos": examples,
            "minimumTouchBoxCSSPx": [round(min_width, 2), round(min_height, 2)],
            "maximumChoiceAlignmentErrorCSSPx": round(max_alignment_error, 3)}


def capture_preview(page, out):
    out.mkdir(parents=True, exist_ok=True)
    page.set_viewport_size({"width": 1160, "height": 920})
    page.screenshot(path=str(out / "desktop-age7.png"), animations="disabled")
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator('button[data-age="12"]').click()
    page.locator(".mono").click()
    require(page.locator("body").evaluate("body => body.classList.contains('monochrome')"), "gray toggle")
    page.evaluate("scrollTo(0, 0)")
    page.screenshot(path=str(out / "mobile-age12-gray.png"), full_page=True, animations="disabled")
    page.locator(".mono").click()
    session = page.context.new_cdp_session(page)
    session.send("Emulation.setEmulatedVisionDeficiency", {"type": "deuteranopia"})
    page.locator('button[data-age="7"]').click()
    page.locator('.boards:not([hidden]) .example[data-type="maze"]').first.click()
    page.screenshot(path=str(out / "mobile-age7-maze-deuteranopia.png"), animations="disabled")
    page.locator("dialog .close").click()
    require(not page.locator("dialog").evaluate("dialog => dialog.open"), "close control")
    session.detach()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT)
    parser.add_argument("--chromium", default=which("chromium"))
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    directory = args.input.resolve()
    puzzles = json.loads((directory / "puzzles.json").read_bytes())["puzzles"]
    source = directory / "preview.html"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        context = browser.new_context(offline=True, has_touch=True)
        page = context.new_page()
        requests, page_errors = [], []

        def observe(request):
            if request.url.startswith(("https:", "http:", "ws:", "wss:")):
                requests.append(request.url)

        context.on("request", observe)
        try:
            page.goto(source.as_uri())
            preview_mode = "file URL"
        except Error as error:
            # Some managed browsers disallow file URLs. Load those same bytes
            # directly into a blank document, with the context still offline.
            if "ERR_BLOCKED_BY_ADMINISTRATOR" not in str(error):
                raise
            page.close()
            page = context.new_page()
            page.set_content(source.read_text(encoding="utf-8"))
            preview_mode = "HTML bytes in about:blank after ERR_BLOCKED_BY_ADMINISTRATOR for file URL"

        page.on("pageerror", lambda error: page_errors.append(str(error)))
        stats = check_preview(page, puzzles)
        if args.screenshots is not None:
            capture = context.new_page()
            capture.on("pageerror", lambda error: page_errors.append(str(error)))
            if preview_mode == "file URL":
                capture.goto(source.as_uri())
            else:
                capture.set_content(source.read_text(encoding="utf-8"))
            capture_preview(capture, args.screenshots)
            capture.close()
        color_ink = with_art(page, directory, puzzles, False)
        neutral_ink = with_art(page, directory, puzzles, True)
        require(not requests, "preview tried to use the network")
        require(not page_errors, "preview JavaScript errors: " + ", ".join(page_errors))
        stats.update({"chromium": browser.version, "previewMode": preview_mode, "networkRequests": len(requests),
                      "pageErrors": len(page_errors), "archiveSvgRasters": len(puzzles),
                      "mergedHueSvgRasters": len(puzzles),
                      "minimumDarkPixelsInsideAChoice": {"archive": color_ink, "mergedHues": neutral_ink}})
        browser.close()
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()

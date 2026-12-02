#!/usr/bin/env python3
"""Probe a staged web bundle in headless Chromium with all HTTP routed in process."""
import argparse
import json
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright


ORIGIN = "https://store-bundle.invalid"


def probe(bundle, chromium):
    package = bundle.resolve()
    result = {
        "external_requests_blocked": [],
        "local_non_read_requests_blocked": [],
        "missing_paths": [],
        "release_checks": 0,
        "wasm_requests": [],
        "page_errors": [],
        "screens": {},
    }

    def serve(route):
        request = route.request
        parsed = urlsplit(request.url)
        if f"{parsed.scheme}://{parsed.netloc}" != ORIGIN:
            result["external_requests_blocked"].append(request.url)
            route.abort()
            return
        if request.method not in {"GET", "HEAD"}:
            result["local_non_read_requests_blocked"].append(request.method + " " + parsed.path)
            route.abort()
            return

        rel = unquote(parsed.path).lstrip("/") or "index.html"
        file = (package / rel).resolve()
        if not file.is_relative_to(package) or not file.is_file():
            result["missing_paths"].append(rel)
            route.fulfill(status=404, body="Missing in bundle")
            return
        if rel == "release.json" and "check=" in parsed.query:
            result["release_checks"] += 1
        if file.suffix == ".wasm":
            result["wasm_requests"].append(rel)
        content_type = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        route.fulfill(path=str(file), content_type=content_type)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=chromium,
            args=[
                "--disable-background-networking", "--no-proxy-server",
                "--host-resolver-rules=MAP * ~NOTFOUND",
                "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
            ],
        )
        result["chromium"] = browser.version
        context = browser.new_context(
            viewport={"width": 844, "height": 390},
            locale="he-IL",
            timezone_id="Asia/Jerusalem",
            service_workers="block",
            has_touch=True,
        )
        context.route("**/*", serve)
        context.add_init_script("""
            window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 750);
            window.cancelAnimationFrame = clearTimeout;
        """)
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on("pageerror", lambda error: result["page_errors"].append(str(error)))
        page.goto(f"{ORIGIN}/", wait_until="domcontentloaded")
        avatar = page.locator("[data-action=avatar-start]")
        avatar.evaluate("(element) => element.click()")
        page.locator(".hud").wait_for()
        result["screens"]["city_boot"] = True
        result["screens"]["save_after_avatar"] = page.evaluate(
            "JSON.parse(localStorage.getItem('island.v1')).avatar.created"
        )
        page.reload(wait_until="domcontentloaded")
        page.locator(".hud").wait_for()
        result["screens"]["save_survives_reload"] = (
            not avatar.is_visible()
            and page.evaluate("JSON.parse(localStorage.getItem('island.v1')).avatar.created")
        )
        result["screens"]["offline_worker_supported_by_bundle"] = page.evaluate(
            """async () => (await import('/ui/offline.mjs')).offlineSupported()"""
        )
        parent = page.locator("[data-action=parent]")
        parent.dispatch_event("keydown", {"key": "Enter"})
        page.locator("[data-action=export]").wait_for()
        parent.dispatch_event("keyup", {"key": "Enter"})
        result["screens"]["parent_file_tools_visible"] = all(
            page.locator(f"[data-action={action}]").is_visible()
            for action in ("export", "import", "copy", "reset-game")
        )
        page.locator("[data-action=close-modal]").first.evaluate("(element) => element.click()")
        page.locator("[data-action=quick-games]").evaluate("(element) => element.click()")
        library = page.locator("[data-game-library]")
        library.wait_for()
        result["screens"]["catalog_ids"] = library.locator("[data-game]").evaluate_all(
            "(cards) => cards.map(card => card.dataset.game)"
        )
        for game in ("tennis", "islandRacing", "streetSlam", "alpineRush"):
            library.locator(f'[data-game="{game}"] [data-action=game-enter]').evaluate("(element) => element.click()")
            home = page.locator(f'[data-game-home="{game}"]')
            home.wait_for()
            result["screens"][f"{game}_home"] = home.locator("[data-action=game-play]").is_visible()
            home.locator("[data-action=game-library-back]").evaluate("(element) => element.click()")
            library.wait_for()
        browser.close()
    for key in (
        "external_requests_blocked", "local_non_read_requests_blocked",
        "missing_paths", "wasm_requests", "page_errors",
    ):
        result[key] = sorted(set(result[key]))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    args = parser.parse_args()
    print(json.dumps(probe(args.bundle, args.chromium), indent=2, ensure_ascii=False))

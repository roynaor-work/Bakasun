import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWPORTS = (360, 768, 1280)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_BIN", "/usr/bin/chromium"),
        args=["--disable-background-networking", "--no-sandbox"],
    )
    banks = [question for domain in ("science", "geo")
             for question in json.loads((ROOT / "data" / f"{domain}.json").read_text())]
    by_id = {question["id"]: question for question in banks}
    rows = []
    for width in VIEWPORTS:
        context = browser.new_context(viewport={"width": width, "height": 900},
                                      offline=True, service_workers="block")
        context.route("http://**/*", lambda route: route.abort())
        context.route("https://**/*", lambda route: route.abort())
        page = context.new_page()
        errors, requests, console_errors = [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: requests.append(request.url))
        page.on("console", lambda message: console_errors.append(message.text)
                if message.type == "error" else None)
        # Read the local file and render it without a server or navigation.
        page.set_content((ROOT / "sample.html").read_text(encoding="utf-8"))
        assert page.locator("html").get_attribute("dir") == "rtl"
        assert page.locator("nav button").count() == 6
        assert page.locator("audio, video, iframe, script[src], link[href]").count() == 0
        samples = json.loads(page.locator("#sample-data").text_content())
        assert len(samples) == len({row["id"] for row in samples}) == 60
        for row in samples:
            record = by_id[row["id"]]
            for field in ("age", "domain", "difficulty", "prompt", "options", "answer", "explanation", "hint"):
                assert row[field] == record[field], (row["id"], field)
            assert row["source"].strip()
        checked_cards = 0
        for age in range(7, 13):
            button = page.locator(f'nav button[data-age="{age}"]')
            button.focus()
            button.press("Enter")
            assert button.get_attribute("aria-pressed") == "true"
            assert page.locator("nav button[aria-pressed=true]").count() == 1
            assert page.locator("article.science").count() == page.locator("article.geo").count() == 5
            assert page.evaluate("document.documentElement.scrollWidth === document.documentElement.clientWidth"), (width, age)
            visible = page.evaluate("""() => {
                const result = [];
                for (const article of document.querySelectorAll('article')) {
                    const choices = [...article.querySelectorAll('.options button')];
                    const entry = JSON.parse(document.querySelector('#sample-data').textContent)
                        .find(q => q.id === article.dataset.id);
                    if (choices.length !== 4 || !entry) throw new Error('Invalid sample card');
                    const source = article.querySelector('details');
                    source.querySelector('summary').click();
                    if (!source.open || !source.querySelector('p').textContent) {
                        throw new Error('Missing source feedback');
                    }
                    choices[(entry.answer + 1) % 4].click();
                    if (!article.querySelector('[data-result="wrong"]') ||
                        !article.querySelector('[role=status]').textContent.includes(entry.hint)) {
                        throw new Error('Missing retry feedback');
                    }
                    choices[entry.answer].click();
                    if (choices[entry.answer].dataset.result !== 'correct' ||
                        choices[entry.answer].getAttribute('aria-pressed') !== 'true' ||
                        !article.querySelector('[role=status]').textContent.includes(entry.explanation)) {
                        throw new Error('Invalid answer feedback');
                    }
                    result.push(entry.id);
                }
                return result;
            }""")
            assert set(visible) == {row["id"] for row in samples if row["age"] == age}
            checked_cards += len(visible)
        if len(sys.argv) == 2 and width in (360, 1280):
            page.locator('nav button[data-age="7"]').click()
            filename = Path(sys.argv[1]) / f"preview-{width}.png"
            page.screenshot(path=str(filename))
        assert not errors and not console_errors, (errors, console_errors)
        assert not requests, requests
        rows.append({"width": width, "cards": checked_cards, "networkRequests": 0, "browserErrors": 0})
        context.close()
    print(json.dumps({"browser": browser.version, "checks": rows}, indent=2))
    browser.close()

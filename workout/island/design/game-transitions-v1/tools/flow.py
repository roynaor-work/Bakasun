"""Exercise the real stage-one gates and sessions with and without a test-only layer."""
from argparse import ArgumentParser
from pathlib import Path
import json
import sys

from browser import browser_server, local_context, renderer, ISLAND
from measure import stats

GAMES = ("soccer", "streetSlam", "tennis", "islandRacing", "alpineRush", "fireRescue",
         "alienDefense", "navalDuel", "boarDefense", "catchCriminal")
QUERY = "?dev=1&bootVideo=0&howTo=1&openStages=1&updateNow=0&progressBoard=0&gameTransitions="
HERE = ISLAND + "design/game-transitions-v1/tools/island-flow.mjs"


def attempt(page, game, enabled):
    page.evaluate("(id) => window.flow.start(id)", game)
    understood = page.locator("[data-action=game-understood]")
    if understood.count():
        understood.click()
    first_demo = None
    if game != "catchCriminal":
        guide = page.locator(".howto-overlay[data-howto=gate]")
        guide.wait_for()
        first_demo = guide.get_attribute("data-demo")
        assert first_demo and not page.locator(".gt-layer").count()
        guide.locator("[data-action=howto-skip]").click(force=True)
        guide.wait_for(state="detached")

    match = f".game-screen[data-game={game}]"
    page.locator(match).wait_for()
    page.wait_for_function("() => window.flow.row()?.presented", timeout=90000)
    row = page.evaluate("window.flow.row()")
    assert row["accepted"] and row["id"] == game and not row.get("failureSeen"), row
    assert "count" in row["phases"] if enabled and game != "catchCriminal" else not row["phases"]
    assert page.evaluate("!__island.games.shell.stage.inert && __island.engine.isMinigameActive()")
    assert page.locator(match + " canvas").count() >= 1

    native_intro = {"islandRacing": "[data-action=racing-intro-go]",
                    "catchCriminal": ".catch-kid-skip, .catch-help .catch-help-ok"}.get(game)
    if native_intro:
        intro_go = page.locator(native_intro)
        if intro_go.is_visible():
            intro_go.click()

    pause = page.locator(match + " [data-action=game-pause]")
    pause.click()
    page.wait_for_function("() => __island.games.shell?.paused")
    page.locator("[data-action=game-resume]").click()
    page.wait_for_function("() => __island.games.shell?.paused === false")
    pause.click()
    page.locator("[data-action=game-exit]").click()
    page.wait_for_function("() => !__island.engine.isMinigameActive() && !__island.ui.root.inert")
    page.locator(".gt-layer").wait_for(state="detached")
    row = page.evaluate("window.flow.row()")
    return {"game": game, "first_demo": first_demo, "exit": True,
            **row, "summary": stats(row["gaps"])}


def main(output, games, modes):
    data = {"viewport": "844x390 @ 1", "runs": []}
    failed = False
    with browser_server() as (browser, origin):
        data["chromium"] = browser.version
        for enabled in modes:
            context, external = local_context(browser, origin, 844, 390)
            page = context.new_page()
            page.set_default_timeout(20000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(origin + ISLAND + QUERY + str(int(enabled)), wait_until="domcontentloaded")
            page.wait_for_function("() => window.__island && window.__islandBooted", timeout=60000)
            data["renderer"] = renderer(page)
            assert data["renderer"] and "SwiftShader" in data["renderer"], data["renderer"]
            page.evaluate("""async (path) => {
              const {engine:e, data, games} = window.__island;
              e.setAvatar({...e.state.avatar, created:true});
              __island.ui.closeModal();
              e.skipTutorial();
              e.tick = () => ({ok:true});
              e.learningStatus = () => ({locked:false});
              data.featureFlags.events = false;
              e.state.money = 100000;
              games.sound.setMuted(true);
              window.flow = await (await import(path)).install();
            }""", HERE)
            for game in games:
                try:
                    row = attempt(page, game, enabled)
                except Exception as error:
                    failed = True
                    row = {"game": game, "error": str(error),
                           "observed": page.evaluate("window.flow.row()"),
                           "modal": page.locator(".modal").first.get_attribute("data-game", timeout=500)
                           if page.locator(".modal").count() else None}
                    page.evaluate("__island.ui.closeModal()")
                data["runs"].append({"enabled": enabled, **row})
                print(("v1" if enabled else "base"), game, row.get("error", row.get("readyMs")), flush=True)
                output.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            data.setdefault("page_errors", []).extend(errors)
            data.setdefault("external_blocked", []).extend(external)
            context.close()
    output.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    return int(failed or bool(data["page_errors"]))


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--game", choices=GAMES, action="append")
    parser.add_argument("--mode", choices=("before", "after", "both"), default="both")
    args = parser.parse_args()
    sys.exit(main(args.output, args.game or GAMES,
                  {"before": [False], "after": [True], "both": [False, True]}[args.mode]))

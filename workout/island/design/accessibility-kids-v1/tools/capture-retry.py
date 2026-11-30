"""Rerun the existing capture tools without waiting for the city's 3D avatar asset."""

import asyncio
from pathlib import Path
import runpy
import sys

from playwright.async_api import Locator, Page

import capture

original = Page.wait_for_function
original_tap = Locator.tap


async def tap(locator, **kwargs):
    if locator._impl_obj._selector == "[data-action=avatar-start]":
        return await locator.evaluate("button => button.click()")
    return await original_tap(locator, **kwargs)



async def wait_for_function(page, expression, **kwargs):
    if expression == "() => window.__island?.view?.metrics()?.avatarLoaded":
        expression = "() => window.__island && document.querySelector('[data-action=avatar-start]')"
        kwargs.setdefault("polling", 100)
        kwargs.setdefault("timeout", 45000)
    return await original(page, expression, **kwargs)


open_game_original = capture.open_game
exercise_original = capture.exercise


async def open_boar(page, folder):
    await page.evaluate("window.__island.games.menu()")
    await page.locator("[data-action=game-enter][data-game-id=boarDefense]").tap()
    if await page.locator("[data-action=game-understood]").is_visible():
        await capture.capture_state(page, "instructions", folder)
        await page.locator("[data-action=game-understood]").tap()
    await page.wait_for_function(
        """() => window.__island.games.current?.session?.snapshot?.ready &&
           document.querySelector(".game-screen")?.dataset.starting === "false" """,
        polling=100,
    )
    campaign = page.frame_locator(".boar-game-frame")
    await capture.capture_state(page, "opening", folder)
    await campaign.locator("#garage").tap()
    await capture.capture_state(page, "garage", folder)
    await campaign.locator("#shop-back").tap()
    await campaign.locator("#start").tap()
    first_level = campaign.locator("button[data-level='1']")
    if await first_level.is_visible():
        await capture.capture_state(page, "stages", folder)
        await first_level.tap()
    await page.wait_for_function(
        """() => window.__island.games.current?.session?.snapshot?.campaign?.mode === "battle" """,
        polling=100,
    )


async def exercise(page, game, folder):
    if game != "boarDefense":
        return await exercise_original(page, game, folder)
    control = page.frame_locator(".boar-game-frame").locator("#fire-btn")
    rect = await control.bounding_box()
    if not rect:
        return await exercise_original(page, game, folder)
    await page.mouse.move(rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
    await page.mouse.down()
    try:
        await asyncio.sleep(2.5)
    finally:
        await page.mouse.up()



async def open_game(page, game, folder):
    if game == "boarDefense":
        return await open_boar(page, folder)
    await open_game_original(page, game, folder)
    if game == "streetSlam":
        await page.wait_for_function(
            "() => window.__island.games.current?.session?.snapshot?.renderMetrics?.players > 0",
            timeout=45000, polling=100,
        )
        await page.evaluate("""() => {
            const d = window.__island.games.current.session.debug;
            const engine = d.engine;
            const {state, api} = engine.debug;
            const player = api.onCourt(0)[0];
            state.phase = 'live';
            state.phaseT = 0;
            state.pending = null;
            state.inbound = null;
            state.ft = null;
            state.autopilot = false;
            state.clock = 60;
            state.shotClock = 24;
            state.shotClockOn = true;
            engine.debug.give(player.id);
            state.controlled = player.id;
            d.step(1);
        }""")
    if game == "catchCriminal" and await page.locator(".catch-kid-skip").is_visible():
        await capture.capture_state(page, "practice", folder)
        await page.locator(".catch-kid-skip").tap()
    if game == "islandRacing" and await page.locator("[data-action=racing-intro-go]").is_visible():
        await capture.capture_state(page, "opening", folder)
        await page.locator("[data-action=racing-intro-go]").tap()
        await capture.capture_state(page, "countdown", folder)
        await page.evaluate("""() => {
            const {model, render} = window.__island.games.current.session.debug;
            for (let i = 0; i < 240 && model.state.phase === 'countdown'; i++) {
                model.step(1/60);
            }
            if (model.state.phase !== 'racing') throw Error('Race countdown did not complete');
            render();
        }""")


if __name__ == "__main__":
    scripts = {"standard": "capture.py", "low": "reproduce-low.py", "hoops": "reproduce-hoops.py"}
    if len(sys.argv) < 2 or sys.argv[1] not in scripts:
        raise SystemExit("Usage: capture-retry.py standard|low|hoops [capture arguments]")
    Page.wait_for_function = wait_for_function
    Locator.tap = tap
    capture.open_game = open_game
    capture.exercise = exercise
    script = scripts[sys.argv.pop(1)]
    try:
        if script == "capture.py":
            import argparse

            parser = argparse.ArgumentParser(description=capture.__doc__)
            parser.add_argument("--repo", required=True, type=lambda p: Path(p).resolve())
            parser.add_argument("--output", required=True, type=lambda p: Path(p).resolve())
            parser.add_argument("--chromium", default="/usr/bin/chromium")
            parser.add_argument("games", nargs="*", default=["library", *capture.GAMES])
            asyncio.run(capture.main(parser.parse_args()))
        else:
            runpy.run_path(str(Path(__file__).with_name(script)), run_name="__main__")
    finally:
        Page.wait_for_function = original
        Locator.tap = original_tap
        capture.open_game = open_game_original
        capture.exercise = exercise_original

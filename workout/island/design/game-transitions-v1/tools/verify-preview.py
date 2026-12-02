"""Verify the preview states, keyboard and reduced motion in Chromium."""
from argparse import ArgumentParser
from pathlib import Path
import json

from browser import browser_server, local_context, PREVIEW


def check(output):
    result = {"layouts": [], "reduced": None}
    with browser_server() as (browser, origin):
        for width, height in ((390, 844), (844, 390), (1280, 800)):
            context, external = local_context(browser, origin, width, height)
            page = context.new_page()
            errors = []
            stats = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(origin + PREVIEW)
            page.wait_for_function("() => Boolean(window.transitionPreview)")
            page.locator(".city img").evaluate("(img) => img.decode()")
            assert page.locator("html").get_attribute("dir") == "rtl"
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert page.locator("#games button").count() == 9
            assert page.locator("#pins button").count() == 9
            page.evaluate("""() => {
              const stage = document.querySelector('#stage');
              window.keyboardPhases = [];
              new MutationObserver(rows => {
                for (const row of rows) {
                  for (const node of row.addedNodes) {
                    if (node.dataset?.gt) keyboardPhases.push(node.dataset.gt);
                  }
                }
              }).observe(stage, {childList: true});
            }""")
            page.keyboard.press("Tab")
            assert page.locator("[data-action=sequence]").evaluate("(button) => button === document.activeElement")
            page.keyboard.press("Enter")
            page.wait_for_function("() => keyboardPhases[0] === 'enter'")
            sequence = None
            if width == 390:
                page.wait_for_function("""() => keyboardPhases.length >= 5
                    && document.querySelector('#phase-label').textContent === 'העיר'
                    && !document.querySelector('.gt-layer')""")
                sequence = page.evaluate("() => keyboardPhases.slice()")
                assert sequence == ["enter", "load", "count", "reward", "back"]
            page.evaluate("() => transitionPreview.startCapture('enter')(80)")
            layer = page.locator(".gt-layer")
            layer.wait_for()
            assert layer.get_attribute("data-gt") == "enter"
            assert layer.get_attribute("aria-hidden") == "true"
            assert layer.evaluate("(n) => getComputedStyle(n).pointerEvents") == "none"

            for digit, offset in (("3", 94), ("2", 284), ("1", 474)):
                page.evaluate("""(ms) => {
                  const seek = transitionPreview.startCapture('count');
                  seek(ms);
                }""", offset)
                lit = page.locator(".gt-digit").evaluate_all(
                    "(digits) => digits.filter(digit => Number(getComputedStyle(digit).opacity) > .9).map(digit => digit.dataset.digit)")
                assert lit == [digit], lit
                stats.extend(lit)

            page.evaluate("""() => {
              const seek = transitionPreview.startCapture('reward');
              seek(519);
            }""")
            stars = page.locator(".gt-star").evaluate_all(
                "(stars) => stars.map(star => [star.hasAttribute('data-earned'), star.getBoundingClientRect().x])")
            assert [earned for earned, _ in stars] == [True, True, False]
            assert [x for _, x in stars] == sorted([x for _, x in stars], reverse=True)
            assert page.locator("#stage").inner_text().strip() == ""
            page.locator("#games button[data-game=tennis]").click()
            assert page.locator("#game-label").inner_text() == "טניס"
            assert not page.locator(".gt-layer").count()
            page.locator("#games button[data-game=soccer]").click()
            page.locator("[data-action=sequence]").blur()
            page.screenshot(path=str(output / f"preview-{width}x{height}.png"), full_page=True, scale="css")
            assert not external and not errors, (external, errors)
            result["layouts"].append({"width": width, "height": height, "count_order": stats,
                                      "rtl_reward": True, "keyboard_then_cancel": True,
                                      "sequence": sequence, "external_requests": external})
            context.close()

        context, external = local_context(browser, origin, 390, 844, reduced_motion="reduce")
        page = context.new_page()
        page.goto(origin + PREVIEW)
        page.wait_for_function("() => Boolean(window.transitionPreview)")
        result["reduced"] = page.evaluate("""async () => {
          const { createTransitions } = await import(new URL('transitions.mjs', location.href));
          const fx = createTransitions(document.querySelector('#stage'), { enabled: true });
          const absent = [];
          for (const phase of ['enter', 'count', 'back']) {
            const effect = fx.show(phase, { game: 'soccer' });
            if (!await effect.finished && !document.querySelector('.gt-layer')) absent.push(phase);
          }
          const load = fx.show('load', { game: 'soccer' });
          const unknown = document.querySelector('.gt-meter').hasAttribute('data-indeterminate');
          load.setProgress(.55);
          const filled = document.querySelector('.gt-fill').style.transform;
          const prep = document.querySelector('.gt-layer').getAnimations({subtree:true}).length;
          const controller = new AbortController();
          const reward = fx.show('reward', { game: 'tennis', stars: 0, hasReward: false, hold: true, signal: controller.signal });
          const prize = document.querySelector('.gt-prize use').getAttribute('href').endsWith('icons.svg#tennis');
          const animationCount = document.querySelector('.gt-layer').getAnimations({subtree:true}).length;
          await reward.finished;
          controller.abort();
          return {absent, unknown, filled, animationCount, prep, prize, cleared: !document.querySelector('.gt-layer')};
        }""")
        assert result["reduced"] == {"absent": ["enter", "count", "back"], "unknown": True,
                                     "filled": "scaleX(0.55)", "animationCount": 0, "prep": 0,
                                     "prize": True, "cleared": True}, result
        assert not external, external
        context.close()
    (output / "preview-checks.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output
    output.mkdir(parents=True, exist_ok=True)
    check(output)

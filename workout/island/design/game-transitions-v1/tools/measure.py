"""Measure identical 600 ms windows with and without the preview animation layer."""
from argparse import ArgumentParser
from collections import defaultdict
from math import ceil
from pathlib import Path
import json
import statistics

from browser import browser_server, local_context, renderer, PHASES, PREVIEW

SAMPLE = """async ({phase, enabled}) => {
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const frames = [];
  const visual = transitionPreview.live(phase);
  if (phase === "load") {
    setTimeout(() => visual.setProgress(.38), 120);
    setTimeout(() => visual.setProgress(.71), 320);
  }
  const changed = performance.now();
  const elapsed = transitionPreview.durations[phase];
  const layer = document.querySelector('.gt-layer');
  if (Boolean(layer) !== enabled) throw new Error('URL flag mismatch: ' + phase);
  const animations = layer?.getAnimations({subtree: true}) ?? [];
  const properties = new Set();
  for (const animation of animations) {
    for (const frame of animation.effect.getKeyframes()) {
      for (const prop of Object.keys(frame)) {
        if (!['offset', 'easing', 'composite', 'computedOffset'].includes(prop)) properties.add(prop);
      }
    }
    if (animation.effect.getComputedTiming().endTime > 600) throw new Error('Animation exceeds budget');
  }
  if ([...properties].some(p => p !== 'opacity' && p !== 'transform')) throw new Error('Animation property mismatch');
  await new Promise(resolve => {
    function frame(now) {
      frames.push(now);
      if (now - changed >= 600) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  return {gaps: frames.slice(1).map((time, i) => +(time - frames[i]).toFixed(2)),
          properties: [...properties].sort(), duration: elapsed};
}"""


def stats(gaps):
    ordered = sorted(gaps)
    return {"n": len(gaps), "median_ms": round(statistics.median(gaps), 2),
            "p95_ms": ordered[ceil(.95 * len(ordered)) - 1],
            "max_ms": max(gaps),
            "above_20ms_pct": round(100 * sum(value > 20 for value in gaps) / len(gaps), 2)}


def measure(output):
    data = {"window_ms": 600, "settings": "Chromium headless, DPR 1, no CPU throttle", "runs": []}
    with browser_server() as (browser, origin):
        data["chromium"] = browser.version
        for w, h in ((390, 844), (844, 390)):
            context, external = local_context(browser, origin, w, h)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            results = defaultdict(list)
            for pair in (0, 1):
                for enabled in ((False, True) if pair == 0 else (True, False)):
                    page.goto(origin + PREVIEW + f"?gameTransitions={int(enabled)}")
                    page.wait_for_function("() => Boolean(window.transitionPreview)")
                    page.locator(".city img").evaluate("(img) => img.decode()")
                    data["renderer"] = renderer(page)
                    assert "SwiftShader" in data["renderer"], data["renderer"]
                    for phase in PHASES:
                        page.evaluate(SAMPLE, {"phase": phase, "enabled": enabled})
                        for _ in range(3):
                            result = page.evaluate(SAMPLE, {"phase": phase, "enabled": enabled})
                            results[enabled, phase].append(result)
            assert not external and not errors, (external, errors)
            for (enabled, phase), samples in results.items():
                gaps = [g for sample in samples for g in sample["gaps"]]
                data["runs"].append({"viewport": f"{w}x{h}", "enabled": enabled, "phase": phase,
                                     **stats(gaps), "samples": samples})
            context.close()
    output.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    measure(parser.parse_args().output)

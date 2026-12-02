"""Sample each CSS animation at fixed timeline intervals and encode five short MP4s."""
from argparse import ArgumentParser
from pathlib import Path
import subprocess

from browser import browser_server, local_context, PHASES, PREVIEW

parser = ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
parser.add_argument("--interval-ms", type=int, default=40)
parser.add_argument("--size", type=int, nargs=2, default=(844, 660))
args = parser.parse_args()
if not 10 <= args.interval_ms <= 120:
    parser.error("--interval-ms must be between 10 and 120")
args.output.mkdir(parents=True, exist_ok=True)

with browser_server() as (browser, origin):
    context, external = local_context(browser, origin, *args.size)
    page = context.new_page()
    page.goto(origin + PREVIEW)
    page.wait_for_function("() => Boolean(window.transitionPreview)")
    stage = page.locator("#stage")
    for phase in PHASES:
        page.evaluate("(phase) => { window.seekPreview = transitionPreview.startCapture(phase); }", phase)
        duration = page.evaluate("(phase) => transitionPreview.durations[phase]", phase)
        duration = 720 if phase == "load" else duration
        destination = args.output / phase
        destination.mkdir(exist_ok=True)
        # Keep outputs from a prior run out of the input sequence.
        for path in destination.glob("frame-*.png"):
            path.unlink()
        for index, ms in enumerate(range(0, duration + args.interval_ms, args.interval_ms)):
            page.evaluate("([ms, progress]) => seekPreview(ms, progress)", [ms, min(1, ms / duration)])
            stage.screenshot(path=str(destination / f"frame-{index:03}.png"), scale="css")
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                        "-framerate", f"1000/{args.interval_ms}", "-i", str(destination / "frame-%03d.png"),
                        "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2,tpad=stop_mode=clone:stop_duration=0.32",
                        "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                        str(args.output / f"{phase}.mp4")], check=True)
    assert not external, external

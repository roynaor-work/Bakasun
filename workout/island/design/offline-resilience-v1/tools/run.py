"""Run the Island resilience scenarios in a disposable Chromium profile."""
import argparse
from contextlib import nullcontext
import json
from pathlib import Path
import sys
from tempfile import mkdtemp
import time
import traceback

sys.dont_write_bytecode = True

from playwright.sync_api import sync_playwright

from local_server import local_server
from overlay import candidate_overlay
from scenarios import BASE, CASES, ISLAND, VERSION, Run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[5])
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--only", nargs="+", choices=CASES)
    parser.add_argument("--candidate", action="store_true", help="Serve the patch from disposable copies")
    parser.add_argument("--flag-off", action="store_true", help="Serve the patch with offlineResilience=0")
    args = parser.parse_args()
    if args.flag_off and not args.candidate:
        parser.error("--flag-off requires --candidate")
    if args.candidate and (not args.only or "update" in args.only):
        parser.error("--candidate requires --only without update (the release fixture uses the base manifest)")
    root = args.root.resolve()
    assert json.loads((root / ISLAND / "release.json").read_text())["version"] == VERSION
    out = args.out or Path(mkdtemp(prefix="island-resilience-"))
    if args.out:
        out.mkdir(parents=True)
    print(out.resolve(), flush=True)

    mode = "rollback" if args.flag_off else "candidate" if args.candidate else "baseline"
    result = {"base": BASE, "release": VERSION, "viewport": [844, 390], "mode": mode, "cases": {}}
    patch = Path(__file__).with_name("proposed-integration.patch")
    overlay = candidate_overlay(root, patch) if args.candidate else nullcontext({})
    with sync_playwright() as pw, overlay as responses:
        browser = pw.chromium.launch(executable_path=args.chromium, args=[
            "--no-sandbox", "--no-proxy-server",
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
            "--disable-background-networking",
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        ])
        result["chromium"] = browser.version
        for case in args.only or CASES:
            started = time.monotonic()
            with local_server(root, responses) as server:
                run = Run(browser, server, out, mode)
                try:
                    CASES[case](run)
                except Exception as error:
                    run.evidence["runnerError"] = f"{type(error).__name__}: {error}"
                    traceback.print_exc()
                    if run.pages and not run.pages[-1].is_closed():
                        try:
                            run.capture(run.pages[-1], case + "-runner")
                        except Exception:
                            pass
                finally:
                    for context in run.contexts:
                        context.close()
                run.evidence["seconds"] = round(time.monotonic() - started, 2)
                result["cases"][case] = run.evidence
                (out / "observations.json").write_text(
                    json.dumps(result, indent=2, ensure_ascii=False) + "\n"
                )
                print(case, "runner error" if "runnerError" in run.evidence else "captured", flush=True)
        browser.close()
    return int(any("runnerError" in item for item in result["cases"].values()))


if __name__ == "__main__":
    sys.exit(main())

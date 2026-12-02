"""Loopback-only harness for the preview and the existing Island."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os

from playwright.sync_api import sync_playwright

PACKAGE = Path(__file__).resolve().parents[1]
ISLAND = "/workout/island/"
PREVIEW = ISLAND + "design/game-transitions-v1/preview.html"
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
PHASES = ("enter", "load", "count", "reward", "back")


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def browser_server():
    with ThreadingHTTPServer(("127.0.0.1", 0),
                             partial(Handler, directory=PACKAGE.parents[3])) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), args=FLAGS)
                origin = f"http://127.0.0.1:{server.server_port}"
                try:
                    yield browser, origin
                finally:
                    browser.close()
        finally:
            server.shutdown()


def local_context(browser, origin, width, height, **options):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  service_workers="block", **options)
    blocked = []

    def route(request):
        if request.request.url.startswith(origin + "/"):
            request.continue_()
        else:
            blocked.append(request.request.url)
            request.abort()

    context.route("**/*", route)
    return context, blocked


def renderer(page):
    return page.evaluate("""() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      const label = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return label;
    }""")
